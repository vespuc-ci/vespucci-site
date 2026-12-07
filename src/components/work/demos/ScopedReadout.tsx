import { useEffect, useSyncExternalStore, useState } from "react";
import type { CSSProperties } from "react";
import { Cta } from "./kit/Cta";
import { Demo } from "./kit/Demo";
import { useAutoplay } from "./kit/autoplay";
import type { Flow } from "./kit/autoplay";
import {
  HISTORY_LENGTH,
  HISTORY_MAX,
  MAP_H,
  MAP_W,
  MIX_KEYS,
  PIN_LIFE_MS,
  REFRESH_MS,
  SLOW_REPLY_MS,
  createReadout,
  synthesize,
} from "./readout";
import type { Clock, Dropped, Loader, Pin, Reading } from "./readout";
import s from "./ScopedReadout.module.css";

const browserClock: Clock = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: handle => {
    window.clearTimeout(handle as number);
  },
};

/** Simulated round trip; the store decides the latency. */
const syntheticLoader: Loader = (tick, ms) =>
  new Promise(resolve => {
    window.setTimeout(() => {
      resolve(synthesize(tick));
    }, ms);
  });

/** Server render has no timers: only the initial snapshot. */
const serverClock: Clock = { setTimeout: () => null, clearTimeout: () => undefined };

const numbers = new Intl.NumberFormat("en-US");
const decimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const BAR_W = 14;
const GAP = 6;
const CHART_H = 56;
const CHART_W = HISTORY_LENGTH * BAR_W + (HISTORY_LENGTH - 1) * GAP;
/** How long the "ignored" stamp stays up. */
const STAMP_MS = 1600;
/** r such that the circumference is 100, so dash lengths read as percent. */
const R = 100 / (2 * Math.PI);
const SHADE = ["o1", "o2", "o3", "o4", "o5", "o6", "o7"] as const;

function statusText(hidden: boolean, ready: boolean): string {
  if (!ready) {
    return "Snapshot";
  }
  return hidden ? "Paused · tab hidden" : `Live · updates every ${String(REFRESH_MS / 1000)} s`;
}

function Sessions({ reading, dropped }: { readonly reading: Reading; readonly dropped: Dropped | null }) {
  const { history } = reading;
  const first = reading.tick - HISTORY_LENGTH + 1;
  return (
    <div className={s["widget"]}>
      <div className={s["wh"]}>
        <h4 className={s["caps"]}>Active sessions</h4>
      </div>
      <span className={s["late"]} data-shown={dropped === null ? undefined : ""} aria-hidden="true">
        Late reply · ignored
      </span>
      <div className={`${s["data"] ?? ""} ${s["sessions"] ?? ""}`}>
        <p className={s["big"]}>{numbers.format(reading.sessions)}</p>
        <figure className={s["hist"]}>
          <svg
            viewBox={`0 0 ${String(CHART_W)} ${String(CHART_H + 1)}`}
            role="img"
            aria-label={`Active sessions, last ${String(HISTORY_LENGTH)} readings: ${numbers.format(Math.min(...history))} to ${numbers.format(Math.max(...history))}.`}
          >
            {history.map((value, i) => {
              const h = Math.max(1, (value / HISTORY_MAX) * CHART_H);
              const age = (HISTORY_LENGTH - 1 - i) * (REFRESH_MS / 1000);
              return (
                <rect
                  key={first + i}
                  y={CHART_H - h}
                  width={BAR_W}
                  height={h}
                  rx={1.5}
                  style={{ transform: `translateX(${String(i * (BAR_W + GAP))}px)` }}
                  className={`${s["bar"] ?? ""} ${i === HISTORY_LENGTH - 1 ? (s["now"] ?? "") : ""}`}
                >
                  <title>{`${age === 0 ? "Latest" : `${String(age)} s earlier`}: ${numbers.format(value)} sessions`}</title>
                </rect>
              );
            })}
            <line x1={0} x2={CHART_W} y1={CHART_H + 0.5} y2={CHART_H + 0.5} className={s["base"]} />
          </svg>
        </figure>
      </div>
    </div>
  );
}

