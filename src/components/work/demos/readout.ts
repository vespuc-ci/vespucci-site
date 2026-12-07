/**
 * Live readout for the product-analytics miniature: Web and iOS together.
 * Pure state machine: the loader, the clock and the randomness are injected,
 * so the timing rules (2 s cadence, stale responses, events streamed between
 * refreshes) are testable without a browser.
 */

export type Platform = "web" | "ios";
export const PLATFORMS: ReadonlyArray<Platform> = ["web", "ios"];
export const PLATFORM_LABEL: Readonly<Record<Platform, string>> = { web: "Web", ios: "iOS" };

export const REFRESH_MS = 2000;
export const HISTORY_LENGTH = 12;
/** Fixed y-scale so the history doesn't rescale between readings. */
export const HISTORY_MAX = 3000;
/** Synthetic round trip range. */
const LATENCY_MS: readonly [number, number] = [300, 900];
/** Some answers come back much slower, like a real network. */
const SPIKE_CHANCE = 0.15;
/** How long a pin stays on the map; its fade is timed to match. */
export const PIN_LIFE_MS = 4400;
/** Round trip of the deliberately slow reply the demo sends. */
export const SLOW_REPLY_MS = 2600;

/** City map in its own units. */
export const MAP_W = 240;
export const MAP_H = 72;
interface District {
  readonly name: string;
  readonly x: number;
  readonly y: number;
}
const DISTRICTS: ReadonlyArray<District> = [
  { name: "Old Town", x: 50, y: 19 },
  { name: "Uptown", x: 115, y: 15 },
  { name: "Hillside", x: 180, y: 24 },
  { name: "Riverside", x: 72, y: 50 },
  { name: "Market", x: 142, y: 46 },
  { name: "Docks", x: 204, y: 57 },
  { name: "Southgate", x: 34, y: 63 },
];

export const MIX_KEYS = [
  "login",
  "register",
  "add to cart",
  "remove from cart",
  "proceed checkout",
  "checkout complete",
  "app crash",
] as const;
export type MixKey = (typeof MIX_KEYS)[number];

export interface MixSlice {
  readonly key: MixKey;
  /** Whole percent; slices sum to 100. */
  readonly share: number;
}

export interface Reading {
  readonly tick: number;
  readonly sessions: number;
  readonly eventsPerSession: number;
  readonly history: ReadonlyArray<number>;
  readonly mix: ReadonlyArray<MixSlice>;
}

/** One synthetic user event: a pin on the map. */
export interface Pin {
  readonly id: number;
  readonly platform: Platform;
  readonly event: MixKey;
  readonly district: string;
  readonly x: number;
  readonly y: number;
}

interface Profile {
  readonly base: number;
  readonly swing: number;
  readonly period: number;
  readonly jitter: number;
  readonly eps: number;
  readonly seed: number;
  readonly mix: Readonly<Record<MixKey, number>>;
}

const PROFILES: Readonly<Record<Platform, Profile>> = {
  web: {
    base: 1760,
    swing: 220,
    period: 10,
    jitter: 80,
    eps: 4.2,
    seed: 11,
    mix: {
      login: 22,
      register: 9,
      "add to cart": 27,
      "remove from cart": 10,
      "proceed checkout": 16,
      "checkout complete": 12,
      "app crash": 4,
    },
  },
  ios: {
    base: 560,
    swing: 160,
    period: 4,
    jitter: 70,
    eps: 11.6,
    seed: 29,
    mix: {
      login: 27,
      register: 6,
      "add to cart": 23,
      "remove from cart": 8,
      "proceed checkout": 13,
      "checkout complete": 11,
      "app crash": 12,
    },
  },
};

function noise(n: number): number {
  const x = Math.sin(n * 12.9898) * 43_758.5453;
  return x - Math.floor(x);
}

