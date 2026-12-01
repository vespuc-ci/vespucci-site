import { useEffect, useReducer, useState } from "react";
import type { KeyboardEvent } from "react";
import { Button, Demo } from "./kit/Demo";
import s from "./kit/stage.module.css";
import m from "./DataMap.module.css";

type Mode = "2d" | "3d";

export const SIZE = 16;

/** Synthetic, deterministic district values in 0–100 (integers, so server and browser agree). */
export function districtValue(row: number, col: number): number {
  const raw = 50 + 28 * Math.sin(col * 0.55 + row * 0.2) + 20 * Math.cos(row * 0.45 - col * 0.15);
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export const districtId = (row: number, col: number) =>
  `D-${String(row + 1).padStart(2, "0")}-${String(col + 1).padStart(2, "0")}`;

const CELLS = Array.from({ length: SIZE * SIZE }, (_, index) => {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  return { row, col, value: districtValue(row, col) };
});

const VALUES = CELLS.map(cell => cell.value);
const COUNT = VALUES.length;

const BIN_COUNT = 10;
const BIN_SIZE = 100 / BIN_COUNT;
const binOf = (value: number) => Math.min(BIN_COUNT - 1, Math.floor(value / BIN_SIZE));
const BINS = Array.from({ length: BIN_COUNT }, (_, index) => VALUES.filter(value => binOf(value) === index).length);
const BIN_MAX = Math.max(...BINS);

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });

/** Illustrative land-use mix in hectares. Not derived from the map value: the pie is a second, independent lens. */
const LAND_USE = ["Residential", "Green space", "Commercial", "Transport", "Industrial"] as const;
/** Plausible share ranges per category, in the order above. */
const LAND_USE_RANGE: ReadonlyArray<readonly [number, number]> = [
  [28, 52],
  [8, 30],
  [6, 22],
  [10, 18],
  [2, 20],
];
const HA_PER_DISTRICT = 120;

/** Splits a total into integer parts that keep the given weights and still add up exactly. */
function split(total: number, weights: ReadonlyArray<number>): Array<number> {
  const sum = weights.reduce((a, b) => a + b, 0);
  const parts = weights.map(w => Math.floor((w / sum) * total));
  const order = weights
    .map((w, i) => ({ i, rest: (w / sum) * total - (parts[i] ?? 0) }))
    .sort((a, b) => b.rest - a.rest);
  const missing = total - parts.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k += 1) {
    const at = order[k % order.length]?.i ?? 0;
    parts[at] = (parts[at] ?? 0) + 1;
  }
  return parts;
}

/** All districts: fixed, so server and browser render the same pie. */
const ALL_LAND_USE: ReadonlyArray<number> = split(COUNT * HA_PER_DISTRICT, [38, 22, 14, 15, 11]);

/** A district's mix: rolled on every click, inside each category's plausible range. */
export function randomLandUse(): Array<number> {
  const total = 80 + Math.round(Math.random() * 90);
  return split(
    total,
    LAND_USE_RANGE.map(([lo, hi]) => lo + Math.random() * (hi - lo))
  );
}

interface Cell {
  readonly row: number;
  readonly col: number;
}

export interface State {
  readonly mode: Mode;
  /** The hover/keyboard cursor; selection is separate. */
  readonly row: number;
  readonly col: number;
  readonly selected: Cell | null;
  /** Hectares per LAND_USE category for the current scope. */
  readonly landUse: ReadonlyArray<number>;
}

export type Action =
  | { readonly type: "mode"; readonly mode: Mode }
  | { readonly type: "move"; readonly dRow: number; readonly dCol: number }
  | { readonly type: "point"; readonly row: number; readonly col: number }
  | { readonly type: "toggle"; readonly row: number; readonly col: number; readonly landUse: ReadonlyArray<number> }
  | { readonly type: "clear" };

export const initialState: State = {
  mode: "2d",
  row: 7,
  col: 7,
  selected: null,
  landUse: ALL_LAND_USE,
};

const clamp = (n: number) => Math.max(0, Math.min(SIZE - 1, n));
const isAt = (cell: Cell | null, row: number, col: number) => cell?.row === row && cell.col === col;

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "mode":
      return action.mode === state.mode ? state : { ...state, mode: action.mode };
    case "move":
      return { ...state, row: clamp(state.row + action.dRow), col: clamp(state.col + action.dCol) };
    case "point":
      if (action.row === state.row && action.col === state.col) {
        return state;
      }
      return { ...state, row: action.row, col: action.col };
    case "toggle": {
      const cursor = { row: action.row, col: action.col };
      if (isAt(state.selected, action.row, action.col)) {
        return { ...state, ...cursor, selected: null, landUse: ALL_LAND_USE };
      }
      return { ...state, ...cursor, selected: cursor, landUse: action.landUse };
    }
    case "clear":
      if (!state.selected) {
        return state;
      }
      return { ...state, selected: null, landUse: ALL_LAND_USE };
  }
}

