// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// The slips the tests repair. Models make them all the time: these examples of
// them are written for the tests.

/** A source or a text with the line ends of Windows. */
function crlf(text: string): string {
	return text.replaceAll("\n", "\r\n");
}

/** A diagram with nothing to repair. */
const SOUND = "flowchart LR\n\tA[Start] --> B[End]";

/** A slip Mermaid refuses to draw, and the source it is repaired to. */
const SLIP = "flowchart TD\n\tA[Receive order (web)] --> B[Pack]";
const REPAIRED = 'flowchart TD\n\tA["Receive order (web)"] --> B["Pack"]';

/** A source no rule here repairs: Mermaid refuses it before and after. */
const BEYOND_REPAIR = "flowchart TD\n\tA[Start] -->\n\t--> B";

/** Slips Mermaid refuses to draw, each with the source it is repaired to. */
const REFUSED = [
	{
		slip: "brackets in the texts of a flowchart",
		source: [
			"flowchart TD",
			"\tA[Receive order (web)] --> B{In stock?}",
			"\tB -->|yes (ship today)| C[Pack and ship]",
			"\tB -->|no| D[Email the customer]",
			"",
		].join("\n"),
		repaired: [
			"flowchart TD",
			'\tA["Receive order (web)"] --> B{"In stock?"}',
			'\tB -->|"yes (ship today)"| C["Pack and ship"]',
			"\tB -->|no| D[Email the customer]",
			"",
		].join("\n"),
	},
	{
		slip: "brackets in the title of a subgraph",
		source: [
			"flowchart LR",
			"\tsubgraph Back office (night shift)",
			"\t\tP[Print labels] --> Q[Load van]",
			"\tend",
			"\tQ --> R((Depot))",
			"",
		].join("\n"),
		repaired: [
			"flowchart LR",
			'\tsubgraph "Back office (night shift)"',
			"\t\tP[Print labels] --> Q[Load van]",
			"\tend",
			"\tQ --> R((Depot))",
			"",
		].join("\n"),
	},
	{
		slip: "non-ASCII text in a flowchart, as models write it in Japanese",
		source: ["flowchart TD", "\t受付[受付 (平日のみ)] --> 確認{在庫あり?}", ""].join("\n"),
		repaired: ["flowchart TD", '\t受付["受付 (平日のみ)"] --> 確認{"在庫あり?"}', ""].join("\n"),
	},
	{
		slip: "a time and a semicolon in a message of a sequence diagram",
		source: [
			"sequenceDiagram",
			"\tparticipant U as User",
			"\tparticipant S as Server",
			"\tU->>S: Open the ticket",
			"\tS-->>U: Closed at 10:30; see the log",
			"",
		].join("\n"),
		repaired: [
			"sequenceDiagram",
			"\tparticipant U as User",
			"\tparticipant S as Server",
			"\tU->>S: Open the ticket",
			"\tS-->>U: Closed at 10#58;30#59; see the log",
			"",
		].join("\n"),
	},
	{
		slip: "a message of a sequence diagram that goes on in the next line",
		source: [
			"sequenceDiagram",
			"\tAnn->>Ben: Please check the invoice",
			"\t\tThe total looks wrong.",
			"\tBen-->>Ann: On it",
			"",
		].join("\n"),
		repaired: [
			"sequenceDiagram",
			"\tAnn->>Ben: Please check the invoice<br>The total looks wrong.",
			"\tBen-->>Ann: On it",
			"",
		].join("\n"),
	},
	{
		slip: "times of day in a timeline",
		source: ["timeline", "\ttitle Day one", "\t09:30 : Kickoff", "\t13:00 : Review", ""].join("\n"),
		repaired: [
			"timeline",
			"\ttitle Day one",
			"\t09#58;30 : Kickoff",
			"\t13#58;00 : Review",
			"",
		].join("\n"),
	},
	{
		slip: "texts without quotes in an XY chart",
		source: [
			"xychart-beta",
			"\ttitle Sales (2027)",
			"\tx-axis [Q1 (est), Q2, Q3]",
			"\ty-axis Revenue (k$) 0 --> 100",
			"\tbar [20, 45, 70]",
			"",
		].join("\n"),
		repaired: [
			"xychart-beta",
			'\ttitle "Sales (2027)"',
			'\tx-axis ["Q1 (est)", "Q2", "Q3"]',
			'\ty-axis "Revenue (k$)" 0 --> 100',
			"\tbar [20, 45, 70]",
			"",
		].join("\n"),
	},
	{
		slip: "brackets in a point of a quadrant chart",
		source: [
			"quadrantChart",
			"\ttitle Reach and effort",
			"\tx-axis Low effort --> High effort",
			"\ty-axis Low reach --> High reach",
			"\tquadrant-1 Do now",
			"\tBlog (weekly): [0.3, 0.6]",
			"",
		].join("\n"),
		repaired: [
			"quadrantChart",
			"\ttitle Reach and effort",
			"\tx-axis Low effort --> High effort",
			"\ty-axis Low reach --> High reach",
			"\tquadrant-1 Do now",
			'\t"Blog (weekly)": [0.3, 0.6]',
			"",
		].join("\n"),
	},
];

/** Slips Mermaid draws without a word, with a part of the text missing: `shown` is the whole of it. */
const MISREAD = [
	{
		slip: "brackets in the texts of a mindmap",
		source: [
			"mindmap",
			"\troot((Launch))",
			"\t\tBudget (2027)",
			"\t\tRisks",
			"\t\t\tSupplier [late]",
			"",
		].join("\n"),
		repaired: [
			"mindmap",
			"\troot((Launch))",
			"\t\tBudget #40;2027#41;",
			"\t\tRisks",
			"\t\t\tSupplier #91;late#93;",
			"",
		].join("\n"),
		shown: "Budget (2027)",
	},
	{
		slip: "a colon in the name of a task of a Gantt chart",
		source: [
			"gantt",
			"\ttitle Release",
			"\tdateFormat YYYY-MM-DD",
			"\tPhase 1: design :a1, 2027-01-04, 5d",
			"\tBuild :after a1, 10d",
			"",
		].join("\n"),
		repaired: [
			"gantt",
			"\ttitle Release",
			"\tdateFormat YYYY-MM-DD",
			"\tPhase 1#58; design :a1, 2027-01-04, 5d",
			"\tBuild :after a1, 10d",
			"",
		].join("\n"),
		shown: "Phase 1: design",
	},
	{
		slip: "a number sign in a message of a sequence diagram",
		source: ["sequenceDiagram", "\tAnn->>Ben: Reopen ticket #42 please", ""].join("\n"),
		repaired: ["sequenceDiagram", "\tAnn->>Ben: Reopen ticket #35;42 please", ""].join("\n"),
		shown: "Reopen ticket #42 please",
	},
];

export { BEYOND_REPAIR, crlf, MISREAD, REFUSED, REPAIRED, SLIP, SOUND };
