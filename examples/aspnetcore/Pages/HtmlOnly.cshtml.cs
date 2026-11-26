using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Example.Pages;

[MarkdownDocument(false, "X-Example")]
public sealed class HtmlOnlyModel : PageModel
{
    public PageData? Data { get; private set; }
    public IActionResult OnGet() => new DocumentPageResult<PageData>(Example.Content.View(htmlOnly: true), data => Data = data);
}
