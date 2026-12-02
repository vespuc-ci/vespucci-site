import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { LANES, PATIENTS, PATIENT_ORDER } from "./casefiles";
import type { PatientId } from "./casefiles";
import { Demo } from "./kit/Demo";
import kit from "./kit/Demo.module.css";
import s from "./PatientAssistant.module.css";

/** Thinking, then cards; each card's reason streams a word at a time. */
const THINK_MS = 700;
const REDUCE_THINK_MS = 260;
const STAGGER_MS = 120;
const SETTLE_MS = 180;
const WORD_MS = 35;

/** The lane hues ride along as custom properties so the CSS border and tags share one source. */
const laneVars = (lane: keyof typeof LANES): CSSProperties =>
  ({
    "--brand": LANES[lane].hue,
    "--call": LANES.call.hue,
    "--assess": LANES.assess.hue,
    "--device": LANES.device.hue,
    "--risk": LANES.risk.hue,
  }) as CSSProperties;

function Sparkle() {
  return (
    <svg className={s["sparkle"]} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 1.8c.9 5.6 4.6 9.3 10.2 10.2C16.6 12.9 12.9 16.6 12 22.2 11.1 16.6 7.4 12.9 1.8 12 7.4 11.1 11.1 7.4 12 1.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PatientAssistant() {
  const [ready, setReady] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [pid, setPid] = useState<PatientId>("selin");
  const [thinking, setThinking] = useState(true);
  const [revealed, setRevealed] = useState(0);
  const [words, setWords] = useState<Readonly<Record<string, number>>>({});
  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const timersRef = useRef(new Set<number>());

  const patient = PATIENTS[pid];
  const activeId = hovered ?? pinned;
  const active = patient.insights.find(insight => insight.id === activeId);
  const evidence = active === undefined ? null : new Set(active.evidence);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduce(motion.matches);
    };
    sync();
    motion.addEventListener("change", sync);
    setReady(true);
    return () => {
      motion.removeEventListener("change", sync);
    };
  }, []);

  // Runs on mount and whenever the patient changes; re-picking the same patient is a no-op in select().
  useEffect(() => {
    if (!ready) {
      return;
    }
    const timers = timersRef.current;
    const later = (run: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        run();
      }, ms);
      timers.add(timer);
    };
    const current = PATIENTS[pid];
    const instant = reduce;

    setThinking(true);
    setRevealed(0);
    setWords({});
    setPinned(null);
    setHovered(null);
    setAnnouncement("");

    later(
      () => {
        setThinking(false);
        setRevealed(1);
        setAnnouncement(`Assistant: ${String(current.insights.length)} suggestions for ${current.name}`);
        current.insights.forEach((insight, index) => {
          if (index > 0) {
            later(
              () => {
                setRevealed(count => Math.max(count, index + 1));
              },
              instant ? 0 : index * STAGGER_MS
            );
          }
          const parts = insight.reason.split(" ");
          if (instant) {
            setWords(shown => ({ ...shown, [insight.id]: parts.length }));
            return;
          }
          const start = index * STAGGER_MS + SETTLE_MS;
          parts.forEach((_, word) => {
            later(
              () => {
                setWords(shown => ({ ...shown, [insight.id]: word + 1 }));
              },
              start + word * WORD_MS
            );
          });
        });
      },
      instant ? REDUCE_THINK_MS : THINK_MS
    );

    return () => {
      timers.forEach(timer => {
        window.clearTimeout(timer);
      });
      timers.clear();
    };
  }, [pid, ready, reduce]);

  const select = (next: PatientId) => {
    if (next === pid) {
      return;
    }
    setPid(next);
  };

  return (
    <Demo
      stage={
        <div className={s["wrap"]}>
          <div className={s["window"]} style={laneVars(patient.lane)}>
            <div className={s["titlebar"]} aria-hidden="true">
              <span className={s["dots"]}>
                <i />
                <i />
                <i />
              </span>
              <span className={s["url"]}>clinic-console.example</span>
            </div>

            <div className={s["app"]}>
              <div className={s["picker"]} role="group" aria-label="Patients">
                {PATIENT_ORDER.map(id => {
                  const option = PATIENTS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={s["patient"]}
                      style={laneVars(option.lane)}
                      aria-pressed={id === pid}
                      disabled={!ready}
                      onClick={() => {
                        select(id);
                      }}
                    >
                      <span className={s["tag"]} aria-hidden="true" />
                      <span className={s["patientName"]}>{option.name}</span>
                      <span className={kit["sr"]}>{LANES[option.lane].label}</span>
                    </button>
                  );
                })}
              </div>

              <div className={s["body"]}>
                <div className={s["history"]}>
                  <p className={s["heading"]}>History</p>
                  <ol className={s["events"]}>
                    {patient.events.map(event => {
                      const state = evidence === null ? undefined : evidence.has(event.id) ? "evidence" : "dim";
                      return (
                        <li key={event.id} className={s["event"]} data-state={state}>
                          <span className={s["date"]}>{event.date}</span>
                          <span className={s["eventLabel"]}>{event.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                <div className={s["panel"]} data-thinking={thinking ? "" : undefined}>
                  <div className={s["panelHead"]}>
                    <Sparkle />
                    <p className={s["panelTitle"]}>Assistant</p>
                  </div>

                  {thinking ? (
                    <div className={s["skeleton"]} aria-hidden="true">
                      {[0, 1, 2].map(row => (
                        <div key={row} className={s["skCard"]}>
                          <span className={s["skLine"]} style={{ width: "30%" }} />
                          <span className={s["skLine"]} style={{ width: "78%" }} />
                          <span className={s["skLine"]} style={{ width: "58%" }} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={s["insights"]}>
                      {patient.insights.map((insight, index) => {
                        if (index >= revealed) {
                          return null;
                        }
                        const parts = insight.reason.split(" ");
                        const shown = words[insight.id] ?? 0;
                        return (
                          <button
                            key={insight.id}
                            type="button"
                            className={s["card"]}
                            aria-pressed={pinned === insight.id}
                            onClick={() => {
                              setPinned(insight.id);
                            }}
                            onMouseEnter={() => {
                              setHovered(insight.id);
                            }}
                            onMouseLeave={() => {
                              setHovered(null);
                            }}
                            onFocus={() => {
                              setHovered(insight.id);
                            }}
                            onBlur={() => {
                              setHovered(null);
                            }}
                          >
                            <span className={s["kind"]}>{insight.kind}</span>
                            <span className={s["suggestion"]}>{insight.suggestion}</span>
                            <span className={s["reason"]} data-streaming={shown < parts.length ? "" : undefined}>
                              {parts.slice(0, shown).join(" ")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <p className={kit["sr"]} aria-live="polite">
              {announcement}
            </p>
          </div>
        </div>
      }
    />
  );
}
