"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import { onFrame, onTier, stageState } from "@/lib/stage";
import { ArrowRight, Glyph } from "@/components/ui/Icons";

/**
 * Interactive ecosystem. On capable desktops the six nodes are real 3D objects
 * in the WebGL stage; the HTML buttons below are projected onto them every frame
 * so they stay keyboard- and screen-reader-accessible. Elsewhere the same data
 * renders as an accessible list.
 */
export default function Ecosystem() {
  const { ecosystem } = site;
  const [mode, setMode] = useState<"orbit" | "list">("list");
  const [active, setActive] = useState<number>(-1);
  const [selected, setSelected] = useState<number>(-1);
  const nodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const decide = () => {
      const gl = stageState.tier === "high" || stageState.tier === "low";
      setMode(gl && window.innerWidth >= 900 && window.matchMedia("(hover: hover)").matches ? "orbit" : "list");
    };
    decide();
    const off = onTier(decide);
    window.addEventListener("resize", decide);
    return () => { off(); window.removeEventListener("resize", decide); };
  }, []);

  // keep the buttons glued to the rendered nodes
  useEffect(() => {
    if (mode !== "orbit") return;
    return onFrame(() => {
      const inScene = Math.abs(stageState.scene - 2) < 0.08 && stageState.target === 2;
      sectionRef.current?.setAttribute("data-live", String(inScene));
      stageState.screen.forEach((s, i) => {
        const el = nodeRefs.current[i];
        if (!el) return;
        const front = s.depth < 5.5;
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
        el.dataset.side = s.x > window.innerWidth / 2 ? "right" : "left";
        el.dataset.front = String(front);
        el.style.zIndex = String(Math.round(100 - s.depth * 10));
      });
    });
  }, [mode]);

  useEffect(() => {
    stageState.active = active;
    stageState.hoverPause = active >= 0 || selected >= 0;
  }, [active, selected]);

  useEffect(() => () => { stageState.active = -1; stageState.hoverPause = false; }, []);

  useEffect(() => {
    if (selected < 0) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const close = () => {
    const i = selected;
    setSelected(-1);
    setActive(-1);
    nodeRefs.current[i]?.focus();
  };

  const node = selected >= 0 ? ecosystem.nodes[selected] : null;

  return (
    <section id="ecosystem" ref={sectionRef} className="eco" data-scene="2" data-mode={mode} aria-labelledby="eco-title">
      <div className="eco__sticky">
        <div className="shell eco__head">
          <p className="eyebrow" data-reveal><span className="dot" aria-hidden="true" /> {ecosystem.eyebrow}</p>
          <h2 id="eco-title" className="eco__title" data-reveal>{ecosystem.title}</h2>
          <p className="eco__intro" data-reveal>{ecosystem.intro}</p>
        </div>

        {mode === "orbit" && (
          <div className="eco__orbit">
            <p className="eco__center" aria-hidden="true">
              <span>{ecosystem.center}</span>
            </p>
            <ul className="eco__nodes" aria-label="Gloma business areas">
              {ecosystem.nodes.map((n, i) => (
                <li key={n.id}>
                  <button
                    ref={(el) => { nodeRefs.current[i] = el; }}
                    className="eco__node"
                    data-active={active === i || selected === i}
                    aria-expanded={selected === i}
                    aria-controls="eco-panel"
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => selected < 0 && setActive(-1)}
                    onFocus={() => setActive(i)}
                    onBlur={() => selected < 0 && setActive(-1)}
                    onClick={() => { setSelected(i); setActive(i); }}
                  >
                    <span className="eco__node-hit" aria-hidden="true" />
                    <span className="eco__node-label">
                      <span className="eco__node-index">{String(i + 1).padStart(2, "0")}</span>
                      {n.label}
                    </span>
                    <span className="eco__node-desc">{n.description}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="eco__hint" aria-hidden="true">Hover or tab through the nodes · Select to open</p>
          </div>
        )}

        {mode === "orbit" && (
          <div
            id="eco-panel"
            ref={panelRef}
            className="eco__panel"
            role="dialog"
            aria-modal="false"
            aria-label={node ? node.label : "Business area details"}
            tabIndex={-1}
            data-open={!!node}
            hidden={!node}
          >
            {node && (
              <>
                <div className="eco__panel-top">
                  <span className="eco__panel-glyph"><Glyph id={node.id} size={26} /></span>
                  <button className="eco__panel-close" onClick={close}>Close<span className="visually-hidden"> {node.label} details</span></button>
                </div>
                <p className="eyebrow">Node {String(selected + 1).padStart(2, "0")} / 06</p>
                <h3>{node.label}</h3>
                <p>{node.description}</p>
                <a className="link-arrow" href={node.href} onClick={() => setSelected(-1)}>
                  {node.linkLabel} <ArrowRight size={14} />
                </a>
              </>
            )}
          </div>
        )}

        {mode === "list" && (
          <ol className="eco__list shell">
            <li className="eco__list-core" aria-hidden="true"><span>{ecosystem.center}</span></li>
            {ecosystem.nodes.map((n, i) => (
              <li key={n.id} className="eco__item" data-reveal>
                <details>
                  <summary>
                    <span className="eco__item-index">{String(i + 1).padStart(2, "0")}</span>
                    <span className="eco__item-glyph"><Glyph id={n.id} /></span>
                    <span className="eco__item-label">{n.label}</span>
                    <span className="eco__item-plus" aria-hidden="true" />
                  </summary>
                  <div className="eco__item-body">
                    <p>{n.description}</p>
                    <a className="link-arrow" href={n.href}>{n.linkLabel} <ArrowRight size={14} /></a>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
