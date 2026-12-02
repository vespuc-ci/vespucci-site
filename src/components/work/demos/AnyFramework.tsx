import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { buttonClass, Demo } from "./kit/Demo";
import { WindowDots } from "./MiniShop";
import f from "./framework.module.css";
import k from "./sdk.module.css";

/** One core, four distributions. Package names and API shape are placeholders; the client SDK is under NDA. */

type TargetId = "react" | "next" | "vue" | "script";

interface Target {
  readonly id: TargetId;
  readonly name: string;
  readonly label: string;
  /** Types and autocomplete ship with the npm package only. */
  readonly typed: boolean;
  /** Brand colour; Next.js uses ink because its brand black vanishes on the dark theme. */
  readonly color: string;
  readonly file: string;
  readonly code: ReadonlyArray<string>;
}

const TARGETS: ReadonlyArray<Target> = [
  {
    id: "react",
    name: "React",
    label: "React",
    color: "#61dafb",
    typed: true,
    file: "App.tsx",
    code: [
      "import { AnalyticsProvider, useTrack } from '@your-brand/analytics/react';",
      "",
      '<AnalyticsProvider writeKey="…"><App /></AnalyticsProvider>',
      "",
      "const track = useTrack();",
      "track('add_to_cart', { sku: 'nb-a5' });",
    ],
  },
  {
    id: "next",
    name: "Next.js",
    label: "Next.js",
    color: "var(--ink)",
    typed: true,
    file: "app/layout.tsx",
    code: [
      "import { AnalyticsProvider } from '@your-brand/analytics/next';",
      "",
      "export default function RootLayout({ children }) {",
      '  return <AnalyticsProvider writeKey="…">{children}</AnalyticsProvider>;',
      "}",
      "",
      "// in any client component: useTrack()('add_to_cart')",
    ],
  },
  {
    id: "vue",
    name: "Vue",
    label: "Vue",
    color: "#42b883",
    typed: true,
    file: "main.ts",
    code: [
      "import { createAnalytics, useAnalytics } from '@your-brand/analytics/vue';",
      "",
      "app.use(createAnalytics({ writeKey: '…' }));",
      "",
      "const { track } = useAnalytics();",
      "track('add_to_cart', { sku: 'nb-a5' });",
    ],
  },
  {
    id: "script",
    name: "Script tag",
    label: "<script>",
    color: "#f7df1e",
    typed: false,
    file: "index.html",
    code: [
      '<script src="https://cdn.your-brand.example/analytics.js"></script>',
      "<script>",
      "  analytics.init({ writeKey: '…' });",
      "  analytics.track('add_to_cart', { sku: 'nb-a5' });",
      "</script>",
    ],
  },
];

const EVENTS = ["add_to_cart", "checkout", "search"] as const;

type Phase = "idle" | "build" | "distribute";

const ANNOUNCE_DONE = "Built and published to React, Next.js, Vue and script tag.";
const BUILD_MS = 700;
const STAGGER_MS = 350;
const GRAIN_MS = 600;
const GRAIN_GAP_MS = 80;
const GRAINS_PER_TARGET = 3;