function sessionsOn(platform: Platform, tick: number): number {
  const p = PROFILES[platform];
  const wave = p.swing * Math.sin((tick * 2 * Math.PI) / p.period);
  return Math.round(p.base + wave + (noise(tick + p.seed * 1000) - 0.5) * 2 * p.jitter);
}

const sessionsAt = (tick: number) => PLATFORMS.reduce((sum, platform) => sum + sessionsOn(platform, tick), 0);

function rawMix(platform: Platform, tick: number): ReadonlyArray<number> {
  const p = PROFILES[platform];
  return MIX_KEYS.map((key, i) => Math.max(1, p.mix[key] + (noise(tick * 7 + i + p.seed) - 0.5) * 4));
}

function mixAt(tick: number): ReadonlyArray<MixSlice> {
  const raw = MIX_KEYS.map((_, i) =>
    PLATFORMS.reduce((sum, platform) => sum + (rawMix(platform, tick)[i] ?? 0) * sessionsOn(platform, tick), 0)
  );
  const total = raw.reduce((sum, value) => sum + value, 0);
  const shares = raw.map(value => Math.round((value / total) * 100));
  const head = shares.slice(0, -1).reduce((sum, value) => sum + value, 0);
  return MIX_KEYS.map((key, i) => ({ key, share: i === MIX_KEYS.length - 1 ? 100 - head : (shares[i] ?? 0) }));
}

function epsAt(tick: number): number {
  const weighted = PLATFORMS.reduce((sum, platform) => {
    const p = PROFILES[platform];
    return sum + (p.eps + (noise(tick * 3 + p.seed) - 0.5) * 0.6) * sessionsOn(platform, tick);
  }, 0);
  return weighted / sessionsAt(tick);
}

/** Deterministic synthetic reading: same tick, same numbers. */
export function synthesize(tick: number): Reading {
  const history = Array.from({ length: HISTORY_LENGTH }, (_, i) => sessionsAt(tick - HISTORY_LENGTH + 1 + i));
  const sessions = history[HISTORY_LENGTH - 1] ?? 0;
  return { tick, sessions, eventsPerSession: Math.round(epsAt(tick) * 10) / 10, history, mix: mixAt(tick) };
}

export interface Dropped {
  readonly id: number;
  readonly tick: number;
}

export interface ReadoutState {
  readonly reading: Reading;
  readonly hidden: boolean;
  /** Events on the map right now, oldest first. */
  readonly pins: ReadonlyArray<Pin>;
  /** The slow reply that arrived after a newer reading and was ignored. */
  readonly dropped: Dropped | null;
}

export interface Clock {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export type Loader = (tick: number, ms: number) => Promise<Reading>;

/** Function-typed members, so they can be passed around unbound (e.g. to useSyncExternalStore). */
export interface ReadoutStore {
  readonly getState: () => ReadoutState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly start: () => void;
  readonly stop: () => void;
  readonly setHidden: (hidden: boolean) => void;
  /** Asks for the current tick with a long round trip; resolves once the stale answer has been dropped. */
  readonly probeSlow: (ms?: number) => Promise<void>;
  /** Forgets the dropped reply and abandons any probe still in flight. */
  readonly clearDropped: () => void;
}

export function createReadout(options: { load: Loader; clock: Clock; random?: () => number }): ReadoutStore {
  const { load, clock } = options;
  const random = options.random ?? Math.random;
  let tick = 0;
  let state: ReadoutState = { reading: synthesize(tick), hidden: false, pins: [], dropped: null };
  let seq = 0;
  let pinSeq = 0;
  let latest = 0;
  let probe = 0;
  let timer: unknown = null;
  let started = false;
  const pinTimers = new Set<unknown>();
  const listeners = new Set<() => void>();

  const set = (patch: Partial<ReadoutState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) {
      listener();
    }
  };

  const latency = () => {
    const [low, high] = LATENCY_MS;
    const ms = low + random() * (high - low);
    return Math.round(random() < SPIKE_CHANCE ? ms * (2 + random()) : ms);
  };

