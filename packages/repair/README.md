# mermaid-repair

Repairs the syntax slips LLMs make in [Mermaid](https://mermaid.js.org) diagrams, without calling the model again.

```
a model's diagram ──▶ mermaid-repair ──your Mermaid──▶ a source that draws, and its drawing
```

You hand it a diagram's source, or a whole Markdown reply, together with the Mermaid your app already loads.
It hands back the source as Mermaid draws it, and the drawing that showed so.

## Why

A model that writes Mermaid gets the diagram right and its punctuation wrong.
It writes `A[Receive order (web)]`, and Mermaid refuses the whole flowchart for the bracket in the text.
It writes `09:30 : Kickoff` in a timeline, and the colon of the time is one colon too many.
Asking the model again costs a round trip, and may bring the same slip back.

Nearly all of these slips are one slip: a text holds a character that means something to Mermaid, and stands there without the quotes or the character code it needs.
That is repaired without a model.

- **No model call.** A repair is a few string operations around the drawing you were going to make anyway.
- **Mermaid is the judge.** A source counts as repaired only once Mermaid has drawn it, so what comes back as drawn was drawn.
- **Nothing is drawn twice.** The drawing that showed a source is sound comes back with it, yours to show. A sound diagram is drawn once, and one with a slip usually twice.
- **Only how texts are written is repaired.** Boxes and arrows are not guessed at. A diagram Mermaid reads as it was meant comes back as it was given, and so does everything in a reply that is no diagram.
- **Your Mermaid.** Mermaid is not bundled: you pass in the one you have. The same code runs in Node and in browsers.

## Install

```sh
npm install mermaid-repair
```

Mermaid is yours to bring: installed from npm, or loaded from a CDN.
Only the latest major version of Mermaid is supported, which is 13 today, and `peerDependencies` names it.
A release that moves to a new major version of Mermaid drops the one before.

It runs in Node.js 24 or later.
In a browser it needs ES2023 and lookbehind in regular expressions, which Chrome and Edge 110, Firefox 115 and Safari 16.4 (on iOS too) or later have.
Mermaid has requirements of its own as well.
The package ships ES modules with types, which Node.js loads with `require` as well as with `import`.

## Usage

### A diagram

```ts
import mermaid from "mermaid";
import { repairDiagram } from "mermaid-repair";

const repair = await repairDiagram("flowchart TD\n\tA[Receive order (web)] --> B[Pack]", {
  mermaid,
});

if (repair.ok) {
  repair.source; // 'flowchart TD\n\tA["Receive order (web)"] --> B["Pack"]'
  repair.changed; // true
  element.innerHTML = repair.drawing.svg; // what mermaid.render() returned for that source
} else {
  repair.error; // what Mermaid threw for the source as it was given
}
```

`mermaid` is the default export of Mermaid, or an instance from `createMermaid()`.

|           | `ok: true`                                   | `ok: false`                             |
| :-------- | :------------------------------------------- | :-------------------------------------- |
| `source`  | The source that was drawn.                   | The source as it was given.             |
| `changed` | Whether `source` differs from the one given. | `false`.                                |
| `drawing` | What drawing `source` returned.              |                                         |
| `error`   |                                              | What drawing the source as given threw. |

A text that is no diagram at all comes back with `ok: false` and Mermaid's error for it, and nothing is drawn.
The promise does not reject for a diagram that cannot be drawn.

### Your own drawing

Without `draw`, a source is drawn with `mermaid.render(id, source)`.
The id is made from the source, so the same source gives the same drawing.

Pass `draw` to draw another way: under an id of your own, in a worker, with a timeout, as more than one picture.
It takes a source and returns what you want back as `drawing`.
For a source that cannot be drawn it throws what Mermaid throws, whose `diagnostics` say which lines to mend.

```ts
const repair = await repairDiagram(source, {
  mermaid,
  draw: async (text) => {
    const { svg } = await mermaid.render(`diagram-${crypto.randomUUID()}`, text);
    return svg;
  },
});

if (repair.ok) {
  element.innerHTML = repair.drawing; // the string `draw` returned
}
```

`draw` is called once for each text that is tried: once or twice as a rule, and eight times at most.
With `draw`, all that is used of `mermaid` is `detectType`.

### The diagrams of a Markdown text

```ts
import mermaid from "mermaid";
import { repairMarkdown } from "mermaid-repair";

const { markdown, diagrams } = await repairMarkdown(reply, { mermaid });
```

`markdown` is the text with every Mermaid code block written as it was drawn.
Nothing else of it changes: not its prose, not its other code, not the margin of a list or a quote that a diagram stands in.
A diagram that cannot be drawn stays as it is.

`diagrams` holds what became of each diagram, as `repairDiagram` hands it back, in the order they stand in the text.
To show the text, show `diagrams[i].drawing` for its Mermaid block number `i`: there is nothing to draw again.

Models leave the fence out at times.
A diagram without one gets its fence, if Mermaid draws it, where the text ends in the diagram and has no other fence.
Above it the text may say something else, down to an empty line; below it there is nothing more.
Front matter, directives such as `%%{init: …}%%`, comments and empty lines may stand above the diagram's first line, and the lines below that one are indented.

`repairMarkdown` takes the options of `repairDiagram`, `draw` included.

### Keeping what was drawn

A text is often repaired more than once: while it is still being written, or each time it is shown.
Pass `repair` to decide how each diagram is repaired, and keep what you have.

```ts
import mermaid, { type RenderResult } from "mermaid";
import { type DiagramRepair, repairDiagram, repairMarkdown } from "mermaid-repair";

const kept = new Map<string, Promise<DiagramRepair<RenderResult>>>();

function repair(source: string): Promise<DiagramRepair<RenderResult>> {
  const diagram = kept.get(source) ?? repairDiagram(source, { mermaid });
  kept.set(source, diagram);
  return diagram;
}

const { markdown, diagrams } = await repairMarkdown(reply, { repair });
```

`repair` is also the place to load Mermaid only once a text has a diagram: it is not called for a text without one.

### A text that is still being written

`withFence(text)` is the text with the opening fence it may lack, for showing a reply before it is complete.
`repairMarkdown` calls it itself.

````ts
import { withFence } from "mermaid-repair";

withFence("flowchart TD\n\tA --> B"); // "```mermaid\nflowchart TD\n\tA --> B"
withFence("A flowchart has boxes."); // "A flowchart has boxes."
````

A diagram that is still being written is drawn as far as it goes with `unfinished: true`.

```ts
const repair = await repairDiagram(source, { mermaid, unfinished: true });
```

- Only whole lines are drawn: a last line without its line end may be half a line, and is left out.
- The blocks the text is still in are closed, the one opened last first: a subgraph, a `loop` or an `alt`, the body of a class, a namespace, a composite state.
  A block whose line ends with `{` is closed with `}`, any other with `end`, and the closers end as the lines of the text do.
  Mermaid's error says which blocks are open, so a diagram with an open block takes one drawing more.
- A block opened in the last line has nothing in it yet, and is left out with the empty lines after it.
- The slips in the lines are repaired as always, in the same drawing that closes the blocks.

`source` is what was drawn: the whole lines, repaired and closed.
`ok: false` means that there is nothing to draw yet.
A note or a quoted text that runs over several lines is not closed, and neither is front matter: the diagram waits for the model to close them.
`repairMarkdown` does not take the option.

A Markdown renderer may end the text of a code block with a line end of its own, as react-markdown does.
Passed on as it is, the half line the model is still writing is drawn as a whole one.
Drop the last line of such a text before you pass it:

```ts
// Up to the line end before the last one: the line that may still be half written is left out.
const written = text.slice(0, text.lastIndexOf("\n", text.length - 2) + 1);
const repair = await repairDiagram(written, { mermaid, unfinished: true });
```

## What is repaired

Each diff is a diagram as a model wrote it, and as mermaid-repair hands it back.

A flowchart, with brackets in the text of a box, on an arrow and in the title of a subgraph:

```diff
 flowchart TD
-    A[Receive order (web)] --> B{In stock?}
-    B -->|yes (ship today)| C[Pack and ship]
+    A["Receive order (web)"] --> B{"In stock?"}
+    B -->|"yes (ship today)"| C["Pack and ship"]
     B -->|no| D[Email the customer]
-    subgraph Back office (night shift)
+    subgraph "Back office (night shift)"
         C --> E[Load van]
     end
```

A sequence diagram, with a time, a semicolon and a `#` in its messages, and a message that goes on in the next line:

```diff
 sequenceDiagram
-    Ann->>Ben: Closed at 10:30; see the log
-    Ben->>Ann: Reopen ticket #42 please
-    Ann->>Ben: Please check the invoice
-        The total looks wrong.
+    Ann->>Ben: Closed at 10#58;30#59; see the log
+    Ben->>Ann: Reopen ticket #35;42 please
+    Ann->>Ben: Please check the invoice<br>The total looks wrong.
```

A timeline, with times of day:

```diff
 timeline
     title Day one
-    09:30 : Kickoff
-    13:00 : Review
+    09#58;30 : Kickoff
+    13#58;00 : Review
```

An XY chart, with texts that lack their quotes:

```diff
 xychart-beta
-    title Sales (2027)
-    x-axis [Q1 (est), Q2, Q3]
-    y-axis Revenue (k$) 0 --> 100
+    title "Sales (2027)"
+    x-axis ["Q1 (est)", "Q2", "Q3"]
+    y-axis "Revenue (k$)" 0 --> 100
     bar [20, 45, 70]
```

A quadrant chart, with a point whose name lacks its quotes:

```diff
 quadrantChart
     x-axis Low effort --> High effort
     y-axis Low reach --> High reach
-    Blog (weekly): [0.3, 0.6]
+    "Blog (weekly)": [0.3, 0.6]
```

A mindmap, with brackets in its texts:

```diff
 mindmap
     root((Launch))
-        Budget (2027)
+        Budget #40;2027#41;
         Risks
-            Supplier [late]
+            Supplier #91;late#93;
```

A Gantt chart, with a colon in the name of a task:

```diff
 gantt
     dateFormat YYYY-MM-DD
-    Phase 1: design :a1, 2027-01-04, 5d
+    Phase 1#58; design :a1, 2027-01-04, 5d
     Build :after a1, 10d
```

Where Mermaid takes no quotes, a character is written as its code, such as `#58;` for a colon, and Mermaid draws the character itself.
Mermaid refuses most of these with an error that names the lines, and only those lines are rewritten.
Where one repair uncovers the next slip, the diagram is drawn again, until it draws or nothing is left to mend.

Three of them Mermaid draws without a word, with a part of the text missing: the brackets in a mindmap, the colon in a Gantt task, the `#` in a message.
Lines of that shape are mended before anything is drawn.

What is not repaired:

- What a diagram says, as opposed to how its texts are written: an arrow to nowhere, a keyword Mermaid does not know, a missing `end` in a diagram that is written to its end.
  Such a diagram comes back with `ok: false`, as it was given.
- The texts of diagrams of other kinds, such as class, state or ER diagrams.
  They are drawn once and come back as they are, unless `unfinished` closes their blocks.

## License

[Apache-2.0](LICENSE)
