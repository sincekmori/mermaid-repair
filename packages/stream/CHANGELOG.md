# mermaid-stream

## 0.1.0

### Minor Changes

- First release: shows a Mermaid diagram that a model is still writing, growing as it is written, without flicker.
  `streamDiagram` makes one drawing at a time, of the latest text only, keeps each on show for a while, and shows the finished diagram once the drawing before it has played.
  `moving` writes into an SVG the motion from the drawing before it, which the browser plays as a picture.
