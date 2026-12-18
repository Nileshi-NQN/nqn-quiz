/* NQN-Quiz – Gameify-Modus (standardmässig AUS).
 * XP für alles Gelernte, Level, Kombo-Multiplikator, XP-Kugeln, Sound, Einstellungen
 * und Verzauberungs-Tisch für Flugzeugbilder. Stand pro Nutzer in progress._game
 * (wird mit dem normalen Fortschritt über Supabase synchronisiert).
 * Bilder/Sounds liegen in der Supabase-Tabelle "medien" (nur für Freigeschaltete). */
"use strict";
(function () {
  /* ---------------- Zustand ---------------- */
  const DEF = { on: false, xp: 0, set: { bar: "immer", orbs: true, hit: "immer", ton: true, vitrine: true }, ench: {}, enchTag: "", lapis: 64 };
  function G() {
    const p = state.progress;
    if (!p._game || typeof p._game !== "object") p._game = {};
    const g = p._game;
    for (const k of Object.keys(DEF)) if (g[k] === undefined) g[k] = JSON.parse(JSON.stringify(DEF[k]));
    g.set = Object.assign({}, DEF.set, g.set);
    return g;
  }
  const on = () => !!(state.progress && state.progress._game && state.progress._game.on);
  function gSave() { G().ts = Date.now(); saveProgress(); }

  /* ---------------- Level-Kurve ----------------
   * Level L -> L+1 kostet 100 + 0.2·L XP. Eine Flashcard ≈ ⅐ Level, eine richtige Prüfungsfrage ≈ 1 Level,
   * eine ganze Serie/Probeprüfung ≈ 30–50+ Level. Das Level kann beliebig hoch werden. */
  const cost = L => 100 + 0.2 * L;
  const total = L => 100 * L + 0.1 * L * (L - 1);
  function lvl(xp) {
    let L = Math.max(0, Math.floor((-99.9 + Math.sqrt(99.9 * 99.9 + 0.4 * xp)) / 0.2));
    while (total(L + 1) <= xp) L++;
    while (L > 0 && total(L) > xp) L--;
    return { L, frac: (xp - total(L)) / cost(L) };
  }

  /* ---------------- Kombo ---------------- */
  const TIERS = [[60, 5], [40, 4], [25, 3], [12, 2], [6, 1.5]];
  const combo = { n: 0, t: 0 };
  const mult = () => { for (const [n, m] of TIERS) if (combo.n >= n) return m; return 1; };
  function hit(step) {
    if (Date.now() - combo.t > 15 * 60e3) combo.n = 0;
    const before = mult();
    combo.n += step; combo.t = Date.now();
    const m = mult();
    if (m > before) { toast("Kombo x" + String(m).replace(".", ",") + "!", 1800); comboEl && comboEl.classList.add("pop"); setTimeout(() => comboEl && comboEl.classList.remove("pop"), 600); }
    drawCombo();
  }
  function miss() { if (combo.n >= 6) toast("Kombo verloren", 1400); combo.n = 0; drawCombo(); }

  /* ---------------- Medien (Supabase) ---------------- */
  const LS_MED = "nqnGmMedien", media = {};
  try { Object.assign(media, JSON.parse(localStorage.getItem(LS_MED)) || {}); } catch (e) {}
  const pending = {};
  async function loadMedia(ids, persist) {
    const need = ids.filter(id => !media[id]);
    if (!need.length || !window.nqnSb) return;
    const key = need.join(",");
    if (!pending[key]) pending[key] = (async () => {
      const { data, error } = await window.nqnSb.from("medien").select("id, mime, b64").in("id", need);
      if (error || !data) return;
      for (const r of data) media[r.id] = "data:" + r.mime + ";base64," + r.b64;
      if (persist) {
        const keep = {}; for (const id of [...BASIS, "lapis", "tisch", "fa18", "a320", "s70"]) if (media[id]) keep[id] = media[id];
        try { localStorage.setItem(LS_MED, JSON.stringify(keep)); } catch (e) {}
      }
    })().finally(() => delete pending[key]);
    return pending[key];
  }
  const BASIS = ["lever_on", "lever_off", "regal", "gear", "hit", "levelup"];

  /* ---------------- Sound ---------------- */
  const audio = {};
  function play(id, vol = 0.45, rate = 1) {
    const g = G();
    if (!g.set.ton || !media[id]) return;
    if (!audio[id]) audio[id] = new Audio(media[id]);
    const a = audio[id].cloneNode();
    a.volume = vol; a.preservesPitch = false; a.mozPreservesPitch = false; a.playbackRate = rate;
    a.play().catch(() => {});
  }
  let lastHit = 0, hitThisAward = false;
  function orbSound() {
    const mode = G().set.hit;
    if (mode === "nie" || Date.now() - lastHit < 70) return;
    if (mode === "manchmal" && !hitThisAward) return;
    lastHit = Date.now();
    play("hit", 0.35, 0.8 + Math.random() * 0.5);
  }

  /* ---------------- XP-Leiste ---------------- */
  let bar = null, fillEl = null, numEl = null, comboEl = null, hideT = null, shown = null;
  function mountBar() {
    if (bar) return;
    bar = el("div", { id: "gm-bar", class: "gm-bar" },
      comboEl = el("div", { class: "gm-combo" }),
      numEl = el("div", { class: "gm-num" }),
      el("div", { class: "gm-track" }, fillEl = el("div", { class: "gm-fill" })));
    document.body.append(bar);
    bar.classList.add("gm-in");
  }
  function drawBar(xp) {
    if (!bar) return;
    const { L, frac } = lvl(xp);
    fillEl.style.width = (frac * 100).toFixed(2) + "%";
    numEl.textContent = L > 0 ? L : "";
  }
  function drawCombo() {
    if (!comboEl) return;
    const m = mult();
    comboEl.textContent = m > 1 ? "Kombo x" + String(m).replace(".", ",") : "";
    comboEl.dataset.m = m;
  }
  function sync() {           // Leiste passend zu Schalter und Einstellung zeigen
    if (!state.progress) return;
    const g = on() ? G() : null;
    if (!g) { if (bar) { bar.remove(); bar = null; } document.body.classList.remove("gm-bar-on"); return; }
    mountBar();
    if (shown === null) shown = g.xp;
    drawBar(shown); drawCombo();
    const vis = g.set.bar === "immer" || (g.set.bar === "pop" && hideT);
    bar.classList.toggle("gm-hidden", !vis);
    document.body.classList.toggle("gm-bar-on", g.set.bar === "immer");
  }
  function peek() {           // "nur bei XP": kurz einblenden
    const g = G();
    if (g.set.bar !== "pop" || !bar) return;
    bar.classList.remove("gm-hidden");
    clearTimeout(hideT); hideT = setTimeout(() => { hideT = null; if (bar && G().set.bar === "pop") bar.classList.add("gm-hidden"); }, 2600);
  }

  /* ---------------- XP-Kugeln ---------------- */
  const orbImg = {};
  function orbSprite(n) {    // n = Pixel-Raster (Grösse); selbst gezeichnet im Stil der Vorlage
    if (orbImg[n]) return orbImg[n];
    const c = document.createElement("canvas"); c.width = c.height = n;
    const x = c.getContext("2d"), m = (n - 1) / 2, r = n / 2;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const dx = Math.abs(i - m), dy = Math.abs(j - m), d = Math.max(dx, dy, (dx + dy) * 0.72) / r;
      if (d > 1) continue;
      x.fillStyle = d > 0.82 ? "#5d6a00" : d > 0.6 ? "#a8c000" : d > 0.34 ? "#dcff10" : n >= 9 ? "#ff8a00" : "#ffff60";
      x.fillRect(i, j, 1, 1);
    }
    return (orbImg[n] = c.toDataURL());
  }
  let lastPtr = { x: 0, y: 0, t: 0 };
  document.addEventListener("pointerdown", e => { lastPtr = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
  function srcPoint(elm) {
    if (Date.now() - lastPtr.t < 1500) return { x: lastPtr.x, y: lastPtr.y };
    const e = elm || document.querySelector(".feedback, .fc-card, .q-card, .a-card, .big-score");
    if (e) { const r = e.getBoundingClientRect(); if (r.width) return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 80) }; }
    return { x: innerWidth / 2, y: innerHeight / 2 };
  }
  function target() {
    if (bar && !bar.classList.contains("gm-hidden")) {
      const r = fillEl.parentNode.getBoundingClientRect();
      return { x: r.left + r.width * Math.min(1, lvl(shown).frac) , y: r.top + r.height / 2 };
    }
    return { x: innerWidth / 2, y: innerHeight - 20 };
  }
  function grow(dx) {         // angezeigte XP erhöhen, Levelaufstieg melden
    const before = lvl(shown).L;
    shown = Math.min(G().xp, shown + dx);
    const after = lvl(shown).L;
    if (after > before && Math.floor(after / 5) > Math.floor(before / 5)) play("levelup", 0.5);
    if (after > before) { numEl && numEl.classList.remove("up"); void (numEl && numEl.offsetWidth); numEl && numEl.classList.add("up"); }
    drawBar(shown);
  }
  function orbs(xp, from, fromTop) {
    const g = G();
    peek();
    if (!g.set.orbs || document.hidden) { grow(xp); orbSound(); return; }
    const n = Math.max(1, Math.min(fromTop ? 24 : 12, Math.round(Math.sqrt(xp / 12))));
    const each = xp / n;
    const size = each < 30 ? 6 : each < 120 ? 8 : 10;
    for (let i = 0; i < n; i++) setTimeout(() => fly(from, each, size, fromTop), i * (fromTop ? 55 : 45));
  }
  function fly(from, val, size, fromTop) {
    const o = el("img", { class: "gm-orb", src: orbSprite(size), alt: "" });
    const px = size * 3; o.style.width = o.style.height = px + "px";
    o.style.animationDelay = -Math.random() + "s";
    document.body.append(o);
    const p0 = fromTop ? { x: innerWidth * (0.25 + Math.random() * 0.5), y: -30 } : { x: from.x + (Math.random() - .5) * 30, y: from.y + (Math.random() - .5) * 20 };
    const p1 = fromTop ? { x: p0.x + (Math.random() - .5) * 120, y: innerHeight * .5 } : { x: p0.x + (Math.random() - .5) * 220, y: p0.y - 60 - Math.random() * 110 };
    const dur = (fromTop ? 900 : 650) + Math.random() * 450, t0 = performance.now();
    (function step(t) {
      const k = Math.min(1, (t - t0) / dur), e = k * k * (3 - 2 * k), p2 = target();
      const x = (1 - e) * (1 - e) * p0.x + 2 * (1 - e) * e * p1.x + e * e * p2.x;
      const y = (1 - e) * (1 - e) * p0.y + 2 * (1 - e) * e * p1.y + e * e * p2.y;
      o.style.transform = `translate(${x - px / 2}px, ${y - px / 2}px)`;
      if (k < 1) requestAnimationFrame(step);
      else { o.remove(); grow(val); orbSound(); }
    })(t0);
  }

  /* ---------------- XP vergeben ---------------- */
  function award(base, opt = {}) {
    if (!on() || !(base > 0)) return 0;
    const g = G();
    const xp = Math.round(base * (opt.noMult ? 1 : mult()));
    if (shown === null) shown = g.xp;
    g.xp += xp; gSave(); sync();
    hitThisAward = Math.random() < 0.3;
    orbs(xp, opt.from || srcPoint(opt.el), !!opt.fromTop);
    return xp;
  }
  window.nqnGameAward = award;

  /* ---------------- Anbindung an die App ---------------- */
  // einzelne Frage (alle Fächer, Probeprüfungen, UTC-Trainer, Prog-1-Ausgaben ...)
  // Selbst bewertete Freitext-Fragen geben feste XP (unabhängig von der eigenen Bewertung),
  // damit ehrliches Bewerten nichts kostet. Bonus gibt es, wenn eine früher falsche Frage jetzt sitzt.
  const selbst = q => !!q && q.typ === "text";
  const oFinish = finish;
  finish = function (score, fbExtra, appendOnly) {
    const s0 = state.session, q0 = s0 && s0.current && s0.current.q;
    const vorher = s0 && q0 && !s0.game && !q0._utcLevel && s0.pack ? (prog(s0.pack.id)[q0.id] || null) : null;
    const warFalsch = !!(vorher && vorher.n && vorher.last < PASS);
    const r = oFinish.apply(this, arguments);
    if (on() && !(s0 && s0.sim && !s0.sim.done)) {   // Prüfungssimulation: keine XP pro Frage (würde die Lösung verraten)
      const s = state.session, q = s && s.current && s.current.q;
      const w = q && q.punkte ? Math.min(2.2, Math.sqrt(q.punkte)) : 1;
      if (selbst(q)) { hit(1); award(70 * w); }
      else if (score >= PASS) {
        hit(1);
        award(100 * score * w);
        if (warFalsch) setTimeout(() => { const xp = award(150 * w, { noMult: true, fromTop: true }); if (xp) toast(`Fehler ausgebügelt: +${xp} XP`, 2200); }, 250);
      } else { miss(); award(10, { noMult: true }); }
    }
    return r;
  };
  // ganze Serie / Probeprüfung fertig -> grosser Bonus
  const oResult = renderResult;
  renderResult = function (sess) {
    const s = sess || state.session;
    const r = oResult.apply(this, arguments);
    if (on() && s && !s._gm && s.results && s.results.length >= 5 && s.results.length === s.items.length && !s.results.some(x => x.skipped)) {
      s._gm = true;
      const pts = x => x.item.q.punkte || 1, auto = s.results.filter(x => !selbst(x.item.q));
      const max = auto.reduce((a, x) => a + pts(x), 0), got = auto.reduce((a, x) => a + x.score * pts(x), 0);
      const n = s.items.length, q = auto.length ? (max ? got / max : 0) : 1;   // Selbstbewertung zählt nicht ins Resultat
      const bonus = Math.min(4500, 800 + 150 * n) * Math.max(0.3, q);
      setTimeout(() => {
        const xp = award(bonus, { noMult: true, fromTop: true });
        if (xp) toast(`Serie geschafft: +${xp} XP`, 2600);
      }, 350);
    }
    return r;
  };
  // Flashcards
  if (typeof fcRate === "function") {
    const oRate = fcRate;
    fcRate = function (ok) {
      const F = state.fc, valid = F && F.seen;
      const r = oRate.apply(this, arguments);
      // gleich viel XP für "Gewusst" und "Nicht gewusst": ehrlich bewerten lohnt sich, die Kombo bleibt in beiden Fällen
      if (valid && on()) { hit(0.5); award(15); }
      return r;
    };
  }
  // Glossar-Begriff nachgeschlagen (pro Begriff einmal am Tag)
  if (typeof glShowPop === "function") {
    const oPop = glShowPop, seen = new Set();
    glShowPop = function (anchor, pack, t) {
      const r = oPop.apply(this, arguments);
      const k = new Date().toDateString() + (t && t.id);
      if (on() && !seen.has(k)) { seen.add(k); const b = anchor && anchor.getBoundingClientRect && anchor.getBoundingClientRect(); award(8, { noMult: true, from: b ? { x: b.left + b.width / 2, y: b.top } : null }); }
      return r;
    };
  }
  // Spiele (Formel-Labor, Analysis-/LinAlg-Spiele, Prog-1-Spiele): richtige Aufgaben laufend, Abschluss-Bonus
  let zg = null, zc = 0, zi = 0;
  setInterval(() => {
    const g = state.zgame;
    if (!g || typeof g.correct !== "number") { zg = null; return; }
    if (g !== zg) { zg = g; zc = g.correct; zi = g.idx || 0; return; }
    if (!on()) { zc = g.correct; zi = g.idx || 0; return; }
    if (g.correct > zc) { const d = g.correct - zc; zc = g.correct; for (let i = 0; i < d; i++) hit(1); award(60 * d); }
    else if (typeof g.idx === "number" && g.idx > zi && g.correct === zc && !g.done) miss();
    if (typeof g.idx === "number") zi = g.idx;
  }, 200);
  function gameBonus(g) {
    if (!on() || !g || g._gm || typeof g.correct !== "number") return;
    g._gm = true;
    const n = (g.tasks && g.tasks.length) || g.correct;
    if (n < 3) return;
    setTimeout(() => { const xp = award(400 + 90 * g.correct, { noMult: true, fromTop: true }); if (xp) toast(`Spiel geschafft: +${xp} XP`, 2400); }, 300);
  }
  for (const name of ["phSaveBest", "an1SaveBest", "p1SaveBest", "icSaveBest"]) {
    if (typeof window[name] !== "function") continue;
    const o = window[name];
    window[name] = function (g) { const r = o.apply(this, arguments); gameBonus(g); return r; };
  }
  // Zeitstrahl-Spiel
  if (typeof renderZResult === "function") {
    const oZ = renderZResult;
    renderZResult = function () {
      const g = state.zgame, first = g && !g.saved;
      const r = oZ.apply(this, arguments);
      if (first && on() && typeof zScore === "function") {
        const { p, max } = zScore(g);
        if (p > 0) setTimeout(() => award(300 + 1200 * (max ? p / max : 0), { noMult: true, fromTop: true }), 300);
      }
      return r;
    };
  }

  /* ---------------- Startseite: Schalter, Zahnrad, Verzauberungs-Tisch ---------------- */
  const oHome = renderHome;
  renderHome = function () {
    const r = oHome.apply(this, arguments);
    placeHome(homeControls());
    if (!BASIS.every(id => media[id])) loadMedia(BASIS, true).then(refreshHome);
    return r;
  };
  function homeControls() {
    const an = on();
    const lever = el("button", { class: "gm-lever" + (an ? " an" : ""), title: an ? "Gameify ausschalten" : "Gameify einschalten", onclick: toggle },
      media.lever_on && media.lever_off
        ? el("img", { src: an ? media.lever_on : media.lever_off, alt: an ? "an" : "aus", class: an ? "gm-lev-on" : "gm-lev-off" })
        : el("span", { class: "gm-lever-fallback" }, el("i")));
    return el("div", { class: "gm-home" },
      el("div", { class: "gm-switch" }, lever, el("div", { class: "gm-label" }, "Gameify", el("small", {}, an ? "an" : "aus"))),
      an ? el("button", { class: "gm-regal", title: "Verzaubern", onclick: openTable },
        media.regal ? el("img", { src: media.regal, alt: "Verzaubern" }) : el("span", { class: "gm-regal-txt" }, "✦ Verzaubern")) : null);
  }
  function placeHome(box) {   // Schalter oben rechts, Zaubertisch gross auf der Startseite
    const page = document.querySelector(".home-page"), ht = document.querySelector(".home-text");
    if (!page || !ht) return;
    const sw = box.querySelector(".gm-switch"), rg = box.querySelector(".gm-regal");
    sw.classList.add("gm-switch-top"); page.append(sw);
    if (rg) { rg.classList.add("gm-regal-home"); ht.append(rg); }
    box.remove();
    drawCorner();
  }
  function refreshHome() {
    document.querySelectorAll(".gm-switch-top, .gm-regal-home").forEach(e => e.remove());
    placeHome(homeControls());
  }
  function toggle() {
    const g = G();
    g.on = !g.on; gSave();
    if (g.on) { shown = g.xp; loadMedia(BASIS, true).then(refreshHome); }
    sync();
    refreshHome();
    drawCorner();
  }

  /* ---------------- Einstellungen ---------------- */
  function modal(cls, ...body) {
    const ov = el("div", { class: "fc-modal", onclick: e => { if (e.target === ov) close(); } }, el("div", { class: "fc-modal-box " + cls }, ...body));
    function close() { ov.remove(); document.removeEventListener("keydown", kd, true); }
    function kd(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    document.addEventListener("keydown", kd, true);
    document.body.append(ov);
    return { ov, close };
  }
  function choice(label, key, opts) {
    const g = G();
    const row = el("div", { class: "gm-choice" });
    const draw = () => row.replaceChildren(...opts.map(([v, t]) => el("button", { class: "btn small " + (g.set[key] === v ? "" : "secondary"), onclick: () => { g.set[key] = v; gSave(); sync(); drawCorner(); draw(); } }, t)));
    draw();
    return el("div", { class: "gm-set-row" }, el("div", { class: "gm-set-label" }, label), row);
  }
  function openSettings() {
    const g = G(), { L } = lvl(g.xp);
    const m = modal("gm-settings",
      el("h2", { style: "margin-top:0" }, "Gameify-Einstellungen"),
      el("p", { class: "muted" }, `Level ${L} · ${Math.round(g.xp).toLocaleString("de-CH")} XP gesamt`),
      choice("XP-Leiste", "bar", [["immer", "Immer eingeblendet"], ["pop", "Nur bei XP"], ["nie", "Nie"]]),
      choice("XP-Kugeln", "orbs", [[true, "Sichtbar"], [false, "Aus"]]),
      choice("Treffer-Sound", "hit", [["immer", "Immer"], ["manchmal", "Manchmal"], ["nie", "Nie"]]),
      choice("Sound allgemein", "ton", [[true, "An"], [false, "Aus"]]),
      choice("Verzauberte Flieger", "vitrine", [[true, "Unten rechts zeigen"], [false, "Ausblenden"]]),
      el("h3", {}, "So gibt es XP"),
      el("ul", { class: "muted small gm-info" },
        el("li", {}, "Richtige Prüfungs- oder Übungsfrage: etwa 1 Level (mehr bei Fragen mit mehr Punkten)"),
        el("li", {}, "Frage, die du früher falsch hattest, jetzt richtig: Bonus „Fehler ausgebügelt“"),
        el("li", {}, "Freitext mit Selbstbewertung: feste XP, egal wie viele Kernpunkte du abhakst. Ehrlich bewerten kostet nichts."),
        el("li", {}, "Flashcard: gleich viel XP für „Gewusst“ und „Nicht gewusst“ (etwa ⅐ Level). Ehrlich bewerten lohnt sich, denn nur so kommen die richtigen Karten wieder."),
        el("li", {}, "Ganze Serie oder Probeprüfung fertig: grosser Bonus, etwa 15–40 Level je nach Länge und Resultat"),
        el("li", {}, "Spiele: XP pro richtiger Aufgabe plus Abschluss-Bonus"),
        el("li", {}, "Kombo: viele richtige Antworten am Stück geben x1,5, x2, x3, x4 und ganz selten x5. Eine falsche Antwort (ausser bei Flashcards und Selbstbewertung) oder 15 Minuten Pause setzen sie zurück.")),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => m.close() }, "Fertig")));
  }

  /* ---------------- Verzaubern ---------------- */
  const FLIEGER = [
    { id: "fa18", name: "F/A-18C Hornet" },
    { id: "a320", name: "Airbus A320" },
    { id: "s70", name: "Sikorsky S-70i" }];
  // [Name, Max-Stufe, Kosten-Faktor (Seltenheit), Fluch]
  const ENCH = [
    ["Aqua Affinity", 1, 2], ["Bane of Arthropods", 5, 1], ["Blast Protection", 4, 2], ["Breach", 4, 2], ["Channeling", 1, 4],
    ["Curse of Binding", 1, 4, 1], ["Curse of Vanishing", 1, 4, 1], ["Density", 5, 1], ["Depth Strider", 3, 2], ["Efficiency", 5, 1],
    ["Feather Falling", 4, 1], ["Fire Aspect", 2, 2], ["Fire Protection", 4, 1], ["Flame", 1, 2], ["Fortune", 3, 2], ["Frost Walker", 2, 2],
    ["Impaling", 5, 2], ["Infinity", 1, 4], ["Knockback", 2, 1], ["Looting", 3, 2], ["Loyalty", 3, 1], ["Luck of the Sea", 3, 2],
    ["Lunge", 3, 2], ["Lure", 3, 2], ["Mending", 1, 2], ["Multishot", 1, 2], ["Piercing", 4, 1], ["Power", 5, 1],
    ["Projectile Protection", 4, 1], ["Protection", 4, 1], ["Punch", 2, 2], ["Quick Charge", 3, 1], ["Respiration", 3, 2],
    ["Riptide", 3, 2], ["Sharpness", 5, 1], ["Silk Touch", 1, 4], ["Smite", 5, 1], ["Soul Speed", 3, 4], ["Sweeping Edge", 3, 2],
    ["Swift Sneak", 3, 4], ["Thorns", 3, 4], ["Unbreaking", 3, 1], ["Wind Burst", 3, 2]];
  const ROM = ["", "I", "II", "III", "IV", "V"];
  // Kosten steigen linear: Zeile 1 = Basis, Zeile 2 = 2×, Zeile 3 = 3×.
  // Die Basis wächst linear mit jeder Verzauberungsstufe, die der Flieger schon hat (+3 Level pro Stufe).
  const basis = have => 5 + 3 * Object.values(have || {}).reduce((a, v) => a + v, 0);
  const heute = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  function konflikt() { return null; }   // Nils: alle Verzauberungen dürfen sich stapeln (Lernfortschritt)
  function payLevels(n) {     // Level abziehen, Fortschritt im aktuellen Level bleibt anteilig
    const g = G(), { L, frac } = lvl(g.xp), nl = Math.max(0, L - n);
    g.xp = total(nl) + frac * cost(nl); shown = g.xp; drawBar(shown);
  }
  function tipLines(f, have) {
    const list = Object.entries(have || {});
    return [el("div", { class: list.length ? "gm-tip-name ench" : "gm-tip-name" }, f.name),
      ...list.map(([n, s]) => { const e = ENCH.find(x => x[0] === n); return el("div", { class: e && e[3] ? "gm-tip-curse" : "gm-tip-line" }, n + (e && e[1] > 1 ? " " + ROM[s] : "")); })];
  }
  let tipEl = null;
  function showTip(ev, f, have) {
    hideTip();
    tipEl = el("div", { class: "gm-tip" }, ...tipLines(f, have));
    document.body.append(tipEl);
    moveTip(ev);
  }
  function moveTip(ev) { if (tipEl) { tipEl.style.left = (ev.clientX + 16) + "px"; tipEl.style.top = (ev.clientY - 10) + "px"; } }
  function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }
  function rnd(seed) {        // fester Zufall pro Flieger und Tag (Neuladen würfelt nicht neu)
    let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  }
  function angebote(pid, have) {   // 3 Angebote wie am Zaubertisch: günstig, mittel, teuer
    const r = rnd(pid + heute() + Object.keys(have).length);
    const frei = ENCH.filter(e => (have[e[0]] || 0) < e[1] && !konflikt(e[0], have));
    const out = [], used = new Set();
    for (let row = 0; row < 3 && frei.length; row++) {
      let e, tries = 0;
      do { e = frei[Math.floor(r() * frei.length)]; } while (used.has(e[0]) && ++tries < 30);
      if (used.has(e[0])) break;
      used.add(e[0]);
      const cur = have[e[0]] || 0, span = e[1] - cur;
      const s = Math.min(e[1], cur + 1 + Math.floor((row / 2) * (span - 1) + (row ? r() * 0.99 : 0)));
      const o = { e, s, cur, c: basis(have) * (row + 1), extra: [] };
      // wie in Minecraft: höhere Zeilen geben manchmal zusätzliche Verzauberungen (vorher unbekannt)
      let chance = row === 2 ? 0.5 : row === 1 ? 0.25 : 0;
      while (r() < chance) {
        const rest = frei.filter(x => !used.has(x[0]));
        if (!rest.length) break;
        const x = rest[Math.floor(r() * rest.length)]; used.add(x[0]);
        o.extra.push({ e: x, s: (have[x[0]] || 0) + 1 });
        chance /= 2;
      }
      out.push(o);
    }
    return out;
  }
  const GLYPH = Array.from("ᔑʖᓵ↸ᒷ⎓⊣⍑╎⋮ꖌꖎᒲリ!¡ᑑ∷ᓭℸ⚍⍊∴/||⨅");
  const galak = n => Array.from({ length: n }, (_, i) => GLYPH[Math.floor(Math.abs(Math.sin(n * 7 + i * 13)) * GLYPH.length)] || "ᔑ").join("");
  function openTable() {
    const g = G();
    let slot = null, lapisIn = false;   // Flieger im Verzauberungs-Feld, Lapis im rechten Feld
    const box = el("div", { class: "mc-gui" });
    const m = modal("gm-table-box", box);
    const oClose = m.close; m.close = () => { hideTip(); oClose(); };
    m.ov.addEventListener("click", e => { if (e.target === m.ov) hideTip(); });
    const item = f => {
      const have = g.ench[f.id] || {}, ench = Object.keys(have).length > 0;
      return dragItem(f.id, el("div", { class: "mc-item" + (ench ? " gm-glint" : ""),
        onmouseenter: e => showTip(e, f, have), onmousemove: moveTip, onmouseleave: hideTip,
        onclick: () => { hideTip(); slot = slot === f.id ? null : f.id; draw(); } },
        media[f.id] ? el("img", { src: media[f.id], alt: f.name }) : el("span", { class: "mc-item-txt" }, f.name)));
    };
    const lapis = () => dragItem("lapis", el("div", { class: "mc-item mc-lapis-item", title: "Lapis Lazuli",
      onclick: () => { lapisIn = !lapisIn; draw(); } },
      media.lapis ? el("img", { src: media.lapis, alt: "Lapis Lazuli" }) : el("span", { class: "mc-item-txt" }, "Lapis"), el("span", { class: "mc-count" }, String(g.lapis))));
    const drop = (cell, put) => { cell._put = put; return cell; };
    function dragItem(id, node) {   // Ziehen mit Maus oder Finger, Gegenstand hängt am Zeiger wie im Spiel
      let moved = false;
      node.addEventListener("pointerdown", e => {
        if (e.button !== 0) return;
        e.preventDefault(); hideTip(); moved = false;
        const r = node.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
        let ghost = null;
        const mv = ev => {
          if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
          if (!ghost) {
            moved = true;
            ghost = node.cloneNode(true); ghost.classList.add("mc-ghost-drag");
            ghost.style.width = r.width + "px"; ghost.style.height = r.height + "px";
            document.body.append(ghost); node.style.opacity = ".25";
          }
          ghost.style.transform = `translate(${ev.clientX - r.width / 2}px, ${ev.clientY - r.height / 2}px)`;
        };
        const up = ev => {
          removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
          if (!ghost) return;
          ghost.remove(); node.style.opacity = "";
          const t = document.elementFromPoint(ev.clientX, ev.clientY), cell = t && t.closest(".mc-slot");
          if (cell && cell._put) cell._put(id);
          draw();
        };
        addEventListener("pointermove", mv); addEventListener("pointerup", up);
      });
      node.addEventListener("click", e => { if (moved) { e.stopImmediatePropagation(); moved = false; } }, true);
      return node;
    }
    const draw = () => {
      const { L } = lvl(g.xp), done = g.enchTag === heute();
      const f = slot && FLIEGER.find(x => x.id === slot), have = f ? (g.ench[f.id] || {}) : {};
      const offers = f && lapisIn && !done ? angebote(f.id, have) : [];
      const rows = [0, 1, 2].map(i => {
        const o = offers[i];
        if (!f || !lapisIn) return el("div", { class: "mc-row empty" });
        if (done) return el("div", { class: "mc-row empty" }, i === 1 ? el("span", { class: "mc-row-info" }, "Heutiger Enchant bereits aufgebraucht.") : null);
        if (!o) return el("div", { class: "mc-row empty" }, i === 0 ? el("span", { class: "mc-row-info" }, "Nichts mehr möglich") : null);
        const need = i + 1, ok = L >= o.c && g.lapis >= need;
        o.lapis = need;
        return el("button", { class: "mc-row" + (ok ? " ok" : ""), disabled: !ok, title: L < o.c ? `Du brauchst Level ${o.c}` : g.lapis < need ? `Braucht ${need} Lapis` : `Kostet ${o.c} Level und ${need} Lapis`, onclick: () => enchant(f, o) },
          el("span", { class: "mc-row-num" }, el("b", {}, String(i + 1))),
          el("span", { class: "mc-row-txt" }, el("span", { class: "mc-row-name" }, o.e[0] + (o.e[1] > 1 ? " " + ROM[o.s] : "") + (i ? " . . . ?" : "")), el("span", { class: "mc-galak" }, galak(8 + i * 3))),
          el("span", { class: "mc-row-cost" }, String(o.c), el("small", { class: "mc-row-lapis" }, need + " Lapis")));
      });
      const inv = [];
      for (let i = 0; i < 36; i++) {
        const fl = i >= 27 && i - 27 < FLIEGER.length ? FLIEGER[i - 27] : null;
        const content = fl ? (fl.id !== slot ? item(fl) : null) : i === 27 + FLIEGER.length && !lapisIn ? lapis() : null;
        const cell = el("div", { class: "mc-slot" + (i === 27 ? " gap" : "") }, content);
        inv.push(drop(cell, id => { if (id === slot) slot = null; if (id === "lapis") lapisIn = false; }));
      }
      box.replaceChildren(
        el("div", { class: "mc-title" }, el("span", {}, "Enchantment Table"), el("button", { class: "mc-x", onclick: () => m.close(), title: "Schliessen" }, "x")),
        el("div", { class: "mc-top" },
          el("div", { class: "mc-left" },
            media.tisch ? el("img", { class: "mc-book", src: media.tisch, alt: "" }) : el("div", { class: "mc-book" }),
            el("div", { class: "mc-slots" },
              drop(el("div", { class: "mc-slot mc-in", title: "Flieger hier hineinlegen" }, f ? item(f) : null), id => { if (FLIEGER.some(x => x.id === id)) slot = id; }),
              drop(el("div", { class: "mc-slot mc-lapis", title: "Lapis Lazuli hier hineinlegen" }, lapisIn ? lapis() : el("span", { class: "mc-ghost" }, "◇")), id => { if (id === "lapis") lapisIn = true; }))),
          el("div", { class: "mc-rows" }, rows)),
        el("div", { class: "mc-inv-title" }, el("span", {}, "Inventory"), el("span", { class: "mc-lvl" }, "Level " + L)),
        el("div", { class: "mc-inv" }, inv),
        el("div", { class: "mc-hint" }, done ? "Pro Kalendertag eine Verzauberung. Ab Mitternacht geht die nächste."
          : !f ? "Klick einen Flieger an (oder zieh ihn) ins Feld oben links."
          : !lapisIn ? "Leg jetzt Lapis Lazuli ins rechte Feld unter dem Buch."
          : "Wähle eine der drei Verzauberungen. Grüne Zahl = Kosten in Level."));
    };
    function enchant(f, o) {
      const { L } = lvl(g.xp);
      if (g.enchTag === heute() || L < o.c || g.lapis < (o.lapis || 1)) return;
      payLevels(o.c);
      g.lapis -= o.lapis || 1;
      if (g.lapis <= 0) { g.lapis = 64; setTimeout(() => toast("Lapis Lazuli wieder aufgefüllt: 64", 2200), 1200); }
      const he = (g.ench[f.id] = g.ench[f.id] || {});
      he[o.e[0]] = o.s;
      for (const x of o.extra || []) he[x.e[0]] = Math.max(he[x.e[0]] || 0, x.s);
      g.enchTag = heute(); gSave();
      play("levelup", 0.5, 1.2);
      draw();
      const it = box.querySelector(".mc-in .mc-item"); if (it) it.classList.add("gm-flash");
      const nm = x => x.e[0] + (x.e[1] > 1 ? " " + ROM[x.s] : "");
      toast(`${f.name}: ${[o, ...(o.extra || [])].map(nm).join(", ")}`, 3200);
      drawCorner();
    }
    draw();
    loadMedia([...FLIEGER.map(f => f.id), "lapis", "tisch"], true).then(() => { if (document.body.contains(box)) draw(); });
  }

  /* ---------------- Ecke unten rechts: verzauberte Flieger + Zahnrad (Startseite) ---------------- */
  let corner = null, vit = null;
  const LS_POS = "nqnGmVitrine";
  function vitPos() { try { return JSON.parse(localStorage.getItem(LS_POS)); } catch (e) { return null; } }
  function placeVit() {          // gespeicherte Position (relativ zum Fenster), sonst unten rechts
    const p = vitPos();
    if (!vit) return;
    if (!p) { vit.style.left = vit.style.top = "auto"; vit.style.right = "16px"; vit.style.bottom = "14px"; return; }
    const w = vit.offsetWidth || 120, h = vit.offsetHeight || 80;
    vit.style.right = vit.style.bottom = "auto";
    vit.style.left = Math.max(0, Math.min(innerWidth - w, p.x * innerWidth)) + "px";
    vit.style.top = Math.max(0, Math.min(innerHeight - h, p.y * innerHeight)) + "px";
  }
  function makeDraggable(box) {
    box.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.preventDefault(); hideTip();
      const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      box.setPointerCapture(e.pointerId); box.classList.add("drag");
      const mv = ev => {
        const x = Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)), y = Math.max(0, Math.min(innerHeight - r.height, ev.clientY - dy));
        box.style.right = box.style.bottom = "auto"; box.style.left = x + "px"; box.style.top = y + "px";
      };
      const up = () => {
        box.removeEventListener("pointermove", mv); box.removeEventListener("pointerup", up); box.classList.remove("drag");
        const q = box.getBoundingClientRect();
        try { localStorage.setItem(LS_POS, JSON.stringify({ x: q.left / innerWidth, y: q.top / innerHeight })); } catch (err) {}
      };
      box.addEventListener("pointermove", mv); box.addEventListener("pointerup", up);
    });
    box.addEventListener("dblclick", () => { localStorage.removeItem(LS_POS); placeVit(); });
  }
  addEventListener("resize", placeVit);
  function drawCorner() {
    if (!state.progress) return;
    const an = on(), home = !!document.querySelector(".home-page");
    const g = an ? G() : null;
    const planes = an && g.set.vitrine ? FLIEGER.filter(f => Object.keys(g.ench[f.id] || {}).length) : [];
    if (planes.some(f => !media[f.id])) loadMedia(planes.map(f => f.id), true).then(() => drawCorner());
    // Zahnrad: nur Startseite, unten rechts
    if (an && home) {
      if (!corner) { corner = el("div", { id: "gm-corner" }); document.body.append(corner); }
      corner.replaceChildren(el("button", { class: "gm-gear", title: "Gameify-Einstellungen", onclick: openSettings },
        media.gear ? el("img", { src: media.gear, alt: "Einstellungen" }) : el("span", {}, "⚙")));
    } else if (corner) { corner.remove(); corner = null; }
    // verzauberte Flieger: in jedem Tab, verschiebbar (Doppelklick = zurück nach unten rechts)
    if (!planes.length) { if (vit) { vit.remove(); vit = null; } return; }
    if (!vit) { vit = el("div", { id: "gm-vitrine", title: "Verschieben: ziehen · Doppelklick: zurück in die Ecke" }); makeDraggable(vit); document.body.append(vit); }
    vit.classList.toggle("mit-gear", !!corner && !vitPos());
    vit.replaceChildren(...planes.map(f => el("div", { class: "gm-show gm-glint", onmouseenter: e => { if (!vit.classList.contains("drag")) showTip(e, f, g.ench[f.id]); }, onmousemove: moveTip, onmouseleave: hideTip },
      media[f.id] ? el("img", { src: media[f.id], alt: f.name, draggable: false }) : null)));
    placeVit();
    if (!vitPos() && corner) vit.style.right = "96px";
  }

  /* ---------------- Start ---------------- */
  const oRender = render;
  render = function () { const r = oRender.apply(this, arguments); sync(); drawCorner(); return r; };
  setInterval(() => { if (state.progress && on() !== !!bar) sync(); }, 1500);
  const ht = document.querySelector(".home-text");   // Startseite schon gezeichnet, bevor dieses Skript lud
  if (ht && !document.querySelector(".gm-switch-top")) { placeHome(homeControls()); loadMedia(BASIS, true).then(refreshHome); }
})();
