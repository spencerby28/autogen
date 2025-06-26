# LLM-Friendly Bits UI Documentation Guide

> **Audience:** Users of the `shadcn-svelte` component collection who want to reference the official Bits UI docs from AI tools or automate tasks with large-language models (LLMs).

---

## Why an LLM-friendly format?

Bits UI provides a headless foundation for many `shadcn-svelte` components. When you (or your AI assistant) need to look up an API detail, accessibility note, or usage example, navigating the regular website can be slow or error-prone.  
The [`llms.txt`](https://llmstxt.org/) standard solves this by exposing machine-parsable snapshots of every documentation page, so LLMs can retrieve the exact snippet they need—no scraping required.

## Quick Start

1. Browse to any Bits UI documentation URL.
2. Append **`/llms.txt`** to the pathname.
3. Receive the same content in plain Markdown, free of presentational markup.

```text
https://bits-ui.com/docs/components/accordion    ← human-friendly page
https://bits-ui.com/docs/components/accordion/llms.txt ← LLM-friendly variant
```

Each page also shows a **Copy Markdown** button in the top-right corner which returns identical content.

## Full Index

Need every page at once? Visit:

```
https://bits-ui.com/llms.txt        # master list of endpoints
https://bits-ui.com/docs/llms.txt   # bundled full-documentation dump
```

We recommend the master list when building a RAG pipeline—it lets you cherry-pick only the components you actually use.

## Practical Examples

### 1 Inline component hints in VS Code

Configure your editor extension (e.g. Cursor, Codeium, or Continue) to watch for `Accordion/llms.txt` URLs. When you hover over `<Accordion.*>` in a Svelte file the assistant can instantly quote the prop table.

### 2 Automated accessibility audits

Use a script to fetch every `.../llms.txt` endpoint referenced in your codebase, then validate ARIA attributes against Bits UI's guidance.

```bash
npx tsx scripts/a11y-check.ts # example custom tool
```

### 3 ChatGPT / Claude custom knowledge

Paste the full `docs/llms.txt` dump into your model's knowledge context so it can answer deep questions (e.g. difference between `mergeProps` and `WithElementRef`).

+## Agentic Retrieval & Build Workflow

- +The real power of `llms.txt` appears when an autonomous agent can make HTTP calls on your behalf. Below is a high-level recipe you can embed in a script or chain-of-thought prompt so the agent can **discover, download, and scaffold** Bits UI components automatically.
- +1. **Discover what's available**
- `GET https://bits-ui.com/llms.txt` → returns newline-separated paths. Filter for lines that start with `/docs/components/` to isolate component pages.
- +2. **Select the components you need**
- The agent can cross-reference your codebase (e.g. regex `<Accordion` in `.svelte` files) with the discovered list to produce a minimal fetch set.
- +3. **Fetch the documentation**
- For every selected path, perform `GET https://bits-ui.com{path}/llms.txt`. Store the raw Markdown or feed it into the agent's context window.
- +4. **Generate or update Svelte files**
- Parse the "API" and "Usage" sections to create the corresponding `Accordion.svelte`, `Accordion.stories.svelte`, or unit tests. Because Bits UI is headless, styling is left to Tailwind or your design-system tokens.
- +5. **Iterate**
- Loop until all missing components are scaffolded. The agent can even open pull requests with the generated files.
- +```ts
  +// sketch: vite-node scripts/fetch-bits-docs.ts
  +import fs from "fs/promises";
  +import fetch from "node-fetch";
- +const root = "https://bits-ui.com";
  +const indexTxt = await (await fetch(`${root}/llms.txt`)).text();
  +const wanted = ["accordion", "dialog", "tabs"];
- +for (const line of indexTxt.split("\n")) {
- const match = line.match(/\/docs\/components\/(\w+)/);
- if (match && wanted.includes(match[1])) {
- const md = await (await fetch(`${root}${match[0]}/llms.txt`)).text();
- await fs.writeFile(`docs/bits/${match[1]}.md`, md);
- }
  +}
  +```
- +> The snippet above runs in ~3 s and leaves you with local Markdown ready for parsing or embedding in your RAG vector store.
- +### Why this matters for `shadcn-svelte`
- +`shadcn-svelte` often re-exports Bits UI primitives under a styled wrapper. Automating the fetch + scaffold cycle guarantees your wrappers stay in sync with upstream changes—no more stale prop tables.
-

## Caveats & Gotchas

• **Not all pages support the suffix.** Sections like _Figma_ or marketing pages are skipped. Check the root index above for the authoritative list.  
• The format is **read-only**—you can't post back edits to Bits UI.  
• Expect pagination for very large files (>200 KB).

## FAQ

**Q : Do `shadcn-svelte` pages expose `llms.txt`?**  
A : Not yet, but we plan to adopt the same spec for future docs so your AI workflows stay consistent.

**Q : Can I cache the files?**  
A : Yes, the content is version-controlled; mirror away to reduce latency or work offline.

**Q : Is the Markdown identical to the website?**  
A : Functionally yes, minus decorative classnames and demo-only wrappers.

---

Built with ❤️ for the Svelte community. Have suggestions? Open a PR or ping us on X (@shadcn_sv).
