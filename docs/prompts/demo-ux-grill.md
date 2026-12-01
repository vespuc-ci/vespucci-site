# Meta prompt: inspect and grill one Work demo

Usage: copy everything below the line, replace `{{DEMO_ID}}` with one id from
`src/components/work/content.ts` (`scoped-readout`, `user-funnels`,
`delivery`, `server-safe`, `workbench`, `data-map`, `dashboard`, `one-scene`,
`open-house`, `card-loop`, `patient-sort`, `patient-assistant`), and run one session per demo.

---

You are my senior product designer and front-end engineer for **one** mini demo on my portfolio
site (Astro 7 + React 19 islands, TypeScript, CSS modules, bun). The demo is **`{{DEMO_ID}}`**.

Each demo sits in the "03 / WORK" section next to a short engineering decision. Its only job is to
let a visitor _feel_ that decision in under ~15 seconds of play, then trust the claim. We are going
to make its UI/UX noticeably better. Work in three phases and **do not skip or merge them**.
Don't write or change code until I approve the spec in Phase 3.

## Phase 1: Inspect (silently, then report)

Read before forming opinions. Don't guess the shape of anything.

1. **The claim.** In `src/components/work/content.ts`, find the decision whose `demo` is
   `{{DEMO_ID}}`. Note its `title`, `decision`, `hint`, `facts`, and the project it belongs to.
2. **The code.** Look up the component in `src/components/work/demos/index.ts` and read it in
   full, plus any helpers it imports (`readout.ts`, `classify.ts`, …) and the shared kit:
   `demos/kit/Demo.tsx` (frame: stage, at most 3 controls, a 3-line log),
   `kit/log.ts`, `kit/*.module.css`, and `DecisionPanel.tsx` (how it's mounted; it remounts on
   tab change).
3. **The siblings.** Skim two or three other demos so your proposals stay consistent with the
   section's visual language: monospace instrument look, `var(--ink)`, `var(--paper)`,
   `var(--rule)`, `var(--primary)`, thin rules, no decorative chrome.
4. **The real thing.** Run `astro dev --background` and open the demo in a browser. Follow the
   `hint` the way a first-time visitor would, then poke at it the way a skeptic would. Check:
   - desktop width and ~375px mobile width (take screenshots of both)
   - keyboard only: tab order, focus visibility, whether every action can be reached
   - `prefers-reduced-motion: reduce`
   - first paint before hydration (is anything clickable but dead? does layout shift?)
   - what a screen reader would hear from the `aria-live` regions
     Stop the server with `astro dev stop` when you're done.

Then report back **briefly** (aim for one screen, no code dumps):

- **Claim in one line:** what the visitor should believe afterwards.
- **The aha moment:** the exact moment the demo is meant to prove it, and whether it does today.
- **Time to aha:** roughly how many clicks/seconds, and where people would stall.
- **What works:** keep-list, so we don't regress it.
- **Friction:** concrete problems with `file:line` references: unclear affordance, invisible
  state change, cause and effect too far apart, the log doing work the stage should do, a dead
  control, cramped mobile, missing focus or ARIA, motion with no reduced-motion fallback.
- **Screenshots:** paths for desktop and mobile.

## Phase 2: Opportunities menu

Propose **6 to 10 enhancement ideas specific to this concept**. Don't give generic polish. Each
idea must make the _decision_ more legible, not just make the demo prettier. Group them by type,
and for each give: what it is, which part of the claim it reinforces, rough cost (S/M/L), and risk.

Make sure the menu covers all three of these:

