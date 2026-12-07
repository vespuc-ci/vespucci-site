import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Cta } from "./kit/Cta";
import { Demo } from "./kit/Demo";
import kit from "./kit/Demo.module.css";
import { useAutoplay } from "./kit/autoplay";
import type { Flow, Run } from "./kit/autoplay";
import s from "./OpenHouse.module.css";

/** The demo's reaction set: closed, like the product's, but loosened for play (names, rotate). Illustrative. */
export type Kind = "love" | "cozy" | "messy" | "rotate" | "move" | "swap" | "remove" | "keep";

interface Reaction {
  readonly icon: string;
  readonly word: string;
}

export const REACTIONS: Readonly<Record<Kind, Reaction>> = {
  love: { icon: "😍", word: "Love it" },
  cozy: { icon: "🥰", word: "Cozy" },
  messy: { icon: "😭", word: "Messy" },
  rotate: { icon: "↻", word: "Rotate" },
  move: { icon: "↔", word: "Move" },
  swap: { icon: "🔁", word: "Swap" },
  remove: { icon: "🗑️", word: "Remove" },
  keep: { icon: "👍", word: "Keep" },
};

const KIND_ORDER: ReadonlyArray<Kind> = ["love", "cozy", "messy", "rotate", "move", "swap", "remove", "keep"];
/** Duplicates weight the draw: praise is more common than complaints. */
const ROOM_KINDS: ReadonlyArray<Kind> = ["love", "love", "cozy", "messy"];
const OBJECT_KINDS: ReadonlyArray<Kind> = ["rotate", "move", "swap", "remove", "keep", "keep"];

export interface Piece {
  readonly id: string;
  readonly emoji: string;
  readonly name: string;
  /** Percent of the room's width and height. */
  readonly x: number;
  readonly y: number;
}

export const FURNITURE: ReadonlyArray<Piece> = [
  { id: "painting", emoji: "🖼️", name: "painting", x: 13, y: 14 },
  { id: "tv", emoji: "📺", name: "TV", x: 46, y: 14 },
  { id: "plant", emoji: "🪴", name: "plant", x: 89, y: 16 },
  { id: "chair", emoji: "🪑", name: "chair", x: 15, y: 50 },
  { id: "sofa", emoji: "🛋️", name: "sofa", x: 48, y: 64 },
  { id: "shelf", emoji: "📚", name: "bookshelf", x: 89, y: 54 },
  { id: "lamp", emoji: "💡", name: "lamp", x: 10, y: 84 },
];

/** Open floor where a visitor can stand without covering furniture. */
const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [32, 34],
  [64, 32],
  [74, 40],
  [30, 76],
  [66, 78],
  [48, 88],
  [38, 44],
  [60, 48],
];
const DOOR = { x: 78, y: 104 } as const;

const NAMES = [
  "Mia",
  "Leo",
  "Ayşe",
  "Kenji",
  "Sofia",
  "Omar",
  "Lena",
  "Arjun",
  "Zoe",
  "Mateo",
  "Elif",
  "Noah",
  "Ines",
  "Yuki",
  "Can",
  "Priya",
];

const MIN_VISITORS = 2;
const MAX_VISITORS = 5;
const WALK_MS = 1200;
const POP_MS = 450;
const BUBBLE_MS = 2600;
const FLOAT_MS = 1600;
const WAVE_MS = 900;

interface Bubble {
  readonly key: number;
  readonly text: string;
}

interface Visitor {
  readonly id: number;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly walking: boolean;
  readonly leaving: boolean;
  readonly bubble: Bubble | null;
}

interface Float {
  readonly key: number;
  readonly icon: string;
  readonly x: number;
  readonly y: number;
}

interface Fx {
  readonly key: number;
  readonly kind: Kind;
}

