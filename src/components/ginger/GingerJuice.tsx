"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./ginger.css";
import { FLAVORS, PRODUCTS, PAYMENTS, DELIVERY, MAX_QTY, buildSlots, money, type FlavorId, type Slot } from "./data";

type Cart = Record<string, number>;
type Placed = { code: string; total: number; slot: string; kind: "pickup" | "delivery"; pay: string; items: string[] };

export default function GingerJuice() {
  const [fi, setFi] = useState(0);
  const flavor = FLAVORS[fi];
  const [paused, setPaused] = useState(false);
  const [cart, setCart] = useState<Cart>({});
  const [toast, setToast] = useState<string | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  // Auto-cycle the hero flavors until someone interacts.
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setFi((i) => (i + 1) % FLAVORS.length), 6500);
    return () => clearInterval(t);
  }, [paused]);

  // Mouse parallax for the floating ingredients.
  useEffect(() => {
    const el = heroRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", String((e.clientX - r.left) / r.width - 0.5));
      el.style.setProperty("--my", String((e.clientY - r.top) / r.height - 0.5));
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);

  const pick = (i: number) => {
    setPaused(true);
    setFi((i + FLAVORS.length) % FLAVORS.length);
  };

  const add = useCallback((id: string, n = 1) => {
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(MAX_QTY, (c[id] || 0) + n)) }));
    if (n > 0) {
      const p = PRODUCTS.find((x) => x.id === id)!;
      setToast(`Added ${p.name}, ${p.size}`);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const t = flavor.theme;

  return (
    <div
      className="gj"
      style={{
        ["--f-bg" as string]: t.bg,
        ["--f-bg2" as string]: t.bg2,
        ["--f-word" as string]: t.word,
        ["--f-accent" as string]: t.accent,
        ["--f-liquid" as string]: t.liquid,
        ["--f-ink" as string]: t.ink,
      }}
    >
      <header className="gj-top">
        <a href="#top" className="gj-brand" aria-label="Amy's Juice, home">
          <span className="gj-brand-amy">Amy&rsquo;s</span>
          <span className="gj-brand-sub">Ginger &amp; Bissap</span>
        </a>
        <nav className="gj-nav" aria-label="Sections">
          {FLAVORS.map((f, i) => (
            <button key={f.id} className={i === fi ? "on" : ""} onClick={() => { pick(i); heroRef.current?.scrollIntoView({ behavior: "smooth" }); }}>
              {f.word}
            </button>
          ))}
          <a href="#inside">what&rsquo;s inside</a>
          <a href="#story">our story</a>
        </nav>
        <a href="#order" className="gj-bag">
          Order <span className="gj-bag-n" aria-label={`${count} items in bag`}>{count}</span>
        </a>
      </header>

      {/* ---------- HERO ---------- */}
      <section id="top" ref={heroRef} className="gj-hero" aria-roledescription="carousel" aria-label="Flavors">
        <div className="gj-hero-bg" />
        {FLAVORS.map((f, i) => (
          <div key={f.id} className={`gj-slide ${i === fi ? "on" : ""}`} aria-hidden={i !== fi}>
            <h1 className="gj-word" aria-label={f.name}>
              {f.word.split("").map((ch, k) => (
                <span key={k} style={{ transitionDelay: `${k * 40}ms` }}>{ch}</span>
              ))}
            </h1>
            {f.floaters.map((fl, k) => (
              <img
                key={k}
                src={fl.img}
                alt=""
                className="gj-float"
                style={{
                  left: `${fl.x}%`,
                  top: `${fl.y}%`,
                  width: `${fl.w}vmin`,
                  ["--r" as string]: `${fl.r}deg`,
                  ["--d" as string]: fl.depth,
                  animationDelay: `${-k * 1.3}s`,
                  transitionDelay: `${120 + k * 60}ms`,
                }}
              />
            ))}
            <img src={f.bottle} alt={`${f.name} bottle`} className="gj-bottle" />
          </div>
        ))}

        <div className="gj-hero-foot">
          <div className="gj-hero-copy">
            <p className="gj-kicker">{fi + 1} / {FLAVORS.length} &middot; {flavor.tagline}</p>
            <p className="gj-blurb">{flavor.blurb}</p>
            <div className="gj-hero-actions">
              <button className="gj-btn" onClick={() => add(`${flavor.id}-16`)}>Add 16 oz &middot; $8</button>
              <button className="gj-btn ghost" onClick={() => add(`${flavor.id}-32`)}>32 oz &middot; $14</button>
            </div>
          </div>
          <div className="gj-hero-right">
            <a href="#inside" className="gj-scroll">see what&rsquo;s inside &darr;</a>
            <div className="gj-arrows">
              <button aria-label="Previous flavor" onClick={() => pick(fi - 1)}>&larr;</button>
              <button aria-label="Next flavor" onClick={() => pick(fi + 1)}>&rarr;</button>
            </div>
          </div>
        </div>
      </section>

      <div className="gj-ticker" aria-hidden>
        <div>
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k}>
              made fresh in small batches <i>✦</i> ginger &amp; lemon <i>✦</i> bissap &amp; vanilla <i>✦</i> pickup wed &amp; sat <i>✦</i> delivery sundays <i>✦</i> free delivery over $40 <i>✦</i>{" "}
            </span>
          ))}
        </div>
      </div>

      <Inside />
      <Story />
      <Shelf onAdd={add} />
      <How />
      <Order cart={cart} add={add} clear={() => setCart({})} />

      <footer className="gj-foot">
        <div className="gj-foot-logos">
          <img src="/ginger-juice/img/ginger-logo-gold.jpg" alt="Amy's Ginger Juice logo" />
          <img src="/ginger-juice/img/bissap-logo-gold.jpg" alt="Amy's Bissap Juice logo" />
        </div>
        <p>Homemade in small batches. Concept demo, no real orders are placed.</p>
      </footer>

      <div className={`gj-toast ${toast ? "on" : ""}`} role="status" aria-live="polite">
        {toast} <a href="#order">View order</a>
      </div>
    </div>
  );
}

