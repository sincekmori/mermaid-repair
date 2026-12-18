import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{ test: { name: "node", include: ["test/*.test.ts"] } },
			{
				// The package as it is published, bundled for a browser and run in each engine.
				// `mermaid-repair` is dist here: Vite does not follow the `paths` of tsconfig.json
				// unless asked to, and they give src only to the type checker.
				// Vite's cache of dependencies does not know when dist changes: they are found anew on each run.
				optimizeDeps: { force: true },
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