const fill = (value: number) => `color-mix(in srgb, var(--primary) ${String(value)}%, var(--rule))`;
const shade = (value: number, ink: number) => `color-mix(in srgb, ${fill(value)}, var(--ink) ${String(ink)}%)`;
/** Opaque fade toward the paper, so 3D columns stay solid when dimmed. */
const faded = (colour: string, on: boolean) => (on ? colour : `color-mix(in srgb, ${colour}, var(--paper) 75%)`);

const CELL = 20;
const HW = 10;
const HH = 5;
const HEIGHT_PER_VALUE = 0.4;
const iso = (col: number, row: number, lift: number) =>
  `${String((col - row) * HW)},${String((col + row) * HH - lift)}`;

function topFace(row: number, col: number, lift: number) {
  return [iso(col, row, lift), iso(col + 1, row, lift), iso(col + 1, row + 1, lift), iso(col, row + 1, lift)].join(" ");
}

const CURSOR = {
  fill: "none",
  stroke: "var(--ink)",
  strokeWidth: 1.5,
  strokeDasharray: "3 2",
  pointerEvents: "none",
} as const;
const PICKED = { fill: "none", stroke: "var(--ink)", strokeWidth: 2.5, pointerEvents: "none" } as const;
type Outline = typeof CURSOR | typeof PICKED;

const lit = (selected: Cell | null, row: number, col: number) => !selected || isAt(selected, row, col);

interface MapProps {
  readonly state: State;
  readonly onPoint: (row: number, col: number) => void;
  readonly onPick: (row: number, col: number) => void;
}

function Flat({ state, onPoint, onPick }: MapProps) {
  const { selected } = state;
  const outline = (cell: Cell, style: Outline) => (
    <rect x={cell.col * CELL + 1.5} y={cell.row * CELL + 1.5} width={CELL - 3} height={CELL - 3} style={style} />
  );
  return (
    <svg className={s["figure"]} viewBox={`0 0 ${String(SIZE * CELL)} ${String(SIZE * CELL)}`} aria-hidden="true">
      {CELLS.map(({ row, col, value }) => (
        <rect
          key={`${String(row)}-${String(col)}`}
          className={m["tile"]}
          x={col * CELL}
          y={row * CELL}
          width={CELL}
          height={CELL}
          style={{ fill: faded(fill(value), lit(selected, row, col)), stroke: "var(--paper)", strokeWidth: 1 }}
          onPointerEnter={() => {
            onPoint(row, col);
          }}
          onClick={() => {
            onPick(row, col);
          }}
        />
      ))}
      {!isAt(selected, state.row, state.col) && outline(state, CURSOR)}
      {selected && outline(selected, PICKED)}
    </svg>
  );
}

function Prism({
  row,
  col,
  value,
  on,
}: {
  readonly row: number;
  readonly col: number;
  readonly value: number;
  readonly on: boolean;
}) {
  const lift = value * HEIGHT_PER_VALUE;
  const right = [
    iso(col + 1, row, lift),
    iso(col + 1, row + 1, lift),
    iso(col + 1, row + 1, 0),
    iso(col + 1, row, 0),
  ].join(" ");
  const front = [
    iso(col, row + 1, lift),
    iso(col + 1, row + 1, lift),
    iso(col + 1, row + 1, 0),
    iso(col, row + 1, 0),
  ].join(" ");
  const edge = { stroke: "var(--paper)", strokeWidth: 0.5 };
  return (
    <>
      <polygon points={right} style={{ ...edge, fill: faded(shade(value, 30), on) }} />
      <polygon points={front} style={{ ...edge, fill: faded(shade(value, 15), on) }} />
      <polygon points={topFace(row, col, lift)} style={{ ...edge, fill: faded(fill(value), on) }} />
    </>
  );
}

