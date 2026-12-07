import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Demo } from "./kit/Demo";
import { useAutoplay } from "./kit/autoplay";
import type { Flow } from "./kit/autoplay";
import { Cta } from "./kit/Cta";
import { cursorLayerClass, useGhostCursor } from "./kit/cursor";
import { chipText, MiniShop } from "./MiniShop";
import type { ShopCall, ShopPage } from "./MiniShop";
import k from "./sdk.module.css";

export const BATCH_SIZE = 5;
/** A batch leaves this long after its first event, or as soon as it is full. */
export const BATCH_WINDOW_MS = 2000;
/** Gap between batches while draining a backlog. */
export const DRAIN_MS = 500;

const QUEUE_DOTS = 10;
const GRAIN_MS = 850;
const GRAIN_STAGGER_MS = 70;
const GLOW_MS = 1000;
const RECEIVING_MS = 900;
/** Deterministic vertical offsets, one per grain in a batch. */
const JITTER = [-6, 3, -2, 6, -4] as const;

/** A full batch leaves the moment its fifth event lands: the grain flight plus the stagger. */
const FLIGHT_MS = GRAIN_MS + GRAIN_STAGGER_MS * (BATCH_SIZE - 1) + 150;
/**
 * The five shop events must stay inside the batch window, so the cursor shops quickly: a longer first glide,
 * then ~380ms per step including the click.
 */
const FIRST_MOVE_MS = 600;
const MOVE_MS = 220;
const STEP_MS = 20;

export interface Chip {
  readonly id: number;
  readonly text: string;
}

export interface Batch {
  readonly id: number;
  readonly chips: ReadonlyArray<Chip>;
}

export interface State {
  readonly queue: ReadonlyArray<Chip>;
  readonly tracked: number;
  readonly delivered: number;
  /** The most recent batch to reach the server. */
  readonly batch: Batch | null;
  /** Delay until the next send attempt, or null when nothing is scheduled. */
  readonly nextAttemptMs: number | null;
  /** Bumped on every reschedule so a stale timer can be told apart from the current one. */
  readonly schedule: number;
  readonly nextId: number;
}

export type Action =
  | { readonly type: "track"; readonly call: ShopCall }
  | { readonly type: "attempt"; readonly schedule: number }
  | { readonly type: "reset" };

export const initialState: State = {
  queue: [],
  tracked: 0,
  delivered: 0,
  batch: null,
  nextAttemptMs: null,
  schedule: 0,
  nextId: 0,
};

function scheduleAttempt(state: State, delay: number): State {
  return { ...state, nextAttemptMs: delay, schedule: state.schedule + 1 };
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "track": {
      const queue = [...state.queue, { id: state.nextId, text: chipText(action.call) }];
      const next: State = {
        ...state,
        queue,
        nextId: state.nextId + 1,
        tracked: state.tracked + 1,
      };
      if (queue.length >= BATCH_SIZE) {
        return scheduleAttempt(next, 0);
      }
      return state.nextAttemptMs === null ? scheduleAttempt(next, BATCH_WINDOW_MS) : next;
    }
    case "attempt": {
      if (action.schedule !== state.schedule) {
        return state;
      }
      if (state.queue.length === 0) {
        return { ...state, nextAttemptMs: null };
      }
      const chips = state.queue.slice(0, BATCH_SIZE);
      const rest = state.queue.slice(BATCH_SIZE);
      const next: State = {
        ...state,
        queue: rest,
        delivered: state.delivered + chips.length,
        nextId: state.nextId + 1,
        batch: { id: state.nextId, chips },
      };
      return rest.length > 0 ? scheduleAttempt(next, DRAIN_MS) : { ...next, nextAttemptMs: null };
    }
    case "reset": {
      return { ...initialState, nextId: state.nextId, schedule: state.schedule + 1 };
    }
  }
}

interface Shop {
  readonly page: ShopPage;
  readonly cart: number;
  readonly ordered: boolean;
}

const OPENING: Shop = { page: "home", cart: 0, ordered: false };

