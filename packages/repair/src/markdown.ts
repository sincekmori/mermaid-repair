// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// The Mermaid diagrams in a Markdown text, such as a model's reply: found in
// it, and repaired where they stand.

import { fromMarkdown } from "mdast-util-from-markdown";

import {
	type DiagramRepair,
	type DrawOptions,
	type RenderOptions,
	repairDiagram,
} from "./diagram.ts";
import { contentOf } from "./mend.ts";

/** The first line of a diagram, which names its kind. */
const FIRST_LINE =
	/(?:(?:graph|flowchart) +(?:TB|TD|BT|RL|LR)\b.*|(?:sequence|class|state|er)Diagram(?:-v2)?|quadrantChart|gantt|mindmap|timeline|journey|gitGraph:?|pie(?: showData)?(?: title .*)?|xychart(?:-beta)?(?: horizontal)?) *\r?\n/u;

/**
 * Front matter as Mermaid reads it, by the keys it knows. Mermaid draws a
 * diagram below any text between two `---` lines and drops that text without a
 * word, so prose between two rules must not be taken for it.
 */
const FRONT_MATTER =
	/---[ \t]*\r?\n(?:title|config|displayMode):.*\r?\n(?:(?:(?:title|config|displayMode):|[ \t]).*\r?\n|\r?\n)*---[ \t]*\r?\n/u;

/**
 * A diagram's source without the fence that would say so: models leave it out
 * at times. It begins the text or stands below an empty line, and reaches to
 * the end of the text. Above its first line it may have front matter, lines of
 * `%%`, such as a directive `%%{init: …}%%` or a comment, and empty lines.
 * Every line below the first is indented, and there is one — prose would not be.
 */
const BARE_DIAGRAM = new RegExp(
	[
		String.raw`(?<=^|(?:^|\n)[ \t]*\r?\n)(?=\S)`,
		`(?:${FRONT_MATTER.source})?`,
		String.raw`(?:(?:%%.*|[ \t]*)\r?\n)*`,
		FIRST_LINE.source,
		String.raw`(?:[ \t]*\r?\n)*[ \t]+\S.*(?:\r?\n(?:[ \t].*)?)*$`,
	].join(""),
	"u",
);

/** A fence, or what may be one: a text with a fence says itself what is a diagram. */
const FENCE = /```|^ {0,3}~~~/mu;

/** The line end of a text: Windows's, or the one of everywhere else. */
function lineEndOf(text: string): string {
	return text.includes("\r\n") ? "\r\n" : "\n";
}

/**
 * The text with the fence its diagram may lack. One that is never closed
 * reaches to the end of the text, so this holds for a text that is still being
 * written, too.
 */
function withFence(text: string): string {
	return FENCE.test(text)
		? text
		: text.replace(BARE_DIAGRAM, (diagram) => `\`\`\`mermaid${lineEndOf(text)}${diagram}`);
}

/** Repairing each diagram with a function of the caller's own, such as one that keeps what it has drawn. */
interface RepairOptions<Drawing> {
	repair: (source: string) => DiagramRepair<Drawing> | PromiseLike<DiagramRepair<Drawing>>;
}

/** What became of a Markdown text and of the diagrams in it. */
interface MarkdownRepair<Drawing> {
	/**
	 * The text with every diagram written as it was drawn. Nothing else of it
	 * changes: it is the text given where no diagram had to.
	 */
	markdown: string;
	/** What became of each diagram, in the order they stand in the text. */
	diagrams: DiagramRepair<Drawing>[];
}

type Block = ReturnType<typeof fromMarkdown>["children"][number];
type Code = Extract<Block, { type: "code" }>;

/** The blocks of Mermaid code among these and inside of them. */
function diagramsIn(blocks: Block[]): Code[] {
	return blocks.flatMap((block) => {
		if (block.type === "code") {
			return block.lang === "mermaid" ? [block] : [];
		}
		return "children" in block ? diagramsIn(block.children) : [];
	});
}

/**
 * A source as it stands in a text, every line on the margin that a list or a
 * quote around it has.
 */
function onMargin(source: string, margin: string): string {
	return source
		.split("\n")
		.map((line) => {
			const text = contentOf(line);
			return (text ? margin + text : margin.trimEnd()) + line.slice(text.length);
		})
		.join("\n");
}

/** The text with the source of one of its diagrams written anew. */
function rewritten(text: string, { value, position }: Code, source: string): string {
	const [start, end] = [position?.start.offset, position?.end.offset];
	if (start === undefined || end === undefined) {
		return text;
	}
	const margin = text
		.slice(text.lastIndexOf("\n", start - 1) + 1, start)
		.replaceAll(/[^\s>]/gu, " ");
	const block = text
		.slice(start, end)
		.replace(onMargin(value, margin), () => onMargin(source, margin));
	return text.slice(0, start) + block + text.slice(end);
}

/** The function that repairs each diagram, as the options ask for it. */
function repairingWith<Drawing>(
	options: RenderOptions<Drawing> | DrawOptions<Drawing> | RepairOptions<Drawing>,
): RepairOptions<Drawing>["repair"] {
	if ("repair" in options) {
		return options.repair;
	}
	return options.draw
		? (source): Promise<DiagramRepair<Drawing>> => repairDiagram(source, options)
		: (source): Promise<DiagramRepair<Drawing>> => repairDiagram(source, options);
}

/**
 * Repair the diagrams of a Markdown text, each as `repairDiagram` does, and
 * write them into the text as they were drawn. A diagram that cannot be drawn
 * stays as it is, and so does everything that is no diagram. A text that is
 * nothing but a diagram's source gets the fence it lacks, if it draws.
 */
async function repairMarkdown<Rendered>(
	markdown: string,
	options: RenderOptions<Rendered>,
): Promise<MarkdownRepair<Rendered>>;
async function repairMarkdown<Drawing>(
	markdown: string,
	options: DrawOptions<Drawing> | RepairOptions<Drawing>,
): Promise<MarkdownRepair<Drawing>>;
async function repairMarkdown<Drawing>(
	markdown: string,
	options: RenderOptions<Drawing> | DrawOptions<Drawing> | RepairOptions<Drawing>,
): Promise<MarkdownRepair<Drawing>> {
	const fenced = withFence(markdown);
	// No text without the word has a diagram: most are not even read as Markdown.
	const blocks = fenced.includes("mermaid") ? diagramsIn(fromMarkdown(fenced).children) : [];
	const repair = repairingWith(options);
	const repairs = await Promise.all(
		blocks.map(async (block) => ({ block, diagram: await repair(block.value) })),
	);
	const diagrams = repairs.map(({ diagram }) => diagram);
	let repaired = fenced;
	// From the last one to the first, so that the places of the others hold.
	for (const { block, diagram } of repairs.toReversed()) {
		if (diagram.ok) {
			repaired = rewritten(repaired, block, diagram.source);
		}
	}
	if (fenced === markdown) {
		return { markdown: repaired, diagrams };
	}
	// The fence was missing: it is given only to what is a diagram for Mermaid, too.
	const closed = `${repaired}${repaired.endsWith("\n") ? "" : lineEndOf(markdown)}\`\`\``;
	return { markdown: diagrams.at(0)?.ok === true ? closed : markdown, diagrams };
}

export { repairMarkdown, withFence };
export type { MarkdownRepair, RepairOptions };
