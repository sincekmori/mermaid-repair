# Notes for agents and contributors

Conventions the tooling does not enforce.

- Markdown files put one sentence per line.
- A commit message is one sentence on one line.
- `src` imports nothing from `mermaid`: Mermaid comes from the caller, and only what `MermaidLike` names is used of it.
- The diagrams in the tests are written for the tests, each as small as the slip it shows.
