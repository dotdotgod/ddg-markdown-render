//! Local flow fixture, not production credential verification or a server abstraction.
use axum::{
    Extension, Router,
    body::{Body, Bytes},
    extract::{FromRequestParts, Path, Query, Request},
    http::{HeaderMap, HeaderValue, Method, StatusCode, header, request::Parts},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use ddg_markdown_render_axum::{
    Failure, ResponsePolicy, document, escape_markdown_text, response_policy,
};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::Duration,
};

#[derive(Default)]
struct Counts {
    host: usize,
    resource: usize,
    gate: usize,
    loads: usize,
    html: usize,
    trace: Vec<&'static str>,
}
#[derive(Clone, Default)]
struct Local(Arc<Mutex<Counts>>);
#[derive(Clone)]
struct Grant(String);
struct Authorized(Grant);
impl<S: Send + Sync> FromRequestParts<S> for Authorized {
    type Rejection = Response;
    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        let local = parts.extensions.get::<Local>().expect("registered flow");
        {
            let mut state = local.0.lock().unwrap();
            state.resource += 1;
            state.trace.push("extractor");
        }
        let grant = parts
            .extensions
            .get::<Grant>()
            .cloned()
            .ok_or_else(|| denial(StatusCode::UNAUTHORIZED, "No host grant"))?;
        // Native resource authorization completes BEFORE the document helper is called.
        if parts.headers.contains_key("x-example-resource")
            || parts
                .uri
                .path()
                .strip_prefix("/owners/")
                .is_some_and(|owner| owner != grant.0)
        {
            return Err(denial(StatusCode::FORBIDDEN, "Host resource denied"));
        }
        Ok(Self(grant))
    }
}
fn denial(status: StatusCode, body: &'static str) -> Response {
    let mut response = (status, body).into_response();
    response.headers_mut().insert(
        header::WWW_AUTHENTICATE,
        HeaderValue::from_static("Example realm=\"local-demo\""),
    );
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_static("denied=1; HttpOnly"),
    );
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_static("challenge=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT"),
    );
    response
}
async fn counts(mut request: Request, next: Next) -> Response {
    if !matches!(*request.method(), Method::GET | Method::HEAD) {
        return next.run(request).await;
    }
    let local = Local::default();
    local.0.lock().unwrap().trace.push("policy-before");
    request.extensions_mut().insert(local.clone());
    let mut response = next.run(request).await;
    {
        let mut state = local.0.lock().unwrap();
        state.trace.push("policy-after");
        for (name, count) in [
            ("x-host-checks", state.host),
            ("x-resource-checks", state.resource),
            ("x-view-checks", state.gate),
            ("x-loads", state.loads),
            ("x-html-renders", state.html),
        ] {
            response
                .headers_mut()
                .insert(name, HeaderValue::from_str(&count.to_string()).unwrap());
        }
        response.headers_mut().insert(
            "x-trace",
            HeaderValue::from_str(&state.trace.join(",")).unwrap(),
        );
    }
    // Ordinary downstream response writers deliberately replace policy. Library runs outside them.
    response
        .headers_mut()
        .insert(header::VARY, HeaderValue::from_static("Origin, origin"));
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=999"),
    );
    response
        .headers_mut()
        .insert("cdn-cache-control", HeaderValue::from_static("public"));
    response.headers_mut().insert(
        "cloudflare-cdn-cache-control",
        HeaderValue::from_static("public"),
    );
    response.headers_mut().insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_static("example=1; HttpOnly"),
    );
    response.headers_mut().append(
        header::SET_COOKIE,
        HeaderValue::from_static("example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT"),
    );
    response
}
async fn authenticate(mut request: Request, next: Next) -> Response {
    if !matches!(*request.method(), Method::GET | Method::HEAD) {
        return next.run(request).await;
    }
    let local = request.extensions().get::<Local>().cloned().unwrap();
    {
        let mut state = local.0.lock().unwrap();
        state.host += 1;
        state.trace.push("host-before");
    }
    // Client-controlled demo identity ONLY: a real host must verify credentials independently.
    let identity = request
        .headers()
        .get("x-example-user")
        .and_then(|v| v.to_str().ok());
    let Some(user @ ("alice" | "bob")) = identity else {
        return denial(StatusCode::UNAUTHORIZED, "Host denied");
    };
    let grant = Grant(user.to_owned());
    request.extensions_mut().insert(grant);
    let response = next.run(request).await;
    local.0.lock().unwrap().trace.push("host-after");
    response
}
struct Page {
    title: String,
    query: String,
    local: Local,
}
// HTML output encoding is host-owned and separate from Markdown inline escaping.
fn html_text(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
async fn view(
    headers: HeaderMap,
    local: Local,
    title: String,
    query: HashMap<String, String>,
    available: bool,
    gated: bool,
) -> Response {
    local.0.lock().unwrap().trace.push("handler");
    let gate_local = local.clone();
    let load_local = local.clone();
    let extra = query.get("gate").cloned();
    let load_mode = query.get("load").cloned();
    let render_mode = query.contains_key("render-error");
    let query = query.get("q").cloned().unwrap_or_default();
    document(&headers,available,async move {
        if gated {
            { let mut state=gate_local.0.lock().unwrap(); state.gate+=1; state.trace.push("gate"); }
            if extra.as_deref()==Some("deny") { return Err(denial(StatusCode::FORBIDDEN,"Extra gate denied").into()); }
            if extra.as_deref()==Some("error") { return Err(Failure::Unexpected); }
        }
        Ok(())
    }, move |()| async move {
        { let mut state=load_local.0.lock().unwrap(); state.loads+=1; state.trace.push("load"); }
        tokio::time::sleep(Duration::from_millis(2)).await;
        match load_mode.as_deref() {
            Some("error") => return Err(Failure::Unexpected),
            Some("deny") => return Err(denial(StatusCode::FORBIDDEN,"Loader chosen denial").into()),
            _ => {}
        }
        if title=="missing" { return Err((StatusCode::NOT_FOUND,"Host missing").into_response().into()); }
        Ok(Page{title,query,local:load_local})
    },move |page| {
        { let mut state=page.local.0.lock().unwrap(); state.html+=1; state.trace.push("html"); }
        if render_mode { return Err(Failure::Unexpected); }
        Ok(([(header::CONTENT_TYPE,"text/html; charset=utf-8")],format!("<!doctype html><html><body><header>Existing host HTML</header><h1>{}</h1><p>{}</p></body></html>",html_text(&page.title),html_text(&page.query))).into_response())
    }, move |page| {
        page.local.0.lock().unwrap().trace.push("markdown");
        if render_mode { return Err(Failure::Unexpected); }
        Ok(format!("# {}\n\nQuery: {}",escape_markdown_text(&page.title),escape_markdown_text(&page.query)))
    }).await
}
async fn public(
    headers: HeaderMap,
    Extension(local): Extension<Local>,
    Query(query): Query<HashMap<String, String>>,
) -> Response {
    view(headers, local, "Axum example".into(), query, true, false).await
}
async fn dynamic(
    Path(slug): Path<String>,
    headers: HeaderMap,
    Extension(local): Extension<Local>,
    Query(query): Query<HashMap<String, String>>,
) -> Response {
    view(headers, local, slug, query, true, false).await
}
async fn account(
    Authorized(grant): Authorized,
    headers: HeaderMap,
    Extension(local): Extension<Local>,
    Query(query): Query<HashMap<String, String>>,
    uri: axum::http::Uri,
) -> Response {
    let gated = uri.path() == "/account";
    view(
        headers,
        local,
        format!("{} account", grant.0),
        query,
        true,
        gated,
    )
    .await
}
async fn html_only(
    headers: HeaderMap,
    Extension(local): Extension<Local>,
    Query(query): Query<HashMap<String, String>>,
) -> Response {
    view(headers, local, "HTML only".into(), query, false, false).await
}
async fn number(
    Path(_): Path<u32>,
    headers: HeaderMap,
    Extension(local): Extension<Local>,
) -> Response {
    view(headers, local, "Number".into(), HashMap::new(), true, false).await
}
async fn stream(uri: axum::http::Uri) -> Response {
    let failing = uri.path() == "/stream-error";
    let body = futures_util::stream::unfold(0, move |step| async move {
        match step {
            0 => Some((Ok::<_, std::io::Error>(Bytes::from_static(b"one")), 1)),
            1 => {
                tokio::time::sleep(Duration::from_millis(250)).await;
                Some((
                    if failing {
                        Err(std::io::Error::other("host producer failed"))
                    } else {
                        Ok(Bytes::from_static(b"two"))
                    },
                    2,
                ))
            }
            _ => None,
        }
    });
    (
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        Body::from_stream(body),
    )
        .into_response()
}
/// Explicit native router. Add outer response layer LAST; it runs outside auth/extractors.
pub fn app() -> Router {
    let policy = ResponsePolicy::new(&["Cookie", "X-Example"]).unwrap();
    let public_routes = Router::new()
        .route(
            "/",
            get(public).post(|| async { (StatusCode::ACCEPTED, "Host POST") }),
        )
        .route("/posts/{slug}", get(dynamic))
        .route("/html-only", get(html_only))
        .route("/numbers/{id}", get(number))
        .route("/stream", get(stream))
        .route("/stream-error", get(stream))
        .route(
            "/redirect",
            get(|| async {
                (
                    StatusCode::FOUND,
                    [(header::LOCATION, "/existing-login")],
                    "Host redirect",
                )
            }),
        )
        .route_layer(middleware::from_fn(counts))
        .route_layer(middleware::from_fn_with_state(
            policy.clone(),
            response_policy,
        ));
    let protected = Router::new()
        .route(
            "/account",
            get(account).post(|| async { (StatusCode::ACCEPTED, "Host POST") }),
        )
        .route("/host-account", get(account))
        .route("/owners/{owner}", get(account))
        .route_layer(middleware::from_fn(authenticate))
        .route_layer(middleware::from_fn(counts))
        .route_layer(middleware::from_fn_with_state(policy, response_policy));
    public_routes
        .merge(protected)
        .merge(
            Router::new()
                .route("/wildcard", get(public))
                .route_layer(middleware::from_fn(counts))
                .route_layer(middleware::from_fn_with_state(
                    ResponsePolicy::new(&["*"]).unwrap(),
                    response_policy,
                )),
        )
        .route("/api/health", get(|| async { "ok" }))
        .route(
            "/api/echo",
            get(|| async {
                (
                    [(header::CONTENT_TYPE, "application/json")],
                    "{\"host\":true}",
                )
            }),
        )
        .route("/robots.txt", get(|| async { "User-agent: *\n" }))
        .route("/unregistered", get(|| async { "Unregistered host" }))
}
