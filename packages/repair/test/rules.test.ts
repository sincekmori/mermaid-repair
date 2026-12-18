// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Each rule of the mending, shown by a diagram as small as the rule allows.
// Where a rule is broken, its diagram comes back another way.

import { describe, expect, it } from "vitest";

import { repairDiagram } from "../src/index.ts";
import { mermaid } from "./helpers/mermaid.ts";

/** The source that is drawn for this one, if any is. */
async function drawnAs(source: string): Promise<string | undefined> {
	const repair = await repairDiagram(source, { mermaid });
	return repair.ok ? repair.source : undefined;
}

describe("a flowchart", () => {
	it.for([
		"((( )))",
		"(( ))",
		"([ ])",
		"( )",
		"[[ ]]",
		"[( )]",
		"{{ }}",
		"{ }",
		"[/ /]",
		String.raw`[/ \]`,
		String.raw`[\ /]`,
		String.raw`[\ \]`,
		"[ ]",
	])("has the text of a box %s quoted, and the box's own brackets kept", async (box) => {
		const [open, close] = box.split(" ");

		await expect(drawnAs(`flowchart TD\n\tA${open}Ship (today)${close} --> B`)).resolves.toBe(
			`flowchart TD\n\tA${open}"Ship (today)"${close} --> B`,
		);
	});

	it.for([
		["brackets of its own in pairs", "A[(1) Apply (desk)] --> B", 'A["(1) Apply (desk)"] --> B'],
		["a bracket of its own without a pair", "A[Step 1) check] --> B", 'A["Step 1) check"] --> B'],
		["the box's closing bracket", "A[Use ] to close] --> B", 'A["Use ] to close"] --> B'],
		[
			"a quote with a backslash before it",
			String.raw`A[Say \"hi\" (twice)] --> B`,
			'A["Say #quot;hi#quot; (twice)"] --> B',
		],
	])("has the whole text of a box quoted, with %s", async ([, line, repaired]) => {
		await expect(drawnAs(`flowchart TD\n\t${line}`)).resolves.toBe(`flowchart TD\n\t${repaired}`);
	});

	it.for([
		["a semicolon", ";\n\tA --> B"],
		["an &", " & C --> B"],
		["a class", ":::done --> B\n\tclassDef done fill:#eee"],
		["an arrow <-->", " <--> B"],
		["an arrow x--x", " x--x B"],
		["an arrow o--o", " o--o B"],
		["an arrow ==>", " ==> B"],
		["an arrow -.->", " -.-> B"],
		["a link ~~~", " ~~~ B"],
	])("ends a box where %s follows it", async ([, after]) => {
		await expect(drawnAs(`flowchart TD\n\tA[Pack (box)]${after}`)).resolves.toBe(
			`flowchart TD\n\tA["Pack (box)"]${after}`,
		);
	});

	it.for([
		["an id and a title in brackets", "S1 [Prep (day before)]", 'S1 ["Prep (day before)"]'],
		["an id in another script", "準備 [準備 (前日まで)]", '準備 ["準備 (前日まで)"]'],
	])("has the title of a subgraph quoted, with %s", async ([, title, repaired]) => {
		await expect(drawnAs(`flowchart TD\n\tsubgraph ${title}\n\t\tA --> B\n\tend`)).resolves.toBe(
			`flowchart TD\n\tsubgraph ${repaired}\n\t\tA --> B\n\tend`,
		);
	});
});

describe("a quadrant chart", () => {
	it.for([
		["x-axis Low (cheap) --> High", 'x-axis "Low (cheap)" --> "High"'],
		["y-axis Bad (slow) --> Good", 'y-axis "Bad (slow)" --> "Good"'],
		["quadrant-1 Do now (this week)", 'quadrant-1 "Do now (this week)"'],
		["x-axis Low (cheap) --> High (dear)", 'x-axis "Low (cheap)" --> "High (dear)"'],
	])("has the names in %s quoted", async ([line, repaired]) => {
		await expect(drawnAs(`quadrantChart\n\t${line}\n\tTea: [0.2, 0.7]`)).resolves.toBe(
			`quadrantChart\n\t${repaired}\n\tTea: [0.2, 0.7]`,
		);
	});
});

