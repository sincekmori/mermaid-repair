// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

import type { RenderResult } from "mermaid";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import {
	type DiagramRepair,
	type MarkdownRepair,
	repairDiagram,
	repairMarkdown,
	withFence,
} from "../src/index.ts";
import { counted, mermaid } from "./helpers/mermaid.ts";
import { BEYOND_REPAIR, crlf, REPAIRED, SLIP, SOUND } from "./helpers/slips.ts";

/** A diagram's source as a block of Mermaid code. */
function fenced(source: string, fence = "```"): string {
	return [`${fence}mermaid`, source, fence].join("\n");
}

/** A repair function of the caller's own that keeps what it has repaired. */
function keeping(): (source: string) => Promise<DiagramRepair<RenderResult>> {
	const kept = new Map<string, Promise<DiagramRepair<RenderResult>>>();
	return (source) => {
		const diagram = kept.get(source) ?? repairDiagram(source, { mermaid });
		kept.set(source, diagram);
		return diagram;
	};
}

/** A repair function of the caller's own that knows one slip, and writes what it likes for it. */
function swapping(source: string): DiagramRepair<undefined> {
	return source === SLIP
		? { ok: true, source: "flowchart TD\n\tA --> B", changed: true, drawing: undefined }
		: { ok: false, source, changed: false, error: undefined };
}

describe("the fence a diagram may lack", () => {
	it("is given to a text that is a diagram's source and nothing else", () => {
		expect(withFence(SLIP)).toBe(`\`\`\`mermaid\n${SLIP}`);
	});

	it("is given to a source that is still being written", () => {
		expect(withFence("sequenceDiagram\n\tAnn->>Ben: Hel")).toBe(
			"```mermaid\nsequenceDiagram\n\tAnn->>Ben: Hel",
		);
	});

	it.for([
		"graph TD",
		"flowchart TB",
		"flowchart TD",
		"flowchart BT",
		"flowchart RL",
		"flowchart LR",
		"sequenceDiagram",
		"classDiagram",
		"stateDiagram",
		"stateDiagram-v2",
		"erDiagram",
		"quadrantChart",
		"gantt",
		"mindmap",
		"timeline",
		"journey",
		"gitGraph",
		"gitGraph:",
		"pie",
		"pie showData",
		"pie title Pets",
		"xychart",
		"xychart-beta",
		"xychart-beta horizontal",
	])("is given to a diagram whose first line is %s", (first) => {
		expect(withFence(`${first}\n\tA`)).toBe(`\`\`\`mermaid\n${first}\n\tA`);
	});

	it.for([
		["front matter", "---\nconfig:\n  theme: forest\n---\nflowchart TD\n\tA"],
		["a directive", "%%{init: {'theme': 'forest'}}%%\nflowchart TD\n\tA"],
		[
			"front matter, a comment and an empty line",
			"---\ntitle: Steps\n---\n%% steps\n\nflowchart TD\n\tA",
		],
	])("is given to a diagram with %s above its first line", ([, source]) => {
		expect(withFence(source)).toBe(`\`\`\`mermaid\n${source}`);
	});

	it.for([
		["prose", "The plan has two steps.\n\n", "flowchart TD\n\tA"],
		["prose and a directive", "The plan.\n\n", "%%{init: {}}%%\nflowchart TD\n\tA"],
		["prose and front matter", "The plan.\n\n", "---\ntitle: Steps\n---\nflowchart TD\n\tA"],
		["prose between two rules", "---\n\nThe plan.\n\n---\n\n", "flowchart TD\n\tA"],
	])("is given to a diagram below %s, and to nothing above it", ([, above, source]) => {
		expect(withFence(`${above}${source}`)).toBe(`${above}\`\`\`mermaid\n${source}`);
	});

	it.for([
		["front matter that is not closed yet", "---\nconfig:\n  theme: forest\n"],
		["front matter whose diagram has not begun yet", "---\nconfig:\n  theme: forest\n---\n"],
		["front matter above prose", "---\ntitle: Plan\n---\nThe plan has two steps.\n"],
		["a diagram right below a line of prose", "The plan:\nflowchart TD\n\tA"],
		["prose", "A flowchart shows the steps.\nIt has two of them."],
		["prose below a line that could begin a diagram", "flowchart TD\nis how a flowchart begins."],
		["a first line alone", "flowchart TD\n"],
		["a text with a fence", fenced(SLIP)],
		["a diagram with a fence below it", "flowchart TD\n\tA --> B\n\t```"],
		["a diagram in a fence of tildes", "~~~\n\nflowchart TD\n\tA"],
		["a text with a diagram and more", `${SLIP}\n\nThat is the flow.`],
	])("is not given to %s", ([, text]) => {
		expect(withFence(text)).toBe(text);
	});
});

