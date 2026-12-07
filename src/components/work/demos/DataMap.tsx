import { useEffect, useReducer, useRef, useState } from "react";
import { Demo } from "./kit/Demo";
import { useAutoplay } from "./kit/autoplay";
import type { Flow } from "./kit/autoplay";
import { Cta } from "./kit/Cta";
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

/** Ground units per district edge: 10 px per iso half-width once the camera has turned 45°. */
const UNIT = 10 * Math.SQRT2;
const HEIGHT_PER_VALUE = 0.4;
const MAX_LIFT = 100 * HEIGHT_PER_VALUE;

/** 2D → 3D timeline, as one progress value p in [0, 1]: the camera turns and tilts, then the columns rise. */
const RISE_MS = 1300;
/** 3D → 2D replays the same timeline backwards, quicker: columns sink, then the camera turns back. */
const FALL_MS = 850;
const CAMERA_END = 0.55;
const COLUMNS_START = 0.4;
/** How much of the rise is spent sweeping from the back corner to the front one. */
const WAVE = 0.4;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const easeInOut = (n: number) => (n < 0.5 ? 4 * n * n * n : 1 - (-2 * n + 2) ** 3 / 2);
const easeOut = (n: number) => 1 - (1 - n) ** 3;

interface Camera {
  readonly cos: number;
  readonly sin: number;
  /** Vertical squash of the ground plane: 1 looking straight down, 0.5 at the isometric tilt. */
  readonly squash: number;
  /** 0 flat, 1 fully isometric. */
  readonly turn: number;
  /** Global rise progress before the per-column wave delay. */
  readonly rise: number;
}

function cameraAt(p: number): Camera {
  const turn = easeInOut(clamp01(p / CAMERA_END));
  const angle = (turn * Math.PI) / 4;
  return {
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    squash: 1 - turn / 2,
    turn,
    rise: clamp01((p - COLUMNS_START) / (1 - COLUMNS_START)),
  };
}

/** A column's height at this moment: back columns lead, the front corner arrives last. */
function liftOf(cam: Camera, row: number, col: number, value: number): number {
  if (cam.rise <= 0) {
    return 0;
  }
  const delay = ((row + col) / (2 * (SIZE - 1))) * WAVE;
  return value * HEIGHT_PER_VALUE * easeOut(clamp01((cam.rise - delay) / (1 - WAVE)));
}

const project = (cam: Camera, col: number, row: number, lift: number) => {
  const x = (col * cam.cos - row * cam.sin) * UNIT;
  const y = (col * cam.sin + row * cam.cos) * UNIT * cam.squash - lift;
  return `${x.toFixed(2)},${y.toFixed(2)}`;
};

function topFace(cam: Camera, row: number, col: number, lift: number) {
  return [
    project(cam, col, row, lift),
    project(cam, col + 1, row, lift),
    project(cam, col + 1, row + 1, lift),
    project(cam, col, row + 1, lift),
  ].join(" ");
}

/** The ground's bounding box under this camera, plus headroom that grows with the tilt for the tallest column. */
function viewBoxAt(cam: Camera): string {
  const ground = [
    [0, 0],
    [SIZE, 0],
    [0, SIZE],
    [SIZE, SIZE],
  ].map(([col = 0, row = 0]) => ({
    x: (col * cam.cos - row * cam.sin) * UNIT,
    y: (col * cam.sin + row * cam.cos) * UNIT * cam.squash,
  }));
  const pad = 4;
  const left = Math.min(...ground.map(c => c.x)) - pad;
  const right = Math.max(...ground.map(c => c.x)) + pad;
  const top = Math.min(...ground.map(c => c.y)) - MAX_LIFT * cam.turn - pad;
  const bottom = Math.max(...ground.map(c => c.y)) + pad;
  return [left, top, right - left, bottom - top].map(n => n.toFixed(2)).join(" ");
}

/** Eases p toward the mode's end of the timeline on rAF; reverses mid-flight from wherever it is. */
function useMorph(mode: Mode): number {
  const target = mode === "3d" ? 1 : 0;
  const [p, setP] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const dt = last === null ? 0 : now - last;
      last = now;
      const from = current.current;
      const next = reduce
        ? target
        : target > from
          ? Math.min(target, from + dt / RISE_MS)
          : Math.max(target, from - dt / FALL_MS);
      current.current = next;
      setP(next);
      if (next !== target) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target]);
  return p;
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

function Prism({
  cam,
  row,
  col,
  value,
  on,
}: {
  readonly cam: Camera;
  readonly row: number;
  readonly col: number;
  readonly value: number;
  readonly on: boolean;
}) {
  const lift = liftOf(cam, row, col, value);
  const edge = { stroke: "var(--paper)", strokeWidth: 0.7 - 0.2 * cam.turn };
  const top = <polygon points={topFace(cam, row, col, lift)} style={{ ...edge, fill: faded(fill(value), on) }} />;
  if (lift < 0.05) {
    return top;
  }
  const right = [
    project(cam, col + 1, row, lift),
    project(cam, col + 1, row + 1, lift),
    project(cam, col + 1, row + 1, 0),
    project(cam, col + 1, row, 0),
  ].join(" ");
  const front = [
    project(cam, col, row + 1, lift),
    project(cam, col + 1, row + 1, lift),
    project(cam, col + 1, row + 1, 0),
    project(cam, col, row + 1, 0),
  ].join(" ");
  return (
    <>
      <polygon points={right} style={{ ...edge, fill: faded(shade(value, 30), on) }} />
      <polygon points={front} style={{ ...edge, fill: faded(shade(value, 15), on) }} />
      {top}
    </>
  );
}

