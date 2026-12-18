// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Markdown texts put together at random, the same ones on every run, to see
// what no single example shows: that a repair touches nothing but diagrams.

import { fromMarkdown } from "mdast-util-from-markdown";
import type { RenderResult } from "mermaid";
import { describe, expect, it } from "vitest";

import { type MarkdownRepair, repairMarkdown, withFence } from "../src/index.ts";
import { draws, mermaid } from "./helpers/mermaid.ts";

/** Whole numbers below `below`, the same ones for the same seed. */
function dice(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (state * 48_271) % 2_147_483_647;
		return state % below;
	};
}

const DIAGRAMS = [
	// Sound.
	"flowchart LR\n\tA[Start] --> B[End]",
	"sequenceDiagram\n\tAnn->>Ben: Hello\n\tBen-->>Ann: Hi",
	'pie title Pets\n\t"Dogs" : 3\n\t"Cats" : 2',
	// Refused as they are, and repaired.
	"flowchart TD\n\tA[Receive order (web)] --> B[Pack]\n\n\tB --> C[Ship (by noon)]",
	"flowchart TD\n\tsubgraph Back office (night shift)\n\t\tP --> Q\n\tend",
	"sequenceDiagram\n\tAnn->>Ben: Call at 10:30; bring the list\n\t\tThe long one.",
	"timeline\n\ttitle Day one\n\t09:30 : Kickoff\n\t13:00 : Review",
	"xychart-beta\n\ttitle Sales (2027)\n\tx-axis [Q1 (est), Q2]\n\tbar [20, 45]",
	"quadrantChart\n\tx-axis Low --> High\n\ty-axis Bad --> Good\n\tTea (green): [0.2, 0.7]",
	// Drawn with a part of the text missing, and repaired.
	"mindmap\n\troot((Launch))\n\t\tBudget (2027)\n\t\tRisks",
	"gantt\n\tdateFormat YYYY-MM-DD\n\tPhase 1: design :a1, 2027-01-04, 5d",
	"sequenceDiagram\n\tAnn->>Ben: Reopen ticket #42 please",
	// Beyond repair.
	"flowchart TD\n\tA[Start] -->\n\t--> B",
	"not a diagram at all (really)",
	"",
];

const PROSE = [
	"Here is the diagram you asked for.",
	"A mermaid diagram follows: A[Start (now)] --> B.",
	"Use `flowchart TD` for this; the time is 10:30.",
	"# Overview",
	"- one (first)\n- two #2",
	"> a quote: with a colon",
	"```js\nconst a = [b (c)];\n```",
	"```\nflowchart TD\n\tA[x (y)] --> B\n```",
	// The source of a diagram further up, word for word, where it is no diagram.
	"```text\nflowchart TD\n\tA[Receive order (web)] --> B[Pack]\n\n\tB --> C[Ship (by noon)]\n```",
	"timeline\n\ttitle Day one\n\t09:30 : Kickoff\n\t13:00 : Review",
	"    flowchart TD\n    \tA[x (y)] --> B",
	"| a | b |\n| - | - |\n| 1 (one) | 2 |",
	"***",
];

const FENCES = ["```", "```", "````", "~~~"];
const INFOS = ["mermaid", "mermaid", "mermaid ", "mermaid title", " mermaid"];
/** What a block is put inside of: the margin of its first line and of the others. */
const MARGINS = [
	["", ""],
	["", ""],
	["- ", "  "],
	["1. ", "   "],
	["> ", "> "],
	["> - ", ">   "],
	["- > ", "  > "],
	["  ", "  "],
];

/** A block as it stands on a margin. */
function onMargin(block: string, [first, others]: string[]): string {
	return block
		.split("\n")
		.map((line, i) => (i === 0 ? first : others) + line)
		.map((line) => (line.trim() === "" ? line.trimEnd() : line))
		.join("\n");
}