describe("repairing the diagrams of a Markdown text", () => {
	it("hands back a text without a diagram as it is, and asks for no repair", async () => {
		const text =
			"# Plan\n\nNo diagram here, only the word mermaid.\n\n```js\nlet a = [b (c)];\n```\n";
		const repair = vi.fn<(source: string) => DiagramRepair<string>>();

		await expect(repairMarkdown(text, { repair })).resolves.toStrictEqual({
			markdown: text,
			diagrams: [],
		});
		expect(repair).not.toHaveBeenCalled();
	});

	it("writes a repaired diagram where it stood and changes nothing else", async () => {
		const text = `Here is the flow.\n\n${fenced(SLIP)}\n\nIt has two steps.\n`;
		const { draw, asked } = counted();
		const { markdown, diagrams } = await repairMarkdown(text, { mermaid, draw });

		expect(markdown).toBe(`Here is the flow.\n\n${fenced(REPAIRED)}\n\nIt has two steps.\n`);
		expect(diagrams).toStrictEqual([
			{
				ok: true,
				source: REPAIRED,
				changed: true,
				drawing: expect.stringContaining("<svg") as string,
			},
		]);
		expect(asked).toStrictEqual([SLIP, REPAIRED]);
	});

	it("hands back a text whose diagrams are sound as it is, each drawn once", async () => {
		const text = `${fenced(SOUND)}\n\nAnd again:\n\n${fenced(SOUND, "~~~")}\n`;
		const { draw, asked } = counted();
		const { markdown, diagrams } = await repairMarkdown(text, { mermaid, draw });

		expect(markdown).toBe(text);
		expect(diagrams).toMatchObject([
			{ ok: true, changed: false },
			{ ok: true, changed: false },
		]);
		expect(asked).toStrictEqual([SOUND, SOUND]);
	});

	it("repairs each diagram by itself and leaves one beyond repair as it is", async () => {
		const text = [fenced(SOUND), "Then:", fenced(BEYOND_REPAIR), "At last:", fenced(SLIP)].join(
			"\n\n",
		);
		const { markdown, diagrams } = await repairMarkdown(text, { mermaid });

		expectTypeOf(diagrams).toEqualTypeOf<DiagramRepair<RenderResult>[]>();

		expect(markdown).toBe(
			[fenced(SOUND), "Then:", fenced(BEYOND_REPAIR), "At last:", fenced(REPAIRED)].join("\n\n"),
		);
		expect(diagrams).toMatchObject([
			{ ok: true, source: SOUND, changed: false },
			{ ok: false, source: BEYOND_REPAIR, error: { code: "SYNTAX" } },
			{ ok: true, source: REPAIRED, changed: true },
		]);
	});

	it.for(["\n", "\r\n"])(
		"keeps a diagram on the margin of the list or the quote it stands in, with the line ends %j",
		async (lineEnd) => {
			const text = [
				"1. First, the order:",
				"",
				"   ```mermaid",
				"   flowchart TD",
				"   \tA[Receive order (web)] --> B[Pack]",
				"",
				"   \tB --> C[Ship (by noon)]",
				"   ```",
				"",
				"> Then the day:",
				">",
				"> ```mermaid",
				"> timeline",
				"> \t09:30 : Kickoff",
				"> ```",
			].join(lineEnd);
			const { markdown } = await repairMarkdown(text, { mermaid });

			expect(markdown).toBe(
				[
					"1. First, the order:",
					"",
					"   ```mermaid",
					"   flowchart TD",
					'   \tA["Receive order (web)"] --> B["Pack"]',
					"",
					'   \tB --> C["Ship (by noon)"]',
					"   ```",
					"",
					"> Then the day:",
					">",
					"> ```mermaid",
					"> timeline",
					"> \t09#58;30 : Kickoff",
					"> ```",
				].join(lineEnd),
			);
		},
	);

	it("leaves code alone that is no Mermaid diagram, whatever it looks like", async () => {
		const text = [
			"```text",
			SLIP,
			"```",
			"",
			"````markdown",
			fenced(SLIP),
			"````",
			"",
			`    ${fenced(SLIP).replaceAll("\n", "\n    ")}`,
		].join("\n");

		await expect(repairMarkdown(text, { mermaid })).resolves.toStrictEqual({
			markdown: text,
			diagrams: [],
		});
	});

	it("repairs a diagram and not the same text that stands above it as other code", async () => {
		const text = ["```text", SLIP, "```", "", fenced(SLIP), "", fenced(SLIP)].join("\n");
		const { markdown } = await repairMarkdown(text, { mermaid });

		expect(markdown).toBe(
			["```text", SLIP, "```", "", fenced(REPAIRED), "", fenced(REPAIRED)].join("\n"),
		);
	});

	it("gives a text that is nothing but a diagram's source its fence", async () => {
		const { markdown, diagrams } = await repairMarkdown(SLIP, { mermaid });

		expect(markdown).toBe(fenced(REPAIRED));
		expect(diagrams).toMatchObject([{ ok: true, source: REPAIRED, changed: true }]);
		await expect(repairMarkdown(`${SOUND}\n`, { mermaid })).resolves.toMatchObject({
			markdown: fenced(SOUND),
		});
	});

	it("gives a diagram below prose its fence and leaves the prose as it is", async () => {
		const { markdown } = await repairMarkdown(`The plan (short):\n\n${SLIP}`, { mermaid });

		expect(markdown).toBe(`The plan (short):\n\n${fenced(REPAIRED)}`);
	});

	it("gives a diagram's source with the line ends of Windows a fence with them too", async () => {
		const { markdown } = await repairMarkdown(crlf(SLIP), { mermaid });

		expect(markdown).toBe(crlf(fenced(REPAIRED)));
	});

	it("gives no fence to a text Mermaid cannot draw", async () => {
		const { markdown, diagrams } = await repairMarkdown(BEYOND_REPAIR, { mermaid });

		expect(markdown).toBe(BEYOND_REPAIR);
		expect(diagrams).toMatchObject([{ ok: false, source: BEYOND_REPAIR }]);
	});

	it("repairs with the caller's own function, which is asked once for each diagram", async () => {
		const repair = vi.fn<(source: string) => Promise<DiagramRepair<RenderResult>>>(keeping());
		const text = `${fenced(SLIP)}\n\n${fenced(SOUND)}\n`;
		const first = await repairMarkdown(text, { repair });
		const second = await repairMarkdown(text, { repair });

		expectTypeOf(first).toEqualTypeOf<MarkdownRepair<RenderResult>>();

		expect(first.markdown).toBe(`${fenced(REPAIRED)}\n\n${fenced(SOUND)}\n`);
		expect(repair.mock.calls).toStrictEqual([[SLIP], [SOUND], [SLIP], [SOUND]]);
		// What the function kept is what is handed back: nothing was drawn again.
		expect(second.diagrams[0]).toBe(first.diagrams[0]);
	});

	it("writes what the caller's own function hands back", async () => {
		const { markdown } = await repairMarkdown(`${fenced(SLIP)}\n\n${fenced(SOUND)}`, {
			repair: swapping,
		});

		expect(markdown).toBe(`${fenced("flowchart TD\n\tA --> B")}\n\n${fenced(SOUND)}`);
	});
});
