// Copyright 2026 Shinsuke Mori
// SPDX-License-Identifier: Apache-2.0

// Mermaid as the tests draw with it.

import { createMermaid } from "mermaid";

const mermaid = createMermaid();

/** Mermaid's drawing as a caller's own function, with the sources it was asked to draw. */
function counted(): { draw: (source: string) => Promise<string>; asked: string[] } {
	const asked: string[] = [];
	return {
		asked,
		async draw(source: string): Promise<string> {
			asked.push(source);
			const { svg } = await mermaid.render("diagram", source);
			return svg;
		},
	};
}

/** Whether Mermaid draws a source as it is. */
async function draws(source: string): Promise<boolean> {
	try {
		await mermaid.render("diagram", source);
		return true;
	} catch {
		return false;
	}
}

export { counted, draws, mermaid };