function EventMix({ reading }: { readonly reading: Reading }) {
  const { mix } = reading;
  const starts = mix.map((_, i) => mix.slice(0, i).reduce((sum, slice) => sum + slice.share, 0));
  const share = (key: string) => mix.find(slice => slice.key === key)?.share;
  return (
    <div className={s["widget"]}>
      <div className={s["wh"]}>
        <h4 className={s["caps"]}>Event mix</h4>
      </div>
      <div className={`${s["data"] ?? ""} ${s["mix"] ?? ""}`}>
        <figure className={s["donut"]}>
          <svg
            viewBox="0 0 42 42"
            role="img"
            aria-label={`Event mix: ${mix.map(slice => `${slice.key} ${String(slice.share)}%`).join(", ")}. ${decimals.format(reading.eventsPerSession)} events per session.`}
          >
            <circle cx={21} cy={21} r={R} strokeWidth={5} className={s["ring"]} />
            {mix.map((slice, i) => (
              <circle
                key={slice.key}
                cx={21}
                cy={21}
                r={R}
                strokeWidth={5}
                transform="rotate(-90 21 21)"
                className={`${s["slice"] ?? ""} ${s[SHADE[i] ?? "o4"] ?? ""}`}
                style={{
                  strokeDasharray: `${String(slice.share)} ${String(100 - slice.share)}`,
                  strokeDashoffset: -(starts[i] ?? 0),
                }}
              />
            ))}
            <text x={21} y={23} textAnchor="middle" className={s["centre"]}>
              {decimals.format(reading.eventsPerSession)}
            </text>
            <text x={21} y={28} textAnchor="middle" className={s["unit"]}>
              PER SESSION
            </text>
          </svg>
        </figure>
        <ul className={s["legend"]}>
          {MIX_KEYS.map((key, i) => {
            const value = share(key);
            return (
              <li key={key}>
                <span className={`${s["sw"] ?? ""} ${s[SHADE[i] ?? "o4"] ?? ""}`} aria-hidden="true" />
                <span>{key}</span>
                <span className={s["pct"]}>{value === undefined ? "—" : `${String(value)}%`}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * A made-up city: streets, a river, a park. Pins are where synthetic sessions start.
 * The map fills whatever height the slot leaves, so the streets run past the view box:
 * `meet` keeps every pin in view and the extra width or height shows more city, not empty bands.
 */
function CityMap({ pins }: { readonly pins: ReadonlyArray<Pin> }) {
  const web = pins.filter(pin => pin.platform === "web").length;
  const ios = pins.length - web;
  return (
    <figure className={`${s["map"] ?? ""} ${s["wide"] ?? ""}`}>
      <svg
        viewBox={`0 0 ${String(MAP_W)} ${String(MAP_H)}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`City map: ${String(web)} Web and ${String(ios)} iOS events in the last few seconds.`}
      >
        <g className={s["streets"]}>
          <path d="M-480 14 H720 M-480 34 H720 M-480 57 H720 M-480 -9 H720 M-480 -31 H720 M-480 80 H720 M-480 103 H720 M36 -240 V312 M94 -240 V312 M158 -240 V312 M211 -240 V312 M-22 -240 V312 M-80 -240 V312 M-138 -240 V312 M-196 -240 V312 M269 -240 V312 M327 -240 V312 M385 -240 V312 M443 -240 V312" />
          <path className={s["avenue"]} d="M-480 194 L720 -121" />
        </g>
        <rect x={103} y={38} width={46} height={15} className={s["park"]} />
        <path
          className={s["river"]}
          d="M-480 46 C-320 50 -120 49 0 43 C48 37 72 53 120 48 S192 26 240 32 C330 40 520 36 720 34"
        />
        {pins.map(pin => (
          <g key={pin.id} transform={`translate(${String(pin.x)} ${String(pin.y)})`}>
            <g className={s["pin"]} data-platform={pin.platform} data-event={pin.event}>
              <circle r={4} className={s["ping"]} />
              <path
                d="M0 0 C-1.5 -2.5 -3.5 -4.5 -3.5 -7 A3.5 3.5 0 1 1 3.5 -7 C3.5 -4.5 1.5 -2.5 0 0 Z"
                className={s["marker"]}
              />
            </g>
          </g>
        ))}
      </svg>
    </figure>
  );
}

export function ScopedReadout() {
  const [store] = useState(() =>
    createReadout({
      load: syntheticLoader,
      clock: typeof window === "undefined" ? serverClock : browserClock,
    })
  );
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  useEffect(() => {
    const sync = () => {
      store.setHidden(document.visibilityState === "hidden");
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    store.start();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      store.stop();
    };
  }, [store]);

  /** One slow reply per run: the feed keeps landing newer readings, so this one is dropped and stamped. */
  const flow: Flow = async run => {
    store.clearDropped();
    await run.until(store.probeSlow(run.reduce ? 700 : SLOW_REPLY_MS));
    await run.wait(run.reduce ? 500 : STAMP_MS);
    store.clearDropped();
  };
  const { ref, ready, replay } = useAutoplay(flow);

  const { reading } = state;

  const stage = (
    <div
      ref={ref}
      className={s["stage"]}
      data-status={!ready ? "snapshot" : state.hidden ? "hidden" : "live"}
      style={{ "--life": `${String(PIN_LIFE_MS)}ms` } as CSSProperties}
    >
      <div key={reading.tick} className={s["countdown"]} aria-hidden="true" />
      <div className={s["action"]}>
        <Cta ready={ready} onClick={replay} icon="🐢">
          Send slow reply
        </Cta>
      </div>
      <div className={s["widgets"]}>
        <Sessions reading={reading} dropped={state.dropped} />
        <EventMix reading={reading} />
        <CityMap pins={state.pins} />
      </div>
      <p className={s["sr"]} aria-live="polite">
        {state.dropped === null
          ? statusText(state.hidden, ready)
          : `A late reply was ignored. ${statusText(state.hidden, ready)}`}
      </p>
    </div>
  );

  return <Demo stage={stage} />;
}
