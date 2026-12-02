import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Demo, buttonClass } from "./kit/Demo";
import kit from "./kit/Demo.module.css";
import { COUNTS, CROWD, LANE_BY_ID, LANE_IDS, NEEDS_ACTION, PATIENTS } from "./nightly";
import type { LaneId, Patient } from "./nightly";
import s from "./PatientSort.module.css";

/** Idle: a grey crowd. Scan: the line reads each patient. Fly: lanes fill. Sorted: inspectable. */
type Phase = "idle" | "scan" | "fly" | "sorted";

interface Box {
  /** Percent of the stage on each axis. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

const SCAN_MS = 900;
const FLY_MS = 1180;
/** The stage reflows below 26rem (the site's narrow breakpoint, as a container query). */
const NARROW_REM = 26;

const WIDE: Readonly<Record<LaneId, Box>> = {
  call: { x: 1, y: 16, w: 23, h: 37 },
  assess: { x: 26, y: 16, w: 23, h: 37 },
  device: { x: 51, y: 16, w: 23, h: 37 },
  risk: { x: 76, y: 16, w: 23, h: 37 },
  none: { x: 1, y: 57, w: 98, h: 38 },
};

const NARROW: Readonly<Record<LaneId, Box>> = {
  call: { x: 1, y: 14, w: 48, h: 21 },
  assess: { x: 51, y: 14, w: 48, h: 21 },
  device: { x: 1, y: 37, w: 48, h: 21 },
  risk: { x: 51, y: 37, w: 48, h: 21 },
  none: { x: 1, y: 61, w: 98, h: 36 },
};

const GROUPS: Readonly<Record<LaneId, ReadonlyArray<Patient>>> = {
  call: PATIENTS.filter(patient => patient.lane === "call"),
  assess: PATIENTS.filter(patient => patient.lane === "assess"),
  device: PATIENTS.filter(patient => patient.lane === "device"),
  risk: PATIENTS.filter(patient => patient.lane === "risk"),
  none: PATIENTS.filter(patient => patient.lane === "none"),
};

const SORTED_LINE = `${String(NEEDS_ACTION)} patients need action: ${String(COUNTS.call)} call, ${String(COUNTS.assess)} assessment, ${String(COUNTS.device)} device, ${String(COUNTS.risk)} return risk`;

/** A lane box's glyph grid: lanes sit under their heading, the pile uses a wider grid. */
function columnsFor(lane: LaneId, count: number, narrow: boolean): number {
  if (lane === "none") {
    return narrow ? 8 : 10;
  }
  if (count <= 4) {
    return 2;
  }
  if (count <= 6) {
    return 3;
  }
  return 4;
}

function slots(box: Box, count: number, cols: number, lane: LaneId): ReadonlyArray<Point> {
  const pile = lane === "none";
  const padX = pile ? 0.035 : 0.09;
  const padTop = pile ? 0.26 : 0.34;
  const innerW = pile ? 0.93 : 0.82;
  const innerH = pile ? 0.68 : 0.58;
  const left = box.x + box.w * padX;
  const top = box.y + box.h * padTop;
  const width = box.w * innerW;
  const height = box.h * innerH;
  const rows = Math.ceil(count / cols);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / cols);
    const inRow = Math.min(cols, count - row * cols);
    const col = index % cols;
    const offset = (cols - inRow) / 2;
    return {
      x: left + (width * (col + offset + 0.5)) / cols,
      y: top + (height * (row + 0.5)) / rows,
    };
  });
}

function targetsFor(narrow: boolean): ReadonlyMap<string, Point> {
  const boxes = narrow ? NARROW : WIDE;
  const map = new Map<string, Point>();
  for (const lane of LANE_IDS) {
    const group = GROUPS[lane];
    const points = slots(boxes[lane], group.length, columnsFor(lane, group.length, narrow), lane);
    group.forEach((patient, index) => {
      map.set(patient.id, points[index] ?? { x: 50, y: 50 });
    });
  }
  return map;
}

const TARGETS_WIDE = targetsFor(false);
const TARGETS_NARROW = targetsFor(true);

/** Measures the container itself (not the window), before the first client paint. */
const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;

function alignFor(x: number): "start" | "center" | "end" {
  if (x < 17) {
    return "start";
  }
  if (x > 83) {
    return "end";
  }
  return "center";
}

