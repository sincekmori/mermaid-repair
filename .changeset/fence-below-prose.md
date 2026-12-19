---
"mermaid-repair": patch
---

A diagram without its fence now gets one also below other text, such as a sentence that introduces it, if it stands below an empty line and ends the text.
Text between two `---` lines is taken for front matter only if it is Mermaid's: in 0.2.2, prose between two rules above a diagram without its fence was taken into the diagram, and was lost.
A first line such as `flowchart TD` gets its fence once a line below it has begun, and not while it stands alone.
