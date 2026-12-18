---
"mermaid-stream": minor
---

`mermaid` and `draw` take the types of `repairDiagram`'s options, so the drawings are known to be Mermaid's own without a word on them, and a drawing function asks nothing of Mermaid but `detectType`.
`svg` is asked for when the drawings carry no `svg` of their own, which would otherwise keep every drawing of a diagram that is being written from being shown.
Code that typed the drawings otherwise than they are, or left out `svg` for drawings without one, no longer type-checks.
