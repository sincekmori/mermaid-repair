// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// The package as it is published, bundled for a browser and run in one, with
// the Mermaid a page loads.

import mermaid, { type RenderResult } from "mermaid";
import { moving, streamDiagram } from "mermaid-stream";
import { describe, expect, it, vi } from "vitest";

/** The SVG a page shows for a drawing: on its way from the one before, if there is one. */
function shownAs(drawing: RenderResult, before: RenderResult | undefined): string {
	return before === undefined ? drawing.svg : moving(before.svg, drawing.svg);
}

describe("streaming in a browser", () => {
	it("grows a diagram that Mermaid draws as it is written", async () => {
		const shown: string[] = [];
		const stream = streamDiagram({
			mermaid,
			pause: 0,
			show(drawing: RenderResult, before) {
				shown.push(shownAs(drawing, before));
			},
		});
		stream.write("flowchart TD\n\tA --> B\n\tB -");
		await vi.waitFor(() => {
			expect(shown).toHaveLength(1);
		});
		const repair = await stream.finish("flowchart TD\n\tA --> B\n\tB --> C\n");

		expect(repair.ok).toBe(true);
		expect(shown).toHaveLength(2);
		// C comes in, and the whole grows to make room for it.
		expect(shown[1]).toContain('attributeName="opacity"');
		expect(shown[1]).toContain('attributeName="viewBox"');
	});
});