/* ---------- WHAT'S INSIDE: bottle fills as ingredients drop in ---------- */
function Inside() {
  const [fid, setFid] = useState<FlavorId>("ginger");
  const [run, setRun] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const f = FLAVORS.find((x) => x.id === fid)!;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setRun((r) => (r === 0 ? 1 : r)); }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const choose = (id: FlavorId) => { setFid(id); setRun((r) => r + 1); };

  return (
    <section id="inside" ref={ref} className={`gj-inside ${run ? "run" : ""}`} data-flavor={fid}>
      <div className="gj-inside-copy">
        <p className="gj-eyebrow">what&rsquo;s inside</p>
        <h2>Nothing you<br />wouldn&rsquo;t find in<br /><em>Amy&rsquo;s kitchen.</em></h2>
        <div className="gj-tabs" role="tablist">
          {FLAVORS.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === fid} className={x.id === fid ? "on" : ""} onClick={() => choose(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
        <ol className="gj-ing" key={`l${run}${fid}`}>
          {f.ingredients.map((g, k) => (
            <li key={g.name} style={{ animationDelay: `${0.3 + k * 0.45}s` }}>
              <strong>{g.name}</strong>
              <span>{g.note}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="gj-jar" key={`j${run}${fid}`}>
        {f.ingredients.filter((g) => g.img).map((g, k) => (
          <img key={k} src={g.img} alt="" className="gj-drop" style={{ animationDelay: `${0.3 + k * 0.45}s`, left: `${28 + k * 22}%` }} />
        ))}
        <svg viewBox="0 0 200 420" className="gj-jar-svg" aria-label={`${f.name} bottle filling up`}>
          <defs>
            <clipPath id="gj-bottle-clip">
              <path d="M70 18h60v34c0 8 22 18 30 38 6 16 8 30 8 52v236c0 22-12 34-34 34H66c-22 0-34-12-34-34V142c0-22 2-36 8-52 8-20 30-30 30-38z" />
            </clipPath>
          </defs>
          <g clipPath="url(#gj-bottle-clip)">
            <rect x="0" y="0" width="200" height="420" fill="rgba(255,255,255,.55)" />
            <g className="gj-fill">
              <path className="gj-wave" d="M-200 10 q25 -12 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V500 H-200z" fill={f.theme.liquid} />
            </g>
          </g>
          <path d="M70 18h60v34c0 8 22 18 30 38 6 16 8 30 8 52v236c0 22-12 34-34 34H66c-22 0-34-12-34-34V142c0-22 2-36 8-52 8-20 30-30 30-38z" fill="none" stroke="currentColor" strokeWidth="3" />
          <rect x="66" y="2" width="68" height="22" rx="5" fill="#141414" />
        </svg>
        <span className="gj-jar-tag">{fid === "ginger" ? "100% natural" : "keep refrigerated"}</span>
      </div>
    </section>
  );
}

/* ---------- STORY ---------- */
function Story() {
  return (
    <section id="story" className="gj-story">
      <div className="gj-story-photos">
        <img src="/ginger-juice/img/ginger-scene.jpg" alt="Amy's Ginger Juice bottle with fresh ginger root" />
        <img src="/ginger-juice/img/bissap-scene.jpg" alt="Amy's Bissap Juice bottle with hibiscus flowers" />
      </div>
      <div className="gj-story-copy">
        <p className="gj-eyebrow">our story</p>
        <h2>Made by hand.<br /><em>One small batch at a time.</em></h2>
        <p>
          Amy makes every bottle by hand, in small batches. Ginger that bites back, brightened with lemon.
          Bissap steeped deep red with a hint of vanilla. Each batch is made fresh for the week&rsquo;s pickup and delivery windows.
        </p>
        <div className="gj-story-logos">
          <img src="/ginger-juice/img/ginger-logo.jpg" alt="Amy's Ginger Juice label art" />
          <img src="/ginger-juice/img/bissap-logo.jpg" alt="Amy's Bissap Juice label art" />
        </div>
      </div>
    </section>
  );
}

/* ---------- SHELF ---------- */
function Shelf({ onAdd }: { onAdd: (id: string) => void }) {
  return (
    <section className="gj-shelf">
      <p className="gj-eyebrow">the lineup</p>
      <h2>One shelf, <em>two colours.</em></h2>
      <div className="gj-shelf-row">
        {FLAVORS.map((f) => (
          <article key={f.id} className={`gj-card ${f.id}`}>
            <div className="gj-card-stage">
              <img src={f.bottle} alt={`${f.name} bottle`} />
            </div>
            <h3>{f.name}</h3>
            <p>{f.blurb}</p>
            <div className="gj-card-buy">
              <button onClick={() => onAdd(`${f.id}-16`)}>16 oz <b>$8</b></button>
              <button onClick={() => onAdd(`${f.id}-32`)}>32 oz <b>$14</b></button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------- HOW IT WORKS ---------- */
function How() {
  const steps = [
    ["Pick your juice", "Ginger, bissap, or both. 16 oz or 32 oz bottles."],
    ["Pick a time", "Pickup Wednesdays 5–7pm or Saturdays 10am–1pm. Local delivery Sundays 12–4pm."],
    ["Pay your way", "Cash App, Venmo, Zelle, PayPal, cash, or card."],
    ["Drink it cold", "Made fresh for your window. Keep refrigerated and shake before pouring."],
  ];
  return (
    <section className="gj-how">
      <p className="gj-eyebrow">how it works</p>
      <ol>
        {steps.map(([h, p], k) => (
          <li key={h}>
            <span className="gj-how-n">0{k + 1}</span>
            <h3>{h}</h3>
            <p>{p}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- ORDER ---------- */
function Order({ cart, add, clear }: { cart: Cart; add: (id: string, n?: number) => void; clear: () => void }) {
  const [kind, setKind] = useState<"pickup" | "delivery">("pickup");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState<string | null>(null);
  const [pay, setPay] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", zip: "", notes: "" });
  const [err, setErr] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);

  useEffect(() => { setSlots(buildSlots(kind)); setSlot(null); }, [kind]);

  const sub = useMemo(() => PRODUCTS.reduce((s, p) => s + (cart[p.id] || 0) * p.price, 0), [cart]);
  const fee = kind === "delivery" && sub > 0 && sub < DELIVERY.freeOver ? DELIVERY.fee : 0;
  const total = sub + fee;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem =
      sub === 0 ? "Add at least one bottle." :
      !slot ? `Pick a ${kind} time.` :
      !form.name.trim() ? "Add your name." :
      form.phone.replace(/\D/g, "").length < 10 ? "Add a phone number so Amy can reach you." :
      kind === "delivery" && (!form.address.trim() || !/^\d{5}$/.test(form.zip.trim())) ? "Add your delivery address and 5-digit ZIP." :
      !pay ? "Choose how you'll pay." : null;
    setErr(problem);
    if (problem) return;
    const code = "GJ-" + Math.random().toString(36).slice(2, 7).toUpperCase();
    const s = slots.find((x) => x.id === slot)!;
    setPlaced({
      code, total, kind, slot: s.label, pay: PAYMENTS.find((p) => p.id === pay)!.label,
      items: PRODUCTS.filter((p) => cart[p.id]).map((p) => `${cart[p.id]} × ${p.name}, ${p.size}`),
    });
  };

  const reset = () => { setPlaced(null); clear(); setSlot(null); setPay(null); setErr(null); };

  return (
    <section id="order" className="gj-order">
      <div className="gj-order-head">
        <p className="gj-eyebrow">order for this week</p>
        <h2>Fresh bottles,<br /><em>your window.</em></h2>
        <p className="gj-demo-note">Demo: this walks through the real ordering flow, but nothing is sent or charged.</p>
      </div>

      <form className="gj-form" onSubmit={submit} noValidate>
        <fieldset>
          <legend><span>1</span> Your juice</legend>
          <div className="gj-lines">
            {PRODUCTS.map((p) => (
              <div key={p.id} className={`gj-line ${p.flavor}`}>
                <img src={FLAVORS.find((f) => f.id === p.flavor)!.bottle} alt="" />
                <div>
                  <strong>{p.name}</strong>
                  <span>{p.size} &middot; {money(p.price)}</span>
                </div>
                <div className="gj-qty">
                  <button type="button" aria-label={`Remove one ${p.name} ${p.size}`} onClick={() => add(p.id, -1)} disabled={!cart[p.id]}>−</button>
                  <output>{cart[p.id] || 0}</output>
                  <button type="button" aria-label={`Add one ${p.name} ${p.size}`} onClick={() => add(p.id, 1)}>+</button>
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend><span>2</span> Pickup or delivery</legend>
          <div className="gj-toggle">
            {(["pickup", "delivery"] as const).map((k) => (
              <label key={k} className={kind === k ? "on" : ""}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                {k === "pickup" ? "Pickup" : "Local delivery"}
              </label>
            ))}
          </div>
          <p className="gj-hint">
            {kind === "pickup"
              ? "Pickup address is sent with your order confirmation."
              : `Delivery is ${money(DELIVERY.fee)}, free on orders of ${money(DELIVERY.freeOver)} or more.`}
          </p>
          {kind === "delivery" && (
            <div className="gj-grid2">
              <label className="gj-field">Delivery address<input value={form.address} onChange={set("address")} autoComplete="street-address" placeholder="Street, apt, city" /></label>
              <label className="gj-field">ZIP code<input value={form.zip} onChange={set("zip")} inputMode="numeric" maxLength={5} autoComplete="postal-code" /></label>
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend><span>3</span> Pick a time</legend>
          <div className="gj-slots">
            {slots.map((s) => (
              <button type="button" key={s.id} disabled={s.left === 0} className={slot === s.id ? "on" : ""} onClick={() => setSlot(s.id)}>
                <strong>{s.day}</strong>
                <span>{s.time}</span>
                <small>{s.left ? `${s.left} spots left` : "Full"}</small>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend><span>4</span> Your details</legend>
          <div className="gj-grid2">
            <label className="gj-field">Name<input value={form.name} onChange={set("name")} autoComplete="name" /></label>
            <label className="gj-field">Phone<input value={form.phone} onChange={set("phone")} type="tel" autoComplete="tel" /></label>
          </div>
          <label className="gj-field"><span>Email <em>(optional, for a receipt)</em></span><input value={form.email} onChange={set("email")} type="email" autoComplete="email" /></label>
          <label className="gj-field"><span>Notes <em>(optional)</em></span><textarea value={form.notes} onChange={set("notes")} rows={2} maxLength={500} /></label>
        </fieldset>

        <fieldset>
          <legend><span>5</span> How you&rsquo;ll pay</legend>
          <div className="gj-pay">
            {PAYMENTS.map((p) => (
              <label key={p.id} className={pay === p.id ? "on" : ""}>
                <input type="radio" name="pay" value={p.id} checked={pay === p.id} onChange={() => setPay(p.id)} />
                {p.label}
              </label>
            ))}
          </div>
          {pay && pay !== "cash" && pay !== "card" && (
            <p className="gj-hint">After you order, send the total to Amy&rsquo;s {PAYMENTS.find((p) => p.id === pay)!.label} and put your order code in the note.</p>
          )}
          {pay === "card" && <p className="gj-hint">You&rsquo;ll go to a secure card checkout (Apple Pay and Google Pay work too).</p>}
        </fieldset>

        <aside className="gj-sum">
          <div><span>Subtotal</span><span>{money(sub)}</span></div>
          {kind === "delivery" && <div><span>Delivery</span><span>{sub && !fee ? "Free" : money(fee)}</span></div>}
          <div className="gj-sum-total"><span>Total</span><span>{money(total)}</span></div>
          {err && <p className="gj-err" role="alert">{err}</p>}
          <button type="submit" className="gj-btn block">Place order &middot; {money(total)}</button>
        </aside>
      </form>

      {placed && (
        <div className="gj-modal" role="dialog" aria-modal="true" aria-labelledby="gj-done-h" onClick={reset}>
          <div className="gj-modal-card" onClick={(e) => e.stopPropagation()}>
            <p className="gj-eyebrow">order placed (demo)</p>
            <h3 id="gj-done-h">Thank you! Your code is <b>{placed.code}</b></h3>
            <ul>{placed.items.map((i) => <li key={i}>{i}</li>)}</ul>
            <p><strong>{placed.kind === "pickup" ? "Pickup" : "Delivery"}:</strong> {placed.slot}</p>
            <p><strong>Total:</strong> {money(placed.total)} via {placed.pay}</p>
            <p className="gj-hint">
              {placed.pay === "Cash at pickup"
                ? "Pay with cash when you get your juice."
                : placed.pay.startsWith("Card")
                  ? "In the live site you'd go to card checkout now."
                  : `Send ${money(placed.total)} on ${placed.pay} with ${placed.code} in the note. Amy marks it paid when it arrives.`}
            </p>
            <button className="gj-btn block" onClick={reset}>Done</button>
          </div>
        </div>
      )}
    </section>
  );
}
