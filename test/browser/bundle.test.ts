// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// The package as it is published, bundled for a browser and run in one, with
// the Mermaid a page loads.

import mermaid, { type RenderResult } from "mermaid";
import { type DiagramRepair, repairDiagram, repairMarkdown } from "mermaid-repair";
import { describe, expect, it } from "vitest";

import { MISREAD, REFUSED, REPAIRED, SLIP } from "../helpers/slips.ts";

/** The picture a repair hands back, if it has one. */
function svgOf(repair: DiagramRepair<RenderResult>): string {
	return repair.ok ? repair.drawing.svg : "";
}

describe("repairing in a browser", () => {
	it.for([...REFUSED, ...MISREAD])("repairs $slip", async ({ source, repaired }) => {
		await expect(repairDiagram(source, { mermaid })).resolves.toMatchObject({
			ok: true,
			source: repaired,
			changed: true,
		});
	});

	it("hands back a drawing the page can show", async () => {
		document.body.innerHTML = svgOf(await repairDiagram(SLIP, { mermaid }));

		// Mermaid breaks a text into lines: "Receive order" and "(web)".
		expect(document.querySelector("svg")?.textContent).toContain("(web)Pack");
	});

	it("repairs the diagrams of a Markdown text and leaves the rest of it as it is", async () => {
		// A character reference is decoded with the DOM in a browser.
		const prose = "Fish &amp; chips, then:";
		const { markdown } = await repairMarkdown(`${prose}\n\n\`\`\`mermaid\n${SLIP}\n\`\`\`\n`, {
			mermaid,
		});

		expect(markdown).toBe(`${prose}\n\n\`\`\`mermaid\n${REPAIRED}\n\`\`\`\n`);
	});
});
