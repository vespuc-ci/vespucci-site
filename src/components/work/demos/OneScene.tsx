import { useEffect, useRef, useState } from "react";
import { Demo } from "./kit/Demo";
import { useAutoplay } from "./kit/autoplay";
import type { Flow, Run } from "./kit/autoplay";
import { Cta } from "./kit/Cta";
import stage from "./kit/stage.module.css";
import s from "./OneScene.module.css";

type Point = readonly [number, number];
/** Notch cut out of one corner of the room's bounding box: [width, depth] in cm; [0, 0] = no notch. */
type Notch = readonly [number, number];

/** Synthetic rectilinear room in cm: a w × d box with an optional notch per corner (TL, TR, BR, BL). */
export interface Room {
  readonly w: number;
  readonly d: number;
  readonly notches: readonly [Notch, Notch, Notch, Notch];
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
}

const MAX_W = 560;
const MAX_D = 420;
const WALL_HEIGHT = 100;
/** Gap kept between furniture and walls, and between pieces. */
const MARGIN = 4;
const CLEARANCE = 25;

const origin = (room: Room): Point => [(MAX_W - room.w) / 2, (MAX_D - room.d) / 2];

/**
 * Always 12 points (3 per corner, collapsed when the corner has no notch), so any two rooms
 * interpolate point by point into a valid rectilinear outline.
 */
export function outline(room: Room): ReadonlyArray<Point> {
  const [ox, oy] = origin(room);
  const [tl, tr, br, bl] = room.notches;
  const x1 = ox + room.w;
  const y1 = oy + room.d;
  return [
    [ox, oy + tl[1]],
    [ox + tl[0], oy + tl[1]],
    [ox + tl[0], oy],
    [x1 - tr[0], oy],
    [x1 - tr[0], oy + tr[1]],
    [x1, oy + tr[1]],
    [x1, y1 - br[1]],
    [x1 - br[0], y1 - br[1]],
    [x1 - br[0], y1],
    [ox + bl[0], y1],
    [ox + bl[0], y1 - bl[1]],
    [ox, y1 - bl[1]],
  ];
}

/** The one geometry function both renderers use to derive walls from the outline. */
export function walls(points: ReadonlyArray<Point>): ReadonlyArray<readonly [Point, Point]> {
  return points
    .map((point, index) => [point, points[(index + 1) % points.length] ?? point] as const)
    .filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5);
}

function notchRects(room: Room): ReadonlyArray<Rect> {
  const [ox, oy] = origin(room);
  const [tl, tr, br, bl] = room.notches;
  return [
    { x: ox, y: oy, w: tl[0], d: tl[1] },
    { x: ox + room.w - tr[0], y: oy, w: tr[0], d: tr[1] },
    { x: ox + room.w - br[0], y: oy + room.d - br[1], w: br[0], d: br[1] },
    { x: ox, y: oy + room.d - bl[1], w: bl[0], d: bl[1] },
  ].filter(rect => rect.w > 0 && rect.d > 0);
}

const overlaps = (a: Rect, b: Rect, gap: number) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.d + gap && b.y < a.y + a.d + gap;

function insideRoom(rect: Rect, room: Room, margin: number): boolean {
  const [ox, oy] = origin(room);
  return (
    rect.x >= ox + margin &&
    rect.y >= oy + margin &&
    rect.x + rect.w <= ox + room.w - margin &&
    rect.y + rect.d <= oy + room.d - margin &&
    notchRects(room).every(notch => !overlaps(rect, notch, margin))
  );
}

/* ───────────── Furniture: boxes in local cm, centred on the piece, backrest towards -y ───────────── */

type Tone = "flat" | "soft" | "solid";

interface Part extends Rect {
  readonly z0: number;
  readonly z1: number;
  readonly tone: Tone;
}

interface Piece {
  readonly name: string;
  readonly w: number;
  readonly d: number;
  /** Backs onto a wall. */
  readonly wall: boolean;
  /** Lies on the floor: other pieces may stand on it. */
  readonly floor: boolean;
  readonly parts: ReadonlyArray<Part>;
}

const box = (w: number, d: number, z0: number, z1: number, tone: Tone, y = -d / 2): Part => ({
  x: -w / 2,
  y,
  w,
  d,
  z0,
  z1,
  tone,
});