/** Drawn back to front; a selected column is drawn again on top so nearer columns never hide it. */
function Extruded({ state, onPoint, onPick }: MapProps) {
  const { selected } = state;
  const ordered = [...CELLS].sort((a, b) => a.row + a.col - (b.row + b.col));
  const outline = (cell: Cell, style: Outline) => (
    <polygon points={topFace(cell.row, cell.col, districtValue(cell.row, cell.col) * HEIGHT_PER_VALUE)} style={style} />
  );
  return (
    <svg
      className={s["figure"]}
      viewBox={`${String(-SIZE * HW - 4)} ${String(-100 * HEIGHT_PER_VALUE - 4)} ${String(SIZE * HW * 2 + 8)} ${String(SIZE * HH * 2 + 100 * HEIGHT_PER_VALUE + 8)}`}
      aria-hidden="true"
    >
      {ordered.map(({ row, col, value }) => (
        <g
          key={`${String(row)}-${String(col)}`}
          className={m["tile"]}
          onPointerEnter={() => {
            onPoint(row, col);
          }}
          onClick={() => {
            onPick(row, col);
          }}
        >
          <Prism row={row} col={col} value={value} on={lit(selected, row, col)} />
        </g>
      ))}
      {selected && (
        <g style={{ pointerEvents: "none" }}>
          <Prism row={selected.row} col={selected.col} value={districtValue(selected.row, selected.col)} on />
        </g>
      )}
      {!isAt(selected, state.row, state.col) && outline(state, CURSOR)}
      {selected && outline(selected, PICKED)}
    </svg>
  );
}

/** Slice colours: theme tokens only, deliberately not the map's value ramp. */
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

const pctOf = (part: number, total: number) => `${String(Math.round((part / total) * 100))}%`;

