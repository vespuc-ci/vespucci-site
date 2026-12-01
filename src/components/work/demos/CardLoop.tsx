import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { buttonClass, Demo } from "./kit/Demo";
import kit from "./kit/Demo.module.css";
import s from "./CardLoop.module.css";

type ShopId = "cafe" | "pizza" | "books";

interface Basket {
  readonly item: string;
  readonly min: number;
  readonly max: number;
}

interface Shop {
  readonly id: ShopId;
  readonly icon: string;
  readonly name: string;
  /** Percent off the bill for cardholders. */
  readonly off: number;
  readonly baskets: ReadonlyArray<Basket>;
}

interface Receipt {
  readonly key: number;
  readonly item: string;
  readonly full: number;
  readonly paid: number;
  /** False while the card is being scanned: the full price shows, the discount hasn't landed yet. */
  readonly settled: boolean;
}

type Scan = "idle" | "scanning" | "valid";

const CARD_PRICE = 25;
const CLUB = "Robotics Club";

const SHOPS: ReadonlyArray<Shop> = [
  {
    id: "cafe",
    icon: "☕\uFE0F",
    name: "Café",
    off: 20,
    baskets: [
      { item: "Latte & cake", min: 9, max: 14 },
      { item: "Brunch for two", min: 24, max: 34 },
      { item: "Lunch", min: 12, max: 18 },
    ],
  },
  {
    id: "pizza",
    icon: "🍕",
    name: "Pizza",
    off: 25,
    baskets: [
      { item: "Pizza for two", min: 24, max: 34 },
      { item: "Family meal", min: 36, max: 48 },
      { item: "Slice & soda", min: 8, max: 12 },
    ],
  },
  {
    id: "books",
    icon: "📚",
    name: "Books",
    off: 15,
    baskets: [
      { item: "Two paperbacks", min: 22, max: 32 },
      { item: "Notebook set", min: 12, max: 18 },
      { item: "Board game", min: 30, max: 45 },
    ],
  },
];

const NO_VISITS: Readonly<Record<ShopId, number>> = { cafe: 0, pizza: 0, books: 0 };
const NO_RECEIPTS: Readonly<Record<ShopId, Receipt | null>> = { cafe: null, pizza: null, books: null };

const FLY_MS = 650;
const SCAN_MS = 700;
const EASE = "cubic-bezier(.22,1,.36,1)";

const cents = (value: number) => Math.round(value * 100) / 100;
const money = (value: number) => `$${value.toFixed(2)}`;
const dollars = (value: number) => `$${String(Math.round(value))}`;
const pick = <T,>(items: ReadonlyArray<T>): T => items[Math.floor(Math.random() * items.length)] ?? (items[0] as T);

/** A fixed, QR-looking module grid: three finder squares plus seeded noise. Same on server and client. */
const QR_SIZE = 21;
const QR_MODULES: ReadonlyArray<readonly [number, number]> = (() => {
  const cells: Array<[number, number]> = [];
  let seed = 7;
  const finder = (x: number, y: number) => {
    for (const [ox, oy] of [
      [0, 0],
      [QR_SIZE - 7, 0],
      [0, QR_SIZE - 7],
    ] as const) {
      const dx = x - ox;
      const dy = y - oy;
      if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
        const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        return ring === 3 || ring <= 1 ? "on" : "off";
      }
    }
    return null;
  };
  for (let y = 0; y < QR_SIZE; y++) {
    for (let x = 0; x < QR_SIZE; x++) {
      const fixed = finder(x, y);
      seed = (seed * 16_807) % 2_147_483_647;
      if (fixed === "on" || (fixed === null && seed % 100 < 46)) {
        cells.push([x, y]);
      }
    }
  }
  return cells;
})();

