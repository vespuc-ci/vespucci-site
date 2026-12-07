import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { getProject } from "./content";
import type { ProjectId } from "./content";
import { demos } from "./demos";
import s from "./DecisionPanel.module.css";

interface Props {
  readonly project: ProjectId;
  /** Home-page showcase: drop the label (the picker card shows it), the contribution paragraph and
   * the tab body, and link to the full case study. */
  readonly compact?: boolean;
}

/**
 * One project row. Left column: headline, summary, what we built and facts, then the active tab's
 * copy. Right column: the WAI-ARIA tabs and the demo, top-aligned so the demo sits high. The tabs
 * swap only the feature copy and its demo. Every demo renders in a slot of one fixed height
 * (--demo-h), so no project or tab outweighs another. A project with no features renders the
 * header alone: no tablist, no panel, no demo.
 */
export default function DecisionPanel({ project: projectId, compact = false }: Props) {
  const project = getProject(projectId);
  const [selected, setSelected] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const features = project.features;
  // `at` keeps the empty case typed: a project without features has no active one.
  const feature = features.at(selected) ?? features.at(0);
  const ActiveDemo = feature === undefined ? undefined : demos[feature.demo];
  const id = (part: string, index: number) => `${project.id}-${part}-${String(index)}`;

  const select = (index: number) => {
    const count = features.length;
    if (count === 0) {
      return;
    }
    const next = (index + count) % count;
    setSelected(next);
    tabs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const moves: Partial<Record<string, number>> = {
      ArrowLeft: selected - 1,
      ArrowRight: selected + 1,
      Home: 0,
      End: features.length - 1,
    };
    const target = moves[event.key];
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    select(target);
  };

  return (
    <article className={s["row"]} aria-labelledby={`${project.id}-headline`}>
      <div className={s["head"]}>
        {!compact && <p className={`label ${s["label"] ?? ""}`}>{project.label}</p>}
        <h3 id={`${project.id}-headline`}>{project.headline}</h3>
        <p className={s["summary"]}>{project.summary}</p>
        <h4 className={`label ${s["label"] ?? ""} ${s["built"] ?? ""}`}>What we built</h4>
        {!compact && <p className={s["summary"]}>{project.contribution}</p>}
        <ul className={s["facts"]}>
          {project.facts.map(fact => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        {compact && (
          <a className={`label ${s["more"] ?? ""}`} href={`/work#${project.id}`}>
            Full case study&nbsp;→
          </a>
        )}
      </div>
      {feature !== undefined && ActiveDemo !== undefined && (
        <>
          <div className={s["tabs"]} role="tablist" aria-label={`${project.name}: features`}>
            {features.map((item, index) => (
              <button
                key={item.demo}
                ref={element => {
                  tabs.current[index] = element;
                }}
                type="button"
                role="tab"
                id={id("tab", index)}
                aria-controls={id("panel", index)}
                aria-selected={index === selected}
                tabIndex={index === selected ? 0 : -1}
                className={s["tab"]}
                onClick={() => {
                  setSelected(index);
                }}
                onKeyDown={onKeyDown}
              >
                {item.tab}
              </button>
            ))}
          </div>
          {/* Every tab's copy shares one grid cell, so the tallest sets the height and switching tabs never moves the page. */}
          <div className={s["copies"]}>
            {features.map((item, index) => (
              <div
                key={item.demo}
                id={id("copy", index)}
                className={s["copy"]}
                data-active={index === selected ? "" : undefined}
                aria-hidden={index === selected ? undefined : true}
              >
                <h4>{item.title}</h4>
                {!compact && <p>{item.body}</p>}
                <p className={s["hint"]}>{item.hint}</p>
              </div>
            ))}
          </div>
          <div
            className={s["slot"]}
            role="tabpanel"
            id={id("panel", selected)}
            aria-labelledby={id("tab", selected)}
            aria-describedby={id("copy", selected)}
          >
            <ActiveDemo key={feature.demo} />
          </div>
        </>
      )}
    </article>
  );
}
