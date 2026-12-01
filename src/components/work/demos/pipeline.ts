/**
 * Data for the workbench miniature: an invented land-use survey, run through a fixed pipeline.
 * Everything is deterministic (seeded), so server and browser render the same rows.
 */

export const DISTRICTS = ["Harbour", "Old Town", "Riverside", "North", "East Gate"] as const;
export const LAND_USE = ["Residential", "Green space", "Commercial", "Transport", "Industrial"] as const;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"] as const;
export const SENTINEL = -9999;

export interface Row {
  readonly parcel: string;
  readonly district: number;
  readonly use: number;
  readonly month: number;
  /** Hectares, or SENTINEL when the survey has no reading. */
  readonly ha: number;
}

/** Plausible parcel sizes in hectares per land use, in LAND_USE order. */
const HA_RANGE: ReadonlyArray<readonly [number, number]> = [
  [4, 18],
  [3, 26],
  [2, 9],
  [2, 7],
  [5, 22],
];
const USE_WEIGHT = [38, 22, 14, 12, 14] as const;
const BASE_ROWS = 42;

/** mulberry32: a tiny seeded PRNG. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pickWeighted(r: number, weights: ReadonlyArray<number>): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let at = r * total;
  for (let i = 0; i < weights.length; i += 1) {
    at -= weights[i] ?? 0;
    if (at < 0) {
      return i;
    }
  }
  return weights.length - 1;
}

function buildRaw(): Array<Row> {
  const rand = seeded(2026);
  const base: Array<Row> = Array.from({ length: BASE_ROWS }, (_, i) => {
    const use = pickWeighted(rand(), USE_WEIGHT);
    const [lo, hi] = HA_RANGE[use] ?? [2, 10];
    return {
      parcel: `P-${String(101 + i)}`,
      district: i % DISTRICTS.length,
      use,
      month: Math.floor(i / (BASE_ROWS / MONTHS.length)),
      ha: Math.round(lo + rand() * (hi - lo)),
    };
  });
  const rows = [...base];
  /* Four parcels exported twice, four readings missing: what a real survey export looks like. */
  for (const [at, from] of [
    [9, 7],
    [20, 18],
    [31, 30],
    [44, 40],
  ] as const) {
    const copy = base[from];
    if (copy) {
      rows.splice(at, 0, copy);
    }
  }
  for (const [at, district, month] of [
    [5, 1, 0],
    [17, 3, 2],
    [28, 0, 3],
    [39, 4, 5],
  ] as const) {
    rows.splice(at, 0, { parcel: `P-${String(900 + at)}`, district, use: 0, month, ha: SENTINEL });
  }
  return rows;
}

export const RAW: ReadonlyArray<Row> = buildRaw();
export const CLEAN: ReadonlyArray<Row> = RAW.filter(row => row.ha !== SENTINEL);
export const UNIQUE: ReadonlyArray<Row> = CLEAN.filter(
  (row, i) => CLEAN.findIndex(other => other.parcel === row.parcel) === i
);

const sumBy = (rows: ReadonlyArray<Row>, key: "district" | "use" | "month", size: number) => {
  const out = Array.from({ length: size }, () => 0);
  for (const row of rows) {
    out[row[key]] = (out[row[key]] ?? 0) + row.ha;
  }
  return out;
};

export interface DistrictRow {
  readonly name: string;
  readonly ha: number;
  readonly topUse: string;
}

/** Grouped output: one row per district, largest first. */
export const BY_DISTRICT: ReadonlyArray<DistrictRow> = DISTRICTS.map((name, d) => {
  const rows = UNIQUE.filter(row => row.district === d);
  const uses = sumBy(rows, "use", LAND_USE.length);
  const top = uses.indexOf(Math.max(...uses));
  return { name, ha: rows.reduce((a, row) => a + row.ha, 0), topUse: LAND_USE[top] ?? "" };
}).sort((a, b) => b.ha - a.ha);

export const BY_USE: ReadonlyArray<number> = sumBy(UNIQUE, "use", LAND_USE.length);
export const BY_MONTH: ReadonlyArray<number> = sumBy(UNIQUE, "month", MONTHS.length);
export const TOTAL_HA = BY_USE.reduce((a, b) => a + b, 0);

/** Integer percentages that add up to exactly 100 (largest remainder). */
export function percentages(parts: ReadonlyArray<number>): Array<number> {
  const total = parts.reduce((a, b) => a + b, 0);
  const exact = parts.map(p => (p / total) * 100);
  const out = exact.map(Math.floor);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest);
  for (let k = 0; k < missing; k += 1) {
    const at = order[k % order.length]?.i ?? 0;
    out[at] = (out[at] ?? 0) + 1;
  }
  return out;
}

export interface Step {
  readonly label: string;
  /** For narrow containers, where five full labels don't fit side by side. */
  readonly short: string;
  readonly kind: "data" | "op";
  readonly count: number;
}

/** The fixed pipeline, left to right, with the row count that leaves each node. */
export const STEPS: ReadonlyArray<Step> = [
  { label: "Raw", short: "Raw", kind: "data", count: RAW.length },
  { label: "Drop −9999", short: "−9999", kind: "op", count: CLEAN.length },
  { label: "Dedupe", short: "Dedupe", kind: "op", count: UNIQUE.length },
  { label: "Group by", short: "Group", kind: "op", count: BY_DISTRICT.length },
  { label: "Processed", short: "Result", kind: "data", count: BY_DISTRICT.length },
];
