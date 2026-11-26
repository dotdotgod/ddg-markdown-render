<?php
namespace Dotdotgod\MarkdownRender\Laravel;

use Closure;
use Illuminate\Http\Request;

/** Pure explicit public-path registration, not route discovery or credential lookup. */
final readonly class DocumentRegistration
{
    public array $vary;
    public function __construct(public Closure $matches, public bool $hasMarkdown = true, array $vary = [])
    {
        foreach ($vary as $field) if (!is_string($field) || !Negotiation::token($field)) throw new \InvalidArgumentException('Invalid Vary field name');
        $this->vary = array_values($vary);
    }
}
