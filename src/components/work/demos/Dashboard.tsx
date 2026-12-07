import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { BY_DISTRICT, BY_MONTH, BY_USE, DISTRICTS, LAND_USE, MONTHS, TOTAL_HA, percentages } from "./pipeline";
import { useAutoplay } from "./kit/autoplay";
import type { Flow } from "./kit/autoplay";
import { Cta } from "./kit/Cta";
import { cursorLayerClass, useGhostCursor } from "./kit/cursor";
import s from "./Dashboard.module.css";

/** A user-built dashboard: widgets from a catalog on a snapping grid of 4 rows, 6 columns wide (4 or 3 when narrow). */
type Kind = "map" | "kpi" | "donut" | "line" | "bars" | "table";

interface Widget {
  readonly kind: Kind;
  /** Columns spanned, 1–6. Kept while collapsed so expanding restores it. */
  readonly w: number;
  /** Rows spanned, 1–4. */
  readonly h: number;
  readonly collapsed: boolean;
}

const MAX_W = 6;
/** The board is always exactly this many rows tall; nothing may need more. */
const ROWS = 4;
const MAX_H = ROWS;
const REFLOW_MS = 250;
/** Grid steps a resize drag tries, in order: taller, then wider, twice over. */
const GROWTH = [
  [0, 1],
  [1, 0],
  [0, 1],
  [1, 0],
] as const;
const EASE = "cubic-bezier(.22, 1, .36, 1)";
const fmt = new Intl.NumberFormat("en-US");

const CATALOG: ReadonlyArray<{ readonly kind: Kind; readonly name: string; readonly w: number; readonly h: number }> = [
  { kind: "map", name: "District map", w: 3, h: 2 },
  { kind: "kpi", name: "Total", w: 2, h: 1 },
  { kind: "donut", name: "Land use", w: 3, h: 2 },
  { kind: "line", name: "Area by month", w: 4, h: 1 },
  { kind: "bars", name: "Top districts", w: 3, h: 1 },
  { kind: "table", name: "District table", w: 3, h: 2 },
];
const nameOf = (kind: Kind) => CATALOG.find(item => item.kind === kind)?.name ?? kind;

/* Fits the 4 rows at 6, 4 and 3 columns, leaving room to add at the wider ones. */
const INITIAL: ReadonlyArray<Widget> = [
  { kind: "map", w: 3, h: 2, collapsed: false },
  { kind: "kpi", w: 1, h: 1, collapsed: false },
  { kind: "donut", w: 1, h: 1, collapsed: false },
  { kind: "line", w: 4, h: 1, collapsed: false },
];

/** The cells a widget takes at a column count: wide widgets clamp to the row, a collapsed one takes one cell. */
const footprint = (widget: Widget, cols: number) =>
  widget.collapsed ? { w: 1, h: 1 } : { w: Math.min(widget.w, cols), h: Math.min(widget.h, MAX_H) };

/** Rows the list needs when packed like the CSS grid does it (`grid-auto-flow: row dense`: each item takes the first free slot). */
function rowsNeeded(list: ReadonlyArray<Widget>, cols: number): number {
  const taken: Array<Array<boolean>> = [];
  const free = (row: number, col: number, w: number, h: number) => {
    for (let r = row; r < row + h; r++) {
      for (let c = col; c < col + w; c++) {
        if (taken[r]?.[c]) {
          return false;
        }
      }
    }
    return true;
  };
  let bottom = 0;
  for (const widget of list) {
    const { w, h } = footprint(widget, cols);
    let placed = false;
    for (let row = 0; !placed; row++) {
      for (let col = 0; col + w <= cols && !placed; col++) {
        if (!free(row, col, w, h)) {
          continue;
        }
        for (let r = row; r < row + h; r++) {
          for (let c = col; c < col + w; c++) {
            (taken[r] ??= [])[c] = true;
          }
        }
        bottom = Math.max(bottom, row + h);
        placed = true;
      }
    }
  }
  return bottom;
}
const fits = (list: ReadonlyArray<Widget>, cols: number) => rowsNeeded(list, cols) <= ROWS;
const replace = (list: ReadonlyArray<Widget>, kind: Kind, change: Partial<Widget>) =>
  list.map(widget => (widget.kind === kind ? { ...widget, ...change } : widget));

