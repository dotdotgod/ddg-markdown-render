using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Example.Pages;

[MarkdownDocument(true, "X-Example")]
public sealed class DocumentsModel(Counts counts) : PageModel
{
    public PageData? Data { get; private set; }
    public IActionResult OnGet(int number = 1)
    {
        counts.Handlers++;
        if (Request.Query.ContainsKey("invalid")) ModelState.AddModelError("input", "invalid");
        if (Request.Query.ContainsKey("throw")) throw new InvalidOperationException("SECRET handler");
        return new DocumentPageResult<PageData>(Example.Content.View(), data => Data = data);
    }
}
