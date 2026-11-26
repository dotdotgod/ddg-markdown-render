use axum::{
    body::{Body, Bytes},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use ddg_markdown_render_axum::{
    Failure, ResponsePolicy, Selection, document, escape_markdown_text, negotiate, select,
};
use http_body::{Body as HttpBody, Frame};
use std::{
    convert::Infallible,
    pin::Pin,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    task::{Context, Poll},
    time::Duration,
};

#[test]
fn all_common_fixtures() {
    let fixtures: serde_json::Value =
        serde_json::from_str(include_str!("../../../tests/fixtures/http/accept.json")).unwrap();
    for f in fixtures.as_array().unwrap() {
        let actual = negotiate(f["accept"].as_str(), f["hasMarkdown"].as_bool().unwrap());
        let expected = match f["expected"].as_str() {
            Some("html") => Ok(Selection::Html),
            Some("markdown") => Ok(Selection::Markdown),
            _ => Err(StatusCode::from_u16(f["expected"].as_u64().unwrap() as u16).unwrap()),
        };
        assert_eq!(actual, expected, "{}", f["name"]);
    }
}
fn headers(value: Option<&str>) -> HeaderMap {
    let mut h = HeaderMap::new();
    if let Some(v) = value {
        h.insert(header::ACCEPT, HeaderValue::from_str(v).unwrap());
    }
    h
}
#[test]
fn raw_fields_and_ascii_boundaries() {
    assert_eq!(select(&headers(None), true), Ok(Selection::Html));
    assert_eq!(select(&headers(Some("")), true), Ok(Selection::Html));
    let mut h = headers(Some("text/html;q=0.5"));
    h.append(header::ACCEPT, HeaderValue::from_static("text/markdown"));
    assert_eq!(select(&h, true), Ok(Selection::Markdown));
    h.append(header::ACCEPT, HeaderValue::from_bytes(&[0xff]).unwrap());
    assert_eq!(select(&h, true), Err(StatusCode::BAD_REQUEST));
    for raw in [
        "\n",
        "\r\n",
        " \t\n",
        "\u{a0}",
        "text/markdown\n",
        "text/markdown;q=1\n",
        "\u{a0}text/markdown",
        "text/maKdown",
        "text/markdown;q=١",
    ] {
        assert_eq!(negotiate(Some(raw), true), Err(StatusCode::BAD_REQUEST));
    }
    for b in [0u8, 1, 8, 10, 13, 31, 127] {
        for escape in ["", "\\"] {
            for prefix in ["text/markdown;x=", "text/markdown;q=1;x="] {
                assert_eq!(
                    negotiate(Some(&format!("{prefix}\"{escape}{}\"", b as char)), true),
                    Err(StatusCode::BAD_REQUEST)
                );
            }
        }
    }
    assert_eq!(
        negotiate(Some("text/markdown;q=1;x=\"a,b;c\""), true),
        Ok(Selection::Markdown)
    );
    assert_eq!(
        escape_markdown_text("[x]<&\r\n# 한글"),
        "\\[x\\]\\<\\& \\# 한글"
    );
}
#[test]
fn trusted_vary_snapshot_validation_and_opaque_native_fields() {
    for v in ["", "bad name", "Origin, Accept", "X-Test\n", "X-Key"] {
        assert!(ResponsePolicy::new(&[v]).is_err());
    }
    let mut name = String::from("X-Trusted");
    let policy = ResponsePolicy::new(&[&name]).unwrap();
    name.clear();
    let mut r = "body".into_response();
    r.headers_mut().append(
        header::VARY,
        HeaderValue::from_bytes(b" X-\xff\t, Origin, origin ").unwrap(),
    );
    let mut early = HeaderMap::new();
    early.append(header::VARY, HeaderValue::from_static("Cookie, ACCEPT"));
    policy.finalize(&mut r, &early);
    assert_eq!(
        r.headers()[header::VARY].as_bytes(),
        b"X-\xff, Origin, Cookie, ACCEPT, X-Trusted"
    );
    for wildcard in [true, false] {
        let mut r = "body".into_response();
        let mut early = HeaderMap::new();
        if wildcard {
            early.insert(header::VARY, HeaderValue::from_static("*"));
        } else {
            r.headers_mut()
                .insert(header::VARY, HeaderValue::from_static("*"));
        }
        policy.finalize(&mut r, &early);
        assert_eq!(r.headers()[header::VARY], "*");
    }
}
struct Tracked {
    polls: Arc<AtomicUsize>,
    drops: Arc<AtomicUsize>,
}
impl HttpBody for Tracked {
    type Data = Bytes;
    type Error = Infallible;
    fn poll_frame(
        self: Pin<&mut Self>,
        _: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, Infallible>>> {
        self.polls.fetch_add(1, Ordering::SeqCst);
        Poll::Ready(None)
    }
}
impl Drop for Tracked {
    fn drop(&mut self) {
        self.drops.fetch_add(1, Ordering::SeqCst);
    }
}
#[test]
fn finalizer_never_polls_replaces_or_drops_native_body() {
    let polls = Arc::new(AtomicUsize::new(0));
    let drops = Arc::new(AtomicUsize::new(0));
    let mut response = Response::new(Body::new(Tracked {
        polls: polls.clone(),
        drops: drops.clone(),
    }));
    *response.status_mut() = StatusCode::UNAUTHORIZED;
    for (k, v) in [
        (header::CONTENT_LENGTH, "99"),
        (header::CONTENT_ENCODING, "custom"),
        (header::WWW_AUTHENTICATE, "Example"),
    ] {
        response
            .headers_mut()
            .insert(k, HeaderValue::from_str(v).unwrap());
    }
    response
        .headers_mut()
        .append(header::SET_COOKIE, HeaderValue::from_static("one=1"));
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_static("two=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT"),
    );
    response.extensions_mut().insert(77usize);
    let identity = response.body() as *const Body;
    ResponsePolicy::new(&["Cookie"])
        .unwrap()
        .finalize(&mut response, &HeaderMap::new());
    assert_eq!(identity, response.body() as *const Body);
    assert_eq!(polls.load(Ordering::SeqCst), 0);
    assert_eq!(drops.load(Ordering::SeqCst), 0);
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(response.headers()[header::CONTENT_LENGTH], "99");
    assert_eq!(response.headers()[header::CONTENT_ENCODING], "custom");
    assert_eq!(response.extensions().get::<usize>(), Some(&77));
    assert_eq!(
        response
            .headers()
            .get_all(header::SET_COOKIE)
            .iter()
            .count(),
        2
    );
    drop(response);
    assert_eq!(drops.load(Ordering::SeqCst), 1);
    assert_eq!(polls.load(Ordering::SeqCst), 0);
}
#[tokio::test]
async fn gate_precedes_selection_and_never_constructs_denied_load() {
    for accept in ["text/html", "text/markdown", "broken"] {
        for denied in [true, false] {
            let loads = AtomicUsize::new(0);
            let html = AtomicUsize::new(0);
            let markdown = AtomicUsize::new(0);
            let response = document(
                &headers(Some(accept)),
                true,
                async {
                    if denied {
                        Err((StatusCode::FORBIDDEN, "Host chosen")
                            .into_response()
                            .into())
                    } else {
                        Ok("grant")
                    }
                },
                |access| {
                    loads.fetch_add(1, Ordering::SeqCst);
                    assert_eq!(access, "grant");
                    async { Ok("safe") }
                },
                |_| {
                    html.fetch_add(1, Ordering::SeqCst);
                    Ok("html".into_response())
                },
                |_| {
                    markdown.fetch_add(1, Ordering::SeqCst);
                    Ok("# safe".into())
                },
            )
            .await;
            let expected = if denied {
                StatusCode::FORBIDDEN
            } else if accept == "broken" {
                StatusCode::BAD_REQUEST
            } else {
                StatusCode::OK
            };
            assert_eq!(response.status(), expected);
            assert_eq!(
                loads.load(Ordering::SeqCst),
                usize::from(!denied && accept != "broken")
            );
            assert_eq!(
                html.load(Ordering::SeqCst),
                usize::from(!denied && accept == "text/html")
            );
            assert_eq!(
                markdown.load(Ordering::SeqCst),
                usize::from(!denied && accept == "text/markdown")
            );
        }
    }
}
#[tokio::test]
async fn deliberate_and_unexpected_results_preserve_or_redact() {
    for stage in ["gate", "load", "render"] {
        for deliberate in [true, false] {
            let fail = || {
                if deliberate {
                    Failure::from(
                        (
                            StatusCode::NOT_FOUND,
                            [(header::SET_COOKIE, "chosen=1")],
                            "Chosen missing",
                        )
                            .into_response(),
                    )
                } else {
                    Failure::Unexpected
                }
            };
            let response = document(
                &headers(Some("text/markdown")),
                true,
                async { if stage == "gate" { Err(fail()) } else { Ok(()) } },
                |()| async { if stage == "load" { Err(fail()) } else { Ok(()) } },
                |()| Ok("HTML".into_response()),
                |()| {
                    if stage == "render" {
                        Err(fail())
                    } else {
                        Ok("markdown".into())
                    }
                },
            )
            .await;
            assert_eq!(
                response.status(),
                if deliberate {
                    StatusCode::NOT_FOUND
                } else {
                    StatusCode::INTERNAL_SERVER_ERROR
                }
            );
            if deliberate {
                assert_eq!(response.headers()[header::SET_COOKIE], "chosen=1");
            }
            let body = axum::body::to_bytes(response.into_body(), 1024)
                .await
                .unwrap();
            assert_eq!(
                body,
                if deliberate {
                    "Chosen missing"
                } else {
                    "Internal Server Error"
                }
            );
        }
    }
}
struct Guard(Arc<AtomicUsize>);
impl Drop for Guard {
    fn drop(&mut self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}
#[tokio::test]
async fn future_drop_cancels_active_loader_without_detached_work() {
    let drops = Arc::new(AtomicUsize::new(0));
    let entered = AtomicUsize::new(0);
    let finished = AtomicUsize::new(0);
    let renders = AtomicUsize::new(0);
    let h = headers(Some("text/markdown"));
    let future = document(
        &h,
        true,
        async { Ok(()) },
        |()| async {
            entered.fetch_add(1, Ordering::SeqCst);
            let _guard = Guard(drops.clone());
            tokio::time::sleep(Duration::from_secs(30)).await;
            finished.fetch_add(1, Ordering::SeqCst);
            Ok(())
        },
        |()| {
            renders.fetch_add(1, Ordering::SeqCst);
            Ok("html".into_response())
        },
        |()| {
            renders.fetch_add(1, Ordering::SeqCst);
            Ok("markdown".into())
        },
    );
    assert!(
        tokio::time::timeout(Duration::from_millis(5), future)
            .await
            .is_err()
    );
    assert_eq!(entered.load(Ordering::SeqCst), 1);
    assert_eq!(drops.load(Ordering::SeqCst), 1);
    assert_eq!(finished.load(Ordering::SeqCst), 0);
    assert_eq!(renders.load(Ordering::SeqCst), 0);
}
