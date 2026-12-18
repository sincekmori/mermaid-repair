# mermaid-stream

Shows a [Mermaid](https://mermaid.js.org) diagram that a model is still writing, growing as it is written, without flicker.

```
a diagram, line by line ──▶ mermaid-stream ──your Mermaid──▶ drawings, each moving into the next
```

A diagram in a reply that is still arriving can be drawn anew with every line the model adds.
Shown as they come, those drawings jump: a box moves to a new place at once, the picture changes size, and a computer too slow to draw every line falls behind the text.

mermaid-stream decides when a diagram is drawn and how each drawing takes the place of the one before.
[mermaid-repair](https://github.com/sincekmori/mermaid-utils/tree/main/packages/repair) makes each text one that Mermaid can draw.

- **One drawing at a time, of the latest text.** A computer too slow for every line skips lines rather than falls behind.
- **Each drawing stays for a while.** It is on show long enough to be looked at before the next one takes its place.
- **Nothing that says nothing yet.** A drawing of fewer than two parts is not shown.
- **Parts move into place.** A box goes from where it was to where it is, a part that is new comes in as the others come to rest, and the picture grows. The motion is written into the SVG, and the browser plays it as a picture: nothing of it runs in the page.

## Install

```sh
npm install mermaid-stream
```

It runs in a browser, where the motion is written with the DOM and played.
It needs Mermaid 13, whose drawings name their parts, by which a part is followed from one drawing to the next.
Mermaid is yours to bring, as for mermaid-repair, which comes with this package.

## Usage

The diagram is shown as an `<img>`, whose size is set as a style and grows as the picture in it grows.

```ts
import mermaid, { type RenderResult } from "mermaid";
import { EASING, MOTION_MS, moving, streamDiagram } from "mermaid-stream";

const picture = document.createElement("img");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const stream = streamDiagram({
  mermaid,
  show(drawing: RenderResult, before) {
    if (drawing.svg === before?.svg) {
      return; // the same drawing again: the picture stays as it is
    }
    const moves = before !== undefined && !still.matches;
    const svg = moves ? moving(before.svg, drawing.svg) : drawing.svg;
    picture.style.transition = moves
      ? `width ${MOTION_MS}ms ${EASING}, height ${MOTION_MS}ms ${EASING}`
      : "";
    picture.style.width = `${drawing.width}px`;
    picture.style.height = `${drawing.height}px`;
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  },
});

// Each time the model has written more of the diagram:
stream.write(diagramSoFar);

// Once it has written all of it:
const repair = await stream.finish(diagram);
if (!repair.ok) {
  // Mermaid cannot draw it: show the text as the model wrote it.
}
```

`write` takes the text as far as it is written, and is called as often as there is more.
Only its whole lines are drawn: see [A text that is still being written](https://github.com/sincekmori/mermaid-utils/tree/main/packages/repair#a-text-that-is-still-being-written) in mermaid-repair.

`finish` takes the whole text, draws it as a finished diagram, and shows it once the drawing before it has played.
It hands back what `repairDiagram` hands back for it, and shows nothing for a diagram that cannot be drawn.

`stop` shows nothing more, such as when the diagram goes away before it is finished.

`show` gets each drawing to show, and the one shown before it.
The same drawing can come again, when the model has written no whole line since.

### Options

| Option            | What it is                                                                                                                                                 |
| :---------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mermaid`, `draw` | Mermaid, and your own drawing function if you have one, as `repairDiagram` takes them.                                                                     |
| `repair`          | Instead of `mermaid` and `draw`: `(source, unfinished) => Promise<DiagramRepair>`, your own way to repair and draw, such as one that keeps what was drawn. |
| `show`            | `(drawing, before) => void`: puts a drawing on the screen.                                                                                                 |
| `pause`           | The least time a drawing is on show before the next one, in ms. 600 by default.                                                                            |
| `svg`             | `(drawing) => string`: the SVG of a drawing, whose parts are counted. `drawing.svg` by default: pass it for a drawing that has none.                       |

### The motion

`moving(from, to)` is the SVG `to` with the motion from `from` written into it.

- A part that was in `from` moves from where it was.
- A measure that changed, such as the width of a box or the points of a line, changes little by little.
- A part that is new, or that cannot become what it is now, comes in as the others come to rest.
- The whole grows from the size of `from`.

Where nothing changed, or either is no SVG, `to` comes back as it is.

The parts take `MOTION_MS` (350) to their places along `EASING`, a CSS easing function, while the whole grows over the same time.
Grow the size of the picture with the same two, and the drawing keeps its scale as it grows.
A drawing has taken the place of the one before after `PLAYED_MS` (500).

### Less motion

When the system asks for less motion (`prefers-reduced-motion: reduce`), show each drawing as it is, without `moving` and without growing the picture.
Each drawing then takes the place of the one before at once, as in the example above.

## License

[Apache-2.0](LICENSE)
