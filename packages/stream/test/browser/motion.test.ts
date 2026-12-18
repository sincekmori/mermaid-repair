// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// The motion `moving` writes into a drawing, read back with the DOM of each
// browser. The drawings are written for the tests, as Mermaid lays out its
// parts: a group, named and moved, around its shapes.

import { MOTION_MS, moving } from "mermaid-stream";
import { describe, expect, it } from "vitest";

const BOX = '<rect x="0" y="0" width="40" height="20"/>';

function drawing(parts: string, viewBox = "0 0 100 100"): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${parts}</svg>`;
}

function part(name: string, x: number, shape = BOX): string {
	return `<g class="node" data-id="${name}" transform="translate(${x}, 10)">${shape}</g>`;
}

/** The animations written into an element of a drawing, or into the whole, as their attributes. */
function animationsOf(svg: string, selector?: string): Record<string, string>[] {
	const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
	const element = selector === undefined ? root : root.querySelector(selector);
	return [...(element?.children ?? [])]
		.filter((child) => child.localName.startsWith("animate"))
		.map((child) =>
			Object.fromEntries([...child.attributes].map(({ name, value }) => [name, value])),
		);
}

/** A duration of SMIL that is written in ms, as a number. */
function msOf(duration = ""): number {
	return Number(duration.replace(/ms$/u, ""));
}

describe("moving", () => {
	it("moves a part from where it was to where it is", () => {
		const moved = moving(drawing(part("A", 10)), drawing(part("A", 50)));

		expect(animationsOf(moved, '[data-id="A"]')).toStrictEqual([
			expect.objectContaining({
				attributeName: "transform",
				type: "translate",
				values: "10 10;50 10",
			}),
		]);
	});

	it("changes the measures of a shape that are new", () => {
		const wider = '<rect x="0" y="0" width="60" height="20"/>';
		const moved = moving(drawing(part("A", 10)), drawing(part("A", 10, wider)));

		expect(animationsOf(moved, '[data-id="A"] rect')).toStrictEqual([
			expect.objectContaining({ attributeName: "width", values: "40;60" }),
		]);
	});

	it("brings in a new part as the others come to rest", () => {
		const moved = moving(drawing(part("A", 10)), drawing(part("A", 10) + part("B", 60)));
		const [appearing] = animationsOf(moved, '[data-id="B"]');

		expect(appearing).toMatchObject({
			attributeName: "opacity",
			values: "0;0;1",
			keyTimes: "0;0.5;1",
		});
		expect(msOf(appearing?.dur) / 2).toBeLessThan(MOTION_MS);
		expect(msOf(appearing?.dur)).toBeGreaterThan(MOTION_MS);
	});

	it("brings in a part of another shape as a new one", () => {
		const triangle = '<polygon points="0,0 40,0 20,20"/>';
		const moved = moving(drawing(part("A", 10)), drawing(part("A", 50, triangle)));

		expect(animationsOf(moved, '[data-id="A"]')).toStrictEqual([
			expect.objectContaining({ attributeName: "opacity", values: "0;0;1" }),
		]);
	});

	it("grows the whole from the size it had", () => {
		const moved = moving(drawing(part("A", 10)), drawing(part("A", 10), "0 0 200 100"));

		expect(animationsOf(moved)).toStrictEqual([
			expect.objectContaining({ attributeName: "viewBox", values: "0 0 100 100;0 0 200 100" }),
		]);
	});

	it("adds nothing where nothing changed", () => {
		// Written as no serializer writes it: what comes back is this very text.
		const same = drawing(part("A", 10, '<rect x="0" y="0" width="40" height="20" />'));

		expect(moving(same, same)).toBe(same);
	});

	it("hands back the drawing as it is where either is no SVG", () => {
		const svg = drawing(part("A", 10));

		expect(moving("<svg", svg)).toBe(svg);
		expect(moving(svg, "<svg")).toBe("<svg");
	});
});
