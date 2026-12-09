# vespucci-site

Website for Vespucci, at vespuc.ci.

> Discovery is not enough.

This is a clean-slate rebuild. Only three things carry over: the motto, the signature colour `#290197`, and the aesthetic (renaissance editorial modernism, with Renaissance cartography and engraving as a way of thinking, not decoration). Brand and philosophy docs live outside this repo.

## Stack

- Astro 7, static output, zero JS by default. Pages and layout use Astro components; interactive case-study demos are React islands (`client:visible`).
- Plain CSS with custom properties and Astro scoped styles. No Tailwind.
- Content: MDX in the repo, content collections with Zod schemas. No CMS.
- Images go through `astro:assets`, so a missing file fails the build.
- Hosting: Cloudflare Pages, deploying `main`. The `/contact` form posts to a small Worker script (`worker/index.ts`) that checks Cloudflare Turnstile and mails the message through Email Service; `hello@vespuc.ci` stays listed as a `mailto:` link.

## Type safety

- `astro/tsconfigs/strictest`, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature` and `noImplicitOverride`.
- `astro check` runs on TypeScript 6. It does not support TypeScript 7 yet, so keep `typescript@^6` until it does.
- Lint: oxlint with `@cloudflare/oxlint-config`, type-aware through `tsrs`. Type-aware rules cover `.ts`/`.tsx`; `.astro` frontmatter gets the syntactic rules only, and `astro check` type-checks it. Rules turned off are listed with reasons in `oxlint.config.ts`. Warnings fail the run.
- Format: oxfmt (`bun run format`). Lefthook runs lint and format check on staged files, and checks Conventional Commit subjects.
- All external data (frontmatter, env, JSON) is parsed with Zod at build time. No unchecked casts.

## Scripts

```sh
bun install
bun run dev      # local dev server
bun run verify   # check + lint + format check + build (same as CI)
```

CI (`.github/workflows/ci.yml`) runs check, lint, format check and build on every PR and every push to `main`.
