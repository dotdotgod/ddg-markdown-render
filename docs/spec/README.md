# Specs

Use this area for behavior specs, API contracts, and product requirements.

- [HTTP contract](HTTP_CONTRACT.md): local negotiation, response and authorization
  rules for all adapters. Missing/empty/SP-HTAB-only Accept defaults to HTML;
  comma-only/malformed input still returns 400. Next HTML Vary remains unresolved.
  Published Next/Astro alpha artifacts retain the earlier policy; local38-case policy regressions pass.

For projects using the dotdotgod CLI, behavior specs may be required by `dotdotgod validate` to include fenced `json dotdotgod` traceability blocks as the final section. The CLI owns the schema and prints property-level repair guidance when validation fails.
