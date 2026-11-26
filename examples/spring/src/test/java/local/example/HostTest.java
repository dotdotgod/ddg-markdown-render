package local.example;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class HostTest {
    @Autowired MockMvc mvc;
    @Test void realContextSecurityAndDeferredData() throws Exception {
        mvc.perform(get("/account").header("Accept","broken")).andExpect(status().isUnauthorized()).andExpect(header().string("X-Loads","0"));
        mvc.perform(get("/account").with(httpBasic("bob","demo-only")).header("Accept","broken")).andExpect(status().isForbidden()).andExpect(header().string("X-Loads","0"));
        mvc.perform(get("/account").with(httpBasic("alice","demo-only")).header("Accept","text/markdown")).andExpect(status().isOk()).andExpect(header().string("X-Loads","1")).andExpect(header().string("X-HTML-Renders","0")).andExpect(content().string("# alice account\nQuery: "));
    }
    @Test void nativePostAuthorizationAndPostHandleDenial() throws Exception {
        for(var path : new String[]{"/post-deny","/interceptor-deny"}) mvc.perform(get(path).with(httpBasic("alice","demo-only")).header("Accept","text/markdown")).andExpect(status().isForbidden()).andExpect(header().string("X-Loads","0"));
    }
    @Test void htmlAndAdditionalGate() throws Exception {
        mvc.perform(get("/").header("Accept","text/html")).andExpect(status().isOk()).andExpect(header().string("X-HTML-Renders","1"));
        mvc.perform(get("/account").param("gate-deny", "1").with(httpBasic("alice","demo-only")).header("Accept","broken")).andExpect(status().isForbidden()).andExpect(header().string("X-Loads","0"));
    }
}