  const later = (fn: () => void, ms: number) => {
    const handle = clock.setTimeout(() => {
      pinTimers.delete(handle);
      fn();
    }, ms);
    pinTimers.add(handle);
  };

  const clearPins = () => {
    for (const handle of pinTimers) {
      clock.clearTimeout(handle);
    }
    pinTimers.clear();
  };

  /** Pick an event in proportion to the reading's own mix, so the map and the donut agree. */
  const pickEvent = (platform: Platform, at: number): MixKey => {
    const weights = rawMix(platform, at);
    let roll = random() * weights.reduce((sum, value) => sum + value, 0);
    for (const [i, key] of MIX_KEYS.entries()) {
      roll -= weights[i] ?? 0;
      if (roll <= 0) {
        return key;
      }
    }
    return MIX_KEYS[0];
  };

  const makePin = (platform: Platform, at: number): Pin => {
    const district = DISTRICTS[Math.floor(random() * DISTRICTS.length)] ?? DISTRICTS[0];
    return {
      id: ++pinSeq,
      platform,
      event: pickEvent(platform, at),
      district: district?.name ?? "",
      x: Math.round(Math.min(MAP_W - 6, Math.max(6, (district?.x ?? 0) + (random() - 0.5) * 40))),
      y: Math.round(Math.min(MAP_H - 4, Math.max(12, (district?.y ?? 0) + (random() - 0.5) * 16))),
    };
  };

  /**
   * A handful of events per reading, roughly in proportion to each platform's traffic,
   * streamed in until the next refresh. Each pops onto the map.
   */
  const stream = (reading: Reading) => {
    const events = PLATFORMS.flatMap(platform => {
      const count = Math.max(1, Math.round(sessionsOn(platform, reading.tick) / 450 + (random() - 0.5) * 2));
      return Array.from({ length: count }, () => makePin(platform, reading.tick));
    });
    for (const [i, pin] of events.entries()) {
      later(
        () => {
          set({ pins: [...state.pins, pin] });
          later(() => {
            set({ pins: state.pins.filter(other => other.id !== pin.id) });
          }, PIN_LIFE_MS);
        },
        i === 0 ? 0 : random() * (REFRESH_MS - 200)
      );
    }
  };

  const clear = () => {
    if (timer !== null) {
      clock.clearTimeout(timer);
    }
    timer = null;
  };

  const schedule = () => {
    clear();
    if (!started || state.hidden) {
      return;
    }
    timer = clock.setTimeout(() => {
      timer = null;
      request();
    }, REFRESH_MS);
  };

  function request() {
    clear();
    const id = ++seq;
    latest = id;
    tick++;
    load(tick, latency()).then(
      reading => {
        // A superseded answer (tab hidden meanwhile, or stopped) is discarded.
        if (id !== latest) {
          return;
        }
        set({ reading });
        stream(reading);
        schedule();
      },
      () => {
        // A failed refresh keeps the numbers in place.
        if (id === latest) {
          schedule();
        }
      }
    );
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (started) {
        return;
      }
      started = true;
      stream(state.reading);
      schedule();
    },
    stop() {
      started = false;
      clear();
      clearPins();
      latest++;
      probe++;
    },
    setHidden(hidden) {
      if (hidden === state.hidden) {
        return;
      }
      set({ hidden });
      if (hidden) {
        clear();
        latest++;
        probe++;
      } else if (started) {
        request();
      }
    },
    probeSlow(ms = SLOW_REPLY_MS) {
      const id = ++seq;
      const mine = ++probe;
      const at = tick;
      set({ dropped: null });
      return load(at, ms).then(
        () => {
          // Only the newest probe may report, and a reply that is not the latest request is stale by definition.
          if (mine === probe && id !== latest) {
            set({ dropped: { id, tick: at } });
          }
        },
        () => undefined
      );
    },
    clearDropped() {
      probe++;
      if (state.dropped !== null) {
        set({ dropped: null });
      }
    },
  };
}
