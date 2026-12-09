import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

// Cloudflare's preset (on top of @nkzw/oxlint-config) with type-aware rules via tsrs.
// Rules that do not fit this repo go in `rules` with a reason; a preset override can re-enable a rule, so check
// `overrides` too when turning one off.
export default defineConfig({
  extends: [cloudflare],
  env: { ...cloudflare.env, browser: true, node: true },
  ignorePatterns: [...cloudflare.ignorePatterns, "dist/**", ".astro/**", ".wrangler/**"],
  rules: {
    // Demos set CSS custom properties through `style={{ "--x": … } as CSSProperties}`; React's type has no slot for them.
    "typescript/no-unsafe-type-assertion": "off",
    // DOM narrowing (`event.target instanceof Node`) is the correct check in browser code.
    "@nkzw/no-instanceof": "off",
    // Flags a deliberate snapshot copy taken before splicing the original inside the loop (Dashboard.tsx).
    "unicorn/no-useless-spread": "off",
    // React Compiler rules. The demos are not compiled with it, and their effects (reset on prop change, timers,
    // animation refs) are intentional. Revisit if the React Compiler is adopted.
    "react/set-state-in-effect": "off",
    "react/refs": "off",
    "react/immutability": "off",
    "react-hooks/exhaustive-deps": "off",
    // Opinionated @nkzw quality rules that fight small, local demo code without catching bugs.
    "quality/no-known-value-widening": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-array-filter-map": "off",
    "quality/no-unknown-returns": "off",
    "unicorn/consistent-function-scoping": "off",
  },
  overrides: [
    {
      files: ["**/*.tsx"],
      rules: { "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }] },
    },
    { files: ["**/*.astro"], globals: { Astro: "readonly" } },
    { files: ["scripts/**", "*.config.ts", "*.config.mjs"], rules: { "no-console": "off" } },
    // Worker logs land in Workers Logs; console is the logging API there.
    { files: ["worker/**"], rules: { "no-console": "off" } },
  ],
});
