---
"mermaid-repair": minor
---

`repairDiagram` takes `unfinished: true` for a diagram that is still being written, such as one in a reply that is still arriving.
Only its whole lines are drawn, the blocks it is still in are closed, and a block opened in its last line is left out.
A finished diagram that lacks its `end` is now drawn once instead of twice, and comes back as before.