/** Deterministic first paint: the same two visitors on the server and the client. */
const INITIAL: ReadonlyArray<Visitor> = [
  { id: 0, name: "Mia", x: 32, y: 34, walking: false, leaving: false, bubble: null },
  { id: 1, name: "Leo", x: 66, y: 78, walking: false, leaving: false, bubble: null },
];

const pick = <T,>(items: ReadonlyArray<T>): T => items[Math.floor(Math.random() * items.length)] ?? (items[0] as T);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A standing point beside a piece, on the side facing the middle of the room. */
function near(piece: Piece) {
  const aspect = 0.62;
  const dx = 50 - piece.x;
  const dy = (50 - piece.y) * aspect;
  const length = Math.hypot(dx, dy) || 1;
  const reach = 10;
  return {
    x: clamp(piece.x + (dx / length) * reach + (Math.random() - 0.5) * 4, 6, 94),
    y: clamp(piece.y + ((dy / length) * reach) / aspect + (Math.random() - 0.5) * 4, 10, 92),
  };
}

const align = (x: number) => (x < 22 ? "start" : x > 78 ? "end" : "center");

export function OpenHouse() {
  const [visitors, setVisitors] = useState<ReadonlyArray<Visitor>>(INITIAL);
  const [tally, setTally] = useState<Partial<Record<Kind, number>>>({ love: 1 });
  const [fx, setFx] = useState<Readonly<Record<string, Fx>>>({});
  const [floats, setFloats] = useState<ReadonlyArray<Float>>([]);
  const [announcement, setAnnouncement] = useState("");

  const visitorsRef = useRef(visitors);
  visitorsRef.current = visitors;
  const busyRef = useRef(new Set<number>());
  const timersRef = useRef(new Set<number>());
  const seqRef = useRef(INITIAL.length);
  const reduceRef = useRef(false);

  const next = () => seqRef.current++;
  const walkMs = () => (reduceRef.current ? 0 : WALK_MS);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(timer => {
      window.clearTimeout(timer);
    });
    timersRef.current.clear();
  }, []);

  const later = (run: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      run();
    }, ms);
    timersRef.current.add(timer);
  };

  const update = (id: number, patch: Partial<Visitor>) => {
    setVisitors(list => list.map(visitor => (visitor.id === id ? { ...visitor, ...patch } : visitor)));
  };

  const say = (id: number, text: string, then?: () => void) => {
    const key = next();
    update(id, { bubble: { key, text } });
    later(() => {
      setVisitors(list =>
        list.map(visitor => (visitor.id === id && visitor.bubble?.key === key ? { ...visitor, bubble: null } : visitor))
      );
      then?.();
    }, BUBBLE_MS);
  };

  const walk = (id: number, to: { readonly x: number; readonly y: number }, then: () => void, ms = walkMs()) => {
    update(id, { x: to.x, y: to.y, walking: ms > 0 });
    later(() => {
      update(id, { walking: false });
      then();
    }, ms);
  };

  const freeSpot = (self: number) => {
    const others = visitorsRef.current.filter(visitor => visitor.id !== self && !visitor.leaving);
    const open = SPOTS.filter(([x, y]) => others.every(other => Math.hypot(other.x - x, other.y - y) > 12));
    const [x, y] = pick(open.length > 0 ? open : SPOTS);
    return { x, y };
  };

  const react = (id: number, kind: Kind, piece: Piece | null) => {
    busyRef.current.add(id);
    const reaction = REACTIONS[kind];
    const land = () => {
      setTally(counts => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }));
      const key = next();
      if (piece) {
        setFx(current => ({ ...current, [piece.id]: { key, kind } }));
        later(() => {
          setFx(current => {
            if (current[piece.id]?.key !== key) {
              return current;
            }
            return Object.fromEntries(Object.entries(current).filter(([id]) => id !== piece.id));
          });
        }, BUBBLE_MS);
      } else if (!reduceRef.current) {
        const self = visitorsRef.current.find(visitor => visitor.id === id);
        if (self) {
          setFloats(list => [...list, { key, icon: reaction.icon, x: self.x, y: self.y }]);
          later(() => {
            setFloats(list => list.filter(float => float.key !== key));
          }, FLOAT_MS);
        }
      }
      say(id, piece ? `${reaction.word} ${piece.emoji}` : `${reaction.word} ${reaction.icon}`, () => {
        busyRef.current.delete(id);
      });
    };
    if (piece) {
      walk(id, near(piece), land);
    } else {
      land();
    }
  };

  const join = (piece?: Piece): string | null => {
    const present = visitorsRef.current;
    if (present.length >= MAX_VISITORS) {
      return null;
    }
    const taken = new Set(present.map(visitor => visitor.name));
    const name = pick(NAMES.filter(candidate => !taken.has(candidate)));
    const id = next();
    const visitor: Visitor = { id, name, x: DOOR.x, y: DOOR.y, walking: false, leaving: false, bubble: null };
    visitorsRef.current = [...present, visitor];
    busyRef.current.add(id);
    setVisitors(list => [...list, visitor]);
    later(
      () => {
        if (piece) {
          react(id, pick(OBJECT_KINDS), piece);
        } else {
          walk(id, freeSpot(id), () => {
            say(id, "👋", () => {
              busyRef.current.delete(id);
            });
          });
        }
      },
      reduceRef.current ? 0 : POP_MS
    );
    return name;
  };

  const leave = (id: number) => {
    busyRef.current.add(id);
    say(id, "👋");
    later(() => {
      update(id, { leaving: true, bubble: null });
      walk(
        id,
        DOOR,
        () => {
          setVisitors(list => list.filter(visitor => visitor.id !== id));
          busyRef.current.delete(id);
        },
        reduceRef.current ? 300 : WALK_MS
      );
    }, WAVE_MS);
  };

  const wander = (id: number) => {
    busyRef.current.add(id);
    walk(id, freeSpot(id), () => {
      busyRef.current.delete(id);
    });
  };

  /** One ambient beat: someone joins, leaves, wanders or reacts. */
  const tick = () => {
    const present = visitorsRef.current.filter(visitor => !visitor.leaving);
    const idle = present.filter(visitor => !busyRef.current.has(visitor.id));
    const count = present.length;
    if (count < MIN_VISITORS) {
      join();
      return;
    }
    const joinChance = count >= MAX_VISITORS ? 0 : count <= MIN_VISITORS ? 0.3 : 0.14;
    const leaveChance = count <= MIN_VISITORS ? 0 : count >= MAX_VISITORS ? 0.3 : 0.12;
    const roll = Math.random();
    if (roll < joinChance) {
      join();
      return;
    }
    const visitor = idle.length > 0 ? pick(idle) : null;
    if (!visitor) {
      return;
    }
    if (roll < joinChance + leaveChance) {
      leave(visitor.id);
    } else if (roll < joinChance + leaveChance + 0.12) {
      wander(visitor.id);
    } else if (Math.random() < 0.35) {
      react(visitor.id, pick(ROOM_KINDS), null);
    } else {
      const untouched = FURNITURE.filter(piece => !fx[piece.id]);
      react(visitor.id, pick(OBJECT_KINDS), pick(untouched.length > 0 ? untouched : FURNITURE));
    }
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;

  /** The opening beat: a guest comes in, walks up to a piece and reacts; a full room makes space first. */
  const inviteBeat = async (run: Run) => {
    const present = visitorsRef.current.filter(visitor => !visitor.leaving);
    if (present.length >= MAX_VISITORS) {
      leave(pick(present).id);
      await run.wait(run.reduce ? 0 : WAVE_MS + WALK_MS);
    }
    const piece = pick(FURNITURE);
    const name = join(piece);
    if (name) {
      setAnnouncement(`${name} came in to look at the ${piece.name}.`);
    }
  };

  /** One invite, then the ambient room forever; replay cancels the run and starts over. */
  const flow: Flow = async run => {
    clearTimers();
    busyRef.current.clear();
    seqRef.current = INITIAL.length;
    visitorsRef.current = INITIAL;
    setVisitors(INITIAL);
    setTally({ love: 1 });
    setFx({});
    setFloats([]);
    setAnnouncement("");
    run.signal.addEventListener("abort", clearTimers, { once: true });

    await run.wait(run.reduce ? 0 : 300);
    await inviteBeat(run);

    if (run.reduce) {
      return;
    }
    for (;;) {
      await run.wait(2400 + Math.random() * 1200);
      tickRef.current();
    }
  };
  const { ref, ready, replay } = useAutoplay<HTMLDivElement>(flow);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduceRef.current = motion.matches;
    };
    onMotion();
    motion.addEventListener("change", onMotion);
    return () => {
      motion.removeEventListener("change", onMotion);
      clearTimers();
    };
  }, [clearTimers]);

  const present = visitors.filter(visitor => !visitor.leaving).length;
  const counted = KIND_ORDER.filter(kind => (tally[kind] ?? 0) > 0);

  const stage = (
    <div className={s["house"]} ref={ref}>
      <div className={s["room"]} role="group" aria-label={`Floor plan with ${String(present)} visitors.`}>
        <span className={s["rug"]} aria-hidden="true" />
        <span className={s["window"]} aria-hidden="true" />
        <span className={s["door"]} aria-hidden="true" />
        {FURNITURE.map(piece => {
          const effect = fx[piece.id];
          return (
            <span
              key={piece.id}
              className={s["piece"]}
              style={{ "--x": piece.x, "--y": piece.y } as CSSProperties}
              data-target={effect ? "" : undefined}
              aria-hidden="true"
            >
              <span key={effect?.key ?? "idle"} className={s["glyph"]} data-fx={effect?.kind}>
                {piece.emoji}
              </span>
            </span>
          );
        })}
        {visitors.map(visitor => (
          <div
            key={visitor.id}
            className={s["visitor"]}
            style={{ "--x": visitor.x, "--y": visitor.y } as CSSProperties}
            data-tint={visitor.id % 2}
            data-walking={visitor.walking ? "" : undefined}
            data-leaving={visitor.leaving ? "" : undefined}
            data-saying={visitor.bubble ? "" : undefined}
            aria-hidden="true"
          >
            <div className={s["person"]}>
              <span className={s["avatar"]}>{visitor.name.charAt(0)}</span>
              <span className={s["name"]}>{visitor.name}</span>
            </div>
            {visitor.bubble && (
              <span key={visitor.bubble.key} className={s["bubble"]} data-align={align(visitor.x)}>
                {visitor.bubble.text}
              </span>
            )}
          </div>
        ))}
        {floats.map(float => (
          <span
            key={float.key}
            className={s["float"]}
            style={{ "--x": float.x, "--y": float.y } as CSSProperties}
            aria-hidden="true"
          >
            {float.icon}
          </span>
        ))}
      </div>
      <div className={s["inbox"]}>
        <ul className={s["chips"]} aria-label="Reactions received">
          {counted.map(kind => (
            <li key={kind} className={s["chip"]} aria-label={`${REACTIONS[kind].word}: ${String(tally[kind] ?? 0)}`}>
              <span aria-hidden="true">{REACTIONS[kind].icon}</span>
              <span key={tally[kind]} className={s["count"]} aria-hidden="true">
                {tally[kind]}
              </span>
            </li>
          ))}
        </ul>
        <div className={s["cta"]}>
          <Cta ready={ready} onClick={replay}>
            Invite a guest
          </Cta>
        </div>
      </div>
      <p className={kit["sr"]} aria-live="polite">
        {announcement}
      </p>
    </div>
  );

  return <Demo stage={stage} />;
}
