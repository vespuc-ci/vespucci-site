import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import type { Run } from "./autoplay";
import a from "./autoplay.module.css";

/** Class for the cursor's overlay: an absolutely positioned, aria-hidden div inside a `position: relative` host. */
export const cursorLayerClass = a["layer"] ?? "";

const MOVE_MS = 650;
const EASE = "cubic-bezier(.22,1,.36,1)";

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface GhostCursor {
  /** Glides the pointer tip to the centre of `target` (plus an offset in px), showing the pointer if hidden. */
  readonly moveTo: (run: Run, target: Element | null | undefined, offset?: Point, ms?: number) => Promise<void>;
  /** Moves the pointer by a delta in px, e.g. while dragging with `press(true)`. */
  readonly moveBy: (run: Run, dx: number, dy: number, ms?: number) => Promise<void>;
  /** Holds the button down (true) or lets go (false); drags show the pressed pointer. */
  readonly press: (down: boolean) => void;
  /** A press-and-release with a ripple at the tip. Do the click's state change right after awaiting this. */
  readonly click: (run: Run) => Promise<void>;
  /** Fades the pointer out. */
  readonly hide: () => void;
  /** Cancels every animation and hides the pointer at once. Call at the start of each run. */
  readonly reset: () => void;
}

const ARROW =
  '<svg viewBox="0 0 16 20" width="18" height="22" aria-hidden="true"><path d="M1 1 L1 15.5 L4.9 11.9 L7.4 18 L10.2 16.8 L7.7 10.8 L13 10.6 Z"/></svg>';

/**
 * A pretend visitor's pointer for flows that click through a UI. Render `<div ref={layerRef} className={cursorLayerClass} aria-hidden="true" />`
 * as the last child of a `position: relative` element covering the stage. Positions are measured at call time, so it
 * works in every layout. Under reduced motion the pointer never shows and every call resolves at once.
 */
export function useGhostCursor(): {
  readonly layerRef: RefObject<HTMLDivElement | null>;
  readonly cursor: GhostCursor;
} {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const state = useRef<{ el: HTMLSpanElement | null; at: Point | null; anims: Set<Animation> }>({
    el: null,
    at: null,
    anims: new Set(),
  });

  const cursor = useMemo<GhostCursor>(() => {
    const ensure = (): HTMLSpanElement | null => {
      const layer = layerRef.current;
      if (!layer) {
        return null;
      }
      let el = state.current.el;
      if (!el || el.parentElement !== layer) {
        el = document.createElement("span");
        el.className = a["pointer"] ?? "";
        el.innerHTML = ARROW;
        layer.append(el);
        state.current.el = el;
        state.current.at = null;
      }
      return el;
    };

    const place = (point: Point) => `translate(${String(point.x)}px, ${String(point.y)}px)`;

    const track = async (run: Run, animation: Animation) => {
      state.current.anims.add(animation);
      try {
        await run.until(animation.finished);
      } finally {
        state.current.anims.delete(animation);
      }
    };

    const glide = async (run: Run, to: Point, ms: number) => {
      const el = ensure();
      if (run.reduce || !el) {
        return;
      }
      const from = state.current.at;
      el.dataset["shown"] = "";
      state.current.at = to;
      if (from === null) {
        // First appearance: fade in a little below the target, then settle on it.
        const start = { x: to.x + 24, y: to.y + 36 };
        el.style.transform = place(to);
        await track(
          run,
          el.animate(
            [
              { transform: place(start), opacity: 0 },
              { transform: place(to), opacity: 1 },
            ],
            { duration: ms, easing: EASE }
          )
        );
        return;
      }
      el.style.transform = place(to);
      await track(
        run,
        el.animate([{ transform: place(from) }, { transform: place(to) }], { duration: ms, easing: EASE })
      );
    };

    return {
      moveTo: async (run, target, offset = { x: 0, y: 0 }, ms = MOVE_MS) => {
        const layer = layerRef.current;
        if (!layer || !target) {
          return;
        }
        const base = layer.getBoundingClientRect();
        const box = target.getBoundingClientRect();
        await glide(
          run,
          { x: box.left - base.left + box.width / 2 + offset.x, y: box.top - base.top + box.height / 2 + offset.y },
          ms
        );
      },
      moveBy: async (run, dx, dy, ms = MOVE_MS) => {
        const at = state.current.at;
        if (at === null) {
          return;
        }
        await glide(run, { x: at.x + dx, y: at.y + dy }, ms);
      },
      press: down => {
        const el = state.current.el;
        if (el && down) {
          el.dataset["down"] = "";
        } else if (el) {
          delete el.dataset["down"];
        }
      },
      click: async run => {
        const el = state.current.el;
        const layer = layerRef.current;
        const at = state.current.at;
        if (run.reduce || !el || !layer || at === null) {
          return;
        }
        el.dataset["down"] = "";
        const ripple = document.createElement("span");
        ripple.className = a["ripple"] ?? "";
        ripple.style.transform = place(at);
        layer.append(ripple);
        const wave = ripple.animate(
          [
            { transform: `${place(at)} translate(-50%, -50%) scale(0.3)`, opacity: 0.9 },
            { transform: `${place(at)} translate(-50%, -50%) scale(1.6)`, opacity: 0 },
          ],
          { duration: 420, easing: "ease-out" }
        );
        try {
          await run.wait(140);
        } finally {
          delete el.dataset["down"];
        }
        void track(run, wave)
          .catch(() => undefined)
          .finally(() => {
            ripple.remove();
          });
      },
      hide: () => {
        const el = state.current.el;
        if (el) {
          delete el.dataset["shown"];
          delete el.dataset["down"];
        }
        state.current.at = null;
      },
      reset: () => {
        for (const animation of state.current.anims) {
          animation.cancel();
        }
        state.current.anims.clear();
        layerRef.current?.replaceChildren();
        state.current.el = null;
        state.current.at = null;
      },
    };
  }, []);

  return { layerRef, cursor };
}
