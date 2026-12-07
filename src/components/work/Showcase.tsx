import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { projects } from "./content";
import ProjectCard from "./ProjectCard";
import s from "./Showcase.module.css";

/**
 * Home-page project picker: one project at a time instead of every case study stacked.
 * WAI-ARIA tabs (arrow keys, Home/End); the panel is a card that opens on the cover art and shows
 * the project's DecisionPanel on a dark overlay. A new project always starts on its cover.
 */
export default function Showcase() {
  const [selected, setSelected] = useState(0);
  const [switched, setSwitched] = useState(false);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const project = projects[selected] ?? projects[0];

  const select = (index: number) => {
    const next = (index + projects.length) % projects.length;
    if (next !== selected) {
      setSwitched(true);
    }
    setSelected(next);
    tabs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const moves: Partial<Record<string, number>> = {
      ArrowLeft: selected - 1,
      ArrowUp: selected - 1,
      ArrowRight: selected + 1,
      ArrowDown: selected + 1,
      Home: 0,
      End: projects.length - 1,
    };
    const target = moves[event.key];
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    select(target);
  };

  if (project === undefined) {
    return null;
  }

  return (
    <div className={s["showcase"]}>
      <div className={s["picker"]} role="tablist" aria-label="Projects">
        {projects.map((item, index) => (
          <button
            key={item.id}
            ref={element => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`showcase-tab-${item.id}`}
            aria-controls="showcase-panel"
            aria-selected={index === selected}
            tabIndex={index === selected ? 0 : -1}
            className={s["pick"]}
            onClick={() => {
              select(index);
            }}
            onKeyDown={onKeyDown}
          >
            <span className={s["num"]}>{String(index + 1).padStart(2, "0")}</span>
            <span className={s["name"]}>{item.name}</span>
            {item.label !== item.name && <span className={s["kind"]}>{item.label}</span>}
          </button>
        ))}
      </div>
      <div
        id="showcase-panel"
        role="tabpanel"
        aria-labelledby={`showcase-tab-${project.id}`}
        className={s["panel"]}
        data-animate={switched ? "true" : undefined}
      >
        <ProjectCard key={project.id} project={project} index={selected} />
      </div>
    </div>
  );
}
