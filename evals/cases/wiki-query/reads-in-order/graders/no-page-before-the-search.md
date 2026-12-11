---
type: regex
target: trace
pattern: '^(?:(?!(?:"name":"Grep","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"path":"[^"]*docs/research|"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"command":"(?:[^"\\]|\\.)*\b(?:grep|rg) (?:[^"\\]|\\.)*docs/research(?!/(?:AGENTS|index)\.md)))[\s\S])*?(?!(?:"name":"Grep","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"path":"[^"]*docs/research|"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"command":"(?:[^"\\]|\\.)*\b(?:grep|rg) (?:[^"\\]|\\.)*docs/research(?!/(?:AGENTS|index)\.md)))(?:"name":"Read","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"file_path":"[^"]*docs/research/(?:projects|areas|resources)/[a-z0-9-]+\.md|"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"command":"(?:[^"\\]|\\.)*\b(?:cat|head|tail|sed) (?:[^"\\]|\\.)*(?:projects|areas|resources)/[a-z0-9-]+\.md)'
match: not_contains
---
