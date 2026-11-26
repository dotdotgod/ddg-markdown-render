package com.dotdotgod.markdownrender;

import java.io.*;
import java.util.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;

/** Outer registered-document policy. Register before host security for REQUEST, ERROR and FORWARD. */
public final class DocumentFilter implements Filter {
    static final String POLICY = DocumentFilter.class.getName() + ".policy";
    record Policy(DocumentRegistration registration, String earlyVary) { }
    private final List<DocumentRegistration> documents;
    /**
     * Snapshot explicit document registrations. The first matching registration wins.
     * @param documents pure registrations
     */
    public DocumentFilter(List<DocumentRegistration> documents) { this.documents = List.copyOf(documents); }
    @Override public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain) throws IOException, ServletException {
        var req = (HttpServletRequest) request; var res = (HttpServletResponse) response;
        var policy = (Policy) req.getAttribute(POLICY);
        if (policy == null && (req.getMethod().equals("GET") || req.getMethod().equals("HEAD"))) {
            for (var document : documents) if (document.matches.test(req)) {
                policy = new Policy(document, String.join(",", res.getHeaders("Vary")));
                req.setAttribute(POLICY, policy); break;
            }
        }
        if (policy == null) { chain.doFilter(request, response); return; }
        var wrapped = new PolicyResponse(res, policy);
        try { chain.doFilter(request, wrapped); }
        finally { if (!wrapped.isCommitted()) wrapped.finalizeHeaders(); }
    }
    static final class PolicyResponse extends HttpServletResponseWrapper {
        private final Policy policy;
        private ServletOutputStream output;
        private PrintWriter writer;
        PolicyResponse(HttpServletResponse response, Policy policy) { super(response); this.policy = policy; }
        void finalizeHeaders() {
            if (isCommitted()) return;
            var fields = new LinkedHashMap<String, String>();
            var lines = new ArrayList<>(getHeaders("Vary")); lines.add(policy.earlyVary); lines.add("Accept"); lines.addAll(policy.registration.vary);
            for (var line : lines) for (var field : line.split(",")) {
                field = field.trim(); if (!field.isEmpty()) fields.putIfAbsent(field.toLowerCase(Locale.ROOT), field);
            }
            setHeader("Vary", fields.containsKey("*") ? "*" : String.join(", ", fields.values()));
            setHeader("Cache-Control", "private, no-store"); setHeader("CDN-Cache-Control", "no-store"); setHeader("Cloudflare-CDN-Cache-Control", "no-store");
        }
        @Override public ServletOutputStream getOutputStream() throws IOException {
            if (writer != null) throw new IllegalStateException("Writer already selected");
            if (output == null) {
                var delegate = super.getOutputStream();
                output = new ServletOutputStream() {
                    @Override public boolean isReady() { return delegate.isReady(); }
                    @Override public void setWriteListener(WriteListener listener) { delegate.setWriteListener(listener); }
                    @Override public void write(int value) throws IOException { finalizeHeaders(); delegate.write(value); }
                    @Override public void write(byte[] bytes, int offset, int length) throws IOException { finalizeHeaders(); delegate.write(bytes, offset, length); }
                    @Override public void flush() throws IOException { finalizeHeaders(); delegate.flush(); }
                    @Override public void close() throws IOException { finalizeHeaders(); delegate.close(); }
                };
            }
            return output;
        }
        @Override public PrintWriter getWriter() throws IOException {
            if (output != null) throw new IllegalStateException("Output stream already selected");
            if (writer == null) {
                var delegate = super.getWriter();
                writer = new PrintWriter(new Writer() {
                    @Override public void write(char[] chars, int offset, int length) { finalizeHeaders(); delegate.write(chars, offset, length); }
                    @Override public void flush() { finalizeHeaders(); delegate.flush(); }
                    @Override public void close() { finalizeHeaders(); delegate.close(); }
                }) {
                    @Override public boolean checkError() { return super.checkError() || delegate.checkError(); }
                };
            }
            return writer;
        }
        @Override public void flushBuffer() throws IOException { finalizeHeaders(); super.flushBuffer(); }
        @Override public void sendError(int status) throws IOException { finalizeHeaders(); super.sendError(status); }
        @Override public void sendError(int status, String message) throws IOException { finalizeHeaders(); super.sendError(status, message); }
        @Override public void sendRedirect(String location) throws IOException { finalizeHeaders(); super.sendRedirect(location); }
        @Override public void sendRedirect(String location, boolean clearBuffer) throws IOException { finalizeHeaders(); super.sendRedirect(location, clearBuffer); }
        @Override public void sendRedirect(String location, int status) throws IOException { finalizeHeaders(); super.sendRedirect(location, status); }
        @Override public void sendRedirect(String location, int status, boolean clearBuffer) throws IOException { finalizeHeaders(); super.sendRedirect(location, status, clearBuffer); }
        @Override public void reset() { super.reset(); output = null; writer = null; }
        @Override public void resetBuffer() { super.resetBuffer(); }
    }
}