export function Delivery() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [shop, setShop] = useState<Shop>(OPENING);
  const [glowing, setGlowing] = useState(false);
  const [receiving, setReceiving] = useState(false);
  /** The server count, synced when a batch lands rather than when it is queued. */
  const [shown, setShown] = useState(0);

  const pipeRef = useRef<HTMLSpanElement>(null);
  const serverRef = useRef<HTMLDivElement>(null);
  const grainsRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const animationsRef = useRef<Array<Animation>>([]);
  const timersRef = useRef<Array<number>>([]);
  const receivingTimerRef = useRef<number | null>(null);
  const lastBatchRef = useRef<number | null>(null);
  const deliveredRef = useRef(state.delivered);
  deliveredRef.current = state.delivered;
  const { layerRef, cursor } = useGhostCursor();

  /** Drops every grain, flight and timer a previous (possibly cancelled) run left behind. */
  const clearRun = useCallback(() => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
    for (const animation of animationsRef.current) {
      animation.cancel();
    }
    animationsRef.current = [];
    grainsRef.current?.replaceChildren();
    if (receivingTimerRef.current !== null) {
      window.clearTimeout(receivingTimerRef.current);
      receivingTimerRef.current = null;
    }
  }, []);

  const flow: Flow = async run => {
    cursor.reset();
    clearRun();
    dispatch({ type: "reset" });
    setGlowing(false);
    setReceiving(false);
    setShown(0);
    setShop(OPENING);
    await run.wait(run.reduce ? 0 : 260);

    const hit = async (selector: string, ms = MOVE_MS) => {
      await cursor.moveTo(run, ref.current?.querySelector(selector), { x: 0, y: 0 }, run.reduce ? 0 : ms);
      await cursor.click(run);
    };
    const track = async (call: ShopCall) => {
      dispatch({ type: "track", call });
      await run.wait(run.reduce ? 0 : STEP_MS);
    };

    await hit('[data-shop="view"]', FIRST_MOVE_MS);
    setShop({ page: "product", cart: 0, ordered: false });
    await track({ kind: "page", path: "/product" });

    await hit('[data-shop="add"]');
    setShop({ page: "product", cart: 1, ordered: false });
    await track({ kind: "track", name: "add_to_cart" });

    await hit('[data-shop="add"]');
    setShop({ page: "product", cart: 2, ordered: false });
    await track({ kind: "track", name: "add_to_cart" });

    await hit('[data-shop="cart"]');
    setShop({ page: "cart", cart: 2, ordered: false });
    await track({ kind: "page", path: "/cart" });

    await hit('[data-shop="checkout"]');
    setShop({ page: "cart", cart: 0, ordered: true });
    await track({ kind: "track", name: "checkout" });
    /* Fifth event: the batch is full, so it leaves at once instead of waiting out the window. */
    await run.wait(run.reduce ? 300 : FLIGHT_MS);

    await hit('[data-shop="home"]');
    setShop({ page: "home", cart: 0, ordered: true });
    await track({ kind: "page", path: "/" });
    /* Sixth event: alone in the queue, so it waits the whole window before leaving. */
    await run.wait(BATCH_WINDOW_MS);
    await run.wait(run.reduce ? 200 : GRAIN_MS + 300);
    cursor.hide();
  };

  const { ref, ready, replay } = useAutoplay<HTMLDivElement>(flow);

  useEffect(() => () => clearRun(), [clearRun]);

  useEffect(() => {
    if (state.nextAttemptMs === null) {
      return undefined;
    }
    const { schedule } = state;
    const timer = window.setTimeout(() => {
      dispatch({ type: "attempt", schedule });
    }, state.nextAttemptMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [state.nextAttemptMs, state.schedule]);

  useEffect(() => {
    const batch = state.batch;
    if (!batch || lastBatchRef.current === batch.id) {
      return;
    }
    lastBatchRef.current = batch.id;

    const target = deliveredRef.current;
    const count = batch.chips.length;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const startReceiving = () => {
      setReceiving(true);
      setShown(target);
      if (receivingTimerRef.current !== null) {
        window.clearTimeout(receivingTimerRef.current);
      }
      const stop = window.setTimeout(() => {
        setReceiving(false);
      }, RECEIVING_MS);
      receivingTimerRef.current = stop;
      timersRef.current.push(stop);
    };

    setGlowing(true);
    const dim = window.setTimeout(() => {
      setGlowing(false);
    }, GLOW_MS);
    timersRef.current.push(dim);

    if (reduce) {
      startReceiving();
      return;
    }

    const host = ref.current;
    const layer = grainsRef.current;
    const pipe = pipeRef.current;
    const server = serverRef.current;
    if (!host || !layer || !pipe || !server) {
      startReceiving();
      return;
    }

    const hostRect = host.getBoundingClientRect();
    const pipeRect = pipe.getBoundingClientRect();
    const serverRect = server.getBoundingClientRect();
    const vertical = pipeRect.height > pipeRect.width;

    /* Grains leave from where their queue dots sat, enter the pipe, and land on the server. */
    const dotsRect = dotsRef.current?.getBoundingClientRect();
    const pipeX = (vertical ? (pipeRect.left + pipeRect.right) / 2 : pipeRect.left) - hostRect.left;
    const pipeY = (vertical ? pipeRect.top : (pipeRect.top + pipeRect.bottom) / 2) - hostRect.top;
    const endX = (vertical ? (pipeRect.left + pipeRect.right) / 2 : serverRect.left) - hostRect.left;
    const endY = (vertical ? serverRect.top : (serverRect.top + serverRect.bottom) / 2) - hostRect.top;
    const at = (x: number, y: number, scale: number) =>
      `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px) scale(${String(scale)})`;

    for (let index = 0; index < count; index += 1) {
      const grain = document.createElement("span");
      grain.className = k["grain"] ?? "";
      layer.append(grain);
      const jitter = JITTER[index % JITTER.length] ?? 0;
      const startX = dotsRect ? dotsRect.left - hostRect.left + 3 + index * 10 : pipeX;
      const startY = dotsRect ? (dotsRect.top + dotsRect.bottom) / 2 - hostRect.top : pipeY;
      const animation = grain.animate(
        [
          { transform: at(startX, startY, 1), opacity: 1, offset: 0 },
          { transform: at(pipeX, pipeY, 1.15), opacity: 1, offset: 0.4 },
          { transform: at(endX, endY + jitter, 0.4), opacity: 0, offset: 1 },
        ],
        {
          duration: GRAIN_MS,
          delay: index * GRAIN_STAGGER_MS,
          easing: "cubic-bezier(.45,0,.2,1)",
          fill: "forwards",
        }
      );
      animation.onfinish = () => {
        grain.remove();
      };
      animationsRef.current.push(animation);
    }

    const land = window.setTimeout(startReceiving, GRAIN_MS + GRAIN_STAGGER_MS * (count - 1));
    timersRef.current.push(land);
  }, [state.batch, ref]);

  const { queue, batch } = state;
  const shownQueue = queue.slice(0, QUEUE_DOTS);
  const overflow = queue.length - shownQueue.length;

  return (
    <Demo
      stage={
        <div className={k["delivery"]} ref={ref}>
          <div className={k["top"]}>
            <Cta ready={ready} onClick={replay} icon="🛒">
              Shop again
            </Cta>
          </div>
          <div className={k["stage"]}>
            <div className={k["site"]}>
              <MiniShop page={shop.page} cart={shop.cart} ordered={shop.ordered} />
              <div className={k["queue"]}>
                <h4>Queue · {queue.length}</h4>
                <div className={k["queueDots"]} ref={dotsRef} aria-hidden="true">
                  {shownQueue.map(chip => (
                    <span key={chip.id} className={k["grainDot"]} />
                  ))}
                  {overflow > 0 && <span className={k["queueMore"]}>+{overflow}</span>}
                </div>
                <span className={k["sr"]}>
                  {queue.length === 0 ? "Queue empty." : `Queued: ${queue.map(chip => chip.text).join(", ")}.`}
                </span>
              </div>
            </div>
            <div className={k["pipeCol"]} aria-hidden="true">
              <span className={k["pipe"]} ref={pipeRef} data-glow={glowing ? "" : undefined} />
            </div>
            <div className={k["server"]} ref={serverRef} data-receiving={receiving ? "" : undefined}>
              <h4>
                Server ·{" "}
                <span className={k["count"]} data-bump={receiving ? "" : undefined}>
                  {shown}
                </span>
              </h4>
              <div className={k["rack"]} aria-hidden="true">
                {[0, 1, 2].map(unit => (
                  <div key={unit} className={k["unit"]}>
                    <span className={k["leds"]}>
                      <i className={k["led"]} />
                      <i className={k["led"]} />
                      <i className={k["led"]} />
                    </span>
                    <span className={k["bar"]} />
                  </div>
                ))}
                {receiving && <span className={k["scan"]} />}
              </div>
              {batch && (
                <ul key={batch.id} className={`${k["chips"] ?? ""} ${k["arrived"] ?? ""}`} aria-label="Last batch">
                  {batch.chips.slice(0, BATCH_SIZE).map((chip, index) => (
                    <li key={chip.id} className={k["chip"]} style={{ animationDelay: `${String(index * 60)}ms` }}>
                      {chip.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className={k["grains"]} ref={grainsRef} aria-hidden="true" />
          <div ref={layerRef} className={cursorLayerClass} aria-hidden="true" />
          <p className={k["sr"]} aria-live="polite">
            {receiving && batch
              ? `Batch of ${String(batch.chips.length)} events sent to server. ${String(shown)} delivered.`
              : ""}
          </p>
        </div>
      }
    />
  );
}
