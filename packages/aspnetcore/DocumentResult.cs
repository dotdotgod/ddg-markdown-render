using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Dotdotgod.MarkdownRender.AspNetCore;

/// <summary>Deferred shared authorized data and an explicit Markdown string renderer; no template engine dependency.</summary>
public sealed class MarkdownView<T>
{
    /// <summary>Load only after the ordinary host filters and optional restrictive authorization have permitted the request.</summary>
    public required Func<HttpContext, CancellationToken, ValueTask<T>> Load { get; init; }
    /// <summary>Null registers HTML-only. The callback is never called for HTML.</summary>
    public Func<T, CancellationToken, ValueTask<string>>? Render { get; init; }
    /// <summary>Additional policy on BOTH views. Null result permits; an IActionResult denies. Reuse HttpContext.User/request-scoped grants.</summary>
    public Func<HttpContext, CancellationToken, ValueTask<IActionResult?>>? Authorize { get; init; }
}

internal static class ResultExecution
{
    internal static async Task Execute<T>(ActionContext action, MarkdownView<T> view, Func<T, Task> html)
    {
        var context = action.HttpContext;
        if (context.Response.HasStarted) return;
        if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
        {
            context.Response.Headers.Allow = "GET, HEAD";
            await Text(context, 405, "Method Not Allowed"); return;
        }
        var policy = context.Features.Get<DocumentFeature>()?.Policy ?? throw new InvalidOperationException("Register document metadata and both Markdown middleware stages");
        if (policy.HasMarkdown != (view.Render is not null)) throw new InvalidOperationException("Document metadata and view availability disagree");
        var cancellation = context.RequestAborted;
        cancellation.ThrowIfCancellationRequested();
        if (view.Authorize is not null)
        {
            var denial = await view.Authorize(context, cancellation);
            if (context.Response.HasStarted) return;
            if (denial is not null) { await denial.ExecuteResultAsync(action); return; }
        }
        if (!action.ModelState.IsValid) { await Text(context, 400, "Invalid model"); return; }
        var accept = context.Request.Headers.TryGetValue("Accept", out var fields) ? string.Join(",", fields.ToArray()) : null;
        var selection = Negotiation.Negotiate(accept, policy.HasMarkdown);
        if (selection is Representation.BadRequest or Representation.NotAcceptable)
        {
            await Text(context, (int)selection, selection == Representation.BadRequest ? "Bad Request" : "Not Acceptable"); return;
        }
        var data = await view.Load(context, cancellation);
        if (context.Response.HasStarted) return;
        cancellation.ThrowIfCancellationRequested();
        if (selection == Representation.Html) await html(data);
        else
        {
            var markdown = await view.Render!(data, cancellation);
            cancellation.ThrowIfCancellationRequested();
            await Text(context, 200, markdown, "text/markdown; charset=utf-8");
        }
    }

    private static async Task Text(HttpContext context, int status, string text, string contentType = "text/plain; charset=utf-8")
    {
        var response = context.Response;
        if (response.HasStarted) return;
        foreach (var name in new[] { "Content-Length", "Content-Encoding", "Transfer-Encoding", "ETag", "Last-Modified", "Content-Range", "Accept-Ranges", "Content-MD5", "Digest" }) response.Headers.Remove(name);
        response.StatusCode = status; response.ContentType = contentType;
        response.ContentLength = Encoding.UTF8.GetByteCount(text);
        if (!HttpMethods.IsHead(context.Request.Method)) await response.WriteAsync(text, context.RequestAborted);
    }
}

/// <summary>Return from an MVC action WITHOUT loading data; normal before/after-action and before-result filters still run.</summary>
public sealed class DocumentResult<T> : ActionResult
{
    private readonly MarkdownView<T> view;
    private readonly Func<T, IActionResult> html;
    /// <summary>HTML returns the host's ordinary ViewResult or other native result. Exceptions go to the host's exception policy.</summary>
    public DocumentResult(MarkdownView<T> view, Func<T, IActionResult> html)
    {
        this.view = view ?? throw new ArgumentNullException(nameof(view));
        this.html = html ?? throw new ArgumentNullException(nameof(html));
        ArgumentNullException.ThrowIfNull(view.Load);
    }
    /// <inheritdoc />
    public override Task ExecuteResultAsync(ActionContext context) => ResultExecution.Execute(context, view, data => html(data).ExecuteResultAsync(context));
}

/// <summary>PageResult-derived deferred view, so Razor Pages initializes its normal Page/ViewContext and layouts correctly.</summary>
public sealed class DocumentPageResult<T> : PageResult
{
    private readonly MarkdownView<T> view;
    private readonly Action<T> assign;
    /// <summary>Assign HTML data to the host PageModel immediately before normal PageResult execution; never called for Markdown.</summary>
    public DocumentPageResult(MarkdownView<T> view, Action<T> assign)
    {
        this.view = view ?? throw new ArgumentNullException(nameof(view));
        this.assign = assign ?? throw new ArgumentNullException(nameof(assign));
        ArgumentNullException.ThrowIfNull(view.Load);
    }
    /// <inheritdoc />
    public override Task ExecuteResultAsync(ActionContext context) => ResultExecution.Execute(context, view, async data =>
    {
        assign(data);
        await base.ExecuteResultAsync(context);
    });
}
