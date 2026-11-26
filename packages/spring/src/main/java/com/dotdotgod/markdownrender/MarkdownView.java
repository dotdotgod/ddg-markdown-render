package com.dotdotgod.markdownrender;

import java.nio.charset.StandardCharsets;
import java.util.*;
import jakarta.servlet.http.*;
import org.springframework.web.servlet.View;

/**
 * Deferred native MVC View: host controller/method/postHandle policy runs before selection and loading.
 * @param <T> authorized shared data type
 */
public final class MarkdownView<T> implements View {
    /**
     * Checked loader; call the host's injected authorization-proxied service, not self-invocation.
     * @param <T> shared data type
     */
    @FunctionalInterface public interface Loader<T> {
        /**
         * Load authorized shared data.
         * @param request verified host request
         * @return output-safe shared data
         * @throws Exception host-owned failure
         */
        T load(HttpServletRequest request) throws Exception;
    }
    /**
     * Explicit Markdown renderer, never an HTML converter.
     * @param <T> shared data type
     */
    @FunctionalInterface public interface Renderer<T> {
        /**
         * Render explicit Markdown.
         * @param data authorized shared data
         * @return explicit Markdown
         * @throws Exception host-owned failure
         */
        String render(T data) throws Exception;
    }
    /** Optional restrictive gate on BOTH views. */
    @FunctionalInterface public interface Authorize {
        /**
         * Apply an additional restriction.
         * @param request host request
         * @return native denial View, or null to permit
         * @throws Exception host-owned failure
         */
        View authorize(HttpServletRequest request) throws Exception;
    }
    private final Loader<T> load;
    private final View html;
    private final Renderer<T> markdown;
    private final Authorize authorize;
    private final String modelKey;
    /**
     * Construct a deferred view. Return it in a ModelAndView without loading in the controller.
     * @param load shared authorized loader
     * @param html ordinary existing host View
     * @param markdown explicit renderer, or null for HTML-only
     * @param authorize additional gate, or null
     * @param modelKey model attribute supplied to the existing HTML View
     */
    public MarkdownView(Loader<T> load, View html, Renderer<T> markdown, Authorize authorize, String modelKey) {
        this.load = Objects.requireNonNull(load); this.html = Objects.requireNonNull(html);
        this.markdown = markdown; this.authorize = authorize; this.modelKey = Objects.requireNonNull(modelKey);
    }
    @Override public String getContentType() { return null; }
    @Override public void render(Map<String, ?> model, HttpServletRequest request, HttpServletResponse response) throws Exception {
        if (response.isCommitted()) return;
        var policy = (DocumentFilter.Policy) request.getAttribute(DocumentFilter.POLICY);
        if (policy == null) throw new IllegalStateException("Register DocumentFilter around the host pipeline");
        if (policy.registration().hasMarkdown != (markdown != null)) throw new IllegalStateException("Registration/view availability mismatch");
        if (authorize != null) {
            var denial = authorize.authorize(request);
            if (response.isCommitted()) return;
            if (denial != null) { denial.render(model, request, response); return; }
        }
        var fields = Collections.list(request.getHeaders("Accept"));
        var selection = Negotiation.negotiate(fields.isEmpty() ? null : String.join(",", fields), markdown != null);
        if (selection == Negotiation.Selection.BAD_REQUEST || selection == Negotiation.Selection.NOT_ACCEPTABLE) {
            int status = selection == Negotiation.Selection.BAD_REQUEST ? 400 : 406;
            text(request, response, status, "text/plain; charset=utf-8", status == 400 ? "Bad Request" : "Not Acceptable"); return;
        }
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException("Request worker interrupted");
        var data = load.load(request);
        if (response.isCommitted()) return;
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException("Request worker interrupted");
        if (selection == Negotiation.Selection.MARKDOWN) {
            var body = markdown.render(data);
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException("Request worker interrupted");
            text(request, response, 200, "text/markdown; charset=utf-8", body);
        } else { var output = new LinkedHashMap<String, Object>(model); output.put(modelKey, data); html.render(output, request, response); }
    }
    private static void text(HttpServletRequest request, HttpServletResponse response, int status, String type, String body) throws Exception {
        if (response.isCommitted()) return;
        for (var field : List.of("Content-Length", "Content-Encoding", "Transfer-Encoding", "ETag", "Last-Modified", "Content-Range", "Accept-Ranges", "Content-MD5", "Digest")) response.setHeader(field, null);
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        response.setStatus(status); response.setContentType(type); response.setContentLength(bytes.length);
        if (!request.getMethod().equals("HEAD")) response.getOutputStream().write(bytes);
    }
}
