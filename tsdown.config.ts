import { defineConfig } from "tsdown";

/**
 * The one build configuration of every package in `packages/*`, which have none of their own.
 */
export default defineConfig({
	workspace: ["packages/*"],
	// ES modules only, with bundled types, package.json `exports` generated from the outputs.
	// Node.js 24 and later load them with `require` too.
	entry: ["src/index.ts"],
	format: ["esm"],
	// Oxc writes the types from the annotations of what src exports, which it requires: stable and fast, where TypeScript Go is experimental.
	dts: { generator: "oxc" },
	clean: true,
	treeshake: true,
	exports: { legacy: true },
	// Validate the published package shape on every build (locally and in CI).
	publint: true,
	attw: { profile: "esm-only" },
});
