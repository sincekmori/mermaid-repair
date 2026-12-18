// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Mending the slip models make in Mermaid's syntax. It is nearly always the
// same one: a text holds a character that means something to Mermaid — a
// bracket, a colon — and stands there without the quotes it needs for that.
// So how the texts of a line are written is all that is mended. What a diagram
// says, its boxes and its arrows, is not guessed at: one that is wrong there
// stays unreadable.

/** A place in a source that Mermaid complained of: one of the `diagnostics` of the error it throws. */
interface Complaint {
	range: { start: number };
	/** Mermaid's name for what is wrong there. */
	code?: string;
}

/**
 * A line of a source split at `\n`, without the carriage return that ends it
 * where the line ends of Windows are used.
 */
function contentOf(line: string): string {
	return line.replace(/\r$/u, "");
}

/** The text in quotes, where any character is a character. */
function quoted(text: string): string {
	const bare = text.trim().replace(/^"(?<inside>.*)"$/u, "$<inside>");
	return `"${bare.replaceAll(/\\?"/gu, "#quot;")}"`;
}

/**
 * The text with some of its characters written as their codes, for where
 * Mermaid knows no quotes.
 */
function coded(text: string, characters: RegExp): string {
	return text.replaceAll(characters, (character) => `#${character.codePointAt(0)};`);
}

/**
 * The line with what stands between its `syntax` in quotes, numbers aside.
 * `syntax` captures all that it matches. What a line is indented by stays
 * before the quotes.
 */
function quotedBetween(line: string, syntax: RegExp): string {
	return line
		.split(syntax)
		.map((part, i) =>
			i % 2 === 1 || /^[\s\d.-]*$/u.test(part) ? part : part.replace(/\S.*$/u, quoted),
		)
		.join("");
}

/**
 * What makes a box of a text, in a flowchart and in a mindmap. The longer ones
 * come first: `((` is not a `(` with another one in its text.
 */
const FLOWCHART_BOXES = String.raw`((( ))) | (( )) | ([ ]) | ( ) | [[ ]] | [( )] | {{ }} | { } | [/ /] | [/ \] | [\ /] | [\ \] | [ ]`;
const MINDMAP_BOXES = "(( )) | )) (( | ( ) | ) ( | {{ }} | [ ]";

/** A pattern for a text in any of these boxes. */
function boxed(boxes: string, text: string): string {
	return boxes
		.split(" | ")
		.map((box) => box.replaceAll(/[^ ]/gu, String.raw`\$&`).replace(" ", `(${text})`))
		.join("|");
}

/** A text whose own brackets and quotes are all in pairs. */
const PAIRED = String.raw`(?:"[^"]*"|\([^()[\]{}]*\)|\[[^()[\]{}]*\]|\{[^()[\]{}]*\}|[^"()[\]{}])+?`;

/**
 * The texts of a flowchart's line: in a box, up to the bracket after which the
 * box can be over, whatever is in between, and on an arrow.
 */
const FLOWCHART_TEXT = new RegExp(
	String.raw`(?<=[\p{L}\p{N}_])(?:${boxed(FLOWCHART_BOXES, PAIRED)}|${boxed(FLOWCHART_BOXES, ".+?")})` +
		String.raw`(?=\s*(?:$|[;&]|:::|[<xo]?(?:--|==|-\.|~~~)))|\|([^|]+)\|`,
	"gu",
);

const SUBGRAPH =
	/^(?<keyword>\s*subgraph\s+)(?:(?<id>[\p{L}\p{N}_-]+\s*\[)(?<title>.+)(?<end>\]\s*)|(?<name>.+))$/u;

function flowchart(line: string): string {
	const { keyword, id = "", title, end = "", name = "" } = SUBGRAPH.exec(line)?.groups ?? {};
	if (keyword !== undefined) {
		return keyword + id + quoted(title ?? name) + end;
	}
	return line.replaceAll(FLOWCHART_TEXT, (whole: string, ...texts: (string | undefined)[]) => {
		const text = texts.find((found) => found !== undefined) ?? "";
		return whole.replace(text, () => quoted(text));
	});
}

