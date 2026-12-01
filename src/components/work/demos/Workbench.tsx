import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { BY_DISTRICT, BY_MONTH, BY_USE, LAND_USE, MONTHS, STEPS, TOTAL_HA, percentages } from "./pipeline";
import { buttonClass } from "./kit/Demo";
import s from "./Workbench.module.css";

/** Widgets leave, then the packet hops node to node; the widgets come back only when it reaches the end. */
const LEAVE_MS = 300;
const HOP_MS = 600;
const LAST = STEPS.length - 1;
const fmt = new Intl.NumberFormat("en-US");

/** 3×3 loader cells in diagonal order, bottom-left to top-right: the same direction the widgets travel. */
const CELLS = Array.from({ length: 9 }, (_, i) => ({ row: Math.floor(i / 3), col: i % 3 }))
  .map(cell => ({ ...cell, wave: cell.col + (2 - cell.row) }))
  .sort((a, b) => a.wave - b.wave || a.col - b.col);

const SLICE = [
  "var(--primary)",
  "color-mix(in srgb, var(--primary) 45%, var(--paper))",
  "var(--ink)",
  "color-mix(in srgb, var(--ink) 40%, var(--paper))",
  "var(--rule)",
] as const;
const R = 40;
const RI = 25;
const point = (angle: number, r: number) => `${String(Math.sin(angle) * r)} ${String(-Math.cos(angle) * r)}`;
function slicePath(from: number, to: number) {
  const large = to - from > Math.PI ? 1 : 0;
  return `M${point(from, R)} A${String(R)} ${String(R)} 0 ${String(large)} 1 ${point(to, R)} L${point(to, RI)} A${String(RI)} ${String(RI)} 0 ${String(large)} 0 ${point(from, RI)} Z`;
}

const PCT = percentages(BY_USE);

