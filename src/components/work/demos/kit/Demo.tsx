import type { ReactNode } from "react";
import type { Log } from "./log";
import b from "./button.module.css";
import s from "./Demo.module.css";

interface DemoProps {
  readonly stage: ReactNode;
  /** Omit when the stage itself is the control surface. */
  readonly controls?: ReactNode;
  /** Omit when the stage already says everything; a log that restates it is noise. */
  readonly log?: Log;
}

/**
 * Stage, at most three controls and a three-line log: the same frame for every decision.
 * It fills the fixed-height slot DecisionPanel provides; the stage gets the height the controls and log leave.
 */
export function Demo({ stage, controls, log }: DemoProps) {
  return (
    <div className={s["demo"]}>
      <div className={s["stage"]}>{stage}</div>
      {controls !== undefined && (
        <div className={s["controls"]} role="group" aria-label="Controls">
          {controls}
        </div>
      )}
      {log !== undefined && (
        <div className={s["log"]} aria-live="polite" aria-label="Log">
          {log.lines.map(line => (
            <p key={line.id}>{line.text}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Primary drives the demo (at most one per demo); secondary supports it. A `pressed` button is a toggle. */
export type ButtonVariant = "primary" | "secondary";

/** Class names for a button role, for demos whose buttons live inside the stage rather than in <Button>. */
export function buttonClass(variant: ButtonVariant = "secondary"): string {
  return variant === "primary" ? `${b["button"] ?? ""} ${b["primary"] ?? ""}` : (b["button"] ?? "");
}

interface ButtonProps {
  readonly children: ReactNode;
  readonly onClick: () => void;
  readonly variant?: ButtonVariant;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
}

export function Button({ children, onClick, variant, pressed, disabled }: ButtonProps) {
  return (
    <button type="button" className={buttonClass(variant)} onClick={onClick} aria-pressed={pressed} disabled={disabled}>
      {children}
    </button>
  );
}

interface ToggleProps<T extends string | number> {
  readonly label: string;
  readonly options: readonly [T, T, ...Array<T>];
  readonly value: T;
  readonly onToggle: () => void;
  readonly disabled?: boolean;
}

/** A control that cycles through its states, showing all of them and marking the active one in text and weight. */
export function Toggle<T extends string | number>({ label, options, value, onToggle, disabled }: ToggleProps<T>) {
  const next = options[(options.indexOf(value) + 1) % options.length] ?? options[0];
  return (
    <button type="button" className={buttonClass()} onClick={onToggle} disabled={disabled}>
      {/* Visible text stays the accessible name (WCAG 2.5.3); the state rides along as hidden text. */}
      {label}:{" "}
      {options.map((option, index) => (
        <span key={option}>
          {index > 0 && " | "}
          <span className={option === value ? s["on"] : undefined}>{option}</span>
        </span>
      ))}
      <span className={s["sr"]}>{`. Now ${String(value)}, switch to ${String(next)}.`}</span>
    </button>
  );
}