/**
 * When the columns drop, collapse widgets from the last one back until the layout fits again
 * (one-cell widgets are skipped: collapsing them frees nothing), then give back any of those that fit after all.
 */
function fitTo(list: ReadonlyArray<Widget>, cols: number) {
  let next = list;
  const collapsed: Array<Kind> = [];
  for (let i = next.length - 1; i >= 0 && !fits(next, cols); i--) {
    const widget = next[i];
    if (!widget || widget.collapsed) {
      continue;
    }
    const { w, h } = footprint(widget, cols);
    if (w * h === 1) {
      continue;
    }
    next = replace(next, widget.kind, { collapsed: true });
    collapsed.unshift(widget.kind);
  }
  for (const kind of [...collapsed]) {
    const restored = replace(next, kind, { collapsed: false });
    if (!fits(restored, cols)) {
      continue;
    }
    next = restored;
    collapsed.splice(collapsed.indexOf(kind), 1);
  }
  return { list: next, collapsed };
}

/* ───────────── Icons: 16×16, stroke only, currentColor ───────────── */

function Icon({ kind }: { readonly kind: Kind }) {
  const paths: Record<Kind, ReactNode> = {
    map: <path d="M1.5 3.5 5.5 2l5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5zM5.5 2v10.5M10.5 3.5V14" />,
    kpi: <path d="M5.5 1.5 4 14.5M12 1.5l-1.5 13M2 5.5h12.5M1.5 10.5H14" />,
    donut: (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5V5" />
      </>
    ),
    line: <path d="M1.5 1.5v13h13M3.5 11l3.5-4 3 2.5 4-6" />,
    bars: <path d="M1.5 3h9M1.5 6.5h13M1.5 10h6.5M1.5 13.5h4" />,
    table: <path d="M1.5 2.5h13v11h-13zM1.5 6h13M1.5 9.75h13M6 6v7.5" />,
  };
  return (
    <svg viewBox="0 0 16 16" className={s["icon"]} aria-hidden="true">
      {paths[kind]}
    </svg>
  );
}

/* ───────────── Widget bodies: drawn at their measured pixel size so text stays crisp ───────────── */

interface Size {
  readonly w: number;
  readonly h: number;
}

function useSize<T extends Element>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) {
        return;
      }
      setSize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);
  return [ref, size] as const;
}

const SLICE = [
  "var(--primary)",
  "color-mix(in srgb, var(--primary) 45%, var(--paper))",
  "var(--ink)",
  "color-mix(in srgb, var(--ink) 40%, var(--paper))",
  "var(--rule)",
] as const;
const PCT = percentages(BY_USE);

function Donut({ size }: { readonly size: Size }) {
  const keyW = size.w >= 190 && size.h >= 60 ? 104 : 0;
  const r = Math.max(8, Math.min(size.h, size.w - keyW) / 2 - 2);
  const ri = r * 0.62;
  const cx = r + 2;
  const cy = size.h / 2;
  const at = (angle: number, radius: number) =>
    `${String(cx + Math.sin(angle) * radius)} ${String(cy - Math.cos(angle) * radius)}`;
  let angle = 0;
  const slices = BY_USE.map((ha, i) => {
    const from = angle;
    angle += (ha / TOTAL_HA) * Math.PI * 2;
    const to = angle - 0.0001;
    const large = to - from > Math.PI ? 1 : 0;
    return {
      i,
      d: `M${at(from, r)} A${String(r)} ${String(r)} 0 ${String(large)} 1 ${at(to, r)} L${at(to, ri)} A${String(ri)} ${String(ri)} 0 ${String(large)} 0 ${at(from, ri)} Z`,
    };
  });
  const rowH = Math.min(14, size.h / LAND_USE.length);
  const keyTop = cy - (rowH * LAND_USE.length) / 2;
  return (
    <svg viewBox={`0 0 ${String(size.w)} ${String(size.h)}`} className={s["chart"]} aria-hidden="true">
      {slices.map(({ i, d }) => (
        <path key={LAND_USE[i]} d={d} style={{ fill: SLICE[i] }} className={s["slice"]} />
      ))}
      {ri > 18 && (
        <>
          <text x={cx} y={cy + 1} textAnchor="middle" className={s["total"]}>
            {fmt.format(TOTAL_HA)}
          </text>
          <text x={cx} y={cy + 11} textAnchor="middle" className={s["tick"]}>
            ha
          </text>
        </>
      )}
      {keyW > 0 &&
        LAND_USE.map((name, i) => (
          <g key={name} transform={`translate(${String(size.w - keyW)} ${String(keyTop + i * rowH)})`}>
            <rect y={rowH / 2 - 4} width={8} height={8} style={{ fill: SLICE[i] }} className={s["swatch"]} />
            <text x={13} y={rowH / 2 + 3} className={s["tick"]}>
              {name}
            </text>
            <text x={keyW} y={rowH / 2 + 3} textAnchor="end" className={s["tick"]}>
              {PCT[i]}%
            </text>
          </g>
        ))}
    </svg>
  );
}

