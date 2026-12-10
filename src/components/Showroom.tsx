"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Outfit } from "@/lib/outfits";

type Mode = "overview" | "focus";

const MOVE_MS = 550; // lineup movement
const TURN_MS = 260; // half of a side-flip turn

const pad = (n: number) => String(n).padStart(2, "0");

export default function Showroom({ outfits }: { outfits: Outfit[] }) {
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<Mode>("overview");
  const [sideIdx, setSideIdx] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [turning, setTurning] = useState(false);
  const lockUntil = useRef(0);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  const count = outfits.length;
  const current = outfits[active];

  const go = useCallback(
    (to: number) => {
      const now = performance.now();
      if (now < lockUntil.current || count === 0) return;
      const next = Math.max(0, Math.min(count - 1, to));
      if (next === active) return;
      lockUntil.current = now + MOVE_MS * 0.6;
      setActive(next);
      setSideIdx(0);
      setShowBack(false);
    },
    [active, count]
  );

  const flipSide = useCallback(() => {
    if (!current || current.sides.length < 2 || turning) return;
    setTurning(true);
    window.setTimeout(() => {
      setSideIdx((s) => (s + 1) % current.sides.length);
      setTurning(false);
    }, TURN_MS);
  }, [current, turning]);

  const toggleBack = useCallback(() => {
    if (!current?.sides[sideIdx]?.back) return;
    setShowBack((b) => !b);
  }, [current, sideIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); }
      else if (e.key === "Escape" && mode === "focus") setMode("overview");
      else if ((e.key === "Enter" || e.key === " ") && mode === "overview" && t === document.body) {
        e.preventDefault();
        setMode("focus");
      } else if (e.key.toLowerCase() === "f" && mode === "focus") flipSide();
      else if (e.key.toLowerCase() === "b" && mode === "focus") toggleBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, mode, go, flipSide, toggleBack]);

  // Swipe (touch, pen or mouse drag) on the stage.
  const onPointerDown = (e: React.PointerEvent) => {
    pointerStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = pointerStart.current;
    pointerStart.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      go(active + (dx < 0 ? 1 : -1));
    }
  };

  if (count === 0) {
    return (
      <main className="empty">
        <p>No outfits yet. Add a folder to <code>public/outfits/</code> (see README).</p>
      </main>
    );
  }

  const side = current.sides[sideIdx] ?? current.sides[0];

  return (
    <div className={`showroom mode-${mode}`}>
      <header className="header">
        <nav className="nav nav-left" aria-label="Primary">
          <a href="#">Shop</a>
          <a href="#">Collections</a>
          <a href="#">About</a>
        </nav>
        <a href="#" className="logo" aria-label="Choppers.LostFiles home" onClick={(e) => { e.preventDefault(); setMode("overview"); }}>
          <span className="logo-main">CHOPPERS</span>
          <span className="logo-sub">.LOSTFILES</span>
        </a>
        <nav className="nav nav-right" aria-label="Account">
          <a href="#" className="hide-sm">Search</a>
          <a href="#" className="hide-sm">Account</a>
          <a href="#">Bag (0)</a>
        </nav>
      </header>

      <main
        className="stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        aria-roledescription="carousel"
        aria-label="Outfit showroom"
      >
        <div className="big-index" aria-hidden="true">{pad(current.index)}</div>

        <div className="lineup">
          {outfits.map((o, i) => {
            const off = i - active;
            const isActive = off === 0;
            const s = isActive ? side : o.sides[0];
            return (
              <button
                key={o.slug}
                type="button"
                className={`garment ${isActive ? "is-active" : ""}`}
                style={{ ["--off" as string]: off }}
                data-abs={Math.min(Math.abs(off), 3)}
                data-dir={off < 0 ? "left" : off > 0 ? "right" : "center"}
                aria-label={isActive ? (mode === "focus" ? o.name : `Open ${o.name}`) : `Show ${o.name}`}
                aria-current={isActive ? "true" : undefined}
                tabIndex={Math.abs(off) > 2 ? -1 : 0}
                onClick={() => {
                  if (!isActive) go(i);
                  else if (mode === "overview") setMode("focus");
                }}
              >
                <span
                  className="garment-turn"
                  style={{
                    transform: isActive
                      ? `rotateY(${(showBack && mode === "focus" ? 180 : 0) + (turning ? 90 : 0)}deg)`
                      : undefined,
                  }}
                >
                  <img className="face face-front" src={s.front} alt="" draggable={false} loading={Math.abs(off) > 2 ? "lazy" : "eager"} />
                  {isActive && s.back && <img className="face face-back" src={s.back} alt="" draggable={false} />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="controls" aria-hidden={mode === "focus"}>
          <button type="button" className="arrow" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous outfit">←</button>
          <div className="counter">
            <span className="counter-name">{current.name}</span>
            <span className="counter-num">{pad(active + 1)} / {pad(count)}</span>
            <div className="dots" role="tablist" aria-label="Choose outfit">
              {outfits.map((o, i) => (
                <button
                  key={o.slug}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-label={o.name}
                  className={`dot ${i === active ? "on" : ""}`}
                  onClick={() => go(i)}
                />
              ))}
            </div>
            <button type="button" className="cta-link" onClick={() => setMode("focus")}>View the look</button>
          </div>
          <button type="button" className="arrow" onClick={() => go(active + 1)} disabled={active === count - 1} aria-label="Next outfit">→</button>
        </div>

        <aside className="focus-panel" aria-hidden={mode !== "focus"} aria-live="polite">
          <p className="eyebrow">Look {pad(current.index)}</p>
          <h1 className="title">{current.name}</h1>
          {current.tagline && <p className="tagline">{current.tagline}</p>}

          <div className="toggles">
            {current.sides.length > 1 && (
              <div className="seg" role="group" aria-label="Side">
                {current.sides.map((sd, i) => (
                  <button
                    key={sd.label ?? i}
                    type="button"
                    className={i === sideIdx ? "on" : ""}
                    aria-pressed={i === sideIdx}
                    tabIndex={mode === "focus" ? 0 : -1}
                    onClick={() => i !== sideIdx && flipSide()}
                  >
                    {sd.label ?? `Side ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
            {side.back && (
              <div className="seg" role="group" aria-label="View">
                <button type="button" className={!showBack ? "on" : ""} aria-pressed={!showBack} tabIndex={mode === "focus" ? 0 : -1} onClick={() => setShowBack(false)}>Front</button>
                <button type="button" className={showBack ? "on" : ""} aria-pressed={showBack} tabIndex={mode === "focus" ? 0 : -1} onClick={() => setShowBack(true)}>Back</button>
              </div>
            )}
          </div>

          {current.pieces.length > 0 && (
            <ul className="pieces" aria-label="Pieces in this look">
              {current.pieces.map((p) => (
                <li key={p.image + p.name}>
                  <span className="piece-img"><img src={p.image} alt="" loading="lazy" /></span>
                  <span className="piece-name">{p.name}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="focus-actions">
            <button type="button" className="cta" disabled tabIndex={mode === "focus" ? 0 : -1}>Shop the look · Coming soon</button>
            <div className="focus-nav">
              <button type="button" onClick={() => go(active - 1)} disabled={active === 0} tabIndex={mode === "focus" ? 0 : -1} aria-label="Previous outfit">←</button>
              <button type="button" onClick={() => setMode("overview")} tabIndex={mode === "focus" ? 0 : -1}>Back to lineup</button>
              <button type="button" onClick={() => go(active + 1)} disabled={active === count - 1} tabIndex={mode === "focus" ? 0 : -1} aria-label="Next outfit">→</button>
            </div>
          </div>
        </aside>
      </main>

      <footer className="wordmark" aria-hidden="true">
        <p className="concept-note">Concept preview · not a live store</p>
        <svg className="wm-one" viewBox="0 0 2834 168" preserveAspectRatio="none" role="presentation">
          <text x="0" y="164" textLength="2834" lengthAdjust="spacingAndGlyphs">CHOPPERS.LOSTFILES</text>
        </svg>
        <svg className="wm-two" viewBox="0 0 1456 360" preserveAspectRatio="none" role="presentation">
          <text x="0" y="164" textLength="1456" lengthAdjust="spacingAndGlyphs">CHOPPERS.</text>
          <text x="0" y="356" textLength="1456" lengthAdjust="spacingAndGlyphs">LOSTFILES</text>
        </svg>
      </footer>
    </div>
  );
}