/** In furnishing order. */
const FURNITURE: ReadonlyArray<Piece> = [
  { name: "rug", w: 200, d: 140, wall: false, floor: true, parts: [box(200, 140, 0, 1, "flat")] },
  {
    name: "sofa",
    w: 200,
    d: 90,
    wall: true,
    floor: false,
    parts: [box(200, 90, 0, 45, "soft"), box(200, 20, 45, 85, "solid", -45)],
  },
  {
    name: "TV stand",
    w: 150,
    d: 40,
    wall: true,
    floor: false,
    parts: [box(150, 40, 0, 45, "soft"), box(120, 6, 45, 95, "solid", -15)],
  },
  { name: "coffee table", w: 110, d: 60, wall: false, floor: false, parts: [box(110, 60, 0, 40, "soft")] },
  {
    name: "armchair",
    w: 90,
    d: 85,
    wall: false,
    floor: false,
    parts: [box(90, 85, 0, 42, "soft"), box(90, 18, 42, 80, "solid", -42.5)],
  },
  { name: "bookshelf", w: 100, d: 35, wall: true, floor: false, parts: [box(100, 35, 0, 95, "soft")] },
  {
    name: "plant",
    w: 45,
    d: 45,
    wall: false,
    floor: false,
    parts: [box(36, 36, 0, 35, "solid"), box(45, 45, 35, 80, "soft")],
  },
];

type Angle = 0 | 90 | 180 | 270;
const ANGLES: ReadonlyArray<Angle> = [0, 90, 180, 270];
/** Direction the backrest faces for each clockwise rotation. */
const BACK: Record<Angle, Point> = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] };

export interface Placement {
  /** Centre, in cm. */
  readonly x: number;
  readonly y: number;
  readonly angle: Angle;
}

export interface Layout {
  readonly room: Room;
  /** One entry per FURNITURE piece; null when it didn't fit. */
  readonly placements: ReadonlyArray<Placement | null>;
}

/** Small seeded PRNG so the first layout is identical on the server and the client. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const between = (rand: () => number, min: number, max: number, step: number) =>
  min + Math.floor(rand() * (Math.floor((max - min) / step) + 1)) * step;

export function randomRoom(rand: () => number): Room {
  const w = between(rand, 420, MAX_W, 20);
  const d = between(rand, 320, MAX_D, 20);
  const roll = rand();
  const count = roll < 0.25 ? 0 : roll < 0.75 ? 1 : 2;
  const corners = new Set([0, 1, 2, 3].sort(() => rand() - 0.5).slice(0, count));
  /* Each notch stays under 40% of either side, so two notches never meet. */
  const notch = (index: number): Notch =>
    corners.has(index) ? [between(rand, 100, w * 0.4, 10), between(rand, 100, d * 0.4, 10)] : [0, 0];
  return { w, d, notches: [notch(0), notch(1), notch(2), notch(3)] };
}

/** Rejection-samples each piece; wall pieces then slide backwards until their back meets a wall. */
export function place(rand: () => number, room: Room): ReadonlyArray<Placement | null> {
  const [ox, oy] = origin(room);
  const placed: Array<Rect> = [];
  const free = (piece: Piece, rect: Rect) => piece.floor || placed.every(other => !overlaps(rect, other, CLEARANCE));
  return FURNITURE.map(piece => {
    const margin = piece.floor ? 30 : MARGIN;
    for (let attempt = 0; attempt < 300; attempt++) {
      const angle = ANGLES[Math.floor(rand() * 4)] ?? 0;
      const turned = angle % 180 !== 0;
      const w = turned ? piece.d : piece.w;
      const d = turned ? piece.w : piece.d;
      if (room.w - 2 * margin < w || room.d - 2 * margin < d) {
        continue;
      }
      let rect: Rect = {
        x: ox + margin + rand() * (room.w - 2 * margin - w),
        y: oy + margin + rand() * (room.d - 2 * margin - d),
        w,
        d,
      };
      if (!insideRoom(rect, room, margin) || !free(piece, rect)) {
        continue;
      }
      if (piece.wall) {
        const [dx, dy] = BACK[angle];
        for (const step of [10, 1]) {
          for (let i = 0; i < 100; i++) {
            const next = { ...rect, x: rect.x + dx * step, y: rect.y + dy * step };
            if (!insideRoom(next, room, margin) || !free(piece, next)) {
              break;
            }
            rect = next;
          }
        }
        /* Stopped by another piece rather than a wall: try again. */
        if (insideRoom({ ...rect, x: rect.x + dx, y: rect.y + dy }, room, margin)) {
          continue;
        }
      }
      if (!piece.floor) {
        placed.push(rect);
      }
      return { x: rect.x + w / 2, y: rect.y + d / 2, angle };
    }
    return null;
  });
}

