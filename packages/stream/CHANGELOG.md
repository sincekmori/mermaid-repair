# mermaid-stream

## 0.2.0

### Minor Changes

- e10bd2b: `mermaid` and `draw` take the types of `repairDiagram`'s options, so the drawings are known to be Mermaid's own without a word on them, and a drawing function asks nothing of Mermaid but `detectType`.
  `svg` is asked for when the drawings carry no `svg` of their own, which would otherwise keep every drawing of a diagram that is being written from being shown.
  Code that typed the drawings otherwise than they are, or left out `svg` for drawings without one, no longer type-checks.

### Patch Changes

- c1d4940: A drawing of a diagram that is still being written is shown from its second part on, with the parts counted by their names, so a sequence diagram with one participant waits for more.
  An error that `show` throws while the diagram is written is no longer taken for a text that cannot be drawn yet.

## 0.1.0

### Minor Changes

- First release: shows a Mermaid diagram that a model is still writing, growing as it is written, without flicker.
  `streamDiagram` makes one drawing at a time, of the latest text only, keeps each on show for a while, and shows the finished diagram once the drawing before it has played.
  `moving` writes into an SVG the motion from the drawing before it, which the browser plays as a picture.
