using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Example.Controllers;

public sealed class DocumentsController(Counts counts) : Controller
{
    private IActionResult Document(bool htmlOnly = false, bool gate = false, int number = 1)
    {
        counts.Handlers++;
        if (Request.Query.ContainsKey("invalid")) ModelState.AddModelError("input", "invalid");
        if (Request.Query.ContainsKey("throw")) throw new InvalidOperationException("SECRET handler");
        return new DocumentResult<PageData>(Example.Content.View(htmlOnly, gate), data => View("Document", data));
    }
    [HttpGet("/mvc"), HttpHead("/mvc"), MarkdownDocument(true, "X-Example")]
    public IActionResult Public(int number = 1) => Document(number: number);
    [HttpGet("/mvc/posts/{slug}"), HttpHead("/mvc/posts/{slug}"), MarkdownDocument(true, "X-Example")]
    public IActionResult Post(string slug) => Document();
    [HttpGet("/mvc/account"), HttpHead("/mvc/account"), Authorize(Policy = "Account"), MarkdownDocument(true, "X-Example")]
    public IActionResult Account() => Document(gate: true);
    [HttpGet("/mvc/host-account"), HttpHead("/mvc/host-account"), Authorize(Policy = "Account"), MarkdownDocument(true, "X-Example")]
    public IActionResult HostAccount() => Document();
    [HttpGet("/mvc/html-only"), HttpHead("/mvc/html-only"), MarkdownDocument(false, "X-Example")]
    public IActionResult HtmlOnly() => Document(htmlOnly: true);
    [HttpGet("/mvc/wildcard"), HttpHead("/mvc/wildcard"), MarkdownDocument(true, "*")]
    public IActionResult Wildcard() => Document();
    [HttpPost("/mvc/account")]
    public IActionResult NonRead() => StatusCode(202, "Host POST");
}