const MINDMAP_BOX = new RegExp(String.raw`^\s*[\w-]*(?:${boxed(MINDMAP_BOXES, PAIRED)})\s*$`, "u");

/** A line of a mindmap is one text, with or without a box around it. */
function mindmap(line: string): string {
	const [, ...texts] = MINDMAP_BOX.exec(line) ?? [];
	const text = texts.find(Boolean) ?? line;
	return line.replace(text, () => coded(text, /["()[\]{}]/gu));
}

/**
 * A message or a note of a sequence diagram — or, indented as they are, a line
 * of text that belongs to the one above it, where Mermaid wants all of it on
 * one.
 */
function sequence(line: string): string {
	// What is no part of a text here: the `#` of a comment, the colon of a time,
	// a semicolon with more of the text after it.
	const text = coded(line, /#(?!\w+;)|(?<=\d):(?=\d\d)|(?<!#\w+);(?=.*\S)/gu);
	return /^\S|^\s*(?:[a-z]|Note\s)|-[->x)]/u.test(line) ? text : `<br>${text.trim()}`;
}

interface Rules {
	/** A line with its texts written as Mermaid needs them. */
	mended: (line: string) => string;
	/** The lines Mermaid misreads without a word. */
	misread?: RegExp;
}

/** The kinds of diagram a slip was seen in, by Mermaid's names for them. */
const KINDS: Record<string, Rules | undefined> = {
	"flowchart-v2": { mended: flowchart },
	quadrantChart: {
		mended: (line) =>
			quotedBetween(line, /(?<syntax>^\s*(?:[xy]-axis|quadrant-\d)\s+|\s*-->\s*|\s*:\s*\[.*$)/u),
	},
	xychart: {
		mended: (line) =>
			quotedBetween(
				line,
				/^\s*title\s/u.test(line)
					? /(?<syntax>^\s*title\s+)/u
					: /(?<syntax>^\s*(?:[xy]-axis|bar|line)\s+|\s*-?[\d.]+\s*-->.*$|\s*[[\],]\s*)/u,
			),
	},
	timeline: { mended: (line) => coded(line, /(?<=\d):(?=\d\d)/gu) },
	// Of `Costs (2026)` only "2026" is left, in a round box: before its first
	// bracket is more than the one word that can name a box.
	mindmap: {
		mended: mindmap,
		misread: /^\s*(?!\s|::|[\w-]*[([{)]).*[([{].*[^"][)\]}]\s*$/u,
	},
	// Of the task `Draft: text` only "Draft" is left. A task's name is over at the
	// colon that has a space before it.
	gantt: {
		mended: (line) => line.replace(/^.*?\S(?=\s+:)/u, (name) => coded(name, /:/gu)),
		misread: /:.*\s:/u,
	},
	// Of the message `See #7` only "See" is left: a `#` begins a comment there,
	// if not a colour.
	sequence: {
		mended: sequence,
		misread: /^(?!\s*(?:#|%%|rect\b|box\b)).*#(?!\w+;)/u,
	},
};

/**
 * The diagram with the lines mended that Mermaid complained of, or would
 * misread.
 */
function mend(source: string, kind: string, complaints: readonly Complaint[] = []): string {
	const rules = KINDS[kind];
	if (!rules) {
		return source;
	}
	const { mended, misread } = rules;
	const wrong = new Set(
		complaints.map(({ range }) => source.slice(0, range.start).split("\n").length - 1),
	);
	const lines = source.split("\n");
	// Above the line that names its kind, a diagram has its settings, such as
	// `sequence:`. The kind is compared as text: it is no pattern.
	const start = lines.findIndex((line) => {
		const rest = line.trimStart();
		return rest.startsWith(kind) && !/^\w*:/u.test(rest.slice(kind.length));
	});
	return (
		lines
			.map((line, i) => {
				const text = contentOf(line);
				return wrong.has(i) || (i > start && misread?.test(text) === true)
					? mended(text) + line.slice(text.length)
					: line;
			})
			.join("\n")
			// What goes on from the line above is on one line with it again.
			.replaceAll(/\r?\n<br>/gu, "<br>")
	);
}

export { contentOf, mend };
export type { Complaint };
