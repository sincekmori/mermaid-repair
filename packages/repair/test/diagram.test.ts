// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

import { MermaidError, type RenderResult } from "mermaid";
import { describe, expect, expectTypeOf, it } from "vitest";

import { type DiagramRepair, repairDiagram } from "../src/index.ts";
import { counted, draws, mermaid } from "./helpers/mermaid.ts";
import { BEYOND_REPAIR, crlf, MISREAD, REFUSED, REPAIRED, SLIP, SOUND } from "./helpers/slips.ts";

/** The drawing a repair hands back, if it has one. */
function drawingOf<Drawing>(repair: DiagramRepair<Drawing>): Drawing | undefined {
	return repair.ok ? repair.drawing : undefined;
}

/** The error a repair hands back, if it has one. */
function errorOf(repair: DiagramRepair<unknown>): unknown {
	return repair.ok ? undefined : repair.error;
}

describe("repairing a diagram", () => {
	it("hands back a sound diagram as it is, drawn once", async () => {
		const { draw, asked } = counted();
		const repair = await repairDiagram(SOUND, { mermaid, draw });

		expect(repair).toStrictEqual({
			ok: true,
			source: SOUND,
			changed: false,
			drawing: expect.stringContaining("<svg") as string,
		});
		expect(asked).toStrictEqual([SOUND]);
	});

	it.for(REFUSED)("repairs $slip", async ({ source, repaired }) => {
		const { draw, asked } = counted();
		const repair = await repairDiagram(source, { mermaid, draw });

		await expect(draws(source)).resolves.toBe(false);
		expect(repair).toMatchObject({ ok: true, source: repaired, changed: true });
		// Drawn once as it was given and once repaired: that drawing is the one handed back.
		expect(asked).toStrictEqual([source, repaired]);
	});

	it.for(MISREAD)(
		"repairs $slip, which Mermaid draws with a part of the text missing",
		async ({ source, repaired, shown }) => {
			const { draw, asked } = counted();
			const asGiven = await mermaid.render("diagram", source);
			const repair = await repairDiagram(source, { mermaid, draw });

			expect(asGiven.svg).not.toContain(`>${shown}<`);
			expect(repair).toMatchObject({
				ok: true,
				source: repaired,
				changed: true,
				drawing: expect.stringContaining(`>${shown}<`) as string,
			});
			// Mended before anything is drawn: there is no error to wait for.
			expect(asked).toStrictEqual([repaired]);
		},
	);

	it.for([...REFUSED, ...MISREAD])(
		"repairs $slip with the line ends of Windows, and keeps them",
		async ({ source, repaired }) => {
			await expect(repairDiagram(crlf(source), { mermaid })).resolves.toMatchObject({
				ok: true,
				source: crlf(repaired),
				changed: true,
			});
		},
	);

	it("hands back what the caller's own drawing function returned", async () => {
		const drawing = { light: "<svg/>", dark: "<svg/>" };
		const repair = await repairDiagram(SOUND, { mermaid, draw: () => drawing });

		expect(drawingOf(repair)).toBe(drawing);
	});

	it("draws with Mermaid's own render where the caller brings no drawing function", async () => {
		const [repair, again] = await Promise.all([
			repairDiagram(SLIP, { mermaid }),
			repairDiagram(SLIP, { mermaid }),
		]);

		expectTypeOf(repair).toEqualTypeOf<DiagramRepair<RenderResult>>();

		expect(repair).toMatchObject({ ok: true, source: REPAIRED, changed: true });
		expect(drawingOf(repair)?.svg).toMatch(/^<svg[^>]* id="mermaid-repair-[0-9a-z]+"/u);
		// The same source gives the same drawing, to the letter.
		expect(again).toStrictEqual(repair);
	});

	it("takes the default export of Mermaid as well as an instance of its own", async () => {
		const { default: shared } = await import("mermaid");
		const repair = await repairDiagram(SOUND, { mermaid: shared });

		expect(repair).toMatchObject({ ok: true, changed: false });
	});

	it("hands back a diagram beyond repair as it was given, with Mermaid's error for it", async () => {
		const { draw, asked } = counted();
		const repair = await repairDiagram(BEYOND_REPAIR, { mermaid, draw });

		expect(repair).toMatchObject({ ok: false, source: BEYOND_REPAIR, changed: false });
		expect(errorOf(repair)).toBeInstanceOf(MermaidError);
		expect(errorOf(repair)).toMatchObject({ code: "SYNTAX" });
		expect(asked).toStrictEqual([BEYOND_REPAIR]);
	});

	it("draws nothing for a text that is no diagram", async () => {
		const { draw, asked } = counted();
		const repair = await repairDiagram("Just a sentence.", { mermaid, draw });

		expect(repair).toMatchObject({ ok: false, error: { code: "UNSUPPORTED_DIAGRAM" } });
		expect(asked).toStrictEqual([]);
	});

	it("draws a kind of diagram once that it has no rules for", async () => {
		const source = 'pie title Pets\n\t"Dogs" : 3\n\t"Cats" (indoor) : 2\n';
		const { draw, asked } = counted();
		const repair = await repairDiagram(source, { mermaid, draw });

		expect(repair).toMatchObject({ ok: false, source });
		expect(asked).toStrictEqual([source]);
	});
});
