using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Dotdotgod.MarkdownRender.AspNetCore;

/// <summary>Explicit document registration, visible to routing before host authorization.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, Inherited = true)]
public sealed class MarkdownDocumentAttribute : Attribute
{
    /// <summary>Available representations and trusted response Vary field names, snapshotted at construction.</summary>
    public MarkdownDocumentAttribute(bool hasMarkdown = true, params string[] vary)
    {
        HasMarkdown = hasMarkdown;
        var fields = vary.ToArray();
        if (fields.Any(x => !Negotiation.IsToken(x))) throw new ArgumentException("Invalid Vary field name", nameof(vary));
        Vary = Array.AsReadOnly(fields);
    }
    /// <summary>Whether this route has an explicit Markdown renderer.</summary>
    public bool HasMarkdown { get; }
    /// <summary>Trusted immutable response dependencies; never populated from incoming Vary.</summary>
    public IReadOnlyList<string> Vary { get; }
}

internal sealed record DocumentFeature(MarkdownDocumentAttribute Policy, string EarlyVary);

/// <summary>Two supported middleware stages around the host's ordinary auth and exception pipeline.</summary>
public static class DocumentPolicy
{
    /// <summary>Register BEFORE exception handling/routing so its OnStarting finalizer runs last. Does not read bodies.</summary>
    public static IApplicationBuilder UseMarkdownResponsePolicy(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        context.Response.OnStarting(() =>
        {
            var feature = context.Features.Get<DocumentFeature>();
            if (feature is not null)
            {
                var headers = context.Response.Headers;
                headers.Vary = MergeVary(headers.Vary.ToString(), feature.EarlyVary, feature.Policy.Vary);
                headers.CacheControl = "private, no-store";
                headers["CDN-Cache-Control"] = "no-store";
                headers["Cloudflare-CDN-Cache-Control"] = "no-store";
            }
            return Task.CompletedTask;
        });
        await next(context);
    });

    /// <summary>Register AFTER UseRouting and BEFORE authentication/authorization. Retains original metadata on error re-execution.</summary>
    public static IApplicationBuilder UseMarkdownDocuments(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        if ((HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsHead(context.Request.Method)) &&
            context.Features.Get<DocumentFeature>() is null &&
            context.GetEndpoint()?.Metadata.GetMetadata<MarkdownDocumentAttribute>() is { } policy)
            context.Features.Set(new DocumentFeature(policy, context.Response.Headers.Vary.ToString()));
        await next(context);
    });

    /// <summary>Merge final and snapshotted response Vary values with Accept and trusted declarations; wildcard absorbs all.</summary>
    public static string MergeVary(string existing, string early, IEnumerable<string> declared)
    {
        var trusted = declared.ToArray();
        if (trusted.Any(x => !Negotiation.IsToken(x))) throw new ArgumentException("Invalid Vary field name", nameof(declared));
        var fields = (existing + "," + early).Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Concat(["Accept"]).Concat(trusted).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        return fields.Contains("*") ? "*" : string.Join(", ", fields);
    }
}
