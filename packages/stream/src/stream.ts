// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Showing a diagram while it is written. Every line added to it makes a new
// drawing, and a drawing takes time to make: one is made at a time, of the
// latest text only, so a computer too slow for every line skips lines rather
// than falls behind. Each drawing is on show for a while before the next
// takes its place: it is looked at meanwhile.

import { type DiagramRepair, type Draw, type MermaidLike, repairDiagram } from "mermaid-repair";

import { PLAYED_MS } from "./motion.ts";

/** A way to repair and draw a diagram. */
type Repair<T> = (source: string, unfinished: boolean) => Promise<DiagramRepair<T>>;

/** How a diagram is shown while it is written. */
type StreamOptions<T> = (
	| {
			/** Mermaid, as `repairDiagram` takes it. */
			mermaid: MermaidLike;
			/** A drawing function of your own, as `repairDiagram` takes it. */
			draw?: Draw<T>;
	  }
	| {
			/**
			 * Your own way to repair and draw a diagram, such as one that keeps
			 * what was drawn. `unfinished` is the option of `repairDiagram`.
			 * A rejection while the diagram is written counts as nothing to show
			 * yet; `finish` passes it on.
			 */
			repair: Repair<T>;
	  }
) & {
	/** Puts a drawing on the screen. `before` is the drawing put there before it. */
	show: (drawing: T, before: T | undefined) => void;
	/** The least time a drawing is on show before the next one, in ms. 600 by default. */
	pause?: number;
	/**
	 * The SVG of a drawing, whose parts are counted. By default `drawing.svg`,
	 * where that is a string.
	 */
	svg?: (drawing: T) => string;
};

/** The least time a drawing is on show by default, in ms. */
const PAUSE_MS = 600;

/** The repair the options ask for. */
function repairWith<T>(options: StreamOptions<T>): Repair<T> {
	if ("repair" in options) {
		return options.repair;
	}
	const { mermaid, draw } = options;
	if (draw === undefined) {
		// Mermaid's own drawings, which `T` stands for on the caller's word.
		return async (source, unfinished) =>
			(await repairDiagram(source, { mermaid, unfinished })) as DiagramRepair<T>;
	}
	return (source, unfinished) => repairDiagram(source, { mermaid, draw, unfinished });
}

/** The `svg` of a drawing such as Mermaid's own, if it has one. */
function svgOf(drawing: unknown): string {
	const svg: unknown = (drawing as { svg?: unknown } | null | undefined)?.svg;
	return typeof svg === "string" ? svg : "";
}

/**
 * Whether a drawing of a text that is still being written says something:
 * it does from its second part on, and Mermaid names each part (`data-id`).
 */
function saysSomething(svg: string): boolean {
	return svg.split(" data-id=").length > 2;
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
		/** Whether a drawing of the text being written is under way. */
		busy: boolean;
		/** Whether no more drawings of the text being written are shown: it is finished, or stopped. */
		written: boolean;
		stopped: boolean;
		/** The drawing on show, and since when. */
		shown: T | undefined;
		shownAt: number;
		/** The next drawing of the text being written, once the one on show has been looked at. */
		next: ReturnType<typeof setTimeout> | undefined;
	} = {
		latest: undefined,
		busy: false,
		written: false,
		stopped: false,
		shown: undefined,
		shownAt: Number.NEGATIVE_INFINITY,
		next: undefined,
	};

	const put = (drawing: T): void => {
		const before = state.shown;
		state.shown = drawing;
		state.shownAt = performance.now();
		show(drawing, before);
	};

	// A drawing of the text being written, shown if it says something; `then` plans the next.
	const draw = async (source: string, then: () => void): Promise<void> => {
		state.busy = true;
		try {
			const repaired = await repair(source, true);
			if (!state.written && repaired.ok && saysSomething(svg(repaired.drawing))) {
				put(repaired.drawing);
			}
		} catch {
			// Nothing to show yet, as for a text that cannot be drawn.
		} finally {
			state.busy = false;
			then();
		}
	};

	// The next drawing, where there is more to draw and no drawing under way.
	const plan = (): void => {
		if (state.latest === undefined || state.busy || state.written || state.next !== undefined) {
			return;
		}
		state.next = setTimeout(
			() => {
				state.next = undefined;
				const source = state.latest;
				state.latest = undefined;
				if (source !== undefined) {
					// oxlint-disable-next-line no-void -- the drawing goes on by itself, and throws nothing
					void draw(source, plan);
				}
			},
			Math.max(0, state.shownAt + pause - performance.now()),
		);
	};

	const end = (): void => {
		state.written = true;
		state.latest = undefined;
		clearTimeout(state.next);
		state.next = undefined;
	};

	return {
		write(source): void {
			state.latest = source;
			plan();
		},
		async finish(source): Promise<DiagramRepair<T>> {
			end();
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
			end();
		},
	};
}

export { streamDiagram };