const Y_MAX = Math.ceil(Math.max(...BY_MONTH) / 50) * 50;

function Line({ size }: { readonly size: Size }) {
  const left = 24;
  const right = 6;
  const top = 6;
  const bottom = size.h >= 48 ? 14 : 4;
  const plotH = Math.max(4, size.h - top - bottom);
  const x = (i: number) => left + (i / (MONTHS.length - 1)) * (size.w - left - right);
  const y = (ha: number) => top + plotH - (ha / Y_MAX) * plotH;
  const ticks = plotH >= 40 ? [0, Y_MAX / 2, Y_MAX] : [0, Y_MAX];
  const path = BY_MONTH.map((ha, i) => `${i === 0 ? "M" : "L"}${String(x(i))} ${String(y(ha))}`).join(" ");
  return (
    <svg viewBox={`0 0 ${String(size.w)} ${String(size.h)}`} className={s["chart"]} aria-hidden="true">
      {ticks.map(t => (
        <g key={t}>
          <line x1={left} x2={size.w - right} y1={y(t)} y2={y(t)} className={t === 0 ? s["axis"] : s["gridline"]} />
          <text x={left - 4} y={y(t) + 3} textAnchor="end" className={s["tick"]}>
            {t}
          </text>
        </g>
      ))}
      <line x1={left} x2={left} y1={top} y2={top + plotH} className={s["axis"]} />
      {bottom > 4 &&
        MONTHS.map(
          (m, i) =>
            (size.w > 160 || i === 0 || i === MONTHS.length - 1) && (
              <text key={m} x={x(i)} y={size.h - 2} textAnchor="middle" className={s["tick"]}>
                {m}
              </text>
            )
        )}
      <path d={path} className={s["trend"]} />
      {size.w > 120 &&
        BY_MONTH.map((ha, i) => <circle key={MONTHS[i]} cx={x(i)} cy={y(ha)} r={2} className={s["dot"]} />)}
    </svg>
  );
}

/** A schematic city: five districts tiling a 120×80 frame, shaded by area. */
const SHAPES: Record<
  (typeof DISTRICTS)[number],
  { readonly points: string; readonly label: readonly [number, number] }
> = {
  North: { points: "0,0 48,0 44,42 0,38", label: [22, 21] },
  Riverside: { points: "48,0 84,0 76,36 44,42", label: [63, 20] },
  "East Gate": { points: "84,0 120,0 120,44 76,36", label: [100, 21] },
  Harbour: { points: "0,38 44,42 56,80 0,80", label: [25, 61] },
  "Old Town": { points: "44,42 76,36 120,44 120,80 56,80", label: [88, 61] },
};
const HA_MAX = Math.max(...BY_DISTRICT.map(row => row.ha));
const HA_MIN = Math.min(...BY_DISTRICT.map(row => row.ha));
/** Largest first, so a short widget that only has room for the first rows still shows the top districts. */
const TOP = [...BY_DISTRICT].sort((a, b) => b.ha - a.ha);