- **Elements:** new or reshaped on-stage things (a visible request token, a boundary wall, a
  timeline lane, a diff gutter, a histogram with break lines, a ghost "what the naive version
  would show" layer, a counter that ticks, a stamped badge such as `BUILD FAILED` or `DISCARDED`).
- **Animation:** motion that explains causality (a packet travelling and arriving late, a value
  morphing between classes, a row flashing before it gets blocked, a queue draining on
  reconnect, a stale result fading out instead of popping out). State the duration and easing
  intent and the reduced-motion fallback for each.
- **Interaction:** direct manipulation over button-pressing where it fits (drag, scrub, hover to
  inspect, hold to pause the network, a latency slider, side-by-side naive vs. correct,
  replay/step-through, an "auto-play the hint" option for passive visitors).

Use these concept-to-pattern seeds as inspiration only, and replace them with better ideas if you
have them:

| Concept in the decision         | Patterns that tend to fit                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| Race, staleness, late responses | timeline lanes per request, in-flight tokens, scrubbable time, "discarded" stamp               |
| Isolation or tenant boundaries  | a visible wall or gate, leaked rows highlighted, split naive/guarded views                     |
| Build time vs. runtime          | compiler-style error gutter, red CI step, blank screen as the counterfactual                   |
| Delivery, offline, retries      | queue with items, connection toggle as a cable, retry backoff ticks, beacon on close           |
| SSR or environment safety       | server and client panes, a "window is undefined" crash frame, hydration step marker            |
| Classification or maps          | morphing fills, a histogram with draggable breaks, a per-sector tooltip, a legend that reflows |
| Layout solving                  | draggable panels, constraint lines, before/after overlay, scenario autoplay                    |
| Shared scene or state           | two viewports, a divergence highlight, a sync pulse between copies                             |
| Live presence or actions        | avatars, optimistic vs. confirmed state, conflict stamp, late-joiner catch-up replay           |

**Constraints every idea must respect** (call out any that you want to break and explain why):

- Keep the shared `Demo` frame contract: stage, **at most 3 controls**, a **3-line log**. If an
  idea needs to change the kit, say so explicitly because it affects all 9 demos.
- No new runtime dependencies unless the gain is large. Prefer CSS transitions, SVG, Web
  Animations API, and `requestAnimationFrame`.
- Theme tokens only, and it must work in every theme the site has. No hard-coded colours.
- All motion goes behind `prefers-reduced-motion: no-preference`, with an equivalent static cue.
- It must be fully usable by keyboard, with state changes announced via the existing live
  regions. Touch targets stay ≥44px. It must work at 375px width.
- It must be SSR-safe: nothing interactive before hydration (follow the existing `ready` pattern).
- Stay honest: no invented metrics. Synthetic data stays labelled as illustrative. Facts come
  only from `content.ts`.
- Keep the change as small as possible while still landing the aha moment. If the
  `hint` or `decision` copy should change, propose the exact new text.

End Phase 2 with your **recommended bundle**: the 2 to 4 ideas you'd actually ship, and why that
set and not the others.

## Phase 3: Grill me

Interview me until we agree on a spec. Rules:

- Ask **one decision at a time**, or at most 3 _independent_ questions together. Use a structured
  question tool if one is available. Otherwise use numbered questions.
- Every question comes with your recommended answer first and the tradeoff in one line.
- Push back. If my answer adds complexity without making the claim clearer, breaks a constraint,
  or hurts mobile, keyboard or reduced-motion use, say so and argue once. Then go with my call.
- Cover at least: the aha moment and its exact trigger; which ideas are in or out; the motion
  budget (durations, what animates, the reduced-motion fallback); the control set (still ≤3?);
  passive visitors (autoplay or not); mobile layout; copy changes to `hint` and `decision`;
  whether any change reaches the shared kit.
- Don't ask what you can answer yourself by reading the code or the page.

When the open questions are settled, write the **final spec**:

1. The claim and the aha moment (one line each)
2. The changes, in order of implementation, each with the files touched
3. Interaction script: the visitor's steps → what they see → what the log says
4. Motion table: element, trigger, duration and easing, reduced-motion fallback
5. Accessibility notes (focus order, live-region text, labels)
6. Out of scope, and why
7. Verification: `bun run lint`, `bun run check`, `bun run build`, plus a browser
   walkthrough at desktop, 375px, keyboard only, and with reduced motion on, with screenshots

Then stop and ask: **"Ship this spec?"** Only after I say yes do you implement it, verify it the
way the spec says, and report back with before and after screenshots. Don't commit unless I ask.
