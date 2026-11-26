//! Explicit same-URL views. Host credential/resource extractors must run before `document`.
//! No tasks are spawned and response bodies are never collected by this crate.
mod negotiate;
mod response;
use axum::{
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
pub use negotiate::{Selection, escape_markdown_text, negotiate, select};
pub use response::{ResponsePolicy, response_policy};
use std::future::Future;

/// Deliberate native host response or an unexpected error whose details must not be serialized.
pub enum Failure {
    /// The host chooses status/body/challenge/cookies. Box keeps ordinary Result futures small.
    Response(Box<Response>),
    /// Unexpected loader/gate/renderer error; produces a fresh, secret-free 500.
    Unexpected,
}
impl From<Response> for Failure {
    fn from(response: Response) -> Self {
        Self::Response(Box::new(response))
    }
}
impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        match self {
            Self::Response(response) => *response,
            Self::Unexpected => {
                (StatusCode::INTERNAL_SERVER_ERROR, "Internal Server Error").into_response()
            }
        }
    }
}
/// Await additional restrictive policy on both views, select, then create/await exactly one load.
/// Call only AFTER native host authentication/resource authorization/extractors. `Ok(())` permits;
/// an Err(Response.into()) is final. A native HTML response is never buffered or converted.
/// Dropping this future drops active callback work; detached host tasks are not managed here.
pub async fn document<T, A, G, L, LF, H, M>(
    headers: &HeaderMap,
    has_markdown: bool,
    authorize: G,
    load: L,
    html: H,
    markdown: M,
) -> Response
where
    G: Future<Output = Result<A, Failure>>,
    L: FnOnce(A) -> LF,
    LF: Future<Output = Result<T, Failure>>,
    H: FnOnce(T) -> Result<Response, Failure>,
    M: FnOnce(T) -> Result<String, Failure>,
{
    let access = match authorize.await {
        Ok(access) => access,
        Err(error) => return error.into_response(),
    };
    let selection = match select(headers, has_markdown) {
        Ok(selection) => selection,
        Err(status) => {
            return (status, status.canonical_reason().unwrap_or("Error")).into_response();
        }
    };
    let data = match load(access).await {
        Ok(data) => data,
        Err(error) => return error.into_response(),
    };
    match selection {
        Selection::Html => html(data).unwrap_or_else(IntoResponse::into_response),
        Selection::Markdown => match markdown(data) {
            Ok(body) => (
                [(header::CONTENT_TYPE, "text/markdown; charset=utf-8")],
                body,
            )
                .into_response(),
            Err(error) => error.into_response(),
        },
    }
}