export function PatientSort() {
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [narrow, setNarrow] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const reduceRef = useRef(false);
  const timers = useRef<Array<number>>([]);

  useMeasure(() => {
    const node = rootRef.current;
    if (!node) {
      return undefined;
    }
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const measure = () => {
      const width = node.clientWidth;
      setNarrow(width > 0 && width < NARROW_REM * rem);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduceRef.current = motion.matches;
    };
    onMotion();
    motion.addEventListener("change", onMotion);
    setReady(true);
    const pending = timers.current;
    return () => {
      motion.removeEventListener("change", onMotion);
      pending.forEach(timer => {
        window.clearTimeout(timer);
      });
      pending.length = 0;
    };
  }, []);

  const later = (run: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current = timers.current.filter(id => id !== timer);
      run();
    }, ms);
    timers.current.push(timer);
  };

  const busy = phase === "scan" || phase === "fly";
  const sorted = phase === "fly" || phase === "sorted";
  const inspect = phase === "sorted";
  const targets = narrow ? TARGETS_NARROW : TARGETS_WIDE;
  const crowd = narrow ? CROWD.narrow : CROWD.wide;

  const sync = () => {
    if (!ready || busy) {
      return;
    }
    setActive(null);
    if (phase === "sorted") {
      setPhase("idle");
      setAnnouncement("Reset");
      return;
    }
    if (reduceRef.current) {
      setPhase("sorted");
      setAnnouncement(SORTED_LINE);
      return;
    }
    setPhase("scan");
    later(() => {
      setPhase("fly");
    }, SCAN_MS);
    later(() => {
      setPhase("sorted");
      setAnnouncement(SORTED_LINE);
    }, SCAN_MS + FLY_MS);
  };

  const open = (id: string) => {
    if (inspect) {
      setActive(id);
    }
  };
  const close = (id: string) => {
    setActive(current => (current === id ? null : current));
  };

  const stage = (
    <div
      ref={rootRef}
      className={s["wrap"]}
      data-phase={phase}
      data-colored={phase === "idle" ? undefined : ""}
      data-sorted={sorted ? "" : undefined}
      data-inspect={inspect ? "" : undefined}
    >
      {LANE_IDS.map(laneId => {
        const box = (narrow ? NARROW : WIDE)[laneId];
        const lane = laneId === "none" ? null : LANE_BY_ID[laneId];
        return (
          <div
            key={laneId}
            className={s["box"]}
            data-lane={laneId}
            aria-hidden="true"
            style={
              {
                "--bx": box.x,
                "--by": box.y,
                "--bw": box.w,
                "--bh": box.h,
                ...(lane ? { "--brand": lane.brand } : {}),
              } as CSSProperties
            }
          >
            <span className={s["boxLabel"]}>
              {lane ? lane.label : "No action"} · {String(GROUPS[laneId].length)}
            </span>
          </div>
        );
      })}

      <div className={s["crowd"]}>
        {PATIENTS.map((patient, index) => {
          const target = targets.get(patient.id) ?? { x: 50, y: 50 };
          const point = crowd.get(patient.id) ?? { x: 50, y: 50 };
          const lane = patient.lane === "none" ? null : LANE_BY_ID[patient.lane];
          const shown = active === patient.id;
          return (
            <button
              key={patient.id}
              type="button"
              className={s["glyph"]}
              data-lane={patient.lane}
              data-open={shown ? "" : undefined}
              tabIndex={inspect ? 0 : -1}
              aria-hidden={inspect ? undefined : true}
              aria-label={
                inspect ? `${patient.name}. ${lane ? lane.label : "No action"}. ${patient.reason}` : undefined
              }
              onMouseEnter={() => {
                open(patient.id);
              }}
              onMouseLeave={() => {
                close(patient.id);
              }}
              onFocus={() => {
                open(patient.id);
              }}
              onBlur={() => {
                close(patient.id);
              }}
              style={
                {
                  "--x": point.x,
                  "--y": point.y,
                  "--tx": target.x,
                  "--ty": target.y,
                  "--paint": `${String(Math.round(point.x * 9))}ms`,
                  "--fly": `${String(Math.min(540, index * 9))}ms`,
                  ...(lane ? { "--brand": lane.brand } : {}),
                } as CSSProperties
              }
            >
              <Person />
              {shown && (
                <span
                  className={s["tip"]}
                  data-side={patient.lane === "none" ? "above" : "below"}
                  data-align={alignFor(target.x)}
                  aria-hidden="true"
                >
                  <span className={s["tipName"]}>{patient.name}</span>
                  <span>{patient.reason}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {phase === "scan" && <span className={s["scan"]} aria-hidden="true" />}

      <div className={s["controls"]} role="group" aria-label="Controls">
        <button
          type="button"
          className={buttonClass("primary")}
          onClick={sync}
          disabled={!ready}
          aria-disabled={busy || undefined}
        >
          {phase === "sorted" ? "Reset" : "Sync"}
        </button>
      </div>

      <p className={kit["sr"]} aria-live="polite">
        {announcement}
      </p>
    </div>
  );

  return <Demo stage={stage} />;
}

/** Head and shoulders, sized by CSS: the crowd is one glyph, sixty times. */
function Person() {
  return (
    <svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true" focusable="false">
      <circle cx="8" cy="4.9" r="2.55" fill="currentColor" />
      <path
        d="M8 8.5c-2.35 0-4.4 1.5-4.85 4.15-.09.53.34 1 .88 1h7.94c.54 0 .97-.47.88-1C12.4 10 10.35 8.5 8 8.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
