/**
 * One night's sync, seeded: the same sixty patients every time the console opens.
 * Lane totals and reasons are fixed per patient, so the server and the client agree.
 */

export type LaneId = "call" | "assess" | "device" | "risk" | "none";

export interface Lane {
  readonly id: Exclude<LaneId, "none">;
  readonly label: string;
  readonly brand: string;
}

export const LANES: ReadonlyArray<Lane> = [
  { id: "call", label: "Call for appointment", brand: "#2f6fdf" },
  { id: "assess", label: "New assessment needed", brand: "#d99a00" },
  { id: "device", label: "Device upgrade due", brand: "#7a4fd6" },
  { id: "risk", label: "Return risk", brand: "#d6453d" },
];

export const LANE_IDS: ReadonlyArray<LaneId> = ["call", "assess", "device", "risk", "none"];

export const LANE_BY_ID: Readonly<Record<string, Lane>> = Object.fromEntries(LANES.map(lane => [lane.id, lane]));

/** Every patient ends up somewhere; no action holds the two thirds the console left alone. */
export const COUNTS: Readonly<Record<LaneId, number>> = {
  call: 7,
  assess: 5,
  device: 4,
  risk: 4,
  none: 40,
};

export interface Patient {
  readonly id: string;
  readonly name: string;
  readonly lane: LaneId;
  /** Shown in the tooltip: why this patient is in this list. */
  readonly reason: string;
}

export interface Point {
  /** Percent of the stage on each axis. */
  readonly x: number;
  readonly y: number;
}

export interface Crowd {
  readonly wide: ReadonlyMap<string, Point>;
  readonly narrow: ReadonlyMap<string, Point>;
}

const NAMES: ReadonlyArray<string> = [
  "Ada Y.",
  "Baran K.",
  "Ceren A.",
  "Deniz S.",
  "Efe T.",
  "Elif M.",
  "Emre B.",
  "Gizem D.",
  "Hakan U.",
  "Ipek R.",
  "Kaan Ö.",
  "Lara Ç.",
  "Leo P.",
  "Lena F.",
  "Mia S.",
  "Murat A.",
  "Nazlı E.",
  "Noah W.",
  "Omar H.",
  "Özge K.",
  "Priya N.",
  "Rana T.",
  "Selin K.",
  "Sina Y.",
  "Sofia L.",
  "Tarık B.",
  "Ulaş D.",
  "Vera M.",
  "Yaren Ç.",
  "Yusuf G.",
  "Zeynep A.",
  "Ayla D.",
  "Can Ö.",
  "Defne S.",
  "Doruk E.",
  "Ece Y.",
  "Emir K.",
  "Esra B.",
  "Fırat T.",
  "Hale D.",
  "Ilgaz M.",
  "Ines C.",
  "Kenji T.",
  "Kerem A.",
  "Lale S.",
  "Mateo R.",
  "Melis K.",
  "Naz A.",
  "Nehir S.",
  "Nisa Y.",
  "Oğuz D.",
  "Orhan T.",
  "Pelin A.",
  "Rüzgar K.",
  "Sanem E.",
  "Sina B.",
  "Tolga M.",
  "Ufuk S.",
  "Yuki N.",
  "Zara H.",
];

/** Seeded PRNG: positions and reasons are generated once, identically on both sides. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Grid {
  readonly cols: number;
  readonly rows: number;
}

/** A full stage of patients: a jittered grid, so nobody overlaps but nothing lines up. */
const GRIDS: Readonly<Record<"wide" | "narrow", Grid>> = {
  wide: { cols: 11, rows: 6 },
  narrow: { cols: 6, rows: 11 },
};

/** The Sync button owns the top-left corner; keep the crowd out from under it (percent). */
const BUTTON_CORNER: Readonly<Record<"wide" | "narrow", Point>> = {
  wide: { x: 17, y: 16 },
  narrow: { x: 32, y: 13 },
};

/**
 * Percent positions keyed by patient id. Cells are shuffled before patients take them,
 * so the lanes are mixed through the crowd and Sync is what reveals them.
 */
function crowd(seed: number, layout: "wide" | "narrow", count: number): ReadonlyMap<string, Point> {
  const rand = mulberry32(seed);
  const { cols, rows } = GRIDS[layout];
  const margin = 5;
  const cellW = (100 - margin * 2) / cols;
  const cellH = (100 - margin * 2) / rows;
  const cells: Array<Point> = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = margin + cellW * (col + 0.5 + (rand() - 0.5) * 0.7);
      const y = margin + cellH * (row + 0.5 + (rand() - 0.5) * 0.7);
      if (x < BUTTON_CORNER[layout].x && y < BUTTON_CORNER[layout].y) {
        continue;
      }
      cells.push({ x, y });
    }
  }
  for (let index = cells.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rand() * (index + 1));
    const held = cells[index];
    const other = cells[swap];
    if (held === undefined || other === undefined) {
      continue;
    }
    cells[index] = other;
    cells[swap] = held;
  }
  const points = new Map<string, Point>();
  for (let index = 0; index < count; index += 1) {
    points.set(`p${String(index)}`, cells[index] ?? { x: 50, y: 50 });
  }
  return points;
}

/** Reasons vary by position in the lane, so numbers differ without any randomness at render. */
function reasonFor(lane: LaneId, n: number): string {
  switch (lane) {
    case "call": {
      const options = [
        `No visit since fitting · ${String(8 + ((n * 5) % 11))} mo`,
        `Follow-up overdue · ${String(2 + ((n * 3) % 4))} wk`,
        "Missed last appointment",
      ];
      return options[n % options.length] ?? "Missed last appointment";
    }
    case "assess": {
      const options = [
        `Last hearing test · ${String(1 + (n % 3))} yr ago`,
        "Reported worse hearing",
        "No test since new device",
      ];
      return options[n % options.length] ?? "Reported worse hearing";
    }
    case "device": {
      const options = [
        `Device age · ${String(4 + (n % 4))} yr`,
        `Warranty ends in ${String(4 + ((n * 7) % 18))} days`,
        `Repairs this year · ${String(1 + (n % 3))}`,
      ];
      return options[n % options.length] ?? "Warranty ends soon";
    }
    case "risk": {
      const options = [
        `Trial ends in ${String(3 + ((n * 2) % 6))} days · low use`,
        "Two complaints this month",
        "Asked about a refund",
      ];
      return options[n % options.length] ?? "Asked about a refund";
    }
    case "none":
      return "All checks clear";
  }
}

function build(): ReadonlyArray<Patient> {
  const patients: Array<Patient> = [];
  let index = 0;
  for (const lane of LANE_IDS) {
    for (let n = 0; n < COUNTS[lane]; n += 1) {
      patients.push({
        id: `p${String(index)}`,
        name: NAMES[index] ?? "Ada Y.",
        lane,
        reason: reasonFor(lane, n),
      });
      index += 1;
    }
  }
  return patients;
}

export const PATIENTS: ReadonlyArray<Patient> = build();

/** The crowd for the wide demo column and for the narrow, stacked one. */
export const CROWD: Crowd = {
  wide: crowd(0x5_1c_7a_11, "wide", PATIENTS.length),
  narrow: crowd(0x2b_9e_57, "narrow", PATIENTS.length),
};

export const NEEDS_ACTION = PATIENTS.length - COUNTS.none;
