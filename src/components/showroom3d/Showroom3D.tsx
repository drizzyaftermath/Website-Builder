"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Outfit } from "@/lib/outfits";
import type { GalleryEngine } from "./engine";
import "./showroom3d.css";

const ALL = "All";
const BASE = "/showroom-3d";
const pad = (n: number) => String(n).padStart(2, "0");

/* Tiny synthesized UI sounds, same feel as the first showroom. */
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

export default function Showroom3D({ outfits, initialSlug }: { outfits: Outfit[]; initialSlug?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GalleryEngine | null>(null);
  const initialIdx = outfits.findIndex((o) => o.slug === initialSlug);

  const [category, setCategory] = useState(ALL);
  const [active, setActive] = useState<number | null>(null);
  const [sideIdx, setSideIdx] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [sound, setSound] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const sfx = useCallback((k: Parameters<typeof playClick>[0]) => soundRef.current && playClick(k), []);

  const categories = useMemo(() => {
    const seen: string[] = [];
    outfits.forEach((o) => o.category && !seen.includes(o.category) && seen.push(o.category));
    return seen.length > 1 ? [ALL, ...seen] : [];
  }, [outfits]);

  /** Indices (into outfits) of the pieces on show. */
  const list = useMemo(
    () => outfits.map((o, i) => (category === ALL || o.category === category ? i : -1)).filter((i) => i >= 0),
    [outfits, category]
  );

  // Start the 3D engine (loaded on demand so the first showroom never ships three.js).
  useEffect(() => {
    let disposed = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const probe = document.createElement("canvas");
    if (!probe.getContext("webgl2") && !probe.getContext("webgl")) {
      setNoGl(true);
      return;
    }
    import("./engine").then(({ GalleryEngine }) => {
      if (disposed) return;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const lowPower = window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      const engine = new GalleryEngine(
        canvas,
        outfits.map((o) => ({ sides: o.sides.map((s) => ({ front: s.front, back: s.back })) })),
        {
          onProgress: (p) => setProgress(p),
          onReady: () => setReady(true),
          onPick: (i) => {
            setActive(i);
            sfx(i === null ? "close" : "open");
          },
          onHover: (i, x, y) => setHover(i === null ? null : { i, x, y }),
          onFacing: (b) => setShowBack(b),
        },
        { reducedMotion, lowPower }
      );
      engineRef.current = engine;
      engine.setVisible(outfits.map((_, i) => i));
      if (initialIdx >= 0) {
        engine.focus(initialIdx);
        setActive(initialIdx);
      }
    });
    return () => {
      disposed = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSound(localStorage.getItem("sound") === "on");
  }, []);

  // Keep the engine in step with the UI.
  useEffect(() => engineRef.current?.setVisible(list), [list]);
  useEffect(() => {
    engineRef.current?.focus(active);
    setSideIdx(0);
    setShowBack(false);
    setZoom(false);
    setHover(null);
  }, [active]);
  useEffect(() => engineRef.current?.setZoom(zoom), [zoom]);

  // Address bar: every open piece has its own link.
  useEffect(() => {
    const path = active !== null && outfits[active] ? `${BASE}/look/${outfits[active].slug}/` : `${BASE}/`;
    if (window.location.pathname !== path) window.history.replaceState(null, "", path);
  }, [active, outfits]);

  const current = active !== null ? outfits[active] : null;
  const pos = active !== null ? list.indexOf(active) : -1;

  const go = useCallback(
    (step: number) => {
      if (list.length === 0) return;
      const next = pos < 0 ? (step > 0 ? 0 : list.length - 1) : (pos + step + list.length) % list.length;
      setActive(list[next]);
      sfx("move");
    },
    [list, pos, sfx]
  );

  const close = useCallback(() => {
    setActive(null);
    sfx("close");
  }, [sfx]);

  const flipSide = useCallback(() => {
    if (!current || active === null || current.sides.length < 2) return;
    const next = (sideIdx + 1) % current.sides.length;
    setSideIdx(next);
    setShowBack(false);
    engineRef.current?.setSide(active, next);
    sfx("flip");
  }, [current, active, sideIdx, sfx]);

  const chooseSide = (i: number) => {
    if (i !== sideIdx) flipSide();
  };

  const setBack = useCallback(
    (b: boolean) => {
      if (!current) return;
      engineRef.current?.setBack(b);
      setShowBack(b);
      sfx("flip");
    },
    [current, sfx]
  );

  const share = useCallback(async () => {
    if (!current) return;
    const url = `${window.location.origin}${BASE}/look/${current.slug}/`;
    const data = { title: `${current.name} · Choppers.LostFiles 3D`, text: current.tagline || current.name, url };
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
    if (active !== null && c !== ALL && outfits[active]?.category !== c) setActive(null);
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
      const k = e.key.toLowerCase();
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "Escape" && zoom) setZoom(false);
      else if (e.key === "Escape" && active !== null) close();
      else if (e.key === "Enter" && active === null && t === document.body) { e.preventDefault(); go(1); }
      else if (k === "f" && active !== null) flipSide();
      else if (k === "b" && active !== null) setBack(!showBack);
      else if (k === "z" && active !== null) setZoom((z) => !z);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close, flipSide, setBack, showBack, zoom, active]);

  if (outfits.length === 0) {
    return (
      <main className="s3d s3d-empty">
        <p>No outfits yet. Add a folder to <code>public/outfits-3d/</code> (see README).</p>
      </main>
    );
  }

  const side = current ? current.sides[sideIdx] ?? current.sides[0] : null;
  const hoverOutfit = hover ? outfits[hover.i] : null;

  return (
    <div className={`s3d ${current ? "is-focus" : ""} ${ready ? "is-ready" : ""}`}>
      <canvas ref={canvasRef} className="s3d-canvas" aria-label="3D showroom. Use the arrow keys to browse pieces." />

      <header className="s3d-header">
        <nav className="s3d-nav" aria-label="Primary">
          <a href="/">Classic<span className="s3d-hide-sm"> showroom</span></a>
        </nav>
        <a
          href={`${BASE}/`}
          className="s3d-logo"
          aria-label="Choppers.LostFiles 3D home"
          onClick={(e) => { e.preventDefault(); if (active !== null) close(); }}
        >
          <span className="s3d-logo-main">CHOPPERS</span>
          <span className="s3d-logo-sub">.LOSTFILES · 3D</span>
        </a>
        <nav className="s3d-nav s3d-nav-right" aria-label="Settings">
          <button type="button" className="s3d-sound" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? "Turn sound off" : "Turn sound on"}>
            <span className={`s3d-eq ${sound ? "on" : ""}`} aria-hidden="true"><i /><i /><i /></span>
            <span className="s3d-hide-sm">Sound {sound ? "on" : "off"}</span>
          </button>
        </nav>
      </header>

      {categories.length > 0 && (
        <div className="s3d-tabs" role="tablist" aria-label="Filter">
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
              <span className="s3d-tab-count">{c === ALL ? outfits.length : outfits.filter((o) => o.category === c).length}</span>
            </button>
          ))}
        </div>
      )}

      {hoverOutfit && hover && (
        <div className="s3d-hover" style={{ left: hover.x, top: hover.y }} aria-hidden="true">
          <span>{pad(list.indexOf(hover.i) + 1)}</span> {hoverOutfit.name}
        </div>
      )}

      <div className="s3d-hint" aria-hidden={!!current}>
        <span className="s3d-hide-sm">Drag or scroll to look around · click a piece to take it off the rail</span>
        <span className="s3d-show-sm">Drag to look around · tap a piece</span>
        <div className="s3d-hint-nav">
          <button type="button" onClick={() => go(-1)} aria-label="Previous piece">←</button>
          <span>{pad(list.length)} pieces</span>
          <button type="button" onClick={() => go(1)} aria-label="Next piece">→</button>
        </div>
      </div>

      {current && side && (
        <aside className="s3d-panel" aria-live="polite">
          <div className="s3d-count">
            {pad(pos + 1)} <span>/ {pad(list.length)}</span>
            {current.category && <em>{current.category}</em>}
          </div>
          <h1 className="s3d-name">{current.name}</h1>
          {current.tagline && <p className="s3d-tagline">{current.tagline}</p>}

          <div className="s3d-controls">
            {current.sides.length > 1 && (
              <div className="s3d-seg" role="group" aria-label="Side">
                {current.sides.map((s, i) => (
                  <button key={i} type="button" className={i === sideIdx ? "on" : ""} onClick={() => chooseSide(i)}>
                    {s.label ?? `Side ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
            <div className="s3d-seg" role="group" aria-label="View">
              <button type="button" className={!showBack ? "on" : ""} onClick={() => setBack(false)}>Front</button>
              <button type="button" className={showBack ? "on" : ""} onClick={() => setBack(true)}>Back</button>
            </div>
          </div>
          {!side.back && <p className="s3d-note">No back photo yet, so the back is a mirrored preview.</p>}

          {current.pieces.length > 0 && (
            <div className="s3d-pieces">
              <div className="s3d-label">The look</div>
              <ul>
                {current.pieces.map((p) => (
                  <li key={p.image} title={p.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.name} loading="lazy" />
                    <span>{p.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="s3d-actions">
            <button type="button" onClick={() => go(-1)} aria-label="Previous piece" className="s3d-round">←</button>
            <button type="button" onClick={() => go(1)} aria-label="Next piece" className="s3d-round">→</button>
            <button type="button" onClick={() => setZoom((z) => !z)} className="s3d-text-btn" aria-pressed={zoom}>{zoom ? "Zoom out" : "Zoom in"}</button>
            <button type="button" onClick={share} className="s3d-text-btn">Share</button>
            <button type="button" onClick={close} className="s3d-text-btn">Back to room</button>
          </div>
          <p className="s3d-drag">Drag the piece to spin it</p>
        </aside>
      )}

      <div className={`s3d-loader ${ready || noGl ? "done" : ""}`} aria-hidden={ready}>
        <div className="s3d-loader-logo">CHOPPERS<span>.LOSTFILES</span></div>
        <div className="s3d-bar"><i style={{ transform: `scaleX(${progress})` }} /></div>
        <div className="s3d-loader-text">Opening the doors · {Math.round(progress * 100)}%</div>
      </div>

      {noGl && (
        <div className="s3d-nogl">
          <p>This browser can&apos;t show 3D.</p>
          <a href="/">Open the classic showroom</a>
        </div>
      )}

      <p className="s3d-disclaimer">Concept preview · not a live store</p>
      {toast && <div className="s3d-toast" role="status">{toast}</div>}
    </div>
  );
}
