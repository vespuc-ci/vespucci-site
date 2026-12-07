import type { ReactNode } from "react";
import a from "./autoplay.module.css";

interface CtaProps {
  /** The action, e.g. "Run again" or "Shuffle room". Keep it to two or three words. */
  readonly children: ReactNode;
  /** A glyph before the label; ▶ by default. */
  readonly icon?: ReactNode;
  /** From useAutoplay: disabled until hydration. */
  readonly ready: boolean;
  readonly onClick: () => void;
}

/**
 * The one control every demo has: replays (or iterates) the autoplay flow. A solid pill with a pulsing halo and
 * a tilted "Click me" sticker; the sticker is decoration, the label stays the accessible name.
 */
export function Cta({ children, icon = "▶", ready, onClick }: CtaProps) {
  return (
    <button type="button" className={a["cta"]} disabled={!ready} onClick={onClick}>
      <span className={a["icon"]} aria-hidden="true">
        {icon}
      </span>
      <span>{children}</span>
      <span className={a["sticker"]} aria-hidden="true">
        Click me
      </span>
    </button>
  );
}
