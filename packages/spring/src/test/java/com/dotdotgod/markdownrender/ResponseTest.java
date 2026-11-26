package com.dotdotgod.markdownrender;

import java.io.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import static org.junit.jupiter.api.Assertions.*;

class ResponseTest {
    private DocumentFilter.PolicyResponse wrapped(MockHttpServletResponse response) {
        return new DocumentFilter.PolicyResponse(response,new DocumentFilter.Policy(new DocumentRegistration(r -> true,true,List.of("Cookie")),"Origin"));
    }
    @Test void allServletRedirectOverloadsFinalizeBeforeNativeCommit() throws Exception {
        for(int overload=0;overload<4;overload++) {
            final int selected=overload;
            var nativeResponse=new MockHttpServletResponse() {
                @Override public void sendRedirect(String location) throws IOException { check(location,302,true); }
                @Override public void sendRedirect(String location,boolean clear) throws IOException { check(location,302,clear); }
                @Override public void sendRedirect(String location,int status) throws IOException { check(location,status,true); }
                @Override public void sendRedirect(String location,int status,boolean clear) throws IOException { check(location,status,clear); }
                void check(String location,int status,boolean clear) {
                    assertEquals("Origin, Accept, Cookie",getHeader("Vary")); assertEquals("private, no-store",getHeader("Cache-Control"));
                    assertEquals(selected==2 || selected==3 ? 307 : 302,status); assertEquals(selected!=1 && selected!=3,clear);
                    setStatus(status);setHeader("Location",location);setCommitted(true);
                }
            };
            var output=wrapped(nativeResponse);
            switch(overload) {case 0 -> output.sendRedirect("/host");case 1 -> output.sendRedirect("/host",false);case 2 -> output.sendRedirect("/host",307);case 3 -> output.sendRedirect("/host",307,false);default -> throw new AssertionError();}
            assertTrue(output.isCommitted());assertEquals("/host",output.getHeader("Location"));
        }
    }
    @Test void nativePrintWriterErrorsIdentityAndCloseArePreserved() throws Exception {
        boolean[] closed={false};
        var nativeWriter=new PrintWriter(new Writer() {
            @Override public void write(char[] b,int o,int n) throws IOException {throw new IOException("native write");}
            @Override public void flush() throws IOException {throw new IOException("native flush");}
            @Override public void close() {closed[0]=true;}
        });
        var output=wrapped(new MockHttpServletResponse() {@Override public PrintWriter getWriter() {return nativeWriter;}});
        var writer=output.getWriter();assertSame(writer,output.getWriter());writer.write("value");assertTrue(writer.checkError());writer.close();assertTrue(closed[0]);
    }
    @Test void rendererInterruptionPreventsOutput() throws Exception {
        var req=new MockHttpServletRequest("GET","/doc");req.addHeader("Accept","text/markdown");var res=new MockHttpServletResponse();
        new DocumentFilter(List.of(new DocumentRegistration(r -> true,true,List.of()))).doFilter(req,res,(request,response)->{
            try { assertThrows(InterruptedException.class,()->new MarkdownView<String>(r->"safe",(m,r,s)->fail("HTML"),data->{Thread.currentThread().interrupt();return data;},null,"document").render(Map.of(),req,(jakarta.servlet.http.HttpServletResponse)response));assertEquals(0,res.getContentAsByteArray().length); }
            finally {Thread.interrupted();}
        });
    }
    @Test void quotedControlsRejectBeforeAndAfterQ() {
        for(char c : new char[]{0,1,8,10,13,31,127,256}) for(var prefix:List.of("text/markdown;x=", "text/markdown;q=1;x=")) for(var escape:List.of("","\\"))
            assertEquals(Negotiation.Selection.BAD_REQUEST,Negotiation.negotiate(prefix+'"'+escape+c+'"',true));
        for(var value:List.of("space here","tab\there","escaped\\\"quote","\\\t","é")) assertEquals(Negotiation.Selection.MARKDOWN,Negotiation.negotiate("text/markdown;q=1;x=\""+value+"\"",true));
    }
}
