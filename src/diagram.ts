// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Repairing one diagram. Whether a repair holds shows only when Mermaid draws
// the result, so the drawing is part of the repair, and what was drawn is
// handed back: nothing has to be drawn a second time to be shown.

import { type Complaint, mend } from "./mend.ts";
import { closed, isLeftOpen, wholeLines } from "./unfinished.ts";

/**
 * What is used of Mermaid, which the caller brings: the object `createMermaid()`
 * returns has it, and so has the default export of `mermaid`.
 */
interface MermaidLike<Rendered = unknown> {
	/** Mermaid's name for the kind of diagram a source is. */
	detectType: (text: string) => string;
	/** The drawing of a source, under a name Mermaid writes into it. */
	render: (id: string, text: string) => PromiseLike<Rendered>;
}

/**
 * A drawing function of the caller's own. For a source that cannot be drawn
 * it throws what Mermaid throws.
 */
type Draw<Drawing> = (source: string) => Drawing | PromiseLike<Drawing>;

/** Repairing with Mermaid's own `render` as the drawing. */
interface RenderOptions<Rendered> {
	mermaid: MermaidLike<Rendered>;
	draw?: undefined;
}

/** Repairing with a drawing function of the caller's own, whose drawings are the ones handed back. */
interface DrawOptions<Drawing> {
	mermaid: Pick<MermaidLike, "detectType">;
	draw: Draw<Drawing>;
}

/** Repairing a diagram that is still being written. */
interface Unfinished {
	/**
	 * The source is not written to its end yet. A last line without its line
	 * end is left out, and so is a block that has only just been opened; the
	 * blocks the text is still in are closed.
	 */
	unfinished?: boolean;
}

/** A diagram Mermaid drew, as it was given or repaired. */
interface DrawnDiagram<Drawing> {
	ok: true;
	/** The source that was drawn: the one given, or that one with its slips repaired. */
	source: string;
	/** Whether `source` is another text than the one given. */
	changed: boolean;
	/** What drawing `source` returned. */
	drawing: Drawing;
}

/** A diagram Mermaid cannot draw, repaired or not. */
interface RefusedDiagram {
	ok: false;
	/** The source as it was given. */
	source: string;
	changed: false;
	/** What was thrown for the source as it was given. */
	error: unknown;
}

/** What became of a diagram. */
type DiagramRepair<Drawing> = DrawnDiagram<Drawing> | RefusedDiagram;

/**
 * The most texts of one diagram that are drawn, the source as it was given
 * among them. Every text after the first has the lines mended that Mermaid
 * complained of in the one before: the slips seen take four texts at most.
 */
const ROUNDS = 8;

/**
 * A name for a drawing, the same one for the same source, so that a source
 * drawn twice gives the same drawing to the letter.
 */
function nameOf(source: string): string {
	let sum = 0;
	for (const character of source) {
		// Below 2 ** 53 at every step.
		sum = (sum * 31 + (character.codePointAt(0) ?? 0)) % 4_294_967_291;
	}
	return `mermaid-repair-${sum.toString(36)}`;
}

function isComplaint(value: unknown): value is Complaint {
	const range: unknown = (value as { range?: unknown } | null)?.range;
	return typeof (range as { start?: unknown } | null)?.start === "number";
}

/** What Mermaid complained of, if this is an error of Mermaid's. */
function complaintsIn(error: unknown): Complaint[] {
	const diagnostics: unknown = (error as { diagnostics?: unknown } | null)?.diagnostics;
	return Array.isArray(diagnostics) ? diagnostics.filter((value) => isComplaint(value)) : [];
}

/** The drawing function the options ask for. */
function drawingWith<Drawing>(
	options: RenderOptions<Drawing> | DrawOptions<Drawing>,
): Draw<Drawing> {
	if (options.draw) {
		return options.draw;
	}
	const { mermaid } = options;
	return (source) => mermaid.render(nameOf(source), source);
}

/**
 * Repair a diagram: draw its source, the lines Mermaid would misread mended,
 * and mend what Mermaid complains of until it is drawn or nothing is left to
 * mend. The drawing is handed back with the source it was made from. Of a
 * source that is `unfinished`, what there is of it is drawn.
 */
async function repairDiagram<Rendered>(
	source: string,
	options: RenderOptions<Rendered> & Unfinished,
): Promise<DiagramRepair<Rendered>>;
async function repairDiagram<Drawing>(
	source: string,
	options: DrawOptions<Drawing> & Unfinished,
): Promise<DiagramRepair<Drawing>>;
async function repairDiagram<Drawing>(
	source: string,
	options: (RenderOptions<Drawing> | DrawOptions<Drawing>) & Unfinished,
): Promise<DiagramRepair<Drawing>> {
	const draw = drawingWith(options);
	const unfinished = options.unfinished === true;
	// What there is to draw: of a source still being written, its whole lines.
	const given = unfinished ? wholeLines(source) : source;
	/** What drawing each text threw. */
	const refused = new Map<string, unknown>();
	const drawn = async (text: string): Promise<DrawnDiagram<Drawing> | undefined> => {
		try {
			return { ok: true, source: text, changed: text !== source, drawing: await draw(text) };
		} catch (error) {
			refused.set(text, error);
			return undefined;
		}
	};
	try {
		const kind = options.mermaid.detectType(given);
		let text = mend(given, kind);
		// Where the first text is not the source as it was given, that one is drawn last.
		const rounds = text === given ? ROUNDS : ROUNDS - 1;
		// The blocks left open are closed once: Mermaid names all of them at once.
		let open = unfinished;
		while (!refused.has(text) && refused.size < rounds) {
			// oxlint-disable-next-line no-await-in-loop -- what is mended next is what this drawing complains of
			const diagram = await drawn(text);
			if (diagram) {
				return diagram;
			}
			const complaints = complaintsIn(refused.get(text));
			const leftOpen = complaints.filter((complaint) => isLeftOpen(complaint));
			if (open && leftOpen.length > 0) {
				text = closed(text, leftOpen);
				open = false;
			}
			// A block left open is no slip of a text: its line is not mended for it.
			text = mend(
				text,
				kind,
				complaints.filter((complaint) => !isLeftOpen(complaint)),
			);
		}
	} catch (error) {
		// Mermaid does not know what kind of diagram this is.
		return { ok: false, source, changed: false, error };
	}
	// What Mermaid would misread was mended before anything was drawn. Where
	// that led nowhere, the source as it was given may still draw.
	const asGiven = refused.has(given) ? undefined : await drawn(given);
	return asGiven ?? { ok: false, source, changed: false, error: refused.get(given) };
}

export { repairDiagram };
export type {
	DiagramRepair,
	Draw,
	DrawnDiagram,
	DrawOptions,
	MermaidLike,
	RefusedDiagram,
	RenderOptions,
	Unfinished,
};
