use crate::negotiate::token;
use axum::{
    extract::Request,
    http::{HeaderMap, HeaderValue, Method, header},
    middleware::Next,
    response::Response,
};

/// Immutable trusted response dependencies, copied and validated before serving requests.
#[derive(Clone, Debug)]
pub struct ResponsePolicy {
    vary: Vec<String>,
}
impl ResponsePolicy {
    /// Reject invalid HTTP field names; `*` is an absorbing Vary declaration.
    pub fn new(vary: &[&str]) -> Result<Self, &'static str> {
        if vary.iter().any(|v| !token(v)) {
            return Err("Invalid Vary field name");
        }
        Ok(Self {
            vary: vary.iter().map(|v| (*v).to_owned()).collect(),
        })
    }
    /// Merge final native fields with trusted earlier response fields; never pass request Vary.
    /// Mutates headers only: native body, status, extensions, framing and cookies stay unchanged.
    pub fn finalize(&self, response: &mut Response, early: &HeaderMap) {
        let mut fields: Vec<Vec<u8>> = Vec::new();
        for value in response
            .headers()
            .get_all(header::VARY)
            .iter()
            .chain(early.get_all(header::VARY).iter())
        {
            for field in value.as_bytes().split(|b| *b == b',') {
                let start = field
                    .iter()
                    .position(|b| !matches!(b, b' ' | b'\t'))
                    .unwrap_or(field.len());
                let field = &field[start..];
                let end = field
                    .iter()
                    .rposition(|b| !matches!(b, b' ' | b'\t'))
                    .map_or(0, |i| i + 1);
                let field = &field[..end];
                if !field.is_empty() && !fields.iter().any(|v| v.eq_ignore_ascii_case(field)) {
                    fields.push(field.to_vec());
                }
            }
        }
        for field in std::iter::once("Accept").chain(self.vary.iter().map(String::as_str)) {
            if !fields
                .iter()
                .any(|v| v.eq_ignore_ascii_case(field.as_bytes()))
            {
                fields.push(field.as_bytes().to_vec());
            }
        }
        let value = if fields.iter().any(|v| v == b"*") {
            b"*".to_vec()
        } else {
            fields.join(b", ".as_slice())
        };
        response.headers_mut().insert(
            header::VARY,
            HeaderValue::from_bytes(&value)
                .expect("Original HeaderValue bytes and trusted tokens remain valid"),
        );
        for (name, value) in [
            ("cache-control", "private, no-store"),
            ("cdn-cache-control", "no-store"),
            ("cloudflare-cdn-cache-control", "no-store"),
        ] {
            response
                .headers_mut()
                .insert(name, HeaderValue::from_static(value));
        }
    }
}
/// Official Axum `from_fn_with_state` adapter. Add LAST with `route_layer`, OUTSIDE host auth.
/// Only GET/HEAD are finalized. Unregistered paths/method fallbacks belong outside the route layer.
pub async fn response_policy(
    axum::extract::State(policy): axum::extract::State<ResponsePolicy>,
    request: Request,
    next: Next,
) -> Response {
    let read = request.method() == Method::GET || request.method() == Method::HEAD;
    let mut response = next.run(request).await;
    if read {
        policy.finalize(&mut response, &HeaderMap::new());
    }
    response
}
