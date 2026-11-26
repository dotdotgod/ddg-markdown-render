package local.example;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import com.dotdotgod.markdownrender.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.*;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.context.annotation.*;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.security.access.prepost.*;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.stereotype.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.*;
import org.springframework.web.servlet.config.annotation.*;
import org.springframework.web.util.HtmlUtils;

@SpringBootApplication
@EnableMethodSecurity
public class App {
    static final String STATE = App.class.getName() + ".state";
    static final Set<String> FIXED = Set.of("/", "/account", "/host-account", "/html-only", "/wildcard", "/error-doc", "/missing", "/post-deny", "/interceptor-deny", "/send-error", "/host-throw", "/redirect-doc", "/forward-doc", "/reset-doc", "/reset-buffer-doc", "/flush-doc", "/stream-doc", "/committed-error");
    public static void main(String[] args) { SpringApplication.run(App.class, args); }
    @EventListener(ApplicationReadyEvent.class) void ready(ApplicationReadyEvent event) { System.out.println("LISTEN http://127.0.0.1:" + event.getApplicationContext().getEnvironment().getProperty("local.server.port")); }
    static final class State { int loads, html, layouts, gates, controllers; }
    static State state(HttpServletRequest request) { return (State) request.getAttribute(STATE); }
    @Bean FilterRegistrationBean<Filter> hostEarlyFields() {
        var registration = new FilterRegistrationBean<Filter>(); registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 5);
        registration.setDispatcherTypes(DispatcherType.REQUEST, DispatcherType.ERROR, DispatcherType.FORWARD);
        registration.setFilter((request, response, chain) -> {
            var req = (HttpServletRequest) request; var res = (HttpServletResponse) response;
            if (req.getDispatcherType() == DispatcherType.REQUEST) res.setHeader("Vary", req.getRequestURI().equals("/wildcard") ? "*" : "Cookie");
            if (state(req) == null) req.setAttribute(STATE, new State());
            // Example counters only: finalize immediately before each header/body commit, using normal wrapper delegation.
            var wrapped = new HttpServletResponseWrapper(res) {
                PrintWriter writer;
                void counters() { var s = state(req); setHeader("X-Loads", ""+s.loads); setHeader("X-HTML-Renders", ""+s.html); setHeader("X-Layout-Renders", ""+s.layouts); setHeader("X-View-Checks", ""+s.gates); setHeader("X-Controllers", ""+s.controllers); }
                @Override public ServletOutputStream getOutputStream() throws IOException { var out = super.getOutputStream(); return new ServletOutputStream() {
                    @Override public boolean isReady() { return out.isReady(); } @Override public void setWriteListener(WriteListener listener) { out.setWriteListener(listener); }
                    @Override public void write(int b) throws IOException { counters(); out.write(b); }
                    @Override public void write(byte[] b, int o, int n) throws IOException { counters(); out.write(b,o,n); }
                    @Override public void flush() throws IOException { counters(); out.flush(); }
                    @Override public void close() throws IOException { counters(); out.close(); }
                }; }
                @Override public PrintWriter getWriter() throws IOException {
                    if (writer == null) { var nativeWriter = super.getWriter(); writer = new PrintWriter(new Writer() {
                        @Override public void write(char[] b,int o,int n) { counters(); nativeWriter.write(b,o,n); } @Override public void flush() { counters(); nativeWriter.flush(); } @Override public void close() { counters(); nativeWriter.close(); }
                    }) { @Override public boolean checkError() { return super.checkError() || nativeWriter.checkError(); } }; }
                    return writer;
                }
                @Override public void reset() { super.reset(); writer = null; }
                @Override public void flushBuffer() throws IOException { counters(); super.flushBuffer(); }
            };
            try { chain.doFilter(req, wrapped); } finally { if (!wrapped.isCommitted()) wrapped.counters(); }
        }); return registration;
    }
    @Bean FilterRegistrationBean<DocumentFilter> documentPolicy() {
        var documents = List.of(new DocumentRegistration(req -> req.getRequestURI().equals("/html-only"), false, List.of("X-Example")),
            new DocumentRegistration(req -> FIXED.contains(req.getRequestURI()) || req.getRequestURI().matches("/posts/[^/]+"), true, List.of("X-Example")));
        var registration = new FilterRegistrationBean<>(new DocumentFilter(documents)); registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
        registration.setDispatcherTypes(DispatcherType.REQUEST, DispatcherType.ERROR, DispatcherType.FORWARD); return registration;
    }
    @Bean UserDetailsService users() { return new InMemoryUserDetailsManager(User.withUsername("alice").password("{noop}demo-only").roles("READER").build(), User.withUsername("bob").password("{noop}demo-only").roles("OTHER").build()); }
    @Bean SecurityFilterChain security(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth.dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.FORWARD).permitAll()
            .requestMatchers("/account", "/host-account", "/post-deny", "/interceptor-deny").authenticated().anyRequest().permitAll());
        // This demo deliberately uses stateless Basic. The library NEVER changes host session/request-cache/CSRF policy.
        http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)); http.requestCache(cache -> cache.disable());
        http.httpBasic(basic -> basic.authenticationEntryPoint((req,res,error) -> denial(req,res,401,"Host authentication denied")));
        http.exceptionHandling(errors -> errors.authenticationEntryPoint((req,res,error) -> denial(req,res,401,"Host authentication denied")).accessDeniedHandler((req,res,error) -> denial(req,res,403,"Host authorization denied")));
        return http.build();
    }
    static void denial(HttpServletRequest req,HttpServletResponse res,int status,String body) throws IOException {
        res.setHeader("Vary","Origin"); if(status==401) res.setHeader("WWW-Authenticate","Basic realm=\"local-demo\"");
        res.addHeader("Set-Cookie","denied=1; HttpOnly"); res.addHeader("Set-Cookie","challenge=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT"); send(req,res,status,"text/plain; charset=utf-8",body);
    }
    static void send(HttpServletRequest req,HttpServletResponse res,int status,String type,String body) throws IOException {
        byte[] bytes=body.getBytes(StandardCharsets.UTF_8); res.setStatus(status); res.setContentType(type); res.setContentLength(bytes.length);
        if(!req.getMethod().equals("HEAD")) res.getOutputStream().write(bytes); else res.flushBuffer();
    }
    @Bean WebMvcConfigurer hostMvc() { return new WebMvcConfigurer() {
        @Override public void addInterceptors(InterceptorRegistry registry) { registry.addInterceptor(new HandlerInterceptor() {
            @Override public void postHandle(HttpServletRequest req,HttpServletResponse res,Object handler,ModelAndView result) {
                if(result==null) return;
                res.setHeader("Vary","Origin, origin"); res.setHeader("Cache-Control","public, max-age=999"); res.setHeader("CDN-Cache-Control","public, max-age=999");
                res.addHeader("Set-Cookie","example=1; HttpOnly"); res.addHeader("Set-Cookie","example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT");
                if(req.getRequestURI().equals("/interceptor-deny")) result.setView((model,request,response) -> send(request,response,403,"text/plain; charset=utf-8","Host postHandle denied"));
            }
        }); }
    }; }
    public record Data(String title,String query) { }
    @Service public static class SharedLoader {
        Data publicLoad(HttpServletRequest request) { state(request).loads++; if(request.getRequestURI().equals("/error-doc")) throw new IllegalStateException("SECRET loader"); return new Data(Optional.ofNullable((String)request.getAttribute("slug")).orElse("Spring MVC example"), Optional.ofNullable(request.getParameter("q")).orElse("")); }
        @PreAuthorize("hasRole('READER')") public Data account(HttpServletRequest request) { state(request).loads++; return new Data(request.getUserPrincipal().getName()+" account",""); }
    }
    @Component public static class ExistingHtml implements View {
        @Override public String getContentType() { return "text/html; charset=utf-8"; }
        @Override public void render(Map<String,?> model,HttpServletRequest req,HttpServletResponse res) throws Exception {
            state(req).html++; state(req).layouts++; var data=(Data)model.get("document");
            if(req.getParameter("render-throw")!=null) throw new IllegalStateException("SECRET HTML renderer");
            res.setHeader("Vary","Origin"); res.setHeader("Cache-Control","public, max-age=999"); res.setHeader("Cloudflare-CDN-Cache-Control","public");
            send(req,res,200,getContentType(),"<!doctype html><html><body><header>Existing host layout</header><h1>"+HtmlUtils.htmlEscape(data.title(),"UTF-8")+"</h1><p>"+HtmlUtils.htmlEscape(data.query(),"UTF-8")+"</p></body></html>");
        }
    }
    @Controller public static class Documents {
        final SharedLoader loader; final ExistingHtml html;
        public Documents(SharedLoader loader,ExistingHtml html) { this.loader=loader; this.html=html; }
        ModelAndView document(HttpServletRequest req,boolean account,boolean extra,boolean htmlOnly) {
            state(req).controllers++;
            return new ModelAndView(new MarkdownView<Data>(account ? loader::account : loader::publicLoad, html,
                htmlOnly ? null : data -> { if(req.getParameter("render-throw")!=null) throw new IllegalStateException("SECRET Markdown renderer"); return "# "+Negotiation.escapeMarkdownText(data.title())+"\nQuery: "+Negotiation.escapeMarkdownText(data.query()); },
                extra ? request -> { state(request).gates++; if(request.getParameter("gate-throw")!=null) throw new IllegalStateException("SECRET gate"); return request.getParameter("gate-deny")==null ? null : (model,r,s) -> send(r,s,403,"text/plain; charset=utf-8","Extra gate denied"); } : null,"document"));
        }
        @GetMapping({"/","/error-doc","/html-only","/wildcard","/missing"}) public ModelAndView publicDoc(HttpServletRequest req) { if(req.getRequestURI().equals("/missing")) throw new Missing(); return document(req,false,false,req.getRequestURI().equals("/html-only")); }
        @GetMapping("/posts/{slug}") public ModelAndView post(@PathVariable String slug,HttpServletRequest req) { if(slug.equals("missing")) throw new Missing(); req.setAttribute("slug",slug); return document(req,false,false,false); }
        @GetMapping({"/account","/host-account","/interceptor-deny"}) @PreAuthorize("hasRole('READER')") public ModelAndView account(HttpServletRequest req) { return document(req,true,req.getRequestURI().equals("/account"),false); }
        @GetMapping("/post-deny") @PreAuthorize("hasRole('READER')") @PostAuthorize("denyAll()") public ModelAndView postDeny(HttpServletRequest req) { return document(req,true,false,false); }
        @GetMapping("/forward-doc") public void forward(HttpServletRequest req,HttpServletResponse res) throws Exception { req.getRequestDispatcher("/").forward(req,res); }
        @GetMapping("/send-error") public void missing(HttpServletResponse res) throws IOException { res.sendError(404,"Host missing"); }
        @GetMapping("/host-throw") public void chosen() { throw new Chosen(); }
        @GetMapping("/redirect-doc") public void redirect(HttpServletResponse res) throws IOException { res.setContentLength(0); res.sendRedirect("/existing-login"); }
        @GetMapping("/reset-doc") public ModelAndView reset(HttpServletRequest req,HttpServletResponse res) throws IOException { res.setHeader("Content-Length","999"); res.getWriter().write("OLD"); res.reset(); return document(req,false,false,false); }
        @GetMapping("/reset-buffer-doc") public void resetBuffer(HttpServletRequest req,HttpServletResponse res) throws IOException { res.setContentType("text/html; charset=utf-8"); res.getWriter().write("OLD"); res.resetBuffer(); res.getWriter().write("New host body"); res.flushBuffer(); }
        @GetMapping("/flush-doc") public void flush(HttpServletResponse res) throws IOException { res.setContentType("text/plain; charset=utf-8"); res.setContentLength(0); res.flushBuffer(); }
        @GetMapping("/stream-doc") public void stream(HttpServletRequest req,HttpServletResponse res) throws Exception { res.setContentType("text/html; charset=utf-8"); if(req.getMethod().equals("HEAD")) return; var out=res.getOutputStream(); out.write("one".getBytes(StandardCharsets.UTF_8)); out.flush(); Thread.sleep(300); out.write("two".getBytes(StandardCharsets.UTF_8)); }
        @GetMapping("/committed-error") public void broken(HttpServletRequest req,HttpServletResponse res) throws IOException { res.setContentType("text/plain; charset=utf-8"); res.getOutputStream().write("Partial stream".getBytes(StandardCharsets.UTF_8)); res.flushBuffer(); throw new IllegalStateException("SECRET committed"); }
        @GetMapping("/api/health") @ResponseBody public String health() { return "ok"; }
        @RequestMapping("/api/echo") @ResponseBody public Map<String,Boolean> api() { return Map.of("host",true); }
        @GetMapping("/unregistered") @ResponseBody public String plain() { return "Unregistered host"; }
    }
    static class Missing extends RuntimeException { private static final long serialVersionUID=1; }
    static class Chosen extends RuntimeException { private static final long serialVersionUID=1; }
    @Controller public static class HostErrors implements ErrorController {
        @RequestMapping("/error") public void error(HttpServletRequest req,HttpServletResponse res) throws IOException {
            if(res.isCommitted()) return; Throwable error=(Throwable)req.getAttribute(RequestDispatcher.ERROR_EXCEPTION); int status=Objects.requireNonNullElse((Integer)req.getAttribute(RequestDispatcher.ERROR_STATUS_CODE),500);
            for(Throwable current=error;current!=null;current=current.getCause()) { if(current instanceof Missing) status=404; if(current instanceof Chosen) status=418; }
            res.reset(); res.setHeader("Vary","Origin"); res.addHeader("Set-Cookie","error=1; HttpOnly"); res.addHeader("Set-Cookie","error-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT");
            send(req,res,status,"text/plain; charset=utf-8",status==418 ? "Host chosen exception" : status==404 ? "Host missing" : "Internal Server Error");
        }
    }
}
