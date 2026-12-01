import { useEffect, useReducer, useRef, useState } from "react";
import { Demo } from "./kit/Demo";
import { chipText, MiniShop } from "./MiniShop";
import type { ShopCall } from "./MiniShop";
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
  | { readonly type: "attempt"; readonly schedule: number };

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
  }
}

export function Delivery() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [glowing, setGlowing] = useState(false);
  const [receiving, setReceiving] = useState(false);
  /** The server count, synced when a batch lands rather than when it is queued. */
  const [shown, setShown] = useState(0);

  const deliveryRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    setReady(true);
  }, []);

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

  useEffect(
    () => () => {
      timersRef.current.forEach(timer => {
        window.clearTimeout(timer);
      });
      animationsRef.current.forEach(animation => {
        animation.cancel();
      });
      timersRef.current = [];
      animationsRef.current = [];
      grainsRef.current?.replaceChildren();
    },
    []
  );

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

    const host = deliveryRef.current;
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
  }, [state.batch]);

  const { queue, batch } = state;
  const shownQueue = queue.slice(0, QUEUE_DOTS);
  const overflow = queue.length - shownQueue.length;

  return (
    <Demo
      stage={
        <div className={k["delivery"]} ref={deliveryRef}>
          <div className={k["stage"]}>
            <div className={k["site"]}>
              <MiniShop
                state={!ready ? "inert" : "live"}
                pulse={state.tracked === 0}
                onCall={call => {
                  dispatch({ type: "track", call });
                }}
              />
              <div className={k["queue"]}>
                <h4>Queue · {queue.length}</h4>
                <div className={k["queueDots"]} ref={dotsRef} aria-hidden="true">
                  {shownQueue.map(chip => (
                    <span key={chip.id} className={k["grainDot"]} title={chip.text} />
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