/** A Markdown text of a few blocks, some of them diagrams. */
function randomText(seed: number): string {
	const roll = dice(seed);
	const pick = <Item>(items: Item[]): Item => items[roll(items.length)];
	const blocks = Array.from({ length: 1 + roll(5) }, () => {
		const fence = pick(FENCES);
		const block = roll(5) < 3 ? `${fence}${pick(INFOS)}\n${pick(DIAGRAMS)}\n${fence}` : pick(PROSE);
		return onMargin(block, pick(MARGINS));
	});
	// At times the last fence is never closed, or the text ends without a line break.
	const text = blocks.join("\n\n");
	return roll(8) === 0
		? text.replace(/\n[\s>]*(?:`{3,}|~{3,})$/u, "")
		: `${text}${pick(["", "\n"])}`;
}

type Node = ReturnType<typeof fromMarkdown>["children"][number];
type Code = Extract<Node, { type: "code" }>;

/** The Mermaid diagrams of a text, as a Markdown reader finds them. */
function diagramsOf(markdown: string): Code[] {
	const within = (nodes: Node[]): Code[] =>
		nodes.flatMap((node) => {
			if (node.type === "code") {
				return node.lang === "mermaid" ? [node] : [];
			}
			return "children" in node ? within(node.children) : [];
		});
	return within(fromMarkdown(markdown).children);
}

/** The text with the lines of every diagram's source left out: all that a repair may not touch. */
function outside(markdown: string): string {
	const lines = markdown.split("\n");
	for (const { position } of diagramsOf(markdown).toReversed()) {
		const first = position?.start.line ?? 0;
		const last = position?.end.line ?? 0;
		const closed = last > first && /^[\s>]*(?:`{3,}|~{3,})\s*$/u.test(lines[last - 1] ?? "");
		lines.splice(first, (closed ? last - 1 : last) - first, "(a diagram)");
	}
	return lines.join("\n");
}

/**
 * A text as it is read: one that is nothing but a diagram's source stands in
 * the fence it lacks. The one such source here draws once it is repaired.
 */
function read(text: string): string {
	return withFence(text) === text ? text : `${withFence(text)}\n\`\`\``;
}

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

/** A text and what its repair made of it. */
interface Repaired {
	text: string;
	repair: MarkdownRepair<RenderResult>;
}

/** Every text, repaired. */
function repairedTexts(): Promise<Repaired[]> {
	return Promise.all(
		SEEDS.map(async (seed) => {
			const text = randomText(seed);
			return { text, repair: await repairMarkdown(text, { mermaid }) };
		}),
	);
}

/** The sources of a text's diagrams. */
function valuesOf(markdown: string): string[] {
	return diagramsOf(markdown).map(({ value }) => value);
}

/** The sources of the diagrams of these texts: before the repair, after it, and as the repair says they are. */
function sourcesOf(texts: Repaired[]): { before: string[]; after: string[]; said: string[] } {
	return {
		before: texts.flatMap(({ text }) => valuesOf(read(text))),
		after: texts.flatMap(({ repair }) => valuesOf(repair.markdown)),
		said: texts.flatMap(({ repair }) => repair.diagrams.map(({ source }) => source)),
	};
}

describe("repairing Markdown texts put together at random", () => {
	it("has texts of every kind to repair", () => {
		const texts = SEEDS.map((seed) => randomText(seed));
		const counts = texts.map((text) => diagramsOf(text).length);

		expect(new Set(texts).size).toBeGreaterThan(290);
		expect(counts.filter((count) => count === 0).length).toBeGreaterThan(20);
		expect(counts.filter((count) => count > 1).length).toBeGreaterThan(100);
	});

	it("changes nothing outside the diagrams", async () => {
		const texts = await repairedTexts();
		const touched = texts.filter(
			({ text, repair }) => outside(repair.markdown) !== outside(read(text)),
		);

		expect(touched).toStrictEqual([]);
		expect(texts.filter(({ text, repair }) => repair.markdown !== text).length).toBeGreaterThan(
			100,
		);
	});

	it("leaves every diagram either as it was or as it was drawn", async () => {
		const { before, after, said } = sourcesOf(await repairedTexts());
		const wrong = after.filter((value, i) => ![before[i], said[i]].includes(value));
		const written = after.filter((value, i) => value !== before[i]);
		const drawn = await Promise.all(written.map((value) => draws(value)));

		expect(after).toHaveLength(before.length);
		expect(said).toHaveLength(before.length);
		expect(wrong).toStrictEqual([]);
		expect(written.length).toBeGreaterThan(200);
		expect(drawn).not.toContain(false);
	});
});