describe("an XY chart", () => {
	it("leaves its numbers without quotes", async () => {
		await expect(
			drawnAs("xychart-beta\n\tx-axis [Q1 (est), 2027, 2028]\n\tbar [1, 2, 3]"),
		).resolves.toBe('xychart-beta\n\tx-axis ["Q1 (est)", 2027, 2028]\n\tbar [1, 2, 3]');
	});

	it.for(["bar", "line"])("has the name of a %s quoted", async (series) => {
		await expect(
			drawnAs(`xychart-beta\n\tx-axis [a, b]\n\t${series} Revenue (k$) [20, 45]`),
		).resolves.toBe(`xychart-beta\n\tx-axis [a, b]\n\t${series} "Revenue (k$)" [20, 45]`);
	});
});

describe("a mindmap", () => {
	it.for([
		["((", "))"],
		["(", ")"],
		["[", "]"],
		["{{", "}}"],
		["))", "(("],
		[")", "("],
	])("keeps the brackets of a box %s %s, and codes those of its text", async ([open, close]) => {
		await expect(
			drawnAs(`mindmap\n\troot((Launch))\n\t\tb${open}Budget {2027}${close}`),
		).resolves.toBe(`mindmap\n\troot((Launch))\n\t\tb${open}Budget #123;2027#125;${close}`);
	});

	it.for([
		[
			"the bracket after the one of a box, as a mindmap has no box [( )]",
			"b[(Budget)]",
			"b[#40;Budget#41;]",
		],
		["the quotes of a text", 'Say "hi" (twice)', "Say #34;hi#34; #40;twice#41;"],
	])("codes %s", async ([, line, repaired]) => {
		await expect(drawnAs(`mindmap\n\troot((Launch))\n\t\t${line}`)).resolves.toBe(
			`mindmap\n\troot((Launch))\n\t\t${repaired}`,
		);
	});

	it.for([
		["an icon", "Budget\n\t\t::icon(fa fa-book)"],
		["a text in quotes", 'Costs ("2026")'],
	])("leaves %s alone", async ([, lines]) => {
		const source = `mindmap\n\troot((Launch))\n\t\t${lines}`;

		await expect(drawnAs(source)).resolves.toBe(source);
	});
});

describe("a sequence diagram", () => {
	it.for([
		["a character code", "Ticket #35;42 and #7", "Ticket #35;42 and #35;7"],
		[
			"the semicolon of a character code",
			"Ticket #35;42; see the log",
			"Ticket #35;42#59; see the log",
		],
		["a semicolon at the end of a message", "Wait; then go;", "Wait#59; then go;"],
	])("leaves %s alone", async ([, message, repaired]) => {
		await expect(drawnAs(`sequenceDiagram\n\tAnn->>Ben: ${message}`)).resolves.toBe(
			`sequenceDiagram\n\tAnn->>Ben: ${repaired}`,
		);
	});

	it.for([
		[
			"a note",
			"sequenceDiagram\n\tAnn->>Ben: See #7\n\tNote over Ann: Ticket #8",
			"sequenceDiagram\n\tAnn->>Ben: See #35;7\n\tNote over Ann: Ticket #35;8",
		],
		[
			"a loop",
			"sequenceDiagram\n\tloop Every #5 minutes\n\t\tAnn->>Ben: Ping\n\tend",
			"sequenceDiagram\n\tloop Every #35;5 minutes\n\t\tAnn->>Ben: Ping\n\tend",
		],
	])("keeps %s on a line of its own", async ([, source, repaired]) => {
		await expect(drawnAs(source)).resolves.toBe(repaired);
	});

	it.for([
		["the colour of a box", "rect #eef\n\t\tAnn->>Ben: Hi\n\tend"],
		["the colour of a box of participants", "box #eef Team\n\t\tparticipant Ann\n\tend"],
		["a comment", "%% see ticket #42"],
		["a comment that begins with #", "# see ticket #42"],
	])("leaves the # of %s alone", async ([, lines]) => {
		await expect(drawnAs(`sequenceDiagram\n\t${lines}\n\tAnn->>Ben: Reopen #7`)).resolves.toBe(
			`sequenceDiagram\n\t${lines}\n\tAnn->>Ben: Reopen #35;7`,
		);
	});

	it("takes no setting above the diagram for the line that names its kind", async () => {
		const source = [
			"---",
			"config:",
			"  sequence:",
			"    mirrorActors: false",
			"  themeVariables:",
			'    primaryColor: "#ffcc00"',
			"---",
			"sequenceDiagram",
			"\tAnn->>Ben: Hi",
		].join("\n");

		await expect(drawnAs(source)).resolves.toBe(source);
	});
});
