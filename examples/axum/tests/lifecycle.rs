use axum::{
    body::{Body, to_bytes},
    http::{Request, StatusCode},
};
use tower::ServiceExt;
#[tokio::test]
async fn native_layer_extractor_and_handler_order() {
    for accept in ["text/html", "text/markdown", "broken"] {
        for mode in ["anonymous", "resource", "allowed", "gate"] {
            let mut request = Request::builder()
                .uri(if mode == "gate" {
                    "/account?gate=deny"
                } else {
                    "/account"
                })
                .header("accept", accept);
            if mode != "anonymous" {
                request = request.header("x-example-user", "alice");
            }
            if mode == "resource" {
                request = request.header("x-example-resource", "deny");
            }
            let response = ddg_local_axum_example::app()
                .oneshot(request.body(Body::empty()).unwrap())
                .await
                .unwrap();
            let expected = match mode {
                "anonymous" => StatusCode::UNAUTHORIZED,
                "resource" | "gate" => StatusCode::FORBIDDEN,
                _ if accept == "broken" => StatusCode::BAD_REQUEST,
                _ => StatusCode::OK,
            };
            assert_eq!(response.status(), expected);
            assert_eq!(
                response.headers()["x-loads"],
                if mode == "allowed" && accept != "broken" {
                    "1"
                } else {
                    "0"
                }
            );
            let trace = response.headers()["x-trace"].to_str().unwrap();
            assert!(trace.starts_with("policy-before,host-before"));
            assert!(trace.ends_with("policy-after"));
            if mode == "allowed" && accept == "text/markdown" {
                assert_eq!(
                    trace,
                    "policy-before,host-before,extractor,handler,gate,load,markdown,host-after,policy-after"
                );
                assert_eq!(response.headers()["x-html-renders"], "0");
            }
            assert_eq!(response.headers()["cache-control"], "private, no-store");
        }
    }
}
#[tokio::test]
async fn methods_fallbacks_and_native_head_remain_native() {
    let post = ddg_local_axum_example::app()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/account")
                .header("accept", "broken")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(post.status(), StatusCode::ACCEPTED);
    assert!(!post.headers().contains_key("vary"));
    for path in ["/api/echo", "/robots.txt", "/unregistered", "/unknown"] {
        let r = ddg_local_axum_example::app()
            .oneshot(
                Request::builder()
                    .uri(path)
                    .header("accept", "broken")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert!(!r.headers().contains_key("vary"));
    }
    let response = ddg_local_axum_example::app()
        .oneshot(
            Request::builder()
                .method("HEAD")
                .uri("/")
                .header("accept", "text/markdown")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()["x-loads"], "1");
    assert!(
        to_bytes(response.into_body(), 1024)
            .await
            .unwrap()
            .is_empty()
    );
}
