# mermaid-utils

Libraries for showing the [Mermaid](https://mermaid.js.org) diagrams that LLMs write.

| Package                           | What it does                                                                                      |
| :-------------------------------- | :------------------------------------------------------------------------------------------------ |
| [mermaid-repair](packages/repair) | Repairs the syntax slips LLMs make in Mermaid diagrams, without calling the model again.          |
| [mermaid-stream](packages/stream) | Shows a Mermaid diagram that a model is still writing, growing as it is written, without flicker. |

## Development

```sh
pnpm install
pnpm build          # tsdown, every package (incl. publint + attw)
pnpm test           # vitest, in Node
pnpm test:browser   # the built packages, bundled by Vite, in Chromium, Firefox and WebKit
pnpm typecheck      # tsc --noEmit
pnpm lint           # oxlint --type-aware
pnpm format         # oxfmt --write .
```

`pnpm test:browser` needs the browsers of Playwright, which `pnpm browsers` downloads once.

Versioning and publishing use [Changesets](https://github.com/changesets/changesets): `pnpm changeset` describes a change, and merging to `main` opens a Version Packages PR that publishes to npm when merged.

## License

[Apache-2.0](LICENSE)