function MapView({ size }: { readonly size: Size }) {
  const scale = Math.min(size.w / 120, size.h / 80);
  const labels = scale >= 1.5;
  return (
    <svg viewBox="0 0 120 80" className={s["chart"]} aria-hidden="true">
      {BY_DISTRICT.map(row => {
        const shape = SHAPES[row.name as keyof typeof SHAPES];
        const share = Math.round(20 + ((row.ha - HA_MIN) / (HA_MAX - HA_MIN || 1)) * 70);
        const dark = share >= 60;
        return (
          <g key={row.name}>
            <polygon
              points={shape.points}
              className={s["district"]}
              style={{ fill: `color-mix(in srgb, var(--primary) ${String(share)}%, var(--paper))` }}
            />
            {labels && (
              <text
                x={shape.label[0]}
                y={shape.label[1]}
                textAnchor="middle"
                className={s["mapLabel"]}
                style={{ fontSize: `${String(9 / scale)}px`, fill: dark ? "var(--paper)" : "var(--ink)" }}
              >
                <tspan x={shape.label[0]}>{row.name}</tspan>
                <tspan x={shape.label[0]} dy="1.2em">
                  {fmt.format(row.ha)} ha
                </tspan>
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Body({ kind }: { readonly kind: Kind }) {
  const [ref, measured] = useSize<HTMLDivElement>();
  /* Before measuring (server render, first paint) draw at a nominal size and let the SVG scale. */
  const size = measured ?? { w: 240, h: 120 };
  let content: ReactNode;
  switch (kind) {
    case "kpi":
      content = (
        <div className={s["kpi"]}>
          <span className={s["kpiValue"]}>
            {fmt.format(TOTAL_HA)}
            <span className={s["kpiUnit"]}> ha</span>
          </span>
          <span className={s["kpiSub"]}>{DISTRICTS.length} districts</span>
        </div>
      );
      break;
    case "bars":
      content = (
        <ul className={s["bars"]}>
          {TOP.map(row => (
            <li key={row.name}>
              <span className={s["barName"]}>{row.name}</span>
              <span className={s["barTrack"]}>
                <span className={s["bar"]} style={{ width: `${String((row.ha / HA_MAX) * 100)}%` }} />
              </span>
              <span className={s["num"]}>{fmt.format(row.ha)}</span>
            </li>
          ))}
        </ul>
      );
      break;
    case "table":
      content = (
        <table className={s["table"]}>
          <thead>
            <tr>
              <th scope="col">District</th>
              <th scope="col">ha</th>
              <th scope="col" className={s["wideOnly"]}>
                Top use
              </th>
            </tr>
          </thead>
          <tbody>
            {BY_DISTRICT.map(row => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td className={s["num"]}>{fmt.format(row.ha)}</td>
                <td className={s["wideOnly"]}>{row.topUse}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
      break;
    case "map":
      content = <MapView size={size} />;
      break;
    case "donut":
      content = <Donut size={size} />;
      break;
    case "line":
      content = <Line size={size} />;
      break;
  }
  return (
    <div ref={ref} className={s["body"]}>
      {content}
    </div>
  );
}

/** What a screen reader gets for each widget, since the charts themselves are aria-hidden. */
const SUMMARY: Record<Kind, string> = {
  map: `Districts shaded by area: ${BY_DISTRICT.map(row => `${row.name} ${fmt.format(row.ha)} ha`).join(", ")}.`,
  kpi: `${fmt.format(TOTAL_HA)} hectares across ${String(DISTRICTS.length)} districts.`,
  donut: `Land use: ${LAND_USE.map((name, i) => `${name} ${String(PCT[i])}%`).join(", ")}.`,
  line: `Hectares by month: ${MONTHS.map((m, i) => `${m} ${String(BY_MONTH[i])}`).join(", ")}.`,
  bars: `Largest districts: ${TOP.map(row => `${row.name} ${fmt.format(row.ha)} ha`).join(", ")}.`,
  table: `District table, ${String(BY_DISTRICT.length)} rows.`,
};

/* ───────────── The board ───────────── */

/** The size a tile opens back into: its own size, or the largest smaller one that still fits. */
function expandSize(list: ReadonlyArray<Widget>, kind: Kind, cols: number) {
  const widget = list.find(item => item.kind === kind) ?? { kind, w: 1, h: 1, collapsed: true };
  const full = footprint({ ...widget, collapsed: false }, cols);
  const sizes: Array<{ w: number; h: number }> = [];
  for (let w = full.w; w >= 1; w--) {
    for (let h = full.h; h >= 1; h--) {
      sizes.push({ w, h });
    }
  }
  sizes.sort((a, b) => b.w * b.h - a.w * a.h || b.w - a.w);
  return sizes.find(size => fits(replace(list, kind, { ...size, collapsed: false }), cols)) ?? { w: 1, h: 1 };
}

export function Dashboard() {
  const [widgets, setWidgets] = useState<ReadonlyArray<Widget>>(INITIAL);
  const [menuOpen, setMenuOpen] = useState(false);
  const [entering, setEntering] = useState<Kind | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [resizing, setResizing] = useState<Kind | null>(null);
  const [cols, setCols] = useState(MAX_W);
  const [fittedCols, setFittedCols] = useState(MAX_W);
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const cells = useRef(new Map<Kind, HTMLLIElement>());
  const positions = useRef(new Map<Kind, { x: number; y: number }>());
  const flips = useRef(new Map<Kind, Animation>());
  /** What the flow reads between awaits: state from a render it has already started. */
  const live = useRef<{ widgets: ReadonlyArray<Widget>; cols: number }>({ widgets: INITIAL, cols: MAX_W });
  live.current = { widgets, cols };
  const { layerRef, cursor } = useGhostCursor();

  /* Track the column count from the board's width, with the same breakpoints as the container queries (40rem, 28rem). */
  useEffect(() => {
    const el = board.current;
    if (!el) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      if (width <= 0) {
        return;
      } /* hidden tab: keep the last count */
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setCols(width > 40 * rem ? 6 : width > 28 * rem ? 4 : 3);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  /* Fewer columns than the layout was built for: collapse until it fits the 4 rows again. */
  if (fittedCols !== cols) {
    setFittedCols(cols);
    const fitted = fitTo(widgets, cols);
    if (fitted.collapsed.length > 0) {
      setWidgets(fitted.list);
      setAnnouncement(`Less room: ${fitted.collapsed.map(nameOf).join(", ")} collapsed`);
    }
  }

  /* FLIP: any widget whose slot moved slides from its old position to the new one. */
  useLayoutEffect(() => {
    const gridEl = grid.current;
    if (!gridEl) {
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const origin = gridEl.getBoundingClientRect();
    const next = new Map<Kind, { x: number; y: number }>();
    for (const [kind, el] of cells.current) {
      flips.current.get(kind)?.cancel();
      const rect = el.getBoundingClientRect();
      const now = { x: rect.left - origin.left, y: rect.top - origin.top };
      const before = positions.current.get(kind);
      if (before && !reduce) {
        const dx = before.x - now.x;
        const dy = before.y - now.y;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          flips.current.set(
            kind,
            el.animate([{ transform: `translate(${String(dx)}px, ${String(dy)}px)` }, { transform: "none" }], {
              duration: REFLOW_MS,
              easing: EASE,
            })
          );
        }
      }
      next.set(kind, now);
    }
    positions.current = next;
  }, [widgets]);

  const candidate = (kind: Kind): Widget | null => {
    const item = CATALOG.find(entry => entry.kind === kind);
    return item ? { kind, w: item.w, h: item.h, collapsed: false } : null;
  };
  const hasRoom = (kind: Kind) => {
    const widget = candidate(kind);
    return widget !== null && fits([...widgets, widget], cols);
  };

  /** Columns currently rendered, and the pitch of one grid step. */
  const metrics = () => {
    const el = grid.current;
    if (!el) {
      return { cols: MAX_W, colStep: 1, rowStep: 1 };
    }
    const style = getComputedStyle(el);
    const columns = style.gridTemplateColumns.split(" ").length;
    const gap = Number.parseFloat(style.columnGap) || 0;
    const colStep = (el.clientWidth - gap * (columns - 1)) / columns + gap;
    const rowStep = (Number.parseFloat(style.gridTemplateRows) || colStep) + (Number.parseFloat(style.rowGap) || 0);
    return { cols: columns, colStep, rowStep };
  };

  /** A widget arrives, is dragged bigger by its corner, another folds to a tile, and the tile opens again. */
  const flow: Flow = async run => {
    const settle = (ms: number) => run.wait(run.reduce ? 40 : ms);
    const find = <T extends Element>(selector: string) => root.current?.querySelector<T>(selector) ?? null;
    const list = () => live.current.widgets;
    const colsNow = () => live.current.cols;
    const openWith = () => new Set(list().map(widget => widget.kind));
    const fitsAt = (kind: Kind, at: number) => {
      const item = CATALOG.find(entry => entry.kind === kind);
      return item !== undefined && fits([...list(), { kind, w: item.w, h: item.h, collapsed: false }], at);
    };
    const addable = () => CATALOG.find(item => !openWith().has(item.kind) && fitsAt(item.kind, colsNow())) ?? null;
    const open = (skip?: Kind) => [...list()].filter(widget => !widget.collapsed && widget.kind !== skip);
    const biggest = (skip?: Kind) =>
      open(skip).sort((a, b) => {
        const fa = footprint(a, colsNow());
        const fb = footprint(b, colsNow());
        return fb.w * fb.h - fa.w * fa.h;
      })[0] ?? null;
    const widest = (skip?: Kind) =>
      open(skip).sort((a, b) => footprint(b, colsNow()).w - footprint(a, colsNow()).w)[0] ?? null;

    const collapse = async (kind: Kind) => {
      const tool = find<HTMLElement>(`[data-tool="${kind}"]`);
      if (!tool) {
        return;
      }
      await cursor.moveTo(run, tool);
      await cursor.click(run);
      setWidgets(current => current.map(widget => (widget.kind === kind ? { ...widget, collapsed: true } : widget)));
      await settle(REFLOW_MS + 90);
    };

    const expand = async (kind: Kind) => {
      const tile = find<HTMLElement>(`[data-tile="${kind}"]`);
      if (!tile) {
        return;
      }
      await cursor.moveTo(run, tile);
      await cursor.click(run);
      setWidgets(current => replace(current, kind, { ...expandSize(current, kind, colsNow()), collapsed: false }));
      await settle(REFLOW_MS + 90);
    };

    setWidgets(INITIAL);
    setMenuOpen(false);
    setEntering(null);
    setResizing(null);
    setAnnouncement("");
    cursor.reset();
    await settle(320);

    /* Three columns leave the board exactly full: fold the biggest widget away to make a slot. */
    if (addable() === null) {
      const folded = biggest();
      if (folded) {
        await collapse(folded.kind);
      }
    }

    setMenuOpen(true);
    await settle(220);

    const add = addable();
    if (add === null) {
      cursor.hide();
      return;
    }
    const option = find<HTMLElement>(`[data-option="${add.kind}"]`);
    if (option) {
      await cursor.moveTo(run, option);
      await cursor.click(run);
    }
    setWidgets([...list(), { kind: add.kind, w: add.w, h: add.h, collapsed: false }]);
    setEntering(add.kind);
    setMenuOpen(false);
    await settle(360);

    /* Drag a corner by one grid step at a time: the widest strip that can grow, else the widget just added. */
    const canGrow = (kind: Kind) => {
      const widget = list().find(item => item.kind === kind);
      if (!widget || widget.collapsed) {
        return false;
      }
      const now = footprint(widget, colsNow());
      return GROWTH.some(([dw, dh]) => {
        const w = Math.min(now.w + dw, colsNow());
        const h = Math.min(now.h + dh, MAX_H);
        return (w !== now.w || h !== now.h) && fits(replace(list(), kind, { w, h }), colsNow());
      });
    };
    const dragged = [widest()?.kind ?? null, add.kind].find(kind => kind !== null && canGrow(kind)) ?? null;
    const handle = dragged === null ? null : find<HTMLElement>(`[data-handle="${dragged}"]`);
    if (dragged !== null && handle) {
      const { colStep, rowStep } = metrics();
      await cursor.moveTo(run, handle);
      cursor.press(true);
      setResizing(dragged);
      await settle(160);
      for (const [dw, dh] of GROWTH) {
        const widget = list().find(item => item.kind === dragged);
        if (!widget) {
          break;
        }
        const now = footprint(widget, colsNow());
        const w = Math.min(now.w + dw, colsNow());
        const h = Math.min(now.h + dh, MAX_H);
        if ((w === now.w && h === now.h) || !fits(replace(list(), dragged, { w, h }), colsNow())) {
          continue;
        }
        await cursor.moveBy(run, dw * colStep, dh * rowStep, run.reduce ? 0 : 260);
        setWidgets(replace(list(), dragged, { w, h }));
        await settle(90);
      }
      cursor.press(false);
      setResizing(null);
      await settle(140);
    }

    const folded = widest(dragged ?? undefined);
    if (folded) {
      await collapse(folded.kind);
      await expand(folded.kind);
    }
    cursor.hide();
    setAnnouncement(
      `Dashboard: ${list()
        .map(widget => nameOf(widget.kind))
        .join(", ")}.`
    );
  };

  const { ref: stageRef, ready, replay } = useAutoplay<HTMLDivElement>(flow);

  const present = new Set(widgets.map(widget => widget.kind));

  return (
    <div
      className={s["wrap"]}
      ref={node => {
        root.current = node;
        stageRef.current = node;
      }}
    >
      <div className={s["top"]}>
        <div className={s["menuWrap"]}>
          <Cta ready={ready} onClick={replay}>
            Build a dashboard
          </Cta>
          {menuOpen && (
            <ul className={s["menu"]} aria-hidden="true">
              {CATALOG.map(item => {
                const added = present.has(item.kind);
                const full = !added && !hasRoom(item.kind);
                return (
                  <li key={item.kind}>
                    <span
                      className={s["option"]}
                      data-option={item.kind}
                      data-state={added ? "added" : full ? "full" : undefined}
                    >
                      <Icon kind={item.kind} />
                      <span>{item.name}</span>
                      <span className={s["check"]}>{added ? "✓" : full ? "No room" : ""}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <span className={s["count"]}>Widgets · {widgets.length}</span>
      </div>

      <div className={s["board"]} ref={board}>
        <ul className={s["grid"]} ref={grid} aria-label="Dashboard">
          {widgets.length === 0 && <li className={s["empty"]}>Empty dashboard</li>}
          {widgets.map(widget => {
            const name = nameOf(widget.kind);
            return (
              <li
                key={widget.kind}
                ref={el => {
                  if (el) {
                    cells.current.set(widget.kind, el);
                  } else {
                    cells.current.delete(widget.kind);
                  }
                }}
                className={s["cell"]}
                data-w={widget.collapsed ? 1 : widget.w}
                data-h={widget.collapsed ? 1 : widget.h}
                data-entering={entering === widget.kind || undefined}
              >
                {widget.collapsed ? (
                  <span className={s["tile"]} data-tile={widget.kind} aria-hidden="true">
                    <Icon kind={widget.kind} />
                  </span>
                ) : (
                  <div
                    className={s["widget"]}
                    role="group"
                    aria-label={name}
                    data-resizing={resizing === widget.kind || undefined}
                  >
                    <div className={s["titlebar"]}>
                      <Icon kind={widget.kind} />
                      <h4 className={s["name"]}>{name}</h4>
                      <span className={s["tool"]} data-tool={widget.kind} aria-hidden="true">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M3.5 8h9" />
                        </svg>
                      </span>
                      <span className={s["tool"]} aria-hidden="true">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M4 4l8 8M12 4l-8 8" />
                        </svg>
                      </span>
                    </div>
                    <p className={s["sr"]}>{SUMMARY[widget.kind]}</p>
                    <Body kind={widget.kind} />
                    <span className={s["handle"]} data-handle={widget.kind} aria-hidden="true">
                      <svg viewBox="0 0 10 10" aria-hidden="true">
                        <path d="M9 3 3 9M9 6.5 6.5 9" />
                      </svg>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <p className={s["sr"]} aria-live="polite">
        {announcement}
      </p>
      <div ref={layerRef} className={cursorLayerClass} aria-hidden="true" />
    </div>
  );
}
