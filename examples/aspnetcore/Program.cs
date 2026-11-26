using System.Security.Claims;
using System.Text.Encodings.Web;
using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Extensions.Options;
using Example;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddControllersWithViews(options => options.Filters.Add<HostFilters>());
builder.Services.AddRazorPages(options => options.Conventions.AddPageRoute("/Account", "/pages/host-account"));
builder.Services.AddScoped<HostFilters>();
builder.Services.AddScoped<Counts>();
builder.Services.AddAuthentication("Demo").AddScheme<AuthenticationSchemeOptions, DemoAuthentication>("Demo", _ => { });
builder.Services.AddAuthorization(options => options.AddPolicy("Account", policy => policy.RequireAuthenticatedUser()));
var app = builder.Build();
app.UseMarkdownResponsePolicy(); // Before exceptions/routing: finalizer executes last.
app.UseExceptionHandler(new ExceptionHandlerOptions { ExceptionHandlingPath = "/host-error", AllowStatusCode404Response = true });
app.UseStaticFiles();
app.UseRouting();
app.Use(async (context, next) => {
    if (context.GetEndpoint()?.Metadata.GetMetadata<MarkdownDocumentAttribute>() is not null)
        context.Response.Headers.Vary = context.Request.Path.Value!.Contains("wildcard") ? "*" : "Cookie";
    await next(context);
});
app.UseMarkdownDocuments(); // After routing, before native host authorization.
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (context, next) => {
    if (context.GetEndpoint()?.Metadata.GetMetadata<MarkdownDocumentAttribute>() is not null)
    {
        var counts = context.RequestServices.GetRequiredService<Counts>();
        context.Response.OnStarting(() => {
            context.Response.Headers["X-Loads"] = counts.Loads.ToString();
            context.Response.Headers["X-HTML-Renders"] = counts.Html.ToString();
            context.Response.Headers["X-Layout-Renders"] = counts.Layout.ToString();
            context.Response.Headers["X-View-Checks"] = counts.Gates.ToString();
            context.Response.Headers["X-Handlers"] = counts.Handlers.ToString();
            context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            return Task.CompletedTask;
        });
        if (context.Request.Query.ContainsKey("redirect")) { context.Response.ContentLength = 0; context.Response.Redirect("/existing-login"); return; }
        if (context.Request.Query.ContainsKey("host-deny")) throw new HostException(401);
    }
    await next(context);
});
app.Map("/host-error", async context => {
    var error = context.Features.Get<IExceptionHandlerPathFeature>()?.Error;
    var status = error is HostException host ? host.Status : 500;
    context.Response.StatusCode = status;
    context.Response.ContentType = "text/plain; charset=utf-8";
    context.Response.Headers.Vary = "Origin";
    foreach (var name in new[] { "Content-Length", "Content-Encoding", "Transfer-Encoding", "ETag", "Last-Modified", "Content-Range", "Accept-Ranges", "Content-MD5", "Digest" }) context.Response.Headers.Remove(name);
    context.Response.Headers.Append("Set-Cookie", "error=1; HttpOnly");
    context.Response.Headers.Append("Set-Cookie", "error-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT");
    if (status == 401) context.Response.Headers.WWWAuthenticate = "Demo realm=\"host-error\"";
    var counts = context.RequestServices.GetRequiredService<Counts>();
    context.Response.Headers["X-Loads"] = counts.Loads.ToString();
    context.Response.Headers["X-HTML-Renders"] = counts.Html.ToString();
    context.Response.Headers["X-View-Checks"] = counts.Gates.ToString();
    if (!HttpMethods.IsHead(context.Request.Method)) await context.Response.WriteAsync(error is HostException ? "Host-owned exception" : "Internal Server Error");
});
app.MapGet("/api/health", () => "ok");
app.MapMethods("/api/echo", ["GET", "POST"], () => new { host = true });
app.MapGet("/unregistered", () => "Unregistered host response");
app.MapControllers();
app.MapRazorPages();
app.Lifetime.ApplicationStarted.Register(() => { Console.WriteLine("RUNTIME " + Environment.Version); Console.WriteLine("LISTEN " + string.Join(' ', app.Urls)); });
app.Run();

namespace Example
{
    public sealed class Counts { public int Loads, Html, Layout, Gates, Handlers; }
    public sealed class HostException(int status) : Exception { public int Status { get; } = status; }
    // Client-controlled identity is only a flow test, NEVER production authentication.
    public sealed class DemoAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var user = Request.Headers["X-Example-User"].ToString();
            if (user is not ("alice" or "bob")) return Task.FromResult(AuthenticateResult.NoResult());
            var principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, user)], Scheme.Name));
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name)));
        }
        protected override Task HandleForbiddenAsync(AuthenticationProperties properties) => Deny(403, "Host forbidden");
        protected override Task HandleChallengeAsync(AuthenticationProperties properties) => Deny(401, "Host challenge");
        private async Task Deny(int status, string body)
        {
            Response.StatusCode = status; Response.ContentType = "text/plain; charset=utf-8";
            Response.Headers.WWWAuthenticate = "Demo realm=\"local-demo\"";
            Response.Headers.Append("Set-Cookie", "denied=1; HttpOnly");
            Response.Headers.Append("Set-Cookie", "challenge=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT");
            Response.Headers["X-Loads"] = "0"; Response.Headers["X-HTML-Renders"] = "0"; Response.Headers["X-View-Checks"] = "0";
            if (!HttpMethods.IsHead(Request.Method)) await Response.WriteAsync(body);
        }
    }
}
