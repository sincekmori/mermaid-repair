# mermaid-repair

## 0.2.3

### Patch Changes

- 50a28fc: A diagram without its fence now gets one also below other text, such as a sentence that introduces it, if it stands below an empty line and ends the text.
  Text between two `---` lines is taken for front matter only if it is Mermaid's: in 0.2.2, prose between two rules above a diagram without its fence was taken into the diagram, and was lost.
  A first line such as `flowchart TD` gets its fence once a line below it has begun, and not while it stands alone.

## 0.2.2

### Patch Changes

- 8db1b7d: A text that is nothing but a diagram's source now gets its fence also when front matter, directives such as `%%{init: …}%%`, comments or empty lines stand above the diagram's first line.

## 0.2.1

### Patch Changes

- 994b5f7: The README says to drop the last line of a diagram that a Markdown renderer ends with a line end of its own, such as react-markdown.
  The package now lives in the mermaid-utils repository, next to mermaid-stream.

## 0.2.0

### Minor Changes

- 89f380e: `repairDiagram` takes `unfinished: true` for a diagram that is still being written, such as one in a reply that is still arriving.
  Only its whole lines are drawn, the blocks it is still in are closed, and a block opened in its last line is left out.
  A finished diagram that lacks its `end` is now drawn once instead of twice, and comes back as before.

## 0.1.1

### Patch Changes

- dddd832: The README shows what is repaired as a diff for each kind of diagram.

## 0.1.0

### Minor Changes

- First release: repairs the syntax slips LLMs make in Mermaid diagrams, without calling the model again.
  `repairDiagram` draws a diagram's source with the caller's own Mermaid, mends the lines Mermaid complains of or would misread until the diagram is drawn, and hands back the repaired source together with the drawing that showed it sound, so nothing is drawn twice.
  `repairMarkdown` does the same for every Mermaid code block of a Markdown text, such as a model's reply, and changes nothing else of it; `withFence` gives a text that is nothing but a diagram's source the fence it lacks.
  Flowcharts, sequence diagrams, timelines, XY charts, quadrant charts, mindmaps and Gantt charts are repaired, with the latest major version of Mermaid (13), in Node and in browsers.
