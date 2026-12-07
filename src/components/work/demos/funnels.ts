/**
 * User funnels: the customer shapes the funnel (which steps count), the "server" tallies raw users and
 * answers with counts and conversions, and the browser only draws what comes back. Synthetic, deterministic.
 */
export const STEPS = ["Signed up", "Verified email", "First event", "Invited a teammate"] as const;

export const LATENCY_MS = 450;
export const SIMULATED_USERS = 300;
/** "Signed up" plus at least one more step. */
export const MIN_STEPS = 2;

/**
 * Users the server has stored, tallied by which optional steps they did: index m has bit (i - 1) set
 * when the user did step i. Everyone in the tally signed up (step 0).
 */
export type Tally = ReadonlyArray<number>;

const COMBOS = 2 ** (STEPS.length - 1);
const BASE_USERS = 1240;
/** Chance a user does each optional step, independently of the others. */
const BASE_RATES = [0.68, 0.52, 0.21] as const;
/** Each simulated cohort draws its own step rates from this range, so batches swing the funnel visibly. */
const COHORT_RATE = { min: 0.15, max: 0.95 } as const;

/** Small seeded PRNG so the default funnel is the same on the server render and in the browser. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function cohort(size: number, rates: ReadonlyArray<number>, random: () => number): Tally {
  const tally = new Array<number>(COMBOS).fill(0);
  for (let u = 0; u < size; u += 1) {
    let mask = 0;
    rates.forEach((rate, i) => {
      if (random() < rate) {
        mask |= 1 << i;
      }
    });
    tally[mask] = (tally[mask] ?? 0) + 1;
  }
  return tally;
}

/** A cohort of new users with fresh step rates: the raw events the SDK would send. No counting here. */
export function simulateUsers(random: () => number = Math.random): Tally {
  const rates = BASE_RATES.map(() => COHORT_RATE.min + random() * (COHORT_RATE.max - COHORT_RATE.min));
  return cohort(SIMULATED_USERS, rates, random);
}

export interface FunnelResult {
  /** Users who did every included step up to this one; null for a skipped step. */
  readonly counts: ReadonlyArray<number | null>;
  /** Share of the previous included step, in whole percent; null for the entry step and skipped steps. */
  readonly conversions: ReadonlyArray<number | null>;
  /** Share of the entry step, in whole percent; a skipped step carries the previous included share. */
  readonly shares: ReadonlyArray<number>;
}

/** Stands in for the backend: every count and conversion is decided here, never in the component. */
export function serverCompute(active: ReadonlyArray<boolean>, tally: Tally): FunnelResult {
  const counts: Array<number | null> = [];
  const conversions: Array<number | null> = [];
  const shares: Array<number> = [];
  const entry = tally.reduce((sum, n) => sum + n, 0);
  let required = 0;
  let previous: number | null = null;
  STEPS.forEach((_, i) => {
    if (i > 0 && active[i] !== true) {
      counts.push(null);
      conversions.push(null);
      shares.push(shares[i - 1] ?? 0);
      return;
    }
    if (i > 0) {
      required |= 1 << (i - 1);
    }
    const count = tally.reduce((sum, n, mask) => ((mask & required) === required ? sum + n : sum), 0);
    counts.push(count);
    conversions.push(previous === null ? null : previous === 0 ? 0 : Math.round((count / previous) * 100));
    shares.push(entry === 0 ? 0 : Math.round((count / entry) * 100));
    previous = count;
  });
  return { counts, conversions, shares };
}

export interface State {
  /** Which steps the customer included; the entry step is always on. */
  readonly active: ReadonlyArray<boolean>;
  /** What the stand-in server has stored. */
  readonly tally: Tally;
  readonly result: FunnelResult;
  readonly request: { readonly id: number; readonly pending: boolean };
  /** What the visitor last did, for the live region. */
  readonly note: string;
}

export type Action =
  | { readonly type: "toggle"; readonly step: number }
  | { readonly type: "simulate"; readonly users: Tally }
  | { readonly type: "answer"; readonly id: number; readonly result: FunnelResult };

const INITIAL_ACTIVE = STEPS.map(() => true);
const INITIAL_TALLY = cohort(BASE_USERS, BASE_RATES, mulberry32(7));

export const initialState: State = {
  active: INITIAL_ACTIVE,
  tally: INITIAL_TALLY,
  result: serverCompute(INITIAL_ACTIVE, INITIAL_TALLY),
  request: { id: 0, pending: false },
  note: "",
};

export const includedCount = (active: ReadonlyArray<boolean>) => active.filter(Boolean).length;

/** The entry step is fixed, and an included step can't be skipped when that would leave fewer than two. */
export const canToggle = (active: ReadonlyArray<boolean>, step: number) =>
  step > 0 && (active[step] !== true || includedCount(active) > MIN_STEPS);

export function reducer(state: State, action: Action): State {
  const request = { id: state.request.id + 1, pending: true };
  switch (action.type) {
    case "toggle": {
      const { step } = action;
      if (!canToggle(state.active, step)) {
        return state;
      }
      const on = state.active[step] === true;
      const active = state.active.map((value, i) => (i === step ? !on : value));
      return { ...state, active, request, note: `${STEPS[step] ?? ""} ${on ? "skipped" : "included"}.` };
    }
    case "simulate":
      return {
        ...state,
        tally: state.tally.map((n, i) => n + (action.users[i] ?? 0)),
        request,
        note: `${String(SIMULATED_USERS)} users sent.`,
      };
    case "answer":
      /** An answer overtaken by a newer request is never drawn. */
      if (action.id !== state.request.id) {
        return state;
      }
      return { ...state, result: action.result, request: { ...state.request, pending: false } };
  }
}
