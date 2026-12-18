// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// A diagram that is still being written: what there is of it is drawn.

import { describe, expect, it } from "vitest";

import { type DiagramRepair, repairDiagram, repairMarkdown } from "../src/index.ts";
import { closed } from "../src/unfinished.ts";
import { counted, mermaid } from "./helpers/mermaid.ts";

/** What a repair hands back, and the texts drawn on the way. */
async function repaired(
	source: string,
	unfinished = true,
): Promise<{ repair: DiagramRepair<string>; asked: string[] }> {
	const { draw, asked } = counted();
	const repair = await repairDiagram(source, { mermaid, draw, unfinished });
	return { repair, asked };
}

/** repairMarkdown asked for `unfinished`, which type-checking refuses. */
// @ts-expect-error -- `unfinished` is an option of repairDiagram alone
const markdownUnfinished = (): unknown => repairMarkdown("", { mermaid, unfinished: true });

describe("a diagram that is still being written", () => {
	it("leaves out a last line without its line end, which may be half a line", async () => {
		const { repair, asked } = await repaired("flowchart TD\n\tA --> B\n\tB --> C[Pa");

		expect(repair).toMatchObject({ ok: true, source: "flowchart TD\n\tA --> B\n", changed: true });
		expect(asked).toHaveLength(1);
	});

	it("draws a last line that has its line end", async () => {
		const source = "flowchart TD\n\tA --> B\n\tB --> C\n";
		const { repair, asked } = await repaired(source);

		expect(repair).toMatchObject({ ok: true, source, changed: false });
		expect(asked).toHaveLength(1);
	});

	it("draws nothing of a source without a whole line", async () => {
		const { repair, asked } = await repaired("flowchart TD");

		expect(repair).toMatchObject({ ok: false, source: "flowchart TD", changed: false });
		expect(asked).toStrictEqual([]);
	});

	it.for([
		["a subgraph", "flowchart TD\n\tsubgraph S\n\t\tA --> B\n", "end\n"],
		[
			"a block of a sequence diagram",
			"sequenceDiagram\n\tloop Every minute\n\t\tAnn->>Ben: Ping\n",
			"end\n",
		],
		["the body of a class", "classDiagram\n\tclass Animal {\n\t\t+String name\n", "}\n"],
		[
			"a namespace, after the class in it",
			"classDiagram\n\tnamespace Zoo {\n\t\tclass Animal {\n\t\t\t+String name\n",
			"}\n}\n",
		],
		["a composite state", "stateDiagram-v2\n\tstate Active {\n\t\t[*] --> Idle\n", "}\n"],
		["an entity", "erDiagram\n\tCUSTOMER {\n\t\tint id PK\n", "}\n"],
	])("closes %s left open", async ([, source, closers]) => {
		const { repair, asked } = await repaired(source);

		expect(repair).toMatchObject({ ok: true, source: source + closers, changed: true });
		// Drawn once to learn which blocks are open, and once closed.
		expect(asked).toHaveLength(2);
	});

	it.for([
		["a block opened in the last line", "flowchart TD\n\tA --> B\n\tsubgraph S\n"],
		[
			"two of them, and the empty lines after them",
			"flowchart TD\n\tA --> B\n\tsubgraph S\n\t\tsubgraph T\n\n",
		],
	])("leaves out %s, which has nothing in it yet", async ([, source]) => {
		const { repair } = await repaired(source);

		expect(repair).toMatchObject({ ok: true, source: "flowchart TD\n\tA --> B\n" });
	});

	it("closes the block opened last first", () => {
		const text = "a {\n\tloop\n\t\tb\n";
		const open = [{ range: { start: 0 } }, { range: { start: text.indexOf("\tloop") } }];

		expect(closed(text, open)).toBe("a {\n\tloop\n\t\tb\nend\n}\n");
	});

	it("ends the closers as the lines of the text end", async () => {
		const { repair } = await repaired("flowchart TD\r\n\tsubgraph S\r\n\t\tA --> B\r\n");

		expect(repair).toMatchObject({
			ok: true,
			source: "flowchart TD\r\n\tsubgraph S\r\n\t\tA --> B\r\nend\r\n",
		});
	});

	it("closes the blocks once, however often Mermaid goes on complaining", async () => {
		const source = "sequenceDiagram\n\tloop Every minute\n\t\tAnn->>Ben: Ping\n";
		const asked: string[] = [];
		const draw = (text: string): never => {
			asked.push(text);
			const start = text.indexOf("\tloop");
			throw Object.assign(new Error("refused"), {
				diagnostics: [{ range: { start }, code: "UNCLOSED_BLOCK" }],
			});
		};
		const repair = await repairDiagram(source, { mermaid, draw, unfinished: true });

		expect(repair).toMatchObject({ ok: false, source });
		expect(asked).toHaveLength(2);
	});

	it("mends a slip of a text in the drawing that closes a block", async () => {
		const { repair, asked } = await repaired(
			"flowchart TD\n\tsubgraph Back office (night)\n\t\tA[Pack (box)] --> B\n",
		);

		expect(repair).toMatchObject({
			ok: true,
			source: 'flowchart TD\n\tsubgraph "Back office (night)"\n\t\tA["Pack (box)"] --> B\nend\n',
		});
		expect(asked).toHaveLength(2);
	});

	it("does not close a note over several lines: it waits for its end", async () => {
		const { repair, asked } = await repaired(
			"stateDiagram-v2\n\tA --> B\n\tnote right of A\n\t\tImportant\n",
		);

		expect(repair).toMatchObject({ ok: false });
		expect(asked).toHaveLength(1);
	});
});

describe("a diagram that is written to its end", () => {
	it("keeps a block left open, and mends no line for it", async () => {
		const source = "flowchart TD\n\tsubgraph S\n\t\tA --> B\n";
		const { repair, asked } = await repaired(source, false);

		expect(repair).toMatchObject({ ok: false, source, changed: false });
		expect(asked).toStrictEqual([source]);
	});

	it("draws its last line, with a line end or without", async () => {
		const source = "flowchart TD\n\tA --> B\n\tB --> C";
		const { repair, asked } = await repaired(source, false);

		expect(repair).toMatchObject({ ok: true, source, changed: false });
		expect(asked).toStrictEqual([source]);
	});

	it("is an option of repairDiagram alone, not of repairMarkdown", () => {
		expect(markdownUnfinished).toBeTypeOf("function");
	});
});