function Pie() {
  let angle = 0;
  const slices = BY_USE.map((ha, i) => {
    const from = angle;
    angle += (ha / TOTAL_HA) * Math.PI * 2;
    return { i, from, to: angle };
  });
  const label = `Land use: ${fmt.format(TOTAL_HA)} hectares. ${LAND_USE.map((name, i) => `${name} ${String(PCT[i])}%`).join(", ")}.`;
  return (
    <div className={s["pieBody"]}>
      <svg viewBox="-42 -42 84 84" role="img" aria-label={label}>
        {slices.map(({ i, from, to }) => (
          <path
            key={LAND_USE[i]}
            d={slicePath(from, Math.max(from + 0.0001, to - 0.0001))}
            style={{ fill: SLICE[i] }}
            className={s["slice"]}
          />
        ))}
        <text y={-1} textAnchor="middle" className={s["pieTotal"]}>
          {fmt.format(TOTAL_HA)}
        </text>
        <text y={8} textAnchor="middle" className={s["pieUnit"]}>
          ha
        </text>
      </svg>
      <ul className={s["key"]} aria-hidden="true">
        {LAND_USE.map((name, i) => (
          <li key={name}>
            <span className={s["sw"]} style={{ background: SLICE[i] }} />
            <span>{name}</span>
            <span className={s["num"]}>{PCT[i]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LW = 200;
const LH = 64;
const LX = 26;
const LY = 6;
const Y_MAX = Math.ceil(Math.max(...BY_MONTH) / 50) * 50;
const Y_TICKS = [0, Y_MAX / 2, Y_MAX] as const;
const lx = (i: number) => LX + (i / (MONTHS.length - 1)) * (LW - LX - 6);
const ly = (ha: number) => LY + LH - (ha / Y_MAX) * LH;

function Line() {
  const path = BY_MONTH.map((ha, i) => `${i === 0 ? "M" : "L"}${String(lx(i))} ${String(ly(ha))}`).join(" ");
  const label = `Hectares by month: ${MONTHS.map((m, i) => `${m} ${String(BY_MONTH[i])}`).join(", ")}.`;
  return (
    <svg viewBox={`0 0 ${String(LW)} ${String(LY + LH + 22)}`} role="img" aria-label={label} className={s["line"]}>
      {Y_TICKS.map(t => (
        <g key={t}>
          <line x1={LX} x2={LW - 2} y1={ly(t)} y2={ly(t)} className={t === 0 ? s["axis"] : s["grid"]} />
          <text x={LX - 4} y={ly(t) + 2} textAnchor="end" className={s["tick"]}>
            {t}
          </text>
        </g>
      ))}
      <line x1={LX} x2={LX} y1={LY} y2={LY + LH} className={s["axis"]} />
      <text transform={`translate(6 ${String(LY + LH / 2)}) rotate(-90)`} textAnchor="middle" className={s["tick"]}>
        ha
      </text>
      {MONTHS.map((m, i) => (
        <text key={m} x={lx(i)} y={LY + LH + 10} textAnchor="middle" className={s["tick"]}>
          {m}
        </text>
      ))}
      <path d={path} className={s["trend"]} />
      {BY_MONTH.map((ha, i) => (
        <circle key={MONTHS[i]} cx={lx(i)} cy={ly(ha)} r={2} className={s["dot"]} />
      ))}
    </svg>
  );
}

export function Workbench() {
  const [ready, setReady] = useState(false);
  /** Index of the last node the data has reached; LAST means the pipeline has finished. */
  const [reached, setReached] = useState(LAST);
  const [shown, setShown] = useState(true);
  const timers = useRef<Array<number>>([]);
  const running = reached < LAST || !shown;

  useEffect(() => {
    setReady(true);
    const pending = timers.current;
    return () => {
      for (const t of pending) {
        window.clearTimeout(t);
      }
    };
  }, []);

  const run = () => {
    for (const t of timers.current) {
      window.clearTimeout(t);
    }
    timers.current = [];
    setShown(false);
    setReached(-1);
    STEPS.forEach((_, i) => {
      timers.current.push(
        window.setTimeout(
          () => {
            setReached(i);
            if (i === LAST) {
              setShown(true);
            }
          },
          LEAVE_MS + i * HOP_MS
        )
      );
    });
  };

  const widget = (corner: string, heading: string, body: ReactNode) => (
    <figure className={s["widget"]} data-corner={corner} data-shown={shown} aria-hidden={!shown} inert={!shown}>
      <figcaption className={s["heading"]}>{heading}</figcaption>
      {body}
    </figure>
  );

  return (
    <div className={s["wrap"]}>
      <div className={s["stage"]} style={{ "--hop": `${String(HOP_MS)}ms` } as CSSProperties}>
        <div className={s["top"]}>
          <button
            type="button"
            className={buttonClass("primary")}
            disabled={!ready}
            aria-disabled={running}
            onClick={() => {
              if (!running) {
                run();
              }
            }}
          >
            <span aria-hidden="true">▶</span> Run
          </button>
        </div>

        <ol className={s["lane"]} aria-label="Pipeline">
          {STEPS.map((step, i) => {
            const done = reached >= i;
            return (
              <li key={step.label} className={s["node"]} data-kind={step.kind} data-done={done}>
                {i > 0 && (
                  <span className={s["edge"]} data-done={done} aria-hidden="true">
                    {running && reached === i - 1 && <span key={`${String(i)}-packet`} className={s["packet"]} />}
                  </span>
                )}
                <span className={s["box"]}>
                  <span className={s["long"]}>{step.label}</span>
                  <span className={s["short"]} aria-hidden="true">
                    {step.short}
                  </span>
                </span>
                <span className={s["count"]}>
                  {done ? fmt.format(step.count) : "—"} <span className={s["unit"]}>rows</span>
                </span>
              </li>
            );
          })}
        </ol>

        <div className={s["results"]}>
          <div className={s["loader"]} data-shown={!shown} aria-hidden="true">
            <svg viewBox="0 0 34 34">
              {CELLS.map((cell, order) => (
                <rect
                  key={`${String(cell.row)}-${String(cell.col)}`}
                  x={cell.col * 12}
                  y={cell.row * 12}
                  width={10}
                  height={10}
                  className={s["cell"]}
                  data-on={order < Math.round(((reached + 1) / STEPS.length) * CELLS.length)}
                  style={{ "--wave": String(cell.wave) } as CSSProperties}
                />
              ))}
            </svg>
          </div>
          {widget(
            "bl",
            "By district",
            <table className={s["table"]}>
              <thead>
                <tr>
                  <th scope="col">District</th>
                  <th scope="col">ha</th>
                  <th scope="col">Top use</th>
                </tr>
              </thead>
              <tbody>
                {BY_DISTRICT.map(row => (
                  <tr key={row.name}>
                    <td>{row.name}</td>
                    <td className={s["num"]}>{fmt.format(row.ha)}</td>
                    <td>{row.topUse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {widget("tr", "Land use", <Pie />)}
          {widget("br", "Hectares by month", <Line />)}
        </div>

        <p className={s["sr"]} aria-live="polite">
          {running
            ? reached >= 0
              ? `Running: ${STEPS[reached]?.label ?? ""}`
              : "Running"
            : `Processed: ${String(BY_DISTRICT.length)} districts, ${fmt.format(TOTAL_HA)} hectares.`}
        </p>
      </div>
    </div>
  );
}
