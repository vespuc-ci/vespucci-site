import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Cta } from "./kit/Cta";
import { Demo } from "./kit/Demo";
import kit from "./kit/Demo.module.css";
import { useAutoplay } from "./kit/autoplay";
import type { Flow } from "./kit/autoplay";
import { cursorLayerClass, useGhostCursor } from "./kit/cursor";
import { LANES, PATIENTS, PATIENT_ORDER } from "./casefiles";
import type { PatientId } from "./casefiles";
import s from "./PatientAssistant.module.css";

/** Thinking, then cards; each card's reason streams a word at a time. */
const THINK_MS = 700;
const REDUCE_THINK_MS = 260;
const STAGGER_MS = 120;
const SETTLE_MS = 180;
const WORD_MS = 35;
const TOUR_MS = 1800;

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
  const [pid, setPid] = useState<PatientId>("selin");
  const [thinking, setThinking] = useState(true);
  const [revealed, setRevealed] = useState(0);
  const [words, setWords] = useState<Readonly<Record<string, number>>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const runIndex = useRef(0);
  const chips = useRef(new Map<PatientId, HTMLElement>());
  const cards = useRef(new Map<string, HTMLElement>());
  const { layerRef, cursor } = useGhostCursor();

  const patient = PATIENTS[pid];
  const active = patient.insights.find(insight => insight.id === activeId);
  const evidence = active === undefined ? null : new Set(active.evidence);

  /** One patient per run, in order: pick, think, stream, then tour the suggestions. */
  const flow: Flow = async run => {
    cursor.reset();
    const next = PATIENT_ORDER[runIndex.current % PATIENT_ORDER.length] ?? "selin";
    runIndex.current += 1;
    const current = PATIENTS[next];

    setPid(next);
    setThinking(true);
    setRevealed(0);
    setWords({});
    setActiveId(null);
    setAnnouncement("");

    await cursor.moveTo(run, chips.current.get(next));
    await cursor.click(run);
    await run.wait(run.reduce ? REDUCE_THINK_MS : THINK_MS);

    setThinking(false);
    setRevealed(1);
    setAnnouncement(`Assistant: ${String(current.insights.length)} suggestions for ${current.name}`);

    if (run.reduce) {
      setRevealed(current.insights.length);
      setWords(Object.fromEntries(current.insights.map(insight => [insight.id, insight.reason.split(" ").length])));
      return;
    }

    const jobs: Array<Promise<void>> = [];
    current.insights.forEach((insight, index) => {
      if (index > 0) {
        jobs.push(
          (async () => {
            await run.wait(index * STAGGER_MS);
            setRevealed(count => Math.max(count, index + 1));
          })()
        );
      }
      const parts = insight.reason.split(" ");
      const start = index * STAGGER_MS + SETTLE_MS;
      parts.forEach((_, word) => {
        jobs.push(
          (async () => {
            await run.wait(start + word * WORD_MS);
            setWords(shown => ({ ...shown, [insight.id]: word + 1 }));
          })()
        );
      });
    });
    await Promise.all(jobs);

    for (const insight of current.insights) {
      await cursor.moveTo(run, cards.current.get(insight.id));
      setActiveId(insight.id);
      await run.wait(TOUR_MS);
    }
    setActiveId(null);
    cursor.hide();
  };

  const { ref, ready, replay } = useAutoplay<HTMLDivElement>(flow);

  return (
    <Demo
      stage={
        <div className={s["wrap"]} ref={ref}>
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
              <div className={s["controls"]}>
                <Cta ready={ready} onClick={replay}>
                  Next patient
                </Cta>
              </div>

              <div className={s["picker"]} role="group" aria-label="Patients">
                {PATIENT_ORDER.map(id => {
                  const option = PATIENTS[id];
                  return (
                    <span
                      key={id}
                      className={s["patient"]}
                      style={laneVars(option.lane)}
                      data-current={id === pid ? "" : undefined}
                      ref={node => {
                        if (node) {
                          chips.current.set(id, node);
                        } else {
                          chips.current.delete(id);
                        }
                      }}
                    >
                      <span className={s["tag"]} aria-hidden="true" />
                      <span className={s["patientName"]}>{option.name}</span>
                      <span className={kit["sr"]}>{LANES[option.lane].label}</span>
                    </span>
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
                          <span
                            key={insight.id}
                            className={s["card"]}
                            data-active={activeId === insight.id ? "" : undefined}
                            ref={node => {
                              if (node) {
                                cards.current.set(insight.id, node);
                              } else {
                                cards.current.delete(insight.id);
                              }
                            }}
                          >
                            <span className={s["kind"]}>{insight.kind}</span>
                            <span className={s["suggestion"]}>{insight.suggestion}</span>
                            <span className={s["reason"]} data-streaming={shown < parts.length ? "" : undefined}>
                              {parts.slice(0, shown).join(" ")}
                            </span>
                          </span>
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

          <div ref={layerRef} className={cursorLayerClass} aria-hidden="true" />
        </div>
      }
    />
  );
}