const INITIAL_ROOM: Room = {
  w: 500,
  d: 400,
  notches: [
    [0, 0],
    [0, 0],
    [200, 150],
    [0, 0],
  ],
};
const INITIAL_LAYOUT: Layout = { room: INITIAL_ROOM, placements: place(mulberry32(7), INITIAL_ROOM) };

export function shapeName(room: Room): string {
  const cut = room.notches.map(notch => notch[0] > 0);
  const count = cut.filter(Boolean).length;
  if (count === 0) {
    return "rectangular";
  }
  if (count === 1) {
    return "L-shaped";
  }
  const adjacent = cut.some((on, index) => on && cut[(index + 1) % 4]);
  return adjacent ? "T-shaped" : "Z-shaped";
}

/* ───────────── Frames: the one tweened scene both views draw every tick ───────────── */

interface PieceFrame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  /** Presence, 0 (absent) to 1 (standing on the floor). */
  readonly p: number;
}

interface Frame {
  readonly room: Room;
  readonly pieces: ReadonlyArray<PieceFrame>;
}

interface Timing {
  readonly room: number;
  readonly piece: number;
  readonly stagger: number;
}

const FURNISH: Timing = { room: 0, piece: 450, stagger: 110 };
const SHUFFLE: Timing = { room: 650, piece: 650, stagger: 45 };
const FURNISH_HOLD_MS = 1400;
const SHUFFLE_HOLD_MS = 2200;
const DROP = 90;

function targetFrame(layout: Layout, furnished: boolean, from: Frame): Frame {
  return {
    room: layout.room,
    pieces: layout.placements.map((placement, index) => {
      const previous = from.pieces[index] ?? { x: 0, y: 0, angle: 0, p: 0 };
      return placement ? { ...placement, p: furnished ? 1 : 0 } : { ...previous, p: 0 };
    }),
  };
}

const INITIAL_FRAME = targetFrame(INITIAL_LAYOUT, false, { room: INITIAL_ROOM, pieces: [] });

const ease = (t: number) => 1 - (1 - t) ** 3;
const progress = (elapsed: number, duration: number) =>
  duration <= 0 ? 1 : ease(Math.min(1, Math.max(0, elapsed / duration)));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
const lerpNotch = (a: Notch, b: Notch, t: number): Notch => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

function mix(from: Frame, to: Frame, elapsed: number, timing: Timing): Frame {
  const t = progress(elapsed, timing.room);
  const [a0, a1, a2, a3] = from.room.notches;
  const [b0, b1, b2, b3] = to.room.notches;
  return {
    room: {
      w: lerp(from.room.w, to.room.w, t),
      d: lerp(from.room.d, to.room.d, t),
      notches: [lerpNotch(a0, b0, t), lerpNotch(a1, b1, t), lerpNotch(a2, b2, t), lerpNotch(a3, b3, t)],
    },
    pieces: to.pieces.map((target, index) => {
      const k = progress(elapsed - index * timing.stagger, timing.piece);
      const source = from.pieces[index] ?? target;
      /* An absent piece appears in place instead of sliding in from wherever it used to be. */
      const start = source.p === 0 ? target : source;
      return {
        x: lerp(start.x, target.x, k),
        y: lerp(start.y, target.y, k),
        angle: start.angle + turn(start.angle, target.angle) * k,
        p: lerp(source.p, target.p, k),
      };
    }),
  };
}

const totalMs = (timing: Timing) => Math.max(timing.room, timing.stagger * (FURNITURE.length - 1) + timing.piece);

