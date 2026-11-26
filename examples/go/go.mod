module ddg.local/markdown-render-example

go 1.27.3

require ddg.local/markdown-render v0.1.0-alpha.0

// Development only; the independent artifact consumer uses a versioned file proxy instead.
replace ddg.local/markdown-render => ../../packages/go