function Qr() {
  return (
    <svg
      className={s["qrCode"]}
      viewBox={`0 0 ${String(QR_SIZE)} ${String(QR_SIZE)}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {QR_MODULES.map(([x, y]) => (
        <rect key={`${String(x)}-${String(y)}`} x={x} y={y} width="1" height="1" />
      ))}
    </svg>
  );
}

/** Counts a number up to its new value over 600ms, like the server counters in the sibling demos. */
function useTween(target: number, reduce: boolean) {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / 600);
      const value = from + (target - from) * (1 - (1 - t) ** 3);
      fromRef.current = value;
      setShown(value);
      if (t < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target, reduce]);
  return shown;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

export function CardLoop() {
  const [ready, setReady] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [owned, setOwned] = useState(false);
  const [members, setMembers] = useState(0);
  const [raised, setRaised] = useState(0);
  const [saved, setSaved] = useState(0);
  const [visits, setVisits] = useState(NO_VISITS);
  const [receipts, setReceipts] = useState(NO_RECEIPTS);
  const [active, setActive] = useState<ShopId | null>(null);
  const [scan, setScan] = useState<Scan>("idle");
  const [busy, setBusy] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const clubRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const walletRef = useRef<HTMLDivElement>(null);
  const savedRef = useRef<HTMLDivElement>(null);
  const shopRefs = useRef<Partial<Record<ShopId, HTMLButtonElement | null>>>({});
  const busyRef = useRef(false);
  const savedTotalRef = useRef(0);
  const reduceRef = useRef(false);
  const seqRef = useRef(0);
  const timersRef = useRef(new Set<number>());
  const flightsRef = useRef(new Set<Animation>());

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduceRef.current = motion.matches;
      setReduce(motion.matches);
    };
    onMotion();
    motion.addEventListener("change", onMotion);
    setReady(true);
    const timers = timersRef.current;
    const flights = flightsRef.current;
    return () => {
      motion.removeEventListener("change", onMotion);
      timers.forEach(timer => {
        window.clearTimeout(timer);
      });
      flights.forEach(flight => {
        flight.cancel();
      });
    };
  }, []);

  const wait = (ms: number) =>
    new Promise<void>(resolve => {
      if (ms <= 0) {
        resolve();
        return;
      }
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        resolve();
      }, ms);
      timersRef.current.add(timer);
    });

  /** Centre of an element, relative to the demo root, measured now so it works in every layout. */
  const centre = (element: Element | null | undefined, dy = 0): Point | null => {
    const root = rootRef.current;
    if (!root || !element) {
      return null;
    }
    const outer = root.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: box.left - outer.left + box.width / 2, y: box.top - outer.top + box.height / 2 + dy };
  };

  /** One token (coin, card, saving) travelling between two parts of the stage. Skipped under reduced motion. */
  const fly = async (from: Point | null, to: Point | null, kind: "coin" | "pass" | "chip", text = "") => {
    const layer = fxRef.current;
    if (reduceRef.current || !layer || !from || !to) {
      return;
    }
    const token = document.createElement("span");
    token.className = `${s["token"] ?? ""} ${s[kind] ?? ""}`;
    token.textContent = text;
    layer.append(token);
    const at = (point: Point, scale: number) =>
      `translate(${String(point.x)}px, ${String(point.y)}px) translate(-50%, -50%) scale(${String(scale)})`;
    const flight = token.animate(
      [
        { transform: at(from, 0.6), opacity: 0 },
        { transform: at(from, 1), opacity: 1, offset: 0.12 },
        { transform: at(to, 1), opacity: 1, offset: 0.9 },
        { transform: at(to, 0.7), opacity: 0 },
      ],
      { duration: FLY_MS, easing: EASE }
    );
    flightsRef.current.add(flight);
    try {
      await flight.finished;
    } catch {
      // Cancelled on unmount.
    } finally {
      flightsRef.current.delete(flight);
      token.remove();
    }
  };

  const buy = async () => {
    if (!ready || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const first = !owned;
    const club = clubRef.current;
    // The first card is the cardholder's own; later sales come from other supporters, below the club.
    const source = first
      ? centre(phoneRef.current)
      : centre(club, (club?.getBoundingClientRect().height ?? 0) / 2 + 24);
    await fly(source, centre(club), "coin", dollars(CARD_PRICE));
    setRaised(value => value + CARD_PRICE);
    setMembers(value => value + 1);
    if (first) {
      await fly(centre(club), centre(walletRef.current), "pass");
      setOwned(true);
      setAnnouncement(
        `Card bought for ${dollars(CARD_PRICE)}. ${CLUB} raised ${dollars(raised + CARD_PRICE)}. The card is in your wallet.`
      );
    } else {
      setAnnouncement(`Another supporter bought a card. ${CLUB} raised ${dollars(raised + CARD_PRICE)}.`);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const visit = async (shop: Shop) => {
    if (!ready) {
      return;
    }
    if (!owned) {
      setNudge(value => value + 1);
      setAnnouncement("Buy the card first.");
      return;
    }
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);

    const basket = pick(shop.baskets);
    const full = Math.round((basket.min + Math.random() * (basket.max - basket.min)) * 10) / 10;
    const paid = cents(full * (1 - shop.off / 100));
    const saving = cents(full - paid);
    const receipt: Receipt = { key: seqRef.current++, item: basket.item, full, paid, settled: false };

    setActive(shop.id);
    setReceipts(current => ({ ...current, [shop.id]: receipt }));
    setScan("scanning");
    await wait(reduceRef.current ? 0 : SCAN_MS);
    setScan("valid");
    await wait(reduceRef.current ? 0 : 250);
    setReceipts(current => ({ ...current, [shop.id]: { ...receipt, settled: true } }));
    await fly(centre(shopRefs.current[shop.id]), centre(savedRef.current), "chip", `−${money(saving)}`);

    const before = savedTotalRef.current;
    const total = cents(before + saving);
    savedTotalRef.current = total;
    setSaved(total);
    setVisits(current => ({ ...current, [shop.id]: current[shop.id] + 1 }));
    const payback = before < CARD_PRICE && total >= CARD_PRICE ? " The card has paid for itself." : "";
    setAnnouncement(
      `${shop.name} scanned the card: valid, ${String(shop.off)}% off. ${basket.item} ${money(full)}, paid ${money(paid)}. Saved ${money(total)} so far.${payback}`
    );
    busyRef.current = false;
    setBusy(false);
  };

  const raisedShown = useTween(raised, reduce);
  const savedShown = useTween(saved, reduce);
  const totalVisits = SHOPS.reduce((sum, shop) => sum + visits[shop.id], 0);
  const barMax = Math.max(4, ...SHOPS.map(shop => visits[shop.id]));
  const activeShop = SHOPS.find(shop => shop.id === active);
  const paidOff = saved >= CARD_PRICE;

  return (
    <Demo
      stage={
        <div className={s["wrap"]}>
          <div className={s["root"]} ref={rootRef}>
            <div className={s["scene"]}>
              <div className={s["col"]}>
                <p className={s["label"]}>Club</p>
                <div className={s["club"]} ref={clubRef}>
                  <span className={s["crest"]} aria-hidden="true">
                    🤖
                  </span>
                  <span className={s["clubName"]}>{CLUB}</span>
                  <span className={s["price"]}>Card · {dollars(CARD_PRICE)}</span>
                  <span className={s["members"]} role="img" aria-label={`${String(members)} members`}>
                    {Array.from({ length: Math.min(members, 12) }, (_, index) => (
                      <i key={index} />
                    ))}
                    {members > 12 && <b>+{members - 12}</b>}
                  </span>
                </div>
              </div>

              <div className={s["col"]}>
                <p className={s["label"]}>Cardholder</p>
                <div className={s["phone"]} ref={phoneRef}>
                  <span className={s["notch"]} aria-hidden="true" />
                  <span className={s["walletTitle"]}>Wallet</span>
                  <div className={s["slot"]} ref={walletRef}>
                    {owned ? (
                      <div className={s["card"]}>
                        <span className={s["cardName"]}>{CLUB}</span>
                        <div className={s["qr"]} data-scan={scan} key={active ? receipts[active]?.key : undefined}>
                          <Qr />
                          <span className={s["beam"]} aria-hidden="true" />
                        </div>
                        <span className={s["cardRole"]}>Member</span>
                      </div>
                    ) : (
                      <div className={s["empty"]} aria-label="No card yet" />
                    )}
                  </div>
                  <span
                    className={s["valid"]}
                    data-on={scan === "valid" ? "" : undefined}
                    aria-hidden={scan !== "valid"}
                  >
                    ✓ Valid{activeShop && <span className={s["unit"]}> · {activeShop.off}% off</span>}
                  </span>
                </div>
              </div>

              <div className={s["col"]}>
                <p className={s["label"]}>Partner shops</p>
                <div className={s["shops"]}>
                  {SHOPS.map(shop => {
                    const receipt = receipts[shop.id];
                    return (
                      <button
                        key={shop.id}
                        ref={element => {
                          shopRefs.current[shop.id] = element;
                        }}
                        type="button"
                        className={s["shop"]}
                        data-active={active === shop.id ? "" : undefined}
                        data-locked={owned ? undefined : ""}
                        aria-disabled={!owned || busy}
                        disabled={!ready}
                        onClick={() => {
                          void visit(shop);
                        }}
                      >
                        <span className={s["shopHead"]}>
                          <span className={s["icon"]} aria-hidden="true">
                            {shop.icon}
                          </span>
                          {shop.name}
                          <span className={s["off"]}>−{shop.off}%</span>
                        </span>
                        {receipt && (
                          <span className={s["receipt"]} key={receipt.key}>
                            <span className={s["item"]}>{receipt.item}</span>
                            <span className={s["amounts"]}>
                              <span className={receipt.settled ? s["struck"] : undefined}>{money(receipt.full)}</span>
                              {receipt.settled && <b className={s["paid"]}>{money(receipt.paid)}</b>}
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className={s["side"]}>
              <div role="group" aria-label="Controls" className={s["controls"]}>
                <button
                  type="button"
                  className={`${buttonClass("primary")} ${s["buy"] ?? ""}`}
                  data-nudge={nudge === 0 ? undefined : nudge % 2}
                  aria-disabled={busy}
                  disabled={!ready}
                  onClick={() => {
                    void buy();
                  }}
                >
                  {owned ? "Sell another" : "Buy card"} · {dollars(CARD_PRICE)}
                </button>
              </div>

              <div className={s["meter"]}>
                <p className={s["heading"]}>Club</p>
                <p className={s["big"]}>
                  {dollars(raisedShown)} <span>raised</span>
                </p>
              </div>

              <div className={s["meter"]} ref={savedRef}>
                <p className={s["heading"]}>Cardholder</p>
                <p className={s["big"]}>
                  {money(savedShown)} <span>saved</span>
                </p>
                <div
                  className={s["bar"]}
                  style={{ "--fill": String(Math.min(1, savedShown / CARD_PRICE)) } as CSSProperties}
                >
                  <i />
                </div>
                <p className={s["scale"]}>
                  <span>$0</span>
                  <span>Card {dollars(CARD_PRICE)}</span>
                </p>
                {paidOff && <span className={s["stamp"]}>Paid for itself</span>}
              </div>

              <div className={s["meter"]}>
                <p className={s["heading"]}>
                  Shops · {totalVisits}
                  <span className={s["unit"]}> {totalVisits === 1 ? "visit" : "visits"}</span>
                </p>
                <ul className={s["visits"]}>
                  {SHOPS.map(shop => (
                    <li key={shop.id}>
                      <span aria-hidden="true">{shop.icon}</span>
                      <span
                        className={s["track"]}
                        style={{ "--fill": String(visits[shop.id] / barMax) } as CSSProperties}
                      >
                        <i />
                      </span>
                      <span className={s["count"]}>
                        {visits[shop.id]}
                        <span className={kit["sr"]}> {shop.name} visits</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className={s["fx"]} ref={fxRef} aria-hidden="true" />
            <p className={kit["sr"]} aria-live="polite">
              {announcement}
            </p>
          </div>
        </div>
      }
    />
  );
}