/** Minimal marks drawn in the node's brand colour (`currentColor`). */
function Icon({ id }: { readonly id: TargetId }) {
  return (
    <svg className={k["icon"]} viewBox="0 0 24 24" aria-hidden="true" data-solid={id === "script" ? "" : undefined}>
      {id === "react" && (
        <g fill="none" stroke="currentColor" strokeWidth="1.3">
          <ellipse cx="12" cy="12" rx="10" ry="3.8" />
          <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(60 12 12)" />
          <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(120 12 12)" />
          <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
        </g>
      )}
      {id === "next" && (
        <g>
          <circle cx="12" cy="12" r="10.5" fill="currentColor" />
          <path
            d="M8.5 16.5V7.5L16.5 18M15.5 7.5V13"
            fill="none"
            stroke="var(--paper)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      )}
      {id === "vue" && (
        <g>
          <path d="M1.5 3.5h4.2L12 14.4 18.3 3.5h4.2L12 21.5z" fill="currentColor" />
          <path d="M5.7 3.5h3.6L12 8.2l2.7-4.7h3.6L12 14.4z" fill="#35495e" />
        </g>
      )}
      {id === "script" && (
        <g>
          <rect x="2" y="2" width="20" height="20" rx="2" fill="currentColor" />
          <text
            x="20"
            y="19.5"
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
            fill="#1a1a1a"
          >
            JS
          </text>
        </g>
      )}
    </svg>
  );
}

/** Just enough highlighting to tell the syntaxes apart: comments, strings, keywords. */
const TOKEN = /(\/\/.*$|'[^']*'|"[^"]*"|\b(?:import|from|export|default|function|return|const)\b)/g;

function Line({ text }: { readonly text: string }) {
  const parts = text.split(TOKEN);
  return (
    <span className={k["line"]}>
      {parts.map((part, index) => {
        if (index % 2 === 0) {
          return part;
        }
        const kind = part.startsWith("//")
          ? "comment"
          : part.startsWith("'") || part.startsWith('"')
            ? "string"
            : "keyword";
        return (
          <span key={index} className={k[kind]}>
            {part}
          </span>
        );
      })}
      {"\n"}
    </span>
  );
}

export function AnyFramework() {
  const [open, setOpen] = useState<TargetId>("react");
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [done, setDone] = useState<ReadonlySet<TargetId>>(() => new Set<TargetId>());
  const [hasRun, setHasRun] = useState(false);
  const [announce, setAnnounce] = useState("");
  const panel = useId();

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const busRef = useRef<SVGSVGElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Partial<Record<TargetId, HTMLButtonElement | null>>>({});
  const timers = useRef<Array<number>>([]);
  const anims = useRef<Array<Animation>>([]);

  const clearRun = useCallback(() => {
    for (const timer of timers.current) {
      window.clearTimeout(timer);
    }
    timers.current = [];
    for (const anim of anims.current) {
      anim.cancel();
    }
    anims.current = [];
    overlayRef.current?.replaceChildren();
  }, []);

  useEffect(() => {
    setReady(true);
    return () => {
      clearRun();
    };
  }, [clearRun]);

  const spawnGrains = (id: TargetId) => {
    const wrap = wrapRef.current;
    const core = coreRef.current;
    const overlay = overlayRef.current;
    const node = nodeRefs.current[id];
    if (wrap === null || core === null || overlay === null || node === null || node === undefined) {
      return;
    }

    const wrapRect = wrap.getBoundingClientRect();
    const coreRect = core.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    const busRect = busRef.current?.getBoundingClientRect();

    const startX = coreRect.left + coreRect.width / 2 - wrapRect.left;
    const startY = coreRect.bottom - wrapRect.top;
    const targetX = nodeRect.left + nodeRect.width / 2 - wrapRect.left;
    const nodeTop = nodeRect.top - wrapRect.top;
    const junctionY = busRect === undefined ? startY + 12 : busRect.top + (busRect.height * 10) / 24 - wrapRect.top;

    const down = Math.max(0, junctionY - startY);
    const across = Math.abs(targetX - startX);
    const into = Math.max(0, nodeTop - junctionY);
    const total = Math.max(down + across + into, 1);
    const turn = down / total;
    const reach = (down + across) / total;

    const keyframes: Array<Keyframe> = [
      { transform: `translate(${String(startX)}px, ${String(startY)}px)`, offset: 0 },
      { transform: `translate(${String(startX)}px, ${String(junctionY)}px)`, offset: turn },
      { transform: `translate(${String(targetX)}px, ${String(junctionY)}px)`, offset: reach },
      { transform: `translate(${String(targetX)}px, ${String(nodeTop)}px)`, offset: 1 },
    ];

    for (let grain = 0; grain < GRAINS_PER_TARGET; grain += 1) {
      const dot = document.createElement("span");
      dot.className = f["grain"] ?? "";
      overlay.append(dot);
      const anim = dot.animate(keyframes, {
        duration: GRAIN_MS,
        delay: grain * GRAIN_GAP_MS,
        easing: "cubic-bezier(.45,0,.2,1)",
        fill: "both",
      });
      anims.current.push(anim);
      anim.onfinish = () => {
        dot.remove();
        const index = anims.current.indexOf(anim);
        if (index >= 0) {
          anims.current.splice(index, 1);
        }
      };
    }
  };

  const run = () => {
    clearRun();
    setHasRun(true);
    setDone(new Set<TargetId>());
    setPhase("build");
    setAnnounce("Building…");

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      timers.current.push(
        window.setTimeout(() => {
          setDone(new Set(TARGETS.map(item => item.id)));
          setPhase("idle");
          setAnnounce(ANNOUNCE_DONE);
        }, 300)
      );
      return;
    }

    timers.current.push(
      window.setTimeout(() => {
        setPhase("distribute");
      }, BUILD_MS)
    );

    TARGETS.forEach((item, index) => {
      const spawnAt = BUILD_MS + index * STAGGER_MS;
      timers.current.push(
        window.setTimeout(() => {
          spawnGrains(item.id);
        }, spawnAt),
        window.setTimeout(() => {
          setDone(previous => {
            const next = new Set(previous);
            next.add(item.id);
            return next;
          });
          if (index === TARGETS.length - 1) {
            setPhase("idle");
            setAnnounce(ANNOUNCE_DONE);
          }
        }, spawnAt + GRAIN_MS)
      );
    });
  };

  const target = TARGETS.find(item => item.id === open);
  const openIndex = TARGETS.findIndex(item => item.id === open);

  const stage = (
    <div className={f["wrap"]} ref={wrapRef}>
      <div className={`${k["core"] ?? ""} ${f["core"] ?? ""}`} data-phase={phase} ref={coreRef}>
        <span className={f["bar"]} aria-hidden="true" />
        <span className={f["label"]}>Analytics SDK</span>
        <button
          type="button"
          className={`${buttonClass("primary")} ${f["build"] ?? ""} ${hasRun ? "" : (f["pulse"] ?? "")}`}
          disabled={!ready || phase !== "idle"}
          onClick={run}
        >
          Build &amp; publish
        </button>
      </div>
      <svg className={k["bus"]} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" ref={busRef}>
        <path d="M50 0V10" data-on="" />
        <path d="M12.5 10H87.5" />
        {openIndex >= 0 && <path d={`M50 10H${String(12.5 + 25 * openIndex)}`} data-on="" />}
        {TARGETS.map((item, index) => (
          <path
            key={item.id}
            d={`M${String(12.5 + 25 * index)} 10V24`}
            data-on={open === item.id || done.has(item.id) ? "" : undefined}
            data-brand=""
            style={{ "--brand": item.color } as CSSProperties}
          />
        ))}
      </svg>
      <div className={k["targets"]} role="group" aria-label="Distributions">
        {TARGETS.map(item => {
          const isDone = done.has(item.id);
          return (
            <div key={item.id} className={k["cell"]} style={{ "--brand": item.color } as CSSProperties}>
              <button
                type="button"
                ref={element => {
                  nodeRefs.current[item.id] = element;
                }}
                className={`${buttonClass("secondary")} ${k["node"] ?? ""} ${isDone ? (f["nodeDone"] ?? "") : ""}`}
                aria-pressed={open === item.id}
                aria-controls={panel}
                aria-label={`${item.name}: show code`}
                disabled={!ready}
                onClick={() => {
                  setOpen(item.id);
                }}
              >
                <Icon id={item.id} />
                <span className={k["name"]}>{item.label}</span>
                {isDone && (
                  <span className={f["tick"]} aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
      <div id={panel} className={k["code"]} aria-live="off">
        {target && (
          <div key={target.id} className={k["snippet"]}>
            <p className={k["chrome"]}>
              <WindowDots />
              <span className={k["url"]}>{target.file}</span>
            </p>
            <pre tabIndex={0} aria-label={`${target.name} integration code`}>
              <code>
                {target.code.map((text, index) => (
                  <Line key={index} text={text} />
                ))}
              </code>
            </pre>
            {target.typed && (
              <div className={k["complete"]}>
                <p>track(&apos;▏</p>
                <ul aria-label="Editor autocomplete for track(): add_to_cart, checkout, search">
                  {EVENTS.map((event, index) => (
                    <li key={event} data-on={index === 0 ? "" : undefined}>
                      &apos;{event}&apos;
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      <div ref={overlayRef} className={f["grains"]} aria-hidden="true" />
      <p className={f["sr"]} aria-live="polite">
        {announce}
      </p>
    </div>
  );

  return <Demo stage={stage} />;
}