/** A part's footprint corners in world cm, clockwise, scaled about the piece centre. */
function corners(part: Part, frame: PieceFrame, scale = 1): ReadonlyArray<Point> {
  const rad = (frame.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const local: ReadonlyArray<Point> = [
    [part.x, part.y],
    [part.x + part.w, part.y],
    [part.x + part.w, part.y + part.d],
    [part.x, part.y + part.d],
  ];
  return local.map(
    ([px, py]) => [frame.x + (px * cos - py * sin) * scale, frame.y + (px * sin + py * cos) * scale] as const
  );
}

/* ───────────── Renderers ───────────── */

const STYLE: Record<Tone, { readonly fill: string; readonly stroke: string }> = {
  flat: { fill: "color-mix(in srgb, var(--primary) 10%, var(--paper))", stroke: "var(--primary)" },
  soft: { fill: "color-mix(in srgb, var(--primary) 25%, var(--paper))", stroke: "var(--primary)" },
  solid: { fill: "var(--primary)", stroke: "var(--primary)" },
};
const floorStyle = { fill: "color-mix(in srgb, var(--rule) 30%, var(--paper))" };
const opacity = (p: number) => Math.min(1, p * 2);

function Plan({ frame }: { readonly frame: Frame }) {
  const points = outline(frame.room);
  return (
    <svg className={s["figure"]} viewBox="-20 -20 600 460" aria-hidden="true">
      <polygon points={points.map(p => p.join(",")).join(" ")} style={floorStyle} />
      {walls(points).map(([a, b], index) => (
        <line
          key={index}
          x1={a[0]}
          y1={a[1]}
          x2={b[0]}
          y2={b[1]}
          style={{ stroke: "var(--ink)", strokeWidth: 6, strokeLinecap: "square" }}
        />
      ))}
      {FURNITURE.map((piece, index) => {
        const pf = frame.pieces[index];
        if (!pf || pf.p <= 0) {
          return null;
        }
        const scale = 1 + 0.3 * (1 - pf.p);
        return (
          <g key={piece.name} opacity={opacity(pf.p)}>
            {piece.parts.map((part, partIndex) => (
              <polygon
                key={partIndex}
                points={corners(part, pf, scale)
                  .map(p => p.join(","))
                  .join(" ")}
                style={{
                  ...STYLE[part.tone],
                  strokeWidth: 2,
                  strokeDasharray: part.tone === "flat" ? "6 4" : undefined,
                }}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

const K = 0.3;
const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const iso = (x: number, y: number, z: number) =>
  `${((x - y) * COS * K).toFixed(1)},${((x + y) * SIN * K - z * K).toFixed(1)}`;

/** Visible side faces (outward normal towards the viewer at +x +y) and the top of one part. */
function Solid({ part, frame }: { readonly part: Part; readonly frame: PieceFrame }) {
  const c = corners(part, frame);
  const lift = (1 - frame.p) * DROP;
  const z0 = part.z0 + lift;
  const z1 = part.z1 + lift;
  const faces: Array<string> = [];
  c.forEach((a, index) => {
    const b = c[(index + 1) % 4] ?? a;
    /* Outward normal of a clockwise edge a→b is (b.y − a.y, a.x − b.x). */
    if (b[1] - a[1] + (a[0] - b[0]) > 0.001) {
      faces.push([iso(a[0], a[1], z1), iso(b[0], b[1], z1), iso(b[0], b[1], z0), iso(a[0], a[1], z0)].join(" "));
    }
  });
  faces.push(c.map(([x, y]) => iso(x, y, z1)).join(" "));
  return (
    <g opacity={opacity(frame.p)}>
      {faces.map((face, index) => (
        <polygon key={index} points={face} style={{ ...STYLE[part.tone], strokeWidth: 0.75 }} />
      ))}
    </g>
  );
}

function Walkthrough({ frame }: { readonly frame: Frame }) {
  const points = outline(frame.room);
  /* Painter's order: floor pieces, then back to front by piece centre, then bottom to top within a piece. */
  const solids = FURNITURE.flatMap((piece, index) => {
    const pf = frame.pieces[index];
    if (!pf || pf.p <= 0) {
      return [];
    }
    return piece.parts.map((part, partIndex) => ({
      key: `${piece.name}-${String(partIndex)}`,
      part,
      pf,
      floor: piece.floor,
    }));
  }).sort(
    (a, b) => Number(!a.floor) - Number(!b.floor) || a.pf.x + a.pf.y - (b.pf.x + b.pf.y) || a.part.z0 - b.part.z0
  );
  return (
    <svg className={s["figure"]} viewBox="-114 -36 264 188" aria-hidden="true">
      <polygon points={points.map(([x, y]) => iso(x, y, 0)).join(" ")} style={floorStyle} />
      {walls(points).map(([a, b], index) => (
        <polygon
          key={index}
          points={[
            iso(a[0], a[1], 0),
            iso(b[0], b[1], 0),
            iso(b[0], b[1], WALL_HEIGHT),
            iso(a[0], a[1], WALL_HEIGHT),
          ].join(" ")}
          style={{ fill: "var(--rule)", fillOpacity: 0.3, stroke: "var(--ink)", strokeWidth: 0.75 }}
        />
      ))}
      {solids.map(({ key, part, pf }) => (
        <Solid key={key} part={part} frame={pf} />
      ))}
    </svg>
  );
}

const PIPS: Record<number, ReadonlyArray<Point>> = {
  1: [[8, 8]],
  2: [
    [4.5, 4.5],
    [11.5, 11.5],
  ],
  3: [
    [4.5, 4.5],
    [8, 8],
    [11.5, 11.5],
  ],
  4: [
    [4.5, 4.5],
    [11.5, 4.5],
    [4.5, 11.5],
    [11.5, 11.5],
  ],
  5: [
    [4.5, 4.5],
    [11.5, 4.5],
    [8, 8],
    [4.5, 11.5],
    [11.5, 11.5],
  ],
  6: [
    [4.5, 4.5],
    [11.5, 4.5],
    [4.5, 8],
    [11.5, 8],
    [4.5, 11.5],
    [11.5, 11.5],
  ],
};

function Dice({ face, rolled }: { readonly face: number; readonly rolled: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={[s["dice"], rolled ? s["rolled"] : undefined].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <rect x="1" y="1" width="14" height="14" rx="3" />
      {(PIPS[face] ?? []).map(([cx, cy]) => (
        <circle key={`${String(cx)}-${String(cy)}`} cx={cx} cy={cy} r="1.35" />
      ))}
    </svg>
  );
}

const placedCount = (layout: Layout) => layout.placements.filter(Boolean).length;

export function OneScene() {
  const [frame, setFrame] = useState(INITIAL_FRAME);
  const [face, setFace] = useState(5);
  const [rolls, setRolls] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const current = useRef(INITIAL_FRAME);
  const layout = useRef<Layout>(INITIAL_LAYOUT);
  const furnished = useRef(false);
  const raf = useRef(0);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(raf.current);
    };
  }, []);

  /* Both views render the same tweened frame, so they can't drift apart mid-animation. */
  const animate = (to: Frame, timing: Timing) => {
    cancelAnimationFrame(raf.current);
    const from = current.current;
    const show = (next: Frame) => {
      current.current = next;
      setFrame(next);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(to);
      return;
    }
    const total = totalMs(timing);
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      show(elapsed >= total ? to : mix(from, to, elapsed, timing));
      if (elapsed < total) {
        raf.current = requestAnimationFrame(tick);
      }
    };
    raf.current = requestAnimationFrame(tick);
  };

  const furnish = async (run: Run) => {
    furnished.current = true;
    animate(targetFrame(layout.current, true, current.current), FURNISH);
    setAnnouncement(`Furnished: ${String(placedCount(layout.current))} pieces placed in the plan and the walkthrough.`);
    await run.wait(run.reduce ? 0 : totalMs(FURNISH) + FURNISH_HOLD_MS);
  };

  const shuffle = async (run: Run) => {
    const rand = mulberry32(Math.floor(Math.random() * 2 ** 32));
    const room = randomRoom(rand);
    const next: Layout = { room, placements: place(rand, room) };
    layout.current = next;
    animate(targetFrame(next, true, current.current), SHUFFLE);
    setFace(previous => ((previous + Math.floor(Math.random() * 5)) % 6) + 1);
    setRolls(count => count + 1);
    setAnnouncement(`New ${shapeName(room)} room, ${String(placedCount(next))} pieces rearranged. Both views updated.`);
    await run.wait(run.reduce ? 0 : totalMs(SHUFFLE) + SHUFFLE_HOLD_MS);
  };

  /** Furnish an empty room once; every later run (the CTA, the loop) shuffles the furnished room twice. */
  const flow: Flow = async run => {
    if (!furnished.current) {
      await furnish(run);
    }
    await shuffle(run);
    await shuffle(run);
  };
  const { ref, ready, replay } = useAutoplay<HTMLDivElement>(flow);

  const stageContent = (
    <>
      <div className={s["views"]} ref={ref}>
        <div className={`${stage["card"] ?? ""} ${s["card"] ?? ""}`}>
          <h4>Plan · 2D</h4>
          <Plan frame={frame} />
        </div>
        <div className={`${stage["card"] ?? ""} ${s["card"] ?? ""}`}>
          <h4>Walkthrough · 3D</h4>
          <Walkthrough frame={frame} />
        </div>
      </div>
      <p className={s["sr"]} aria-live="polite">
        {announcement}
      </p>
    </>
  );

  const controls = (
    <Cta ready={ready} onClick={replay} icon={<Dice key={rolls} face={face} rolled={rolls > 0} />}>
      Shuffle room
    </Cta>
  );

  return <Demo stage={stageContent} controls={controls} />;
}
