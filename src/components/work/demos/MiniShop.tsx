import { useEffect, useRef, useState } from "react";
import s from "./sdk.module.css";

/** A three-page demo store whose navigation and buttons emit analytics SDK calls. */

export type ShopPage = "home" | "product" | "cart";

export type ShopCall =
  | { readonly kind: "page"; readonly path: string }
  | { readonly kind: "track"; readonly name: "add_to_cart" | "checkout" };

/** How the window is shown: not yet hydrated, or live. */
export type ShopState = "inert" | "live";

const PATH: Record<ShopPage, string> = { home: "/", product: "/product", cart: "/cart" };
const LABEL: Record<ShopPage, string> = { home: "Home", product: "Product", cart: "Cart" };
const PAGES: ReadonlyArray<ShopPage> = ["home", "product", "cart"];

/** Cosmetic window controls. */
export function WindowDots() {
  return (
    <span className={s["dots"]} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

/** A compact label for queue chips, e.g. `page /cart` or `add_to_cart`. */
export const chipText = (call: ShopCall) => (call.kind === "page" ? `page ${call.path}` : call.name);

/** A minimal notebook cover, drawn with theme tokens. */
function Notebook() {
  return (
    <svg className={s["book"]} viewBox="0 0 40 52" aria-hidden="true" focusable="false">
      <rect x="2.5" y="2.5" width="35" height="47" rx="3" className={s["bookCover"]} />
      <line x1="9" y1="6" x2="9" y2="46" className={s["bookSpine"]} />
      <line x1="30" y1="2.5" x2="30" y2="49.5" className={s["bookBand"]} />
      <circle cx="15" cy="39" r=".9" className={s["bookDot"]} />
      <circle cx="19" cy="39" r=".9" className={s["bookDot"]} />
      <circle cx="23" cy="39" r=".9" className={s["bookDot"]} />
    </svg>
  );
}

interface Props {
  readonly state: ShopState;
  /** Draws attention to the first button until the visitor has done something. */
  readonly pulse?: boolean;
  readonly onCall: (call: ShopCall) => void;
}

export function MiniShop({ state, pulse = false, onCall }: Props) {
  const [page, setPage] = useState<ShopPage>("home");
  const [cart, setCart] = useState(0);
  const [ordered, setOrdered] = useState(false);
  /** Bumped when the focused button is about to unmount, so focus moves to the new page heading instead of the body. */
  const [moved, setMoved] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const live = state === "live";

  useEffect(() => {
    if (moved > 0) {
      heading.current?.focus();
    }
  }, [moved]);

  const go = (next: ShopPage) => {
    if (next === page) {
      return;
    }
    setPage(next);
    onCall({ kind: "page", path: PATH[next] });
  };

  const add = () => {
    setCart(cart + 1);
    setOrdered(false);
    onCall({ kind: "track", name: "add_to_cart" });
  };

  const checkout = () => {
    setCart(0);
    setOrdered(true);
    setMoved(moved + 1);
    onCall({ kind: "track", name: "checkout" });
  };

  return (
    <div className={s["window"]} data-state={state} role="group" aria-label="Demo store">
      <div className={s["chrome"]}>
        <WindowDots />
        <span className={s["url"]}>demo-store.example{PATH[page]}</span>
      </div>
      <div className={s["view"]}>
        <div className={s["content"]} inert={!live}>
          <nav className={s["nav"]} aria-label="Store pages">
            {PAGES.map(item => (
              <button
                key={item}
                type="button"
                disabled={!live}
                aria-current={item === page ? "page" : undefined}
                onClick={() => {
                  go(item);
                }}
              >
                {item === "cart" ? `${LABEL[item]} (${String(cart)})` : LABEL[item]}
              </button>
            ))}
          </nav>
          {page === "home" && (
            <div className={s["page"]} data-thumb="">
              <span className={s["thumb"]} aria-hidden="true">
                <Notebook />
              </span>
              <div className={s["copy"]}>
                <h5 ref={heading} tabIndex={-1}>
                  Field notebooks
                </h5>
                <p>Dot grid, 96 pages.</p>
                <button
                  type="button"
                  className={`${s["cta"] ?? ""} ${pulse && live ? (s["pulse"] ?? "") : ""}`}
                  disabled={!live}
                  onClick={() => {
                    go("product");
                    setMoved(moved + 1);
                  }}
                >
                  View notebook
                </button>
              </div>
            </div>
          )}
          {page === "product" && (
            <div className={s["page"]} data-thumb="">
              <span className={s["thumb"]} aria-hidden="true">
                <Notebook />
              </span>
              <div className={s["copy"]}>
                <h5 ref={heading} tabIndex={-1}>
                  Field notebook · A5
                </h5>
                <p>€12</p>
                <button type="button" className={s["cta"]} disabled={!live} onClick={add}>
                  Add to cart
                </button>
              </div>
            </div>
          )}
          {page === "cart" && (
            <div className={s["page"]}>
              <div className={s["copy"]}>
                {cart > 0 ? (
                  <>
                    <h5 ref={heading} tabIndex={-1}>
                      {cart} × Field notebook
                    </h5>
                    <p>€{cart * 12}</p>
                    <button type="button" className={s["cta"]} disabled={!live} onClick={checkout}>
                      Checkout
                    </button>
                  </>
                ) : (
                  <>
                    <h5 ref={heading} tabIndex={-1}>
                      {ordered ? "Order placed." : "Your cart is empty."}
                    </h5>
                    <p>{ordered ? "Thank you." : "Add a notebook from the product page."}</p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
