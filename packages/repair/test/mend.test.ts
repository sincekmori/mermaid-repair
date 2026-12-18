// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from "vitest";

import { type Complaint, mend } from "../src/mend.ts";

/** A complaint about the place where `text` begins in `source`. */
function complaintAt(source: string, text: string): Complaint {
	return { range: { start: source.indexOf(text) } };
}

describe("mending a diagram's lines", () => {
	it("rewrites only the lines Mermaid complained of", () => {
		const source = [
			"flowchart TD",
			"\tA[Sort mail (daily)] --> B[File it]",
			"\tB --> C[Shred (if old)]",
		].join("\n");

		expect(mend(source, "flowchart-v2", [complaintAt(source, "(daily)")])).toBe(
			[
				"flowchart TD",
				'\tA["Sort mail (daily)"] --> B["File it"]',
				"\tB --> C[Shred (if old)]",
			].join("\n"),
		);
	});

	it("leaves a diagram alone when nothing is complained of and nothing would be misread", () => {
		const source = "flowchart TD\n\tA[Sort mail (daily)] --> B[File it]";

		expect(mend(source, "flowchart-v2")).toBe(source);
	});

	it("leaves a kind of diagram alone that it has no rules for", () => {
		const source = 'pie title Pets\n\t"Dogs" (big) : 3';

		expect(mend(source, "pie", [complaintAt(source, "(big)")])).toBe(source);
	});

	it("quotes a text once, however often it is mended", () => {
		const source = "flowchart TD\n\tA[Sort mail (daily)] --> B[File it]";
		const once = mend(source, "flowchart-v2", [complaintAt(source, "(daily)")]);

		expect(mend(once, "flowchart-v2", [complaintAt(once, "(daily)")])).toBe(once);
	});

	it('writes a quote inside a quoted text as "#quot;"', () => {
		const source = 'flowchart TD\n\tA[The "red" door (north)] --> B';

		expect(mend(source, "flowchart-v2", [complaintAt(source, "(north)")])).toBe(
			'flowchart TD\n\tA["The #quot;red#quot; door (north)"] --> B',
		);
	});

	it("mends what would be misread only below the line that names the kind", () => {
		const source = [
			"---",
			"title: Move: the plan :draft",
			"---",
			"gantt",
			"\tdateFormat YYYY-MM-DD",
			"\tStep 1: pack :a1, 2027-03-01, 2d",
		].join("\n");

		expect(mend(source, "gantt")).toBe(
			[
				"---",
				"title: Move: the plan :draft",
				"---",
				"gantt",
				"\tdateFormat YYYY-MM-DD",
				"\tStep 1#58; pack :a1, 2027-03-01, 2d",
			].join("\n"),
		);
	});

	it("puts a line that goes on from the one above back on that line", () => {
		const source = [
			"sequenceDiagram",
			"\tAnn->>Ben: Please check the invoice",
			"\t\tThe total looks wrong.",
			"\tBen-->>Ann: On it",
		].join("\n");

		expect(mend(source, "sequence", [complaintAt(source, "\t\tThe total")])).toBe(
			[
				"sequenceDiagram",
				"\tAnn->>Ben: Please check the invoice<br>The total looks wrong.",
				"\tBen-->>Ann: On it",
			].join("\n"),
		);
	});

	it("keeps what a line is indented by when it quotes the line's first text", () => {
		const source = "quadrantChart\n\tx-axis Low --> High\n\tTea (green): [0.2, 0.7]";

		expect(mend(source, "quadrantChart", [complaintAt(source, "(green)")])).toBe(
			'quadrantChart\n\tx-axis Low --> High\n\t"Tea (green)": [0.2, 0.7]',
		);
	});
});