/** Back to front, so it stays correct at every camera angle between flat and isometric. */
const ORDERED = [...CELLS].sort((a, b) => a.row + a.col - (b.row + b.col));

/**
 * One scene for both views: 2D is the same projection looking straight down with no height, so switching modes
 * turns and tilts the camera, then raises the columns in a wave from the back corner. A selected column is drawn
 * again on top so nearer columns never hide it.
 */
function MorphMap({ state }: { readonly state: State }) {
  const { selected } = state;
  const cam = cameraAt(useMorph(state.mode));
  const outline = (cell: Cell, style: Outline) => (
    <polygon
      points={topFace(cam, cell.row, cell.col, liftOf(cam, cell.row, cell.col, districtValue(cell.row, cell.col)))}
      style={style}
    />
  );
  return (
    <svg className={s["figure"]} viewBox={viewBoxAt(cam)} aria-hidden="true">
      {ORDERED.map(({ row, col, value }) => (
        <g key={`${String(row)}-${String(col)}`} className={m["tile"]}>
          <Prism cam={cam} row={row} col={col} value={value} on={lit(selected, row, col)} />
        </g>
      ))}
      {selected && (
        <g style={{ pointerEvents: "none" }}>
          <Prism cam={cam} row={selected.row} col={selected.col} value={districtValue(selected.row, selected.col)} on />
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

const CENTRE: Cell = { row: 7, col: 7 };
const STEP_MS = 120;
const HIGH_HOLD_MS = 1800;
/** Covers the 1.3s camera turn and column rise, then a beat to read the 3D view. */
const MODE_HOLD_MS = 2600;
const LOW_HOLD_MS = 1800;
/** Districts ranked by value, so the flow can pick a clear high and a clear low one at random. */
const RANKED = [...CELLS].sort((a, b) => b.value - a.value);
const HIGH = RANKED.slice(0, 12);
const LOW = RANKED.slice(-12);

function randomCell(list: ReadonlyArray<Cell>): Cell {
  return list[Math.floor(Math.random() * list.length)] ?? CENTRE;
}

export function DataMap() {
  const [state, dispatch] = useReducer(reducer, initialState);

  /** Reset to 2D and All, walk to a random high district, lift to 3D, walk to a random low one, then clear. */
  const flow: Flow = async run => {
    dispatch({ type: "clear" });
    dispatch({ type: "mode", mode: "2d" });
    dispatch({ type: "point", row: CENTRE.row, col: CENTRE.col });
    const at = { row: CENTRE.row, col: CENTRE.col };

    const travel = async (target: Cell) => {
      if (run.reduce) {
        at.row = target.row;
        at.col = target.col;
        dispatch({ type: "point", row: target.row, col: target.col });
        return;
      }
      while (at.row !== target.row) {
        const dRow = Math.sign(target.row - at.row);
        at.row += dRow;
        dispatch({ type: "move", dRow, dCol: 0 });
        await run.wait(STEP_MS);
      }
      while (at.col !== target.col) {
        const dCol = Math.sign(target.col - at.col);
        at.col += dCol;
        dispatch({ type: "move", dRow: 0, dCol });
        await run.wait(STEP_MS);
      }
    };

    const select = async (target: Cell, hold: number) => {
      await travel(target);
      dispatch({ type: "toggle", row: target.row, col: target.col, landUse: randomLandUse() });
      await run.wait(run.reduce ? 400 : hold);
    };

    await select(randomCell(HIGH), HIGH_HOLD_MS);
    dispatch({ type: "mode", mode: "3d" });
    await run.wait(run.reduce ? 300 : MODE_HOLD_MS);
    await select(randomCell(LOW), LOW_HOLD_MS);
    dispatch({ type: "clear" });
  };
  const { ref, ready, replay } = useAutoplay(flow);

  const value = districtValue(state.row, state.col);

  const controls = (
    <div className={m["controls"]}>
      <Cta ready={ready} onClick={replay}>
        Explore a district
      </Cta>
      <div className={m["mode"]}>
        <span data-active={state.mode === "2d" ? "true" : undefined}>2D</span>
        <span data-active={state.mode === "3d" ? "true" : undefined}>3D</span>
      </div>
    </div>
  );

  const stage = (
    <div className={m["wrap"]} ref={ref}>
      <div className={m["layout"]}>
        <div className={`${s["map"] ?? ""} ${m["map"] ?? ""}`}>
          <MorphMap state={state} />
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
