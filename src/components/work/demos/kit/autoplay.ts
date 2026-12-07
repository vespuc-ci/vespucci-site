import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

/** Pause between the end of one run and the start of the next. */
export const LOOP_GAP_MS = 4000;

/** Thrown into a flow when its run is cancelled (replay, scrolled away, tab hidden, unmount). */
export class Cancelled extends Error {
  constructor() {
    super("Autoplay run cancelled");
    this.name = "Cancelled";
  }
}

/** What a flow gets for one run. Every await goes through `wait` or `until`, so a cancelled run stops at once. */
export interface Run {
  readonly signal: AbortSignal;
  /** True under prefers-reduced-motion: shorten waits and skip flights; the state changes still happen. */
  readonly reduce: boolean;
  /** Resolves after `ms`; rejects with Cancelled when the run is cancelled. */
  readonly wait: (ms: number) => Promise<void>;
  /** Waits for a promise (an animation's `finished`, a tween) but gives up when the run is cancelled. */
  readonly until: <T>(promise: Promise<T>) => Promise<T>;
}

/**
 * One pass of the demo's story. Start by resetting to the demo's opening state, then drive it with
 * `run.wait`/`run.until`. It must be safe to cancel at any await and to start again from the top.
 */
export type Flow = (run: Run) => Promise<void>;

export interface Autoplay<E extends HTMLElement> {
  /** Attach to the demo's root: the flow runs only while it is on screen and the tab is visible. */
  readonly ref: RefObject<E | null>;
  /** False until hydration; keep the CTA disabled until then. */
  readonly ready: boolean;
  readonly playing: boolean;
  /** Cancels the current run and starts the flow again from the top. Wire it to the CTA. */
  readonly replay: () => void;
}

type Status = "idle" | "playing" | "done" | "interrupted";

function makeRun(signal: AbortSignal, reduce: boolean): Run {
  const cancelled = new Promise<never>((_, reject) => {
    signal.addEventListener(
      "abort",
      () => {
        reject(new Cancelled());
      },
      { once: true }
    );
  });
  // Nobody may be awaiting it when the run is cancelled; that rejection is expected.
  cancelled.catch(() => undefined);
  const until = <T>(promise: Promise<T>) => Promise.race([promise, cancelled]);
  const wait = (ms: number) =>
    until(
      new Promise<void>(resolve => {
        if (ms <= 0) {
          resolve();
          return;
        }
        const timer = window.setTimeout(resolve, ms);
        signal.addEventListener(
          "abort",
          () => {
            window.clearTimeout(timer);
          },
          { once: true }
        );
      })
    );
  return { signal, reduce, wait, until };
}

/**
 * Plays `flow` when the demo scrolls into view, then loops it with a `LOOP_GAP_MS` pause for as long as it stays
 * on screen. Scrolling away or hiding the tab cancels the run; it restarts from the top on return.
 * Under reduced motion it plays once and holds the final state; the CTA still replays it.
 */
export function useAutoplay<E extends HTMLElement = HTMLDivElement>(
  flow: Flow,
  gapMs: number = LOOP_GAP_MS
): Autoplay<E> {
  const ref = useRef<E | null>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const controller = useRef<AbortController | null>(null);
  const reduceRef = useRef(false);

  const start = useCallback(() => {
    controller.current?.abort();
    const own = new AbortController();
    controller.current = own;
    setStatus("playing");
    flowRef.current(makeRun(own.signal, reduceRef.current)).then(
      () => {
        if (controller.current === own) {
          setStatus("done");
        }
      },
      (error: unknown) => {
        if (!(error instanceof Cancelled)) {
          reportError(error);
          if (controller.current === own) {
            setStatus("done");
          }
        }
      }
    );
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduceRef.current = motion.matches;
      setReduce(motion.matches);
    };
    onMotion();
    motion.addEventListener("change", onMotion);

    let onScreen = false;
    const sync = () => {
      setVisible(onScreen && document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", sync);
    const node = ref.current;
    const observer =
      node && "IntersectionObserver" in window
        ? new IntersectionObserver(
            ([entry]) => {
              onScreen = entry?.isIntersecting ?? false;
              sync();
            },
            { threshold: 0.35 }
          )
        : null;
    if (node && observer) {
      observer.observe(node);
    } else {
      onScreen = true;
      sync();
    }
    setReady(true);
    return () => {
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", sync);
      observer?.disconnect();
      controller.current?.abort();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) {
      return undefined;
    }
    if (status === "playing") {
      if (!visible) {
        controller.current?.abort();
        controller.current = null;
        setStatus("interrupted");
      }
      return undefined;
    }
    if (!visible) {
      return undefined;
    }
    if (status === "idle" || status === "interrupted") {
      start();
      return undefined;
    }
    if (reduce) {
      return undefined;
    }
    const timer = window.setTimeout(start, gapMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready, visible, status, reduce, gapMs, start]);

  return { ref, ready, playing: status === "playing", replay: start };
}
