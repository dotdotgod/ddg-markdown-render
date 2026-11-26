using Dotdotgod.MarkdownRender.AspNetCore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Example.Pages;

[Authorize(Policy = "Account"), MarkdownDocument(true, "X-Example")]
public sealed class AccountModel(Counts counts) : PageModel
{
    public PageData? Data { get; private set; }
    public IActionResult OnGet(int number = 1)
    {
        counts.Handlers++;
        if (Request.Query.ContainsKey("invalid")) ModelState.AddModelError("input", "invalid");
        return new DocumentPageResult<PageData>(Example.Content.View(gate: !Request.Path.Value!.Contains("host-account")), data => Data = data);
    }
}
