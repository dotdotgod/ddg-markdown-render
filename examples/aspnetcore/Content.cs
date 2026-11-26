using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Example;

public sealed record PageData(string Title, string Query, bool RenderThrows);
public static class Content
{
    public static MarkdownView<PageData> View(bool htmlOnly = false, bool gate = false) => new()
    {
        Load = Load,
        Render = htmlOnly ? null : Render,
        Authorize = gate ? Gate : null
    };
    private static async ValueTask<PageData> Load(HttpContext context, CancellationToken cancellation)
    {
        context.RequestServices.GetRequiredService<Counts>().Loads++;
        var path = context.Request.Path.Value!;
        if (path.Contains("account") && context.User.Identity?.IsAuthenticated != true) throw new HostException(401);
        if (context.Request.Query.ContainsKey("load-throw")) throw new InvalidOperationException("SECRET load");
        if (context.Request.Query.ContainsKey("host-throw")) throw new HostException(418);
        if (path.Contains("missing")) throw new HostException(404);
        await Task.Delay(context.Request.Query.ContainsKey("slow") ? 10000 : 1, cancellation);
        var slug = context.Request.RouteValues["slug"]?.ToString();
        return new PageData(path.Contains("account") ? context.User.Identity!.Name + " account" : slug ?? "ASP.NET Core example", context.Request.Query["q"].ToString(), context.Request.Query.ContainsKey("render-throw"));
    }
    private static ValueTask<string> Render(PageData data, CancellationToken cancellation)
    {
        cancellation.ThrowIfCancellationRequested();
        if (data.RenderThrows) throw new InvalidOperationException("SECRET Markdown renderer");
        return ValueTask.FromResult("# " + Negotiation.EscapeMarkdownText(data.Title) + "\n\nQuery: " + Negotiation.EscapeMarkdownText(data.Query));
    }
    private static ValueTask<IActionResult?> Gate(HttpContext context, CancellationToken cancellation)
    {
        context.RequestServices.GetRequiredService<Counts>().Gates++;
        if (context.Request.Query.ContainsKey("gate-throw"))
        {
            context.Response.Headers.ContentLength = 999;
            context.Response.Headers.ContentEncoding = "gzip";
            context.Response.Headers.ETag = "\"stale\"";
            throw new InvalidOperationException("SECRET authorize");
        }
        IActionResult? result = context.Request.Query.ContainsKey("gate-deny") ? new ContentResult { StatusCode = 403, Content = "Extra gate denied", ContentType = "text/plain; charset=utf-8" } : null;
        return ValueTask.FromResult(result);
    }
}

// Native host filters remain authoritative and can replace the deferred result even AFTER a handler.
public sealed class HostFilters : IAsyncResourceFilter, IAsyncActionFilter, IAsyncPageFilter, IAsyncResultFilter
{
    private static bool Has(HttpContext c, string name) => c.Request.Query.ContainsKey(name);
    private static IActionResult Deny(string name) => new ContentResult { StatusCode = 403, Content = name + " denied", ContentType = "text/plain; charset=utf-8" };
    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        if (context.HttpContext.Request.Path.Value!.Contains("account") && context.HttpContext.User.Identity?.Name != "alice") { context.Result = Deny("Resource"); return; }
        if (Has(context.HttpContext, "resource-deny")) { context.Result = Deny("Resource"); return; }
        await next(); // AFTER this is too late to revoke already rendered data.
    }
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (Has(context.HttpContext, "before-deny")) { context.Result = Deny("Action before"); return; }
        var executed = await next();
        if (Has(context.HttpContext, "after-deny")) executed.Result = Deny("Action after");
    }
    public Task OnPageHandlerSelectionAsync(PageHandlerSelectedContext context) => Task.CompletedTask;
    public async Task OnPageHandlerExecutionAsync(PageHandlerExecutingContext context, PageHandlerExecutionDelegate next)
    {
        if (Has(context.HttpContext, "before-deny")) { context.Result = Deny("Page before"); return; }
        var executed = await next();
        if (Has(context.HttpContext, "after-deny")) executed.Result = Deny("Page after");
    }
    public async Task OnResultExecutionAsync(ResultExecutingContext context, ResultExecutionDelegate next)
    {
        if (Has(context.HttpContext, "result-deny")) context.Result = Deny("Result filter");
        context.HttpContext.Response.OnStarting(() => {
            context.HttpContext.Response.Headers.Vary = "Origin, origin";
            context.HttpContext.Response.Headers.CacheControl = "public, max-age=999";
            context.HttpContext.Response.Headers["CDN-Cache-Control"] = "public, max-age=999";
            return Task.CompletedTask;
        });
        context.HttpContext.Response.Headers.Append("Set-Cookie", "example=1; HttpOnly");
        context.HttpContext.Response.Headers.Append("Set-Cookie", "example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT");
        if (Has(context.HttpContext, "stream")) context.Result = new StreamingResult();
        await next();
    }
    private sealed class StreamingResult : ActionResult
    {
        public override async Task ExecuteResultAsync(ActionContext context)
        {
            context.HttpContext.Response.ContentType = "text/plain; charset=utf-8";
            await context.HttpContext.Response.WriteAsync("Partial stream");
            await context.HttpContext.Response.Body.FlushAsync();
            throw new InvalidOperationException("SECRET after commit");
        }
    }
}
