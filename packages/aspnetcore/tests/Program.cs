using System.Text.Json;
using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

internal static class Program
{
public static async Task Main()
{
var checks = 0;
void Check(bool condition, string message) { checks++; if (!condition) throw new InvalidOperationException(message); }
void Throws(Action action, string message) { try { action(); } catch (ArgumentException) { checks++; return; } throw new InvalidOperationException(message); }
using var fixtures = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "accept.json")));
foreach (var fixture in fixtures.RootElement.EnumerateArray())
{
    var accept = fixture.GetProperty("accept"); var expected = fixture.GetProperty("expected");
    var want = expected.ValueKind == JsonValueKind.Number ? (Representation)expected.GetInt32() : expected.GetString() == "html" ? Representation.Html : Representation.Markdown;
    Check(Negotiation.Negotiate(accept.ValueKind == JsonValueKind.Null ? null : accept.GetString(), fixture.GetProperty("hasMarkdown").GetBoolean()) == want, fixture.GetProperty("name").GetString()!);
}
foreach (var invalid in new[] { "\n", "\r\n", " \t\n", "\u00a0", "text/markdown\n", "text/markdown; q=1\n", "text/markdown; q\n=1", "text/markdown; charset=utf-8\r", "\u00a0text/markdown", "text/markdown\u00a0", "text/maKdown", "teſt/markdown", "text/markdown;q=١", "text/markdown;x=abc\n" })
    Check(Negotiation.Negotiate(invalid) == Representation.BadRequest, "invalid ASCII boundary: " + invalid);
foreach (var field in new[] { "", "bad name", "Origin, Accept", "X-Test\n", "X-Key", null! })
{
    Throws(() => new MarkdownDocumentAttribute(true, field), "invalid metadata");
    Throws(() => DocumentPolicy.MergeVary("Origin", "", new[] { field }), "invalid merge declaration");
}
var declarations = new[] { "X-Test" }; var metadata = new MarkdownDocumentAttribute(true, declarations); declarations[0] = "X-Later";
Check(metadata.Vary[0] == "X-Test", "snapshot");
Check(DocumentPolicy.MergeVary("origin, ACCEPT, Origin", "Cookie", metadata.Vary) == "origin, ACCEPT, Cookie, X-Test", "dedup");
Check(DocumentPolicy.MergeVary("Origin", "*", metadata.Vary) == "*", "wildcard");
Check(Negotiation.EscapeMarkdownText("[x]<&\r\n# 한글") == "\\[x\\]\\<\\& \\# 한글", "escape");

// Real middleware registration with in-memory contexts; no test-platform runtime dependency.
var services = new ServiceCollection().AddLogging().BuildServiceProvider();
foreach (var head in new[] { false, true }) foreach (var accept in new[] { "text/html", "text/markdown", "broken" }) foreach (var deny in new[] { false, true })
{
    var loads = 0; var html = 0; var gates = 0;
    var app = new ApplicationBuilder(services);
    app.UseMarkdownResponsePolicy();
    app.Use((ctx, next) => { ctx.SetEndpoint(new Endpoint(_ => Task.CompletedTask, new EndpointMetadataCollection(new MarkdownDocumentAttribute(true, "X-Test")), "test")); return next(ctx); });
    app.UseMarkdownDocuments();
    app.Run(async ctx => {
        var action = new ActionContext(ctx, new RouteData(), new ActionDescriptor(), new ModelStateDictionary());
        var view = new MarkdownView<string> {
            Authorize = (_, _) => { gates++; return ValueTask.FromResult<IActionResult?>(deny ? new BareResult(403) : null); },
            Load = (_, _) => { loads++; return ValueTask.FromResult("safe"); },
            Render = (data, _) => ValueTask.FromResult("# " + data)
        };
        await new DocumentResult<string>(view, _ => { html++; return new BareResult(202); }).ExecuteResultAsync(action);
    });
    var context = new DefaultHttpContext { RequestServices = services };
    context.Request.Method = head ? "HEAD" : "GET"; context.Request.Headers.Accept = accept; context.Response.Body = new MemoryStream();
    await app.Build()(context);
    Check(gates == 1, "gate runs before select");
    Check(context.Response.StatusCode == (deny ? 403 : accept == "broken" ? 400 : accept == "text/html" ? 202 : 200), "status");
    Check(loads == (deny || accept == "broken" ? 0 : 1), "load count");
    Check(html == (!deny && accept == "text/html" ? 1 : 0), "HTML count");
    if (head) Check(context.Response.Body.Length == 0, "HEAD bytes");
}
// Cancellation is passed through and does not run a protected loader.
var cancelled = new DefaultHttpContext { RequestServices = services }; cancelled.Request.Method = "GET";
cancelled.RequestAborted = new CancellationToken(true);
var setup = new ApplicationBuilder(services); setup.UseMarkdownResponsePolicy();
setup.Use((ctx, next) => { ctx.SetEndpoint(new Endpoint(_ => Task.CompletedTask, new EndpointMetadataCollection(new MarkdownDocumentAttribute()), "cancel")); return next(ctx); });
setup.UseMarkdownDocuments();
setup.Run(ctx => new DocumentResult<string>(new MarkdownView<string> { Load = (_, _) => throw new Exception("must not load"), Render = (data, _) => ValueTask.FromResult(data) }, _ => new BareResult(200)).ExecuteResultAsync(new ActionContext(ctx, new RouteData(), new ActionDescriptor())));
try { await setup.Build()(cancelled); throw new Exception("expected cancellation"); } catch (OperationCanceledException) { checks++; }
// In-flight cancellation reaches the active loader and never invokes a renderer afterward.
using var source = new CancellationTokenSource();
var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
var observed = false; var renders = 0;
var inflight = new DefaultHttpContext { RequestServices = services, RequestAborted = source.Token };
inflight.Request.Method = "GET"; inflight.Request.Headers.Accept = "text/markdown";
var pipeline = new ApplicationBuilder(services); pipeline.UseMarkdownResponsePolicy();
pipeline.Use((ctx, next) => { ctx.SetEndpoint(new Endpoint(_ => Task.CompletedTask, new EndpointMetadataCollection(new MarkdownDocumentAttribute()), "inflight")); return next(ctx); });
pipeline.UseMarkdownDocuments();
pipeline.Run(ctx => new DocumentResult<string>(new MarkdownView<string> {
    Load = async (_, token) => { entered.SetResult(); try { await Task.Delay(Timeout.Infinite, token); } catch (OperationCanceledException) { observed = true; throw; } return "unreachable"; },
    Render = (data, _) => { renders++; return ValueTask.FromResult(data); }
}, _ => new BareResult(200)).ExecuteResultAsync(new ActionContext(ctx, new RouteData(), new ActionDescriptor())));
var pending = pipeline.Build()(inflight);
await entered.Task.WaitAsync(TimeSpan.FromSeconds(5)); source.Cancel();
try { await pending; throw new Exception("expected active cancellation"); } catch (OperationCanceledException) { checks++; }
Check(observed && renders == 0, "active cancellation observed; render zero");
Console.WriteLine($"PASS {checks} assertions; 38 common fixtures; ASCII trust boundary; deferred result authorization/HEAD/cancellation");

}
}

sealed class BareResult(int status) : ActionResult
{
    public override Task ExecuteResultAsync(ActionContext context) { context.HttpContext.Response.StatusCode = status; return Task.CompletedTask; }
}
