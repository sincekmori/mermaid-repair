// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// When drawings are made and shown, with a repair of the tests' own that
// hands back what a test says when the test says so, and timers of their own.

import type { DiagramRepair } from "mermaid-repair";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { PLAYED_MS } from "../src/motion.ts";
import { streamDiagram } from "../src/stream.ts";

/** A drawing as the tests make it: an SVG of named parts. */
interface Picture {
	svg: string;
}

function picture(...parts: string[]): Picture {
	return { svg: `<svg>${parts.map((part) => `<g data-id="${part}"></g>`).join("")}</svg>` };
}

/** A drawing that says something: it has two parts. */
const FIRST = picture("A", "B");
const SECOND = picture("A", "B", "C");

/** A repair that is under way, until the test settles it. */
interface Call {
	source: string;
	unfinished: boolean;
	/** Hands back the drawing, or that there is nothing to draw, and lets what follows happen. */
	settle: (drawing?: Picture) => Promise<void>;
}

/** Timers of the test's own, for as long as the test runs. */
function fakeTimers(): void {
	vi.useFakeTimers();
	onTestFinished(() => {
		vi.useRealTimers();
	});
}

/** A stream with a repair of the tests' own, its calls, and what was shown. */
function streamed(pause?: number): {
	stream: ReturnType<typeof streamDiagram<Picture>>;
	calls: Call[];
	show: ReturnType<typeof vi.fn<(drawing: Picture, before: Picture | undefined) => void>>;
} {
	fakeTimers();
	const calls: Call[] = [];
	const show = vi.fn<(drawing: Picture, before: Picture | undefined) => void>();
	const repair = (source: string, unfinished: boolean): Promise<DiagramRepair<Picture>> =>
		// oxlint-disable-next-line promise/avoid-new -- a repair kept as it is until the test settles it
		new Promise((resolve) => {
			calls.push({
				source,
				unfinished,
				async settle(drawing) {
					resolve(
						drawing === undefined
							? { ok: false, source, changed: false, error: new Error("nothing to draw") }
							: { ok: true, source, changed: false, drawing },
					);
					await vi.advanceTimersByTimeAsync(0);
				},
			});
		});
	return {
		stream: streamDiagram({ repair, show, ...(pause !== undefined && { pause }) }),
		calls,
		show,
	};
}

/** The repair the test is at. */
function nth(calls: Call[], index: number): Call {
	const call = calls[index];
	if (call === undefined) {
		throw new Error(`no repair ${index}`);
	}
	return call;
}

describe("while a diagram is written", () => {
	it("draws only the last of the texts that come while it draws", async () => {
		const { stream, calls } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		stream.write("a\nb\n");
		stream.write("a\nb\nc\n");
		await nth(calls, 0).settle();

		expect(calls.map(({ source }) => source)).toStrictEqual(["a\n", "a\nb\nc\n"]);
	});

	it("draws one drawing at a time", async () => {
		const { stream, calls } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		stream.write("a\nb\n");
		await vi.advanceTimersByTimeAsync(10_000);

		expect(calls).toHaveLength(1);
	});

	it("shows a drawing for `pause`, and the next one after that", async () => {
		const { stream, calls, show } = streamed(300);
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		await nth(calls, 0).settle(FIRST);
		stream.write("a\nb\n");
		await vi.advanceTimersByTimeAsync(299);

		expect(calls).toHaveLength(1);

		await vi.advanceTimersByTimeAsync(1);
		await nth(calls, 1).settle(SECOND);

		expect(show.mock.calls.map(([drawing]) => drawing)).toStrictEqual([FIRST, SECOND]);
	});

	it("draws the next text at once while there is nothing to draw yet", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		await nth(calls, 0).settle();
		stream.write("a\nb\n");
		await vi.advanceTimersByTimeAsync(0);

		expect(show).not.toHaveBeenCalled();
		expect(calls).toHaveLength(2);
	});

	it("does not show a drawing of fewer than two named parts, nor wait after it", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		await nth(calls, 0).settle(picture("A"));
		stream.write("a\nb\n");
		await vi.advanceTimersByTimeAsync(0);

		expect(show).not.toHaveBeenCalled();
		expect(calls).toHaveLength(2);
	});

	it("tells `show` the drawing shown before", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		await nth(calls, 0).settle(FIRST);
		stream.write("a\nb\n");
		await vi.advanceTimersByTimeAsync(600);
		await nth(calls, 1).settle(SECOND);

		expect(show.mock.calls).toStrictEqual([
			[FIRST, undefined],
			[SECOND, FIRST],
		]);
	});
});

describe("once a diagram is written", () => {
	it("draws the finished text at once and shows it once the drawing before has played", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		await nth(calls, 0).settle(FIRST);
		const finished = stream.finish("a\nb\n");

		expect(nth(calls, 1)).toMatchObject({ source: "a\nb\n", unfinished: false });

		await nth(calls, 1).settle(SECOND);
		await vi.advanceTimersByTimeAsync(PLAYED_MS - 1);

		expect(show).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(1);

		expect(show).toHaveBeenLastCalledWith(SECOND, FIRST);
		await expect(finished).resolves.toMatchObject({ ok: true, drawing: SECOND });
	});

	it("shows nothing for a finished text that cannot be drawn, and hands back its repair", async () => {
		const { stream, calls, show } = streamed();
		const finished = stream.finish("a\n");
		await nth(calls, 0).settle();
		await vi.advanceTimersByTimeAsync(PLAYED_MS);

		await expect(finished).resolves.toMatchObject({ ok: false, source: "a\n" });
		expect(show).not.toHaveBeenCalled();
	});

	it("does not show a drawing of the text being written that was begun before", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		const finished = stream.finish("a\nb\n");
		await nth(calls, 0).settle(FIRST);
		await nth(calls, 1).settle(SECOND);
		await finished;

		expect(show.mock.calls).toStrictEqual([[SECOND, undefined]]);
	});

	it("shows nothing once stopped", async () => {
		const { stream, calls, show } = streamed();
		stream.write("a\n");
		await vi.advanceTimersByTimeAsync(0);
		stream.stop();
		await nth(calls, 0).settle(FIRST);
		stream.write("a\nb\n");
		const finished = stream.finish("a\nb\n");
		await nth(calls, 1).settle(SECOND);
		await vi.advanceTimersByTimeAsync(10_000);
		await finished;

		expect(show).not.toHaveBeenCalled();
	});
});

describe("with Mermaid", () => {
	it("hands the whole lines of the text being written to a drawing function of the caller's own", async () => {
		fakeTimers();
		const draw = vi.fn((_source: string) => FIRST);
		const show = vi.fn<(drawing: Picture, before: Picture | undefined) => void>();
		const mermaid = {
			detectType: (): string => "flowchart-v2",
			render: (): Promise<never> => Promise.reject(new Error("drawn by `draw`")),
		};
		const stream = streamDiagram({ mermaid, draw, show });
		stream.write("flowchart TD\n\tA --> B\n\tB -");
		await vi.advanceTimersByTimeAsync(0);

		expect(draw.mock.calls).toStrictEqual([["flowchart TD\n\tA --> B\n"]]);
		expect(show).toHaveBeenCalledWith(FIRST, undefined);
	});
});
