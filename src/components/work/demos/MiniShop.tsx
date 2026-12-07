import s from "./sdk.module.css";

/** A three-page demo store. The autoplay flow drives its page, cart and order, and emits the SDK calls. */

export type ShopPage = "home" | "product" | "cart";

export type ShopCall =
  | { readonly kind: "page"; readonly path: string }
  | { readonly kind: "track"; readonly name: "add_to_cart" | "checkout" };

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
  readonly page: ShopPage;
  readonly cart: number;
  readonly ordered: boolean;
}

/** Display-only storefront: the ghost cursor targets `data-shop` elements and the flow applies the change. */
export function MiniShop({ page, cart, ordered }: Props) {
  return (
    <div className={s["window"]} role="group" aria-label="Demo store">
      <div className={s["chrome"]}>
        <WindowDots />
        <span className={s["url"]}>demo-store.example{PATH[page]}</span>
      </div>
      <div className={s["view"]}>
        <div className={s["content"]}>
          <nav className={s["nav"]} aria-label="Store pages">
            {PAGES.map(item => (
              <span key={item} className={s["tab"]} data-shop={item} aria-current={item === page ? "page" : undefined}>
                {item === "cart" ? `${LABEL[item]} (${String(cart)})` : LABEL[item]}
              </span>
            ))}
          </nav>
          {page === "home" && (
            <div className={s["page"]} data-thumb="">
              <span className={s["thumb"]} aria-hidden="true">
                <Notebook />
              </span>
              <div className={s["copy"]}>
                <h5>Field notebooks</h5>
                <p>Dot grid, 96 pages.</p>
                <span className={s["cta"]} data-shop="view">
                  View notebook
                </span>
              </div>
            </div>
          )}
          {page === "product" && (
            <div className={s["page"]} data-thumb="">
              <span className={s["thumb"]} aria-hidden="true">
                <Notebook />
              </span>
              <div className={s["copy"]}>
                <h5>Field notebook · A5</h5>
                <p>€12</p>
                <span className={s["cta"]} data-shop="add">
                  Add to cart
                </span>
              </div>
            </div>
          )}
          {page === "cart" && (
            <div className={s["page"]}>
              <div className={s["copy"]}>
                {cart > 0 ? (
                  <>
                    <h5>{cart} × Field notebook</h5>
                    <p>€{cart * 12}</p>
                    <span className={s["cta"]} data-shop="checkout">
                      Checkout
                    </span>
                  </>
                ) : (
                  <>
                    <h5>{ordered ? "Order placed." : "Your cart is empty."}</h5>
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
