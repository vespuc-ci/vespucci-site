import { useEffect, useReducer, useRef, useState } from "react";
import { Cta } from "./kit/Cta";
import { Demo } from "./kit/Demo";
import { useAutoplay } from "./kit/autoplay";
import type { Flow, Run } from "./kit/autoplay";
import { cursorLayerClass, useGhostCursor } from "./kit/cursor";
import { LATENCY_MS, SIMULATED_USERS, STEPS, initialState, reducer, serverCompute, simulateUsers } from "./funnels";
import type { Action } from "./funnels";
import s from "./UserFunnels.module.css";

const numbers = new Intl.NumberFormat("en-US");
const COUNT_MS = 600;
/** The optional step the visitor prunes and restores: the middle of the funnel. */
const PRUNED = 2;
/** Time the counts have to settle before the next beat. */
const HOLD_MS = 1200;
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
  const stateRef = useRef(state);
  stateRef.current = state;
  const steps = useRef(new Map<number, HTMLElement>());
  const { layerRef, cursor } = useGhostCursor();

  /** One round trip: the change lands, then the stand-in server answers with the recomputed funnel. */
  const ask = async (run: Run, action: Action) => {
    const id = stateRef.current.request.id + 1;
    dispatch(action);
    await run.wait(run.reduce ? 160 : LATENCY_MS);
    const now = stateRef.current;
    if (now.request.id === id) {
      dispatch({ type: "answer", id, result: serverCompute(now.active, now.tally) });
    }
  };

  /** A batch of new users, then the visitor prunes the middle step and puts it back. */
  const flow: Flow = async run => {
    cursor.reset();
    await ask(run, { type: "simulate", users: simulateUsers() });
    await run.wait(run.reduce ? 0 : HOLD_MS);

    await cursor.moveTo(run, steps.current.get(PRUNED));
    await cursor.click(run);
    await ask(run, { type: "toggle", step: PRUNED });
    await run.wait(run.reduce ? 0 : 500);

    await cursor.moveTo(run, steps.current.get(PRUNED), { x: 0, y: 0 }, 250);
    await cursor.click(run);
    await ask(run, { type: "toggle", step: PRUNED });
    cursor.hide();
  };
  const { ref, ready, replay } = useAutoplay(flow);

  const { request, active, tally, result, note } = state;
  const shown = useCountUp(result.counts);
  const stored = tally.reduce((sum, n) => sum + n, 0);
  const last = result.counts.findLastIndex(count => count !== null);

  const live =
    note !== "" && !request.pending
      ? `${note} Server answered: ${numbers.format(result.counts[0] ?? 0)} signed up → ${numbers.format(result.counts[last] ?? 0)} ${(STEPS[last] ?? "").toLowerCase()}.`
      : "";

  const stage = (
    <div className={s["stage"]} ref={ref}>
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
                <span
                  className={s["step"]}
                  data-fixed={i === 0 ? "" : undefined}
                  ref={el => {
                    if (el) {
                      steps.current.set(i, el);
                    } else {
                      steps.current.delete(i);
                    }
                  }}
                >
                  {step}
                </span>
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
          <div className={s["controls"]}>
            <Cta ready={ready} onClick={replay}>
              Simulate {SIMULATED_USERS} users
            </Cta>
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
      <div ref={layerRef} className={cursorLayerClass} aria-hidden="true" />
    </div>
  );

  return <Demo stage={stage} />;
}
