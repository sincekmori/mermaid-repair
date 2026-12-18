// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Showing a diagram while it is written. Every line added to it makes a new
// drawing, and a drawing takes time to make: one is made at a time, of the
// latest text only, so a computer too slow for every line skips lines rather
// than falls behind. Each drawing is on show for a while before the next
// takes its place: it is looked at meanwhile.

import {
	type DiagramRepair,
	type DrawOptions,
	type RenderOptions,
	repairDiagram,
} from "mermaid-repair";

import { PLAYED_MS } from "./motion.ts";

/** A way to repair and draw a diagram. */
type Repair<T> = (source: string, unfinished: boolean) => Promise<DiagramRepair<T>>;

/** Where the drawings come from: Mermaid and a drawing function, as `repairDiagram` takes them, or a repair of your own. */
type Source<T> =
	| RenderOptions<T>
	| DrawOptions<T>
	| {
			/**
			 * Your own way to repair and draw a diagram, such as one that keeps
			 * what was drawn. `unfinished` is the option of `repairDiagram`.
			 * A rejection while the diagram is written counts as nothing to show
			 * yet; `finish` passes it on.
			 */
			repair: Repair<T>;
	  };

/** How the drawings are shown. */
interface Shown<T> {
	/** Puts a drawing on the screen. `before` is the drawing put there before it. */
	show: (drawing: T, before: T | undefined) => void;
	/** The least time a drawing is on show before the next one, in ms. 600 by default. */
	pause?: number;
}

/** The SVG whose parts are counted: Mermaid's own drawings carry it, and others say where it is. */
type Counted<T> = T extends { svg: string }
	? {
			/** The SVG of a drawing, whose parts are counted. `drawing.svg` by default. */
			svg?: (drawing: T) => string;
		}
	: {
			/** The SVG of a drawing, whose parts are counted. */
			svg: (drawing: T) => string;
		};

/** How a diagram is shown while it is written. */
type StreamOptions<T> = Source<T> & Shown<T> & Counted<T>;

/** The least time a drawing is on show by default, in ms. */
const PAUSE_MS = 600;

/** The repair the options ask for. */
function repairWith<T>(options: Source<T>): Repair<T> {
	if ("repair" in options) {
		return options.repair;
	}
	if (options.draw) {
		const { mermaid, draw } = options;
		return (source, unfinished) => repairDiagram(source, { mermaid, draw, unfinished });
	}
	const { mermaid } = options;
	return (source, unfinished) => repairDiagram(source, { mermaid, unfinished });
}

/** The `svg` of a drawing such as Mermaid's own, if it has one. */
function svgOf(drawing: unknown): string {
	const svg: unknown = (drawing as { svg?: unknown } | null | undefined)?.svg;
	return typeof svg === "string" ? svg : "";
}

/**
 * Whether a drawing of a text that is still being written says something:
 * it does from its second part on, and Mermaid names each part (`data-id`),
 * on every element that the part is drawn with.
 */
function saysSomething(svg: string): boolean {
	return new Set(svg.match(/ data-id="[^"]*"/gu)).size > 1;
}

/** A promise kept after `ms`, or at once for no time. */
async function after(ms: number): Promise<void> {
	// oxlint-disable-next-line promise/avoid-new -- a timer makes no promise of its own
	await new Promise((resolve) => {
		setTimeout(resolve, Math.max(0, ms));
	});
}

/**
 * Shows a diagram while it is written. `write` takes the text there is of it,
 * each time more, and `show` is given the drawings: one at a time and of the
 * latest text only, each on show for `pause` before the next. `finish` takes
 * the whole text and shows its drawing once the one before it has played.
 */
function streamDiagram<T>(options: StreamOptions<T>): {
	/** The diagram's text as far as it is written. Call it each time there is more. */
	write(source: string): void;
	/** The whole text of the finished diagram. Shows its last drawing, then hands back the repair. */
	finish(source: string): Promise<DiagramRepair<T>>;
	/** Shows nothing from now on. */
	stop(): void;
} {
	const repair = repairWith(options);
	const { show, pause = PAUSE_MS, svg = svgOf } = options;
	const state: {
		/** The latest text that is not drawn yet. */
		latest: string | undefined;
		/** Whether drawings of the text being written are under way, one after another. */
		busy: boolean;
		/** Whether no more drawings of the text being written are shown: it is finished, or stopped. */
		written: boolean;
		stopped: boolean;
		/** The drawing on show, and since when. */
		shown: T | undefined;
		shownAt: number;
	} = {
		latest: undefined,
		busy: false,
		written: false,
		stopped: false,
		shown: undefined,
		shownAt: Number.NEGATIVE_INFINITY,
	};

	const put = (drawing: T): void => {
		const before = state.shown;
		state.shown = drawing;
		state.shownAt = performance.now();
		show(drawing, before);
	};

	/** The repair of a text being written, or nothing where the caller's own repair rejects. */
	const sketch = async (source: string): Promise<DiagramRepair<T> | undefined> => {
		try {
			return await repair(source, true);
		} catch {
			return undefined;
		}
	};

	// A drawing of the latest text once the one on show has been looked at, shown if it says
	// something, and the next one while there is more.
	const draw = async (): Promise<void> => {
		state.busy = true;
		try {
			await after(state.shownAt + pause - performance.now());
			const source = state.latest;
			state.latest = undefined;
			const repaired = source === undefined || state.written ? undefined : await sketch(source);
			if (!state.written && repaired?.ok === true && saysSomething(svg(repaired.drawing))) {
				put(repaired.drawing);
			}
		} finally {
			state.busy = false;
		}
		if (state.latest !== undefined && !state.written) {
			await draw();
		}
	};

	return {
		write(source): void {
			state.latest = source;
			if (!state.busy && !state.written) {
				// oxlint-disable-next-line no-void -- the drawings go on by themselves, and what `show` throws is the caller's
				void draw();
			}
		},
		async finish(source): Promise<DiagramRepair<T>> {
			state.written = true;
			const repaired = await repair(source, false);
			if (repaired.ok && !state.stopped) {
				// The drawing before it is left to play first.
				await after(state.shownAt + PLAYED_MS - performance.now());
				if (!state.stopped) {
					put(repaired.drawing);
				}
			}
			return repaired;
		},
		stop(): void {
			state.stopped = true;
			state.written = true;
		},
	};
}

export { streamDiagram };
