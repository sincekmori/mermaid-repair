# mermaid-repair

## 0.1.1

### Patch Changes

- dddd832: The README shows what is repaired as a diff for each kind of diagram.

## 0.1.0

### Minor Changes

- First release: repairs the syntax slips LLMs make in Mermaid diagrams, without calling the model again.
  `repairDiagram` draws a diagram's source with the caller's own Mermaid, mends the lines Mermaid complains of or would misread until the diagram is drawn, and hands back the repaired source together with the drawing that showed it sound, so nothing is drawn twice.
  `repairMarkdown` does the same for every Mermaid code block of a Markdown text, such as a model's reply, and changes nothing else of it; `withFence` gives a text that is nothing but a diagram's source the fence it lacks.
  Flowcharts, sequence diagrams, timelines, XY charts, quadrant charts, mindmaps and Gantt charts are repaired, with the latest major version of Mermaid (13), in Node and in browsers.
