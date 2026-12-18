// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// What the type checker makes of the options: these tests are checked when
// the package is type-checked, and do nothing when they run.

import mermaid, { type RenderResult } from "mermaid";
import type { DiagramRepair } from "mermaid-repair";
import { describe, expectTypeOf, it } from "vitest";

import { streamDiagram } from "../src/stream.ts";

/** Drawings of one's own, which carry no `svg`. */
interface Pictures {
	light: string;
	dark: string;
}

function pictures(source: string): Pictures {
	return { light: source, dark: source };
}

function repair(source: string): Promise<DiagramRepair<Pictures>> {
	return Promise.resolve({ ok: true, source, changed: false, drawing: pictures(source) });
}

function show(): void {
	// What is shown is no matter of the types.
}

describe("the options", () => {
	it("take the drawings to be Mermaid's own when Mermaid draws them", () => {
		expectTypeOf(streamDiagram({ mermaid, show }))
			.toHaveProperty("finish")
			.returns.resolves.toEqualTypeOf<DiagramRepair<RenderResult>>();
	});

	it("ask nothing of Mermaid but detectType when a drawing function draws", () => {
		expectTypeOf(streamDiagram<Pictures>).toBeCallableWith({
			mermaid: { detectType: (text: string) => text },
			draw: pictures,
			svg: (drawing) => drawing.light,
			show,
		});
	});

	it("take the drawings of a repair of one's own", () => {
		expectTypeOf(streamDiagram({ repair, svg: (drawing) => drawing.dark, show }))
			.toHaveProperty("finish")
			.returns.resolves.toEqualTypeOf<DiagramRepair<Pictures>>();
	});

	it("refuse drawings that Mermaid does not make", () => {
		// @ts-expect-error -- Mermaid's drawing is no Pictures
		expectTypeOf(streamDiagram<Pictures>).toBeCallableWith({ mermaid, show });
	});

	it("ask where the SVG is of drawings that carry none", () => {
		// @ts-expect-error -- `svg` is asked for
		expectTypeOf(streamDiagram<Pictures>).toBeCallableWith({ repair, show });
	});
});
