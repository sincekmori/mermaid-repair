import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{
				// `mermaid-repair` is its src here, by the `paths` of tsconfig.json: nothing has to be built.
				resolve: { tsconfigPaths: true },
				test: { name: "node", include: ["test/*.test.ts"] },
			},
			{
				// The package as it is published, bundled for a browser and run in each engine.
				// `mermaid-stream` and `mermaid-repair` are dist here, as they are without `tsconfigPaths`.
				// Vite finds what mermaid-repair imports only once it runs, and would reload the tests then.
				optimizeDeps: { include: ["mermaid-repair > mdast-util-from-markdown"] },
				test: {
					name: "browser",
					include: ["test/browser/*.test.ts"],
					browser: {
						enabled: true,
						headless: true,
						provider: playwright(),
						instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
					},
				},
			},
		],
	},
});
