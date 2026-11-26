package com.dotdotgod.markdownrender;

import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.*;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class NegotiationTest {
    @TestFactory List<DynamicTest> commonFixtures() throws Exception {
        var fixtures = JsonMapper.builder().build().readTree(Files.readString(Path.of("../../tests/fixtures/http/accept.json")));
        var tests = new ArrayList<DynamicTest>();
        fixtures.forEach(f -> tests.add(DynamicTest.dynamicTest(f.get("name").asText(), () -> {
            var expected = switch (f.get("expected").asText()) { case "html" -> Negotiation.Selection.HTML; case "markdown" -> Negotiation.Selection.MARKDOWN; case "400" -> Negotiation.Selection.BAD_REQUEST; case "406" -> Negotiation.Selection.NOT_ACCEPTABLE; default -> throw new AssertionError(); };
            assertEquals(expected, Negotiation.negotiate(f.get("accept").isNull() ? null : f.get("accept").asText(), f.get("hasMarkdown").asBoolean()));
        }))); return tests;
    }
    @Test void asciiBoundaryAndEscape() {
        for (var raw : List.of("\n", "\r\n", " \t\n", "\u00a0", "text/markdown\n", "text/markdown;q=1\n", "text/markdown;x=abc\r", "\u00a0text/markdown", "text/maKdown", "text/markdown;q=١")) assertEquals(Negotiation.Selection.BAD_REQUEST, Negotiation.negotiate(raw,true),raw);
        assertEquals("\\[x\\]\\<\\& \\# 한글",Negotiation.escapeMarkdownText("[x]<&\r\n# 한글"));
        assertEquals(Negotiation.Selection.MARKDOWN,Negotiation.negotiate("text/html;q=0.5,text/markdown",true));
    }
    @Test void configurationSnapshot() throws Exception {
        var vary = new ArrayList<>(List.of("Cookie")); var document = new DocumentRegistration(req -> true,true,vary); vary.add("Later");
        assertEquals(List.of("Cookie"),document.vary);
        for(var field : List.of("","bad name","Origin, Accept","X-Test\n","X-Key")) assertThrows(IllegalArgumentException.class,() -> new DocumentRegistration(req -> true,true,List.of(field)));
    }
    @Test void nativeWrapperAndUnregistered() throws Exception {
        var filter = new DocumentFilter(List.of(new DocumentRegistration(req -> req.getRequestURI().equals("/doc"),true,List.of("Cookie"))));
        for(var path : List.of("/doc","/api")) {
            var req = new MockHttpServletRequest("GET",path); var res = new MockHttpServletResponse();
            filter.doFilter(req,res,(request,response) -> { var output=(jakarta.servlet.http.HttpServletResponse)response; output.setHeader("Vary","Origin, origin"); output.getWriter().write("body"); output.flushBuffer(); });
            assertEquals("body",res.getContentAsString()); assertEquals(path.equals("/doc") ? "Origin, Accept, Cookie" : "Origin, origin",res.getHeader("Vary"));
        }
    }
    @Test void optionalGatePrecedesNegotiationAndLoad() throws Exception {
        var req = new MockHttpServletRequest("GET","/doc"); req.addHeader("Accept","broken"); var res = new MockHttpServletResponse();
        var filter = new DocumentFilter(List.of(new DocumentRegistration(r -> true,true,List.of())));
        filter.doFilter(req,res,(request,response) -> {
            try { new MarkdownView<String>(r -> {fail("protected load");return "";},(model,r,s) -> fail("HTML"),data -> data,r -> (model,a,b) -> { b.setStatus(403); b.getWriter().write("Host denial"); },"document").render(Map.of(),req,(jakarta.servlet.http.HttpServletResponse)response); }
            catch(Exception e) {throw new jakarta.servlet.ServletException(e);}
        }); assertEquals(403,res.getStatus()); assertEquals("Host denial",res.getContentAsString());
    }
    @Test void interruptionStopsLoading() throws Exception {
        var req=new MockHttpServletRequest("GET","/doc");var res=new MockHttpServletResponse();
        new DocumentFilter(List.of(new DocumentRegistration(r->true,true,List.of()))).doFilter(req,res,(request,response)->{
            Thread.currentThread().interrupt();
            try { assertThrows(InterruptedException.class,()->new MarkdownView<String>(r->{fail("load");return "";},(m,r,s)->{},data->data,null,"document").render(Map.of(),req,(jakarta.servlet.http.HttpServletResponse)response)); }
            finally { Thread.interrupted(); }
        });
    }
}
