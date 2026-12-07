import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import type { Project } from "./content";
import { covers } from "./covers";
import { demos } from "./demos";
import b from "./demos/kit/button.module.css";
import s from "./ProjectCard.module.css";

interface Props {
  readonly project: Project;
  readonly index: number;
}

/**
 * Full-bleed showcase card. Closed: the cover art with the project's name, headline and two
 * actions. "Try the demo" slides a drawer in from the left over the art's sketch half (the
 * whole card on narrow screens). The drawer holds only the demo, its tabs and a link to the case
 * study; the finished watercolour half stays visible beside it. Remount with a new key to reset.
 */
export default function ProjectCard({ project, index }: Props) {
  const [open, setOpen] = useState(false);
  // The demo stays mounted while the drawer slides out, then unmounts so live demos stop.
  const [mounted, setMounted] = useState(false);
  const [selected, setSelected] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const toggled = useRef(false);

  const features = project.features;
  const feature = features.at(selected) ?? features.at(0);
  const ActiveDemo = feature === undefined ? undefined : demos[feature.demo];
  const id = (part: string, at?: number) => `${project.id}-${part}${at === undefined ? "" : `-${String(at)}`}`;

  // Move focus to the new state's main control, and bring the card's top back into view if it is
  // above the viewport (opening from the caption on a phone, closing after scrolling the demo).
  useEffect(() => {
    if (!toggled.current) {
      return;
    }
    (open ? closeButton : openButton).current?.focus({ preventScroll: true });
    const card = root.current;
    if (card !== null && card.getBoundingClientRect().top < 0) {
      card.scrollIntoView({ block: "start" });
    }
  }, [open]);

  const toggle = (next: boolean) => {
    toggled.current = true;
    if (next) {
      setMounted(true);
    }
    setOpen(next);
  };

  const select = (at: number) => {
    const next = (at + features.length) % features.length;
    setSelected(next);
    tabs.current[next]?.focus();
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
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

  const number = String(index + 1).padStart(2, "0");
  const cover = covers[project.id];
  const caseStudy = `/work#${project.id}`;
  const tabbed = features.length > 1;

  return (
    <div
      ref={root}
      className={s["card"]}
      data-open={open ? "" : undefined}
      style={{ "--cover-paper": cover.paper, "--cover-ink": cover.ink } as CSSProperties}
      // Point the art's hover zoom at the cursor. Written straight to the style so moves skip React.
      onPointerMove={event => {
        if (open || event.pointerType !== "mouse") {
          return;
        }
        const box = event.currentTarget.getBoundingClientRect();
        const style = event.currentTarget.style;
        style.setProperty("--zoom-x", `${String(((event.clientX - box.left) / box.width) * 100)}%`);
        style.setProperty("--zoom-y", `${String(((event.clientY - box.top) / box.height) * 100)}%`);
      }}
    >
      <img className={s["art"]} src={cover.src} alt="" width={1600} height={1000} decoding="async" loading="lazy" />
      <div className={s["caption"]} inert={open}>
        <p className={`label ${s["kicker"] ?? ""}`}>
          {project.label === project.name ? number : `${number} / ${project.label}`}
        </p>
        <h3 id={id("cover-title")} className={s["title"]}>
          {project.name}
        </h3>
        <p className={s["headline"]}>{project.headline}</p>
        <div className={s["actions"]}>
          {ActiveDemo !== undefined && (
            <button
              ref={openButton}
              type="button"
              className={`${b["button"] ?? ""} ${s["view"] ?? ""}`}
              aria-describedby={id("cover-title")}
              aria-expanded={open}
              aria-controls={id("drawer")}
              onClick={() => {
                toggle(true);
              }}
            >
              Try the demo&nbsp;
              <span className={s["arrow"]} aria-hidden="true">
                →
              </span>
            </button>
          )}
          <a className={`label ${s["study"] ?? ""}`} href={caseStudy} aria-describedby={id("cover-title")}>
            Case study&nbsp;→
          </a>
        </div>
      </div>
      {ActiveDemo !== undefined && feature !== undefined && (
        <div
          id={id("drawer")}
          className={s["drawer"]}
          role="region"
          aria-label={`${project.name} demo`}
          inert={!open}
          onTransitionEnd={event => {
            if (!open && event.target === event.currentTarget) {
              setMounted(false);
            }
          }}
        >
          {mounted && (
            <>
              <div className={s["bar"]}>
                <a className={`label ${s["link"] ?? ""}`} href={caseStudy}>
                  Full case study&nbsp;→
                </a>
                <button
                  ref={closeButton}
                  type="button"
                  className={`label ${s["link"] ?? ""}`}
                  onClick={() => {
                    toggle(false);
                  }}
                >
                  Close&nbsp;×
                </button>
              </div>
              {tabbed && (
                <div className={s["tabs"]} role="tablist" aria-label={`${project.name}: demos`}>
                  {features.map((item, at) => (
                    <button
                      key={item.demo}
                      ref={element => {
                        tabs.current[at] = element;
                      }}
                      type="button"
                      role="tab"
                      id={id("tab", at)}
                      aria-controls={id("demo")}
                      aria-selected={at === selected}
                      tabIndex={at === selected ? 0 : -1}
                      className={s["tab"]}
                      onClick={() => {
                        setSelected(at);
                      }}
                      onKeyDown={onTabKey}
                    >
                      {item.tab}
                    </button>
                  ))}
                </div>
              )}
              <div
                id={id("demo")}
                className={s["slot"]}
                role={tabbed ? "tabpanel" : "group"}
                aria-labelledby={tabbed ? id("tab", selected) : undefined}
                aria-label={tabbed ? undefined : feature.tab}
              >
                <ActiveDemo key={feature.demo} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
