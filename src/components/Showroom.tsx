"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Outfit } from "@/lib/outfits";

type Mode = "overview" | "focus";

const MOVE_MS = 550; // lineup movement
const TURN_MS = 260; // half of a side-flip turn
const ALL = "All";

const pad = (n: number) => String(n).padStart(2, "0");

/* ---------- Tiny synthesized UI sounds (no audio files needed) ---------- */
let audioCtx: AudioContext | null = null;
function playClick(kind: "move" | "open" | "close" | "flip") {
  try {
    audioCtx ??= new AudioContext();
    const ctx = audioCtx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = { move: 520, open: 340, close: 280, flip: 660 }[kind];
    osc.type = kind === "flip" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * (kind === "close" ? 0.7 : 1.35), t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  } catch {
    /* audio not available */
  }
}

export default function Showroom({ outfits, initialSlug }: { outfits: Outfit[]; initialSlug?: string }) {
  const startIdx = Math.max(0, outfits.findIndex((o) => o.slug === initialSlug));

  const [category, setCategory] = useState(ALL);
  const [active, setActive] = useState(startIdx);
  const [mode, setMode] = useState<Mode>(initialSlug ? "focus" : "overview");
  const [sideIdx, setSideIdx] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [turning, setTurning] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [sound, setSound] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const lockUntil = useRef(0);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const zoomRef = useRef<HTMLSpanElement | null>(null);

  const categories = useMemo(() => {
    const seen: string[] = [];
    outfits.forEach((o) => o.category && !seen.includes(o.category) && seen.push(o.category));
    return seen.length > 1 ? [ALL, ...seen] : [];
  }, [outfits]);

  const list = useMemo(
    () => (category === ALL ? outfits : outfits.filter((o) => o.category === category)),
    [outfits, category]
  );

  const count = list.length;
  const current = list[Math.min(active, count - 1)];

  const sfx = useCallback((k: Parameters<typeof playClick>[0]) => sound && playClick(k), [sound]);

  // Load the saved sound preference.
  useEffect(() => {
    setSound(localStorage.getItem("sound") === "on");
  }, []);

  // Keep the address bar in sync, so any open look can be shared or bookmarked.
  useEffect(() => {
    if (!current) return;
    const path = mode === "focus" ? `/look/${current.slug}/` : "/";
    if (window.location.pathname !== path) window.history.replaceState(null, "", path);
  }, [mode, current]);

  const resetView = () => {
    setSideIdx(0);
    setShowBack(false);
    setZoom(false);
  };

  const go = useCallback(
    (to: number) => {
      const now = performance.now();
      if (now < lockUntil.current || count === 0) return;
      const next = Math.max(0, Math.min(count - 1, to));
      if (next === active) return;
      lockUntil.current = now + MOVE_MS * 0.6;
      setActive(next);
      resetView();
      sfx("move");
    },
    [active, count, sfx]
  );

  const openFocus = useCallback(() => {
    setMode("focus");
    sfx("open");
  }, [sfx]);

  const closeFocus = useCallback(() => {
    setMode("overview");
    setZoom(false);
    sfx("close");
  }, [sfx]);

  const flipSide = useCallback(() => {
    if (!current || current.sides.length < 2 || turning) return;
    setZoom(false);
    setTurning(true);
    sfx("flip");
    window.setTimeout(() => {
      setSideIdx((s) => (s + 1) % current.sides.length);
      setTurning(false);
    }, TURN_MS);
  }, [current, turning, sfx]);

  const setBack = useCallback(
    (b: boolean) => {
      if (!current?.sides[sideIdx]?.back) return;
      setZoom(false);
      setShowBack(b);
      sfx("flip");
    },
    [current, sideIdx, sfx]
  );

  const share = useCallback(async () => {
    if (!current) return;
    const url = `${window.location.origin}/look/${current.slug}/`;
    const data = { title: `${current.name} · Choppers.LostFiles`, text: current.tagline || current.name, url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast(url);
    }
    window.setTimeout(() => setToast(null), 2200);
  }, [current]);

  const chooseCategory = (c: string) => {
    if (c === category) return;
    setCategory(c);
    setActive(0);
    setMode("overview");
    resetView();
    sfx("move");
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    localStorage.setItem("sound", next ? "on" : "off");
    if (next) playClick("open");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); }
      else if (e.key === "Escape" && zoom) setZoom(false);
      else if (e.key === "Escape" && mode === "focus") closeFocus();
      else if ((e.key === "Enter" || e.key === " ") && mode === "overview" && t === document.body) {
        e.preventDefault();
        openFocus();
      } else if (e.key.toLowerCase() === "f" && mode === "focus") flipSide();
      else if (e.key.toLowerCase() === "b" && mode === "focus") setBack(!showBack);
      else if (e.key.toLowerCase() === "z" && mode === "focus") setZoom((z) => !z);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, mode, zoom, showBack, go, flipSide, setBack, openFocus, closeFocus]);

  // Swipe (touch, pen or mouse drag) on the stage. Disabled while zoomed so you can pan.
  const onPointerDown = (e: React.PointerEvent) => {
    pointerStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = pointerStart.current;
    pointerStart.current = null;
    if (!s || zoom) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(active + (dx < 0 ? 1 : -1));
  };

  // Zoom follows the pointer.
  const onZoomMove = (e: React.PointerEvent) => {
    const el = zoomRef.current;
    if (!zoom || !el) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
    el.style.setProperty("--zx", `${x}%`);
    el.style.setProperty("--zy", `${y}%`);
  };

  if (!current) {
    return (
      <main className="empty">
        <p>No outfits yet. Add a folder to <code>public/outfits/</code> (see README).</p>
      </main>
    );
  }

  const side = current.sides[sideIdx] ?? current.sides[0];
  const ft = mode === "focus" ? 0 : -1; // tab index for focus-only controls

  return (
    <div className={`showroom mode-${mode} ${zoom ? "is-zoomed" : ""}`}>
      <header className="header">
        <nav className="nav nav-left" aria-label="Primary">
          <a href="/" onClick={(e) => { e.preventDefault(); chooseCategory(ALL); }}>Shop</a>
          <a href="/showroom-3d/">Showroom 3D</a>
          <a href="#" className="hide-sm">Collections</a>
          <a href="#" className="hide-sm">About</a>
        </nav>
        <a href="/" className="logo" aria-label="Choppers.LostFiles home" onClick={(e) => { e.preventDefault(); closeFocus(); }}>
          <span className="logo-main">CHOPPERS</span>
          <span className="logo-sub">.LOSTFILES</span>
        </a>
        <nav className="nav nav-right" aria-label="Account">
          <button type="button" className="sound-btn" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? "Turn sound off" : "Turn sound on"}>
            <span className={`eq ${sound ? "on" : ""}`} aria-hidden="true"><i /><i /><i /></span>
            <span className="hide-sm">Sound {sound ? "on" : "off"}</span>
          </button>
          <a href="#" className="hide-sm">Bag (0)</a>
        </nav>
      </header>

      <main
        className="stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        aria-roledescription="carousel"
        aria-label="Outfit showroom"
      >
        {categories.length > 0 && (
          <div className="tabs" role="tablist" aria-label="Filter">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={c === category}
                className={c === category ? "on" : ""}
                onClick={() => chooseCategory(c)}
              >
                {c}
                <span className="tab-count">{c === ALL ? outfits.length : outfits.filter((o) => o.category === c).length}</span>
              </button>
            ))}
          </div>
        )}

        <div className="big-index" aria-hidden="true">{pad(current.index)}</div>

        <div className="lineup" key={category}>
          {list.map((o, i) => {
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
                aria-label={isActive ? (mode === "focus" ? (zoom ? "Zoom out" : "Zoom in") : `Open ${o.name}`) : `Show ${o.name}`}
                aria-current={isActive ? "true" : undefined}
                tabIndex={Math.abs(off) > 2 ? -1 : 0}
                onClick={() => {
                  if (!isActive) go(i);
                  else if (mode === "overview") openFocus();
                  else setZoom((z) => !z);
                }}
                onPointerMove={isActive ? onZoomMove : undefined}
              >
                <span className="garment-float">
                  <span
                    className="garment-turn"
                    style={{
                      transform: isActive
                        ? `rotateY(${(showBack && mode === "focus" ? 180 : 0) + (turning ? 90 : 0)}deg)`
                        : undefined,
                    }}
                  >
                    <span className="zoomer" ref={isActive ? zoomRef : undefined}>
                      <img className="face face-front" src={s.front} alt="" draggable={false} loading={Math.abs(off) > 2 ? "lazy" : "eager"} />
                    </span>
                    {isActive && s.back && (
                      <span className="zoomer zoomer-back">
                        <img className="face" src={s.back} alt="" draggable={false} />
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="zoom-hint" aria-hidden="true">{zoom ? "Tap to zoom out" : "Tap the piece to zoom"}</p>

        <div className="controls" aria-hidden={mode === "focus"}>
          <button type="button" className="arrow" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous outfit">←</button>
          <div className="counter">
            <span className="counter-name">{current.name}</span>
            <span className="counter-num">{pad(active + 1)} / {pad(count)}</span>
            <div className="dots" role="tablist" aria-label="Choose outfit">
              {list.map((o, i) => (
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
            <button type="button" className="cta-link" onClick={openFocus}>View the look</button>
          </div>
          <button type="button" className="arrow" onClick={() => go(active + 1)} disabled={active === count - 1} aria-label="Next outfit">→</button>
        </div>

        <aside className="focus-panel" aria-hidden={mode !== "focus"} aria-live="polite">
          <div className="eyebrow-row">
            <p className="eyebrow">{current.category ? `${current.category} · ` : ""}No. {pad(current.index)}</p>
            <button type="button" className="share-btn" onClick={share} tabIndex={ft}>
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3v12M12 3l-4.5 4.5M12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Share
            </button>
          </div>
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
                    tabIndex={ft}
                    onClick={() => i !== sideIdx && flipSide()}
                  >
                    {sd.label ?? `Side ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
            {side.back && (
              <div className="seg" role="group" aria-label="View">
                <button type="button" className={!showBack ? "on" : ""} aria-pressed={!showBack} tabIndex={ft} onClick={() => setBack(false)}>Front</button>
                <button type="button" className={showBack ? "on" : ""} aria-pressed={showBack} tabIndex={ft} onClick={() => setBack(true)}>Back</button>
              </div>
            )}
            <div className="seg" role="group" aria-label="Zoom">
              <button type="button" className={zoom ? "on" : ""} aria-pressed={zoom} tabIndex={ft} onClick={() => setZoom((z) => !z)}>
                {zoom ? "Zoom out" : "Zoom in"}
              </button>
            </div>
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
            <button type="button" className="cta" disabled tabIndex={ft}>Shop the look · Coming soon</button>
            <div className="focus-nav">
              <button type="button" onClick={() => go(active - 1)} disabled={active === 0} tabIndex={ft} aria-label="Previous outfit">←</button>
              <button type="button" onClick={closeFocus} tabIndex={ft}>Back to lineup</button>
              <button type="button" onClick={() => go(active + 1)} disabled={active === count - 1} tabIndex={ft} aria-label="Next outfit">→</button>
            </div>
          </div>
        </aside>

        {toast && <div className="toast" role="status">{toast}</div>}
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
