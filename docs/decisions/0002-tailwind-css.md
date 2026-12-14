# ADR 0002 — Tailwind CSS for the web UI

- Status: accepted
- Date: 2026-12-14

## Context

v0.1 styled the UI with plain CSS: a handful of global classes (`.msg`, `.meta`,
`.bar`, …) and CSS variables in `app/globals.css`. Upcoming layers add much more UI
(tool steps in v0.2, uploaded documents in v0.3, agent steps streaming live in v0.5).
Global class names would grow into a stylesheet that is hard to keep in sync with
one-component-per-file components.

## Decision

- Use **Tailwind CSS v4** in `apps/web`, wired with the `@tailwindcss/turbopack` loader
  as the Next.js 16 CSS guide describes (`next.config.ts` → `turbopack.rules`).
- Design tokens stay in `app/globals.css`, now as a Tailwind `@theme` (`--color-bg`,
  `--color-fg`, `--color-muted`, `--color-border`, `--color-accent`, `--color-danger`),
  with dark-mode values overriding them under `prefers-color-scheme: dark`.
- Components style themselves with utility classes built on those tokens
  (`bg-bg`, `text-muted`, `border-border`, …). No component-specific global classes.

## Consequences

- Styles live next to the markup they affect; deleting a component deletes its styles.
- Colours change in one place (`@theme`), and dark mode keeps working without `dark:` variants.
- Repeated class strings are a signal to extract a component (e.g. `ChatButton`), in
  line with the existing "extract repeated JSX" rule.
- Builds with webpack/Rspack would need `@tailwindcss/postcss` instead of the Turbopack loader.
