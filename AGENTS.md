# Notes for agents and contributors

Conventions the tooling does not enforce, in every package.

- Markdown files put one sentence per line.
- A commit message is one sentence on one line.
- `src` imports nothing from `mermaid`: Mermaid comes from the caller, and only what `MermaidLike` names is used of it.
- The diagrams and drawings in the tests are written for the tests, each as small as what it shows.
