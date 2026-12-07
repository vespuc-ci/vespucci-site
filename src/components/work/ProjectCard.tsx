import { useEffect, useRef, useState } from "react";
import DecisionPanel from "./DecisionPanel";
import type { Project } from "./content";
import { covers } from "./covers";
import b from "./demos/kit/button.module.css";
import s from "./ProjectCard.module.css";

interface Props {
  readonly project: Project;
  readonly index: number;
}

/**
 * Showcase card. Closed: the full-bleed cover art with the project name and "View details".
 * Open: a black overlay fades over the same art and the project's DecisionPanel fades in on top.
 * The art never moves; the card grows to fit the details when they are taller than the cover.
 * Remount with a new key to close it.
 */
export default function ProjectCard({ project, index }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggled = useRef(false);

  // After the visitor opens or closes the card, move focus to the new state's main control and
  // bring the top of the card back into view if closing left it above the viewport.
  useEffect(() => {
    if (!toggled.current) {
      return;
    }
    const card = root.current;
    card?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    if (card !== null && card.getBoundingClientRect().top < 0) {
      card.scrollIntoView({ block: "start" });
    }
  }, [open]);

  const toggle = (next: boolean) => {
    toggled.current = true;
    setOpen(next);
  };

  const number = String(index + 1).padStart(2, "0");
  const titleId = `${project.id}-cover-title`;

  return (
    <div ref={root} className={s["card"]} data-open={open ? "" : undefined}>
      <img
        className={s["art"]}
        src={covers[project.id]}
        alt=""
        width={1600}
        height={1000}
        decoding="async"
        loading="lazy"
      />
      <div className={s["shade"]} aria-hidden="true" />
      {open ? (
        <div className={s["details"]}>
          <div className={s["bar"]}>
            <p className={`label ${s["kicker"] ?? ""}`}>
              {number} / {project.name}
            </p>
            <button
              type="button"
              className={`label ${s["close"] ?? ""}`}
              data-autofocus
              onClick={() => {
                toggle(false);
              }}
            >
              Close&nbsp;×
            </button>
          </div>
          <DecisionPanel project={project.id} compact />
        </div>
      ) : (
        <div className={s["caption"]}>
          <p className={`label ${s["kicker"] ?? ""}`}>
            {number} / {project.label}
          </p>
          <h3 id={titleId} className={s["title"]}>
            {project.name}
          </h3>
          <button
            type="button"
            className={`${b["button"] ?? ""} ${s["view"] ?? ""}`}
            aria-describedby={titleId}
            data-autofocus
            onClick={() => {
              toggle(true);
            }}
          >
            View demo&nbsp;→
          </button>
        </div>
      )}
    </div>
  );
}
