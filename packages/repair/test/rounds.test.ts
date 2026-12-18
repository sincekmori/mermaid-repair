// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// How often a diagram is drawn on the way to its repair, seen with drawing
// functions that decide for themselves what draws.

import { describe, expect, it } from "vitest";

import { repairDiagram } from "../src/index.ts";
import { mermaid } from "./helpers/mermaid.ts";
import { SOUND } from "./helpers/slips.ts";

/**
 * A drawing function that refuses every source but those `sound` picks. Its
 * error complains of the line `wrong` finds, or of none.
 */
function refusing(
	sound: (source: string) => boolean,
	wrong?: (source: string) => string | undefined,
): { draw: (source: string) => string; asked: string[] } {
	const asked: string[] = [];
	return {
		asked,
		draw(source: string): string {
			asked.push(source);
			if (sound(source)) {
				return `drawing of ${source}`;
			}
			const line = wrong?.(source);
			const diagnostics = line === undefined ? [] : [{ range: { start: source.indexOf(line) } }];
			throw Object.assign(new Error(`refused: ${source}`), { diagnostics });
		},
	};
}

const timeline = { detectType: (): string => "timeline" };
const gantt = { detectType: (): string => "gantt" };

/** A timeline of thirty lines, each with a time of day. */
const DAY = [
	"timeline",
	...Array.from({ length: 30 }, (_, hour) => `\t${hour + 10}:00 : Bell`),
].join("\n");

/** A sequence diagram with a message that would be cut at its `#`, and thirty more, each with a time of day. */
const CALLS = [
	"sequenceDiagram",
	"\tAnn->>Ben: Reopen ticket #42 please",
	...Array.from({ length: 30 }, (_, hour) => `\tBen->>Ann: Call at ${hour + 10}:00`),
].join("\n");

/** A task of a Gantt chart whose name would be cut at its colon. */
const TASK = "gantt\n\tStep 1: pack :a1, 2027-03-01, 2d";

/** The first line that still has its time as it was given. */
function nextTime(source: string): string | undefined {
	return source.split("\n").find((line) => /\d:\d\d/u.test(line));
}

describe("repairing a diagram, drawing by drawing", () => {
	it("mends what each drawing complains of until one is drawn", async () => {
		const { draw, asked } = refusing((source) => source.split("#58;").length > 3, nextTime);
		const repair = await repairDiagram(DAY, { mermaid: timeline, draw });

		expect(repair).toMatchObject({ ok: true, changed: true });
		expect(asked).toHaveLength(4);
		expect(asked.at(-1)?.split("\n").slice(0, 5)).toStrictEqual([
			"timeline",
			"\t10#58;00 : Bell",
			"\t11#58;00 : Bell",
			"\t12#58;00 : Bell",
			"\t13:00 : Bell",
		]);
	});

	it("gives up after eight drawings", async () => {
		const { draw, asked } = refusing(() => false, nextTime);
		const repair = await repairDiagram(DAY, { mermaid: timeline, draw });

		expect(repair).toMatchObject({ ok: false, source: DAY, changed: false });
		expect(asked).toHaveLength(8);
	});

	it("counts the source as it was given among the eight, where it is drawn last", async () => {
		const { draw, asked } = refusing(() => false, nextTime);
		const repair = await repairDiagram(CALLS, {
			mermaid: { detectType: (): string => "sequence" },
			draw,
		});

		expect(repair).toMatchObject({
			ok: false,
			source: CALLS,
			error: { message: `refused: ${CALLS}` },
		});
		expect(asked).toHaveLength(8);
		expect(asked.at(0)).toContain("ticket #35;42");
		expect(asked.at(-1)).toBe(CALLS);
	});

	it("gives up when an error complains of no line", async () => {
		const { draw, asked } = refusing(() => false);
		const repair = await repairDiagram(DAY, { mermaid: timeline, draw });

		expect(repair).toMatchObject({ ok: false, error: { message: `refused: ${DAY}` } });
		expect(asked).toStrictEqual([DAY]);
	});

	it("draws the source as it was given where mending what would be misread led nowhere", async () => {
		const { draw, asked } = refusing((source) => source === TASK);
		const repair = await repairDiagram(TASK, { mermaid: gantt, draw });

		expect(repair).toStrictEqual({
			ok: true,
			source: TASK,
			changed: false,
			drawing: `drawing of ${TASK}`,
		});
		expect(asked).toStrictEqual(["gantt\n\tStep 1#58; pack :a1, 2027-03-01, 2d", TASK]);
	});

	it("hands back the error for the source as it was given, not for a mended one", async () => {
		const { draw } = refusing(() => false);
		const repair = await repairDiagram(TASK, { mermaid: gantt, draw });

		expect(repair).toMatchObject({ ok: false, error: { message: `refused: ${TASK}` } });
	});

	it("hands back what the drawing function threw, whatever it is", async () => {
		const repair = await repairDiagram(SOUND, {
			mermaid,
			draw: () => {
				// oxlint-disable-next-line no-throw-literal, typescript/only-throw-error -- a drawing function may throw anything
				throw "no canvas";
			},
		});

		expect(repair).toStrictEqual({ ok: false, source: SOUND, changed: false, error: "no canvas" });
	});
});