function LandUsePie({ scope, landUse }: { readonly scope: string; readonly landUse: ReadonlyArray<number> }) {
  const total = landUse.reduce((a, b) => a + b, 0);
  let angle = 0;
  const slices = landUse.map((ha, i) => {
    const from = angle;
    angle += (ha / total) * Math.PI * 2;
    return { i, ha, from, to: angle };
  });
  const label = `Land use, ${scope}: ${fmt(total)} hectares. ${LAND_USE.map((name, i) => `${name} ${pctOf(landUse[i] ?? 0, total)}`).join(", ")}.`;
  return (
    <figure className={m["pie"]}>
      <figcaption className={s["heading"]}>Land use · {scope}</figcaption>
      <div className={m["pieBody"]}>
        <svg viewBox="-42 -42 84 84" role="img" aria-label={label}>
          {slices.map(({ i, from, to }) => (
            <path
              key={LAND_USE[i]}
              d={slicePath(from, Math.max(from + 0.0001, to - 0.0001))}
              style={{ fill: SLICE[i] }}
              className={m["slice"]}
            />
          ))}
          <text y={-1} textAnchor="middle" className={m["pieTotal"]}>
            {fmt(total)}
          </text>
          <text y={8} textAnchor="middle" className={m["pieUnit"]}>
            ha
          </text>
        </svg>
        <ul className={m["key"]} aria-hidden="true">
          {LAND_USE.map((name, i) => (
            <li key={name}>
              <span className={m["sw"]} style={{ background: SLICE[i] }} />
              <span>{name}</span>
              <span className={m["pct"]}>{pctOf(landUse[i] ?? 0, total)}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

const HIST_W = 200;
const HIST_H = 56;
const BAR_W = HIST_W / BIN_COUNT;
/** Y axis rounded up to the next ten districts, with a tick at half and full scale. */
const Y_MAX = Math.ceil(BIN_MAX / 10) * 10;
const Y_TICKS = [0, Y_MAX / 2, Y_MAX] as const;
const barHeight = (count: number) => (count / Y_MAX) * HIST_H;

/** Value histogram whose bars use the map's own fills, so it doubles as the colour legend. */
function Histogram({ selected }: { readonly selected: Cell | null }) {
  const value = selected ? districtValue(selected.row, selected.col) : null;
  const active = value === null ? null : binOf(value);
  const markerX = value === null ? 0 : Math.min(HIST_W - 0.5, (value / 100) * HIST_W);
  const markerTop = active === null ? HIST_H : HIST_H - barHeight(BINS[active] ?? 0);
  const label =
    selected && value !== null && active !== null
      ? `Distribution: ${districtId(selected.row, selected.col)} (value ${String(value)}) falls in ${String(active * BIN_SIZE)}–${String((active + 1) * BIN_SIZE)}, a bin of ${String(BINS[active])} districts.`
      : `Distribution of ${String(COUNT)} district values in ${String(BIN_COUNT)} bins from 0 to 100; bar colours match the map.`;
  return (
    <figure className={m["hist"]}>
      <figcaption className={s["heading"]}>Value distribution</figcaption>
      <svg
        viewBox={`-24 -22 ${String(HIST_W + 26)} ${String(HIST_H + 36)}`}
        preserveAspectRatio="xMinYMax meet"
        role="img"
        aria-label={label}
      >
        {BINS.map((count, index) => {
          const h = barHeight(count);
          const on = active === index;
          return (
            <g
              key={index}
              className={active !== null && !on ? `${m["bin"] ?? ""} ${m["dim"] ?? ""}` : (m["bin"] ?? "")}
            >
              <rect
                x={index * BAR_W + 1}
                y={HIST_H - h}
                width={BAR_W - 2}
                height={Math.max(h, 0.5)}
                style={{
                  fill: fill(index * BIN_SIZE + BIN_SIZE / 2),
                  stroke: on ? "var(--ink)" : "none",
                  strokeWidth: 1.5,
                }}
              />
              <text x={index * BAR_W + BAR_W / 2} y={HIST_H - h - 2} textAnchor="middle" className={m["count"]}>
                {count}
              </text>
            </g>
          );
        })}
        <line x1={0} x2={HIST_W} y1={HIST_H} y2={HIST_H} className={m["axis"]} />
        <line x1={0} x2={0} y1={0} y2={HIST_H} className={m["axis"]} />
        {Y_TICKS.map(tick => (
          <text key={tick} x={-3} y={HIST_H - barHeight(tick) + 2} textAnchor="end" className={m["tick"]}>
            {tick}
          </text>
        ))}
        <text transform={`translate(-18 ${String(HIST_H / 2)}) rotate(-90)`} textAnchor="middle" className={m["tick"]}>
          Districts
        </text>
        {[0, 50, 100].map(tick => (
          <text
            key={tick}
            x={(tick / 100) * HIST_W}
            y={HIST_H + 10}
            textAnchor={tick === 0 ? "start" : tick === 100 ? "end" : "middle"}
            className={m["tick"]}
          >
            {tick}
          </text>
        ))}
        {value !== null && (
          <g>
            {/* Split around the bin's count label so the number stays readable. */}
            <line x1={markerX} x2={markerX} y1={-10} y2={markerTop - 9} className={m["marker"]} />
            <line x1={markerX} x2={markerX} y1={markerTop} y2={HIST_H + 2} className={m["marker"]} />
            <text
              x={markerX}
              y={-13}
              textAnchor={markerX < 30 ? "start" : markerX > HIST_W - 30 ? "end" : "middle"}
              className={m["markerLabel"]}
            >
              {value}
            </text>
          </g>
        )}
      </svg>
    </figure>
  );
}

const KEYS: Partial<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function DataMap() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);

  const value = districtValue(state.row, state.col);
  const onPoint = (row: number, col: number) => {
    dispatch({ type: "point", row, col });
  };
  const onPick = (row: number, col: number) => {
    dispatch({ type: "toggle", row, col, landUse: randomLandUse() });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick(state.row, state.col);
      return;
    }
    if (event.key === "Escape") {
      if (state.selected) {
        event.preventDefault();
      }
      dispatch({ type: "clear" });
      return;
    }
    const move = KEYS[event.key];
    if (!move) {
      return;
    }
    event.preventDefault();
    dispatch({ type: "move", dRow: move[0], dCol: move[1] });
  };

  const controls = (
    <div className={m["controls"]} role="group" aria-label="Controls">
      <Button
        pressed={state.mode === "2d"}
        disabled={!ready}
        onClick={() => {
          dispatch({ type: "mode", mode: "2d" });
        }}
      >
        2D
      </Button>
      <Button
        pressed={state.mode === "3d"}
        disabled={!ready}
        onClick={() => {
          dispatch({ type: "mode", mode: "3d" });
        }}
      >
        3D
      </Button>
      <Button
        disabled={!ready || !state.selected}
        onClick={() => {
          dispatch({ type: "clear" });
        }}
      >
        All
      </Button>
    </div>
  );

  const stage = (
    <div className={m["wrap"]}>
      <div className={m["layout"]}>
        <div
          className={`${s["map"] ?? ""} ${m["map"] ?? ""}`}
          role="application"
          aria-roledescription="district map"
          aria-label="Synthetic district map. Arrow keys move, Enter selects or clears a district, Escape shows all."
          aria-describedby="geo-map-readout"
          tabIndex={ready ? 0 : -1}
          onKeyDown={onKeyDown}
        >
          {state.mode === "2d" ? (
            <Flat state={state} onPoint={onPoint} onPick={onPick} />
          ) : (
            <Extruded state={state} onPoint={onPoint} onPick={onPick} />
          )}
        </div>
        <div className={m["side"]}>
          {controls}
          <LandUsePie
            scope={state.selected ? districtId(state.selected.row, state.selected.col) : "all districts"}
            landUse={state.landUse}
          />
          <Histogram selected={state.selected} />
        </div>
        <p className={m["sr"]} id="geo-map-readout" aria-live="polite">
          {`Cursor ${districtId(state.row, state.col)}, value ${String(value)}.`}
          {state.selected ? ` Selected ${districtId(state.selected.row, state.selected.col)}.` : " All districts."}
        </p>
      </div>
    </div>
  );

  return <Demo stage={stage} />;
}
