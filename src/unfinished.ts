// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// A diagram that is still being written. Its last line may be half a line, a
// block it has just opened has nothing in it yet, and the blocks it is in are
// not closed. None of that is a slip: it is left out or closed, so that what
// there is can be drawn.

import { type Complaint, contentOf } from "./mend.ts";

/**
 * Mermaid's names for a block that is still open where the text ends: a
 * subgraph, a `loop` or an `alt`, the body of a class, a namespace, a
 * composite state.
 */
const LEFT_OPEN = new Set([
	"UNCLOSED_SUBGRAPH",
	"UNCLOSED_BLOCK",
	"UNCLOSED_BODY",
	"UNCLOSED_NAMESPACE",
	"UNCLOSED_COMPOSITE",
]);

/** Whether a complaint is of a block left open, and of no text. */
function isLeftOpen({ code }: Complaint): boolean {
	return code !== undefined && LEFT_OPEN.has(code);
}

/**
 * The lines of a source that are written to their end: all of it up to its
 * last line end. What follows that may be half a line.
 */
function wholeLines(source: string): string {
	return source.slice(0, source.lastIndexOf("\n") + 1);
}

/**
 * The text, which ends with a line end, with the blocks closed that Mermaid
 * said are left open. A block opened in the last line has nothing in it yet,
 * and is left out. What a `{` opened a `}` closes, and `end` everything else.
 */
function closed(text: string, open: readonly Complaint[]): string {
	const lineEnd = text.endsWith("\r\n") ? "\r\n" : "\n";
	const lines = text
		.split("\n")
		.slice(0, -1)
		.map((line) => contentOf(line));
	const openers = new Set(
		open.map(({ range }) => text.slice(0, range.start).split("\n").length - 1),
	);
	// The last line that has something of the diagram: after it, there are only
	// empty lines and blocks that were opened.
	const written = lines.findLastIndex((line, i) => line.trim() !== "" && !openers.has(i)) + 1;
	// The block opened last is closed first.
	const closers = lines
		.slice(0, written)
		.flatMap((line, i) => (openers.has(i) ? [line.trimEnd().endsWith("{") ? "}" : "end"] : []))
		.toReversed();
	return [...lines.slice(0, written), ...closers].map((line) => line + lineEnd).join("");
}

export { closed, isLeftOpen, wholeLines };
