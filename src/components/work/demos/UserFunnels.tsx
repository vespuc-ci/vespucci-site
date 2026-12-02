import { useEffect, useReducer, useRef, useState } from "react";
import { Button, Demo } from "./kit/Demo";
import {
  LATENCY_MS,
  SIMULATED_USERS,
  STEPS,
  canToggle,
  initialState,
  reducer,
  serverCompute,
  simulateUsers,
} from "./funnels";
import s from "./UserFunnels.module.css";

const numbers = new Intl.NumberFormat("en-US");
const COUNT_MS = 600;
/** Close to cubic-bezier(.22, 1, .36, 1), the curve the bars use. */
const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** Counts tick from what's on screen to the server's answer; with reduced motion they swap in one frame. */
function useCountUp(targets: ReadonlyArray<number | null>): ReadonlyArray<number | null> {
  const [shown, setShown] = useState(targets);
  const current = useRef(targets);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let fallback = 0;
    const from = current.current.map(value => {
      if (value !== null) {
        fallback = value;
      }
      return value ?? fallback;
    });
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / COUNT_MS);
      const k = easeOut(t);
      const next = targets.map((to, i) => {
        if (to === null) {
          return null;
        }
        const origin = from[i] ?? to;
        return Math.round(origin + (to - origin) * k);
      });
      current.current = next;
      setShown(next);
      if (t < 1) {
        frame = window.requestAnimationFrame(tick);
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [targets]);
  return shown;
}

export function UserFunnels() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [refused, setRefused] = useState(false);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    setReady(true);
    const pending = timers.current;
    return () => {
      for (const timer of pending) {
        window.clearTimeout(timer);
      }
      pending.clear();
    };
  }, []);

  /** Every change to the funnel or to the stored users is a round trip; the server's answer is drawn as is. */
  const { request, active, tally, result, note } = state;
  useEffect(() => {
    if (!request.pending) {
      return;
    }
    const { id } = request;
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      dispatch({ type: "answer", id, result: serverCompute(active, tally) });
    }, LATENCY_MS);
    timers.current.add(timer);
  }, [request, active, tally]);

  const shown = useCountUp(result.counts);
  const stored = tally.reduce((sum, n) => sum + n, 0);
  const last = result.counts.findLastIndex(count => count !== null);

  const toggle = (step: number) => {
    if (!canToggle(active, step)) {
      setRefused(true);
      return;
    }
    setRefused(false);
    dispatch({ type: "toggle", step });
  };

  let live = "";
  if (refused) {
    live = "A funnel needs two steps.";
  } else if (note !== "" && !request.pending) {
    live = `${note} Server answered: ${numbers.format(result.counts[0] ?? 0)} signed up → ${numbers.format(result.counts[last] ?? 0)} ${(STEPS[last] ?? "").toLowerCase()}.`;
  }

  const stage = (
    <div className={s["stage"]}>
      <div className={s["layout"]}>
        <ol className={s["cake"]} aria-busy={request.pending} aria-label="Funnel">
          {STEPS.map((step, i) => {
            const on = active[i] === true;
            const width = result.shares[i] ?? 0;
            const below = result.shares[i + 1] ?? 0;
            const count = on ? shown[i] : null;
            const conversion = active[i + 1] === true ? result.conversions[i + 1] : null;
            return (
              <li key={step} className={s["tier"]} data-skipped={on ? undefined : ""}>
                {i === 0 ? (
                  <span className={s["step"]} data-fixed="">
                    {step}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={s["step"]}
                    aria-pressed={on}
                    aria-disabled={canToggle(active, i) ? undefined : true}
                    disabled={!ready}
                    onClick={() => {
                      toggle(i);
                    }}
                  >
                    {step}
                  </button>
                )}
                <span className={s["layer"]} aria-hidden="true">
                  <span className={s["slab"]} style={{ width: `${String(Math.max(width, 1.5))}%` }} />
                </span>
                <span className={s["value"]}>
                  {count === null || count === undefined ? "—" : numbers.format(count)}
                  <span className={s["sr"]}>{on ? " users" : " skipped"}</span>
                </span>
                {i < STEPS.length - 1 && (
                  <>
                    <span className={s["joint"]} aria-hidden="true">
                      <span
                        className={s["neck"]}
                        style={{
                          clipPath: `polygon(${String(50 - width / 2)}% 0, ${String(50 + width / 2)}% 0, ${String(50 + below / 2)}% 100%, ${String(50 - below / 2)}% 100%)`,
                        }}
                      />
                    </span>
                    <span className={s["conv"]}>
                      {typeof conversion === "number" && (
                        <>
                          <span aria-hidden="true">↓ </span>
                          {conversion}%<span className={s["sr"]}> continue</span>
                        </>
                      )}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <div className={s["side"]}>
          <div role="group" aria-label="Controls" className={s["controls"]}>
            <Button
              variant="primary"
              disabled={!ready}
              onClick={() => {
                setRefused(false);
                dispatch({ type: "simulate", users: simulateUsers() });
              }}
            >
              Simulate {SIMULATED_USERS} new users
            </Button>
          </div>
          <div className={s["server"]} data-busy={request.pending ? "" : undefined}>
            <h4>Server · {numbers.format(stored)} users</h4>
            <div className={s["rack"]} aria-hidden="true">
              {[0, 1, 2].map(unit => (
                <div key={unit} className={s["unit"]}>
                  <span className={s["leds"]}>
                    <i className={s["led"]} />
                    <i className={s["led"]} />
                    <i className={s["led"]} />
                  </span>
                  <span className={s["bar"]} />
                </div>
              ))}
              {request.pending && <span key={request.id} className={s["scan"]} />}
            </div>
          </div>
        </div>
      </div>
      <p className={s["sr"]} aria-live="polite">
        {live}
      </p>
    </div>
  );

  return <Demo stage={stage} />;
}
