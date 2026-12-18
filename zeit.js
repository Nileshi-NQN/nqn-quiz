/* NQN-Quiz – Zeitstrahl (z.B. Aviation History)
 * Aktiv, wenn ein Paket "zeitstrahl": [ {id, jahr, datum, monat?, tag?, kat, titel, text, quelle} ] enthält.
 * Ansicht: senkrechter Zeitstrahl mit Kategorie-Filter.
 * Spiel: 5 Ereignisse aufs richtige Jahr legen; Bonus für Monat und Tag.
 */
"use strict";

const ZG_N = 5;
const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const MONATE_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const zFilter = {};      // pro Paket: Set der sichtbaren Kategorien
const zGameKats = {};    // pro Paket: Set der Kategorien fürs Spiel
const zOpen = {};        // aufgeklappte Ereignisse in der Ansicht

function isTimelinePack(pack) {
  return Array.isArray(pack.zeitstrahl) && !(pack.bloecke && pack.bloecke.length) && !hasProbe(pack);
}
function zKat(pack, k) { return (pack.kategorien && pack.kategorien[k]) || { name: k, farbe: "#888" }; }
function zKats(pack) { return Object.keys(pack.kategorien || {}); }
function zDatum(e) { return e.tag ? `${e.tag}. ${MONATE_LANG[e.monat - 1]} ${e.jahr}` : e.datum; }
function zBest(pack) { const g = (state.progress._spiele = state.progress._spiele || {}); return g[pack.id + ":zeit"] || null; }

/* ---------------- Übersicht ---------------- */

function renderTimelineOverview(pack) {
  const kats = zKats(pack);
  if (!zFilter[pack.id]) zFilter[pack.id] = new Set(kats);
  if (!zGameKats[pack.id]) zGameKats[pack.id] = new Set(kats);
  const vis = zFilter[pack.id], gk = zGameKats[pack.id];

  const chips = (set, onChange) => el("div", { class: "chip-block" }, el("div", { class: "z-chips" },
    el("button", { class: "z-chip z-allnone", onclick: () => { kats.forEach(k => set.add(k)); onChange(); } }, "Alle"),
    el("button", { class: "z-chip z-allnone", onclick: () => { set.clear(); onChange(); } }, "Keine")),
    el("div", { class: "z-chips" }, kats.map(k => {
    const K = zKat(pack, k);
    return el("button", { class: "z-chip" + (set.has(k) ? " on" : ""), style: `--c:${K.farbe}`,
      onclick: () => { set.has(k) ? set.delete(k) : set.add(k); onChange(); } },
      el("span", { class: "z-dot" }), K.name);
  })));

  const pool = pack.zeitstrahl.filter(e => gk.has(e.kat));
  const years = new Set(pool.map(e => e.jahr));
  const best = zBest(pack);

  const gameBox = el("div", { class: "utc-box open", style: "margin-top:12px" },
    el("div", { class: "utc-head", style: "cursor:default" }, el("span", { class: "utc-chev" }, "◆"), el("span", {}, "Spielmodus: Ereignisse einordnen"),
      el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, best ? `Bestwert ${best.punkte} Punkte in ${fmtMsZ(best.ms)}` : "noch nicht gespielt")),
    el("div", { class: "utc-body" },
      el("div", { class: "btn-row", style: "align-items:flex-start" },
        el("button", { class: "btn", disabled: years.size < ZG_N, onclick: () => startZGame(pack) }, "Spielen"),
        el("details", { class: "z-more", open: zgOptOpen, ontoggle: ev => { zgOptOpen = ev.target.open; } },
          el("summary", { class: "btn secondary" }, "Weitere Optionen ▾"),
          el("div", { class: "z-menu", style: "white-space:normal;width:min(520px,80vw)" },
            el("div", { class: "muted small" },
              `${ZG_N} Ereignisse aufs richtige Jahr legen: 1 Punkt pro Jahr (nur beim ersten Versuch), Bonus +1 für den Monat und +1 für den Tag.`),
            el("div", { class: "small muted" }, "Kategorien im Spiel"),
            chips(gk, () => render()))),
        years.size < ZG_N ? el("span", { class: "muted small" }, "Zu wenige Ereignisse in dieser Auswahl.") : null)));

  const list = pack.zeitstrahl.filter(e => vis.has(e.kat));
  const field = zField(pack, list);

  main().replaceChildren(el("div", { class: "wrap bm-wrap" },
    el("h1", {}, pack.fach),
    pack.beschreibung ? el("div", { class: "muted" }, pack.beschreibung) : null,
    gameBox,
    el("h2", {}, `Zeitstrahl (${list.length})`),
    chips(vis, () => render()),
    field.tools, field.view,
    el("div", { class: "muted small", style: "margin-top:8px" }, "Ziehen oder Mausrad = verschieben · Strg + Mausrad (oder + / −) = zoomen · Ereignis anklicken für Erklärung und Quelle.")));
  requestAnimationFrame(field.init);
}

/* ---------------- Zeitstrahl-Feld (horizontal, zoom- und verschiebbar) ---------------- */

const zView = {};
const Z_ERAS = [
  [1783, 1914, "Pioniere: Ballone, Luftschiffe, erste Flugzeuge"],
  [1914, 1945, "Weltkriege und Zwischenkriegszeit"],
  [1945, 1970, "Nachkriegsordnung und Jet-Zeitalter"],
  [1970, 2001, "Deregulierung, Airbus, Massenverkehr"],
  [2001, 2025, "Sicherheit, EASA, globale Regeln"],
];
const Z_ICON = {
  ballon: '<circle cx="24" cy="18" r="14"/><path d="M12 24 L20 38 M36 24 L28 38"/><rect x="19" y="38" width="10" height="7" rx="1"/>',
  luftschiff: '<ellipse cx="24" cy="18" rx="22" ry="9"/><path d="M2 18 H46"/><rect x="18" y="28" width="12" height="5" rx="2"/><path d="M42 12 l6 -6 M42 24 l6 6"/>',
  doppeldecker: '<path d="M4 16 H44 M4 28 H44 M14 16 V28 M34 16 V28 M24 10 V34 M20 34 H28"/><circle cx="24" cy="22" r="3"/>',
  propeller: '<path d="M6 24 C10 20 38 20 44 24 C38 28 10 28 6 24 Z"/><path d="M18 24 L12 36 H18 L26 24 M18 23 L14 12 H19 L26 23"/><path d="M46 16 V32"/>',
  jet: '<path d="M2 24 C8 21 40 21 46 24 C40 27 8 27 2 24 Z"/><path d="M20 24 L12 40 H18 L30 24 M20 24 L12 8 H18 L30 24 M6 24 L2 16 H6 L10 23"/>',
  jumbo: '<path d="M2 24 C8 20 40 20 46 24 C40 28 8 28 2 24 Z"/><path d="M34 21 C38 19 42 20 44 22"/><path d="M20 24 L10 42 H17 L30 24 M20 24 L10 6 H17 L30 24"/>',
  turm: '<path d="M18 44 L20 18 H28 L30 44 Z"/><rect x="13" y="8" width="22" height="10" rx="2"/><path d="M24 2 V8 M16 13 H32"/>',
  globus: '<circle cx="24" cy="24" r="18"/><ellipse cx="24" cy="24" rx="8" ry="18"/><path d="M6 24 H42 M10 14 H38 M10 34 H38"/>',
  radar: '<path d="M8 40 A22 22 0 0 1 40 40"/><path d="M14 40 A14 14 0 0 1 34 40"/><path d="M24 40 L36 22"/><circle cx="24" cy="40" r="2.5"/>',
  krieg: '<path d="M8 40 L36 12 M12 12 L40 40"/><path d="M32 8 L40 8 L40 16 M16 8 L8 8 L8 16"/>',
  virus: '<circle cx="24" cy="24" r="11"/><path d="M24 4 V13 M24 35 V44 M4 24 H13 M35 24 H44 M10 10 L17 17 M31 31 L38 38 M38 10 L31 17 M17 31 L10 38"/>',
  kurs: '<path d="M4 40 H44 M4 40 V6"/><path d="M8 12 L18 18 L26 14 L40 34"/><path d="M34 34 H40 V28"/>',
  oel: '<rect x="12" y="8" width="24" height="34" rx="4"/><path d="M12 18 H36 M12 32 H36"/><path d="M24 22 C21 26 21 28 24 29 C27 28 27 26 24 22 Z"/>',
  rakete: '<path d="M24 4 C32 12 32 26 28 34 H20 C16 26 16 12 24 4 Z"/><path d="M20 30 L12 38 L20 36 M28 30 L36 38 L28 36"/><circle cx="24" cy="18" r="3"/>',
  mauer: '<path d="M4 16 H44 V40 H4 Z M4 24 H44 M4 32 H44 M14 16 V24 M28 16 V24 M38 16 V24 M10 24 V32 M22 24 V32 M34 24 V32 M14 32 V40 M28 32 V40"/>',
  vulkan: '<path d="M4 42 L18 18 H30 L44 42 Z"/><path d="M20 12 C18 6 24 6 22 2 M28 12 C30 6 24 6 26 2"/>',
  vertrag: '<rect x="10" y="4" width="28" height="38" rx="3"/><path d="M16 14 H32 M16 21 H32 M16 28 H26"/><circle cx="32" cy="36" r="5"/>',
};
const Z_PIKTO = { "avh-montgolfiere": "ballon", "avh-lafrance": "luftschiff", "avh-wright": "doppeldecker", "avh-dc3": "propeller",
  "avh-chicago": "vertrag", "avh-comet": "jet", "avh-b747": "jumbo", "avh-concorde": "jet", "avh-montreal": "vertrag",
  "avh-f13": "propeller", "avh-tempelhof": "turm", "avh-atc": "turm", "avh-hindenburg": "luftschiff", "avh-paris1919": "vertrag",
  "avh-iata": "globus", "avh-b707": "jet", "avh-eurocontrol": "radar", "avh-a300": "jet", "avh-oelkrise": "oel", "avh-easa": "globus" };

// Weltgeschehen als zusätzliche, ausblendbare Ebene (Kontext, nicht prüfungsrelevant)
const Z_WELT = [
  [1789, 1799, "Französische Revolution", "krieg"], [1825, 1850, "Industrialisierung, Eisenbahn", "kurs"],
  [1861, 1865, "Amerikanischer Bürgerkrieg", "krieg"], [1914, 1918, "Erster Weltkrieg", "krieg"],
  [1918, 1920, "Spanische Grippe", "virus"], [1929, 1933, "Weltwirtschaftskrise", "kurs"],
  [1939, 1945, "Zweiter Weltkrieg", "krieg"], [1947, 1991, "Kalter Krieg", "mauer"],
  [1957, 1957, "Sputnik", "rakete"], [1969, 1969, "Mondlandung", "rakete"],
  [1973, 1974, "1. Ölkrise", "oel"], [1979, 1980, "2. Ölkrise", "oel"], [1989, 1989, "Mauerfall", "mauer"],
  [1990, 1991, "Golfkrieg", "krieg"], [2000, 2002, "Dotcom-Crash", "kurs"], [2003, 2003, "SARS", "virus"],
  [2008, 2009, "Finanzkrise", "kurs"], [2010, 2010, "Vulkanasche Eyjafjallajökull", "vulkan"],
  [2020, 2022, "COVID-19-Pandemie", "virus"], [2022, 2024, "Ukraine-Krieg, Luftraumsperren", "krieg"],
];
let zWelt = true;
let zgOptOpen = false;
try { zWelt = localStorage.getItem("zWelt") !== "0"; } catch (e) {}

function zX(j) { return j < 1900 ? (j - 1783) * 3.2 : 117 * 3.2 + (j - 1900) * 46; }

function zField(pack, list) {
  const v = zView[pack.id] || (zView[pack.id] = { s: 0, x: 20, y: 10 });
  const CW = 168, LH = 66, LANES = 4, AX = 70 + LANES * LH + 24;
  const world = el("div", { class: "bm-world" });
  const view = el("div", { class: "bm-view z-view" }, world);
  const W = zX(2025) + 220, WY = AX + 26 + LANES * LH + 30;
  // Epochen-Bänder mit Titel
  Z_ERAS.forEach(([a, b, t], i) => world.append(el("div", { class: "z-era" + (i % 2 ? " alt" : ""),
    style: `left:${zX(a) + 40}px;width:${zX(b) - zX(a)}px;height:${(zWelt ? WY + 160 : AX * 2) - 20}px` }, el("span", {}, t))));
  // Achse mit Jahrzehnten
  world.append(el("div", { class: "z-axis", style: `top:${AX}px;width:${W}px` }));
  for (let j = 1790; j <= 2020; j += j < 1900 ? 30 : 10)
    world.append(el("div", { class: "z-tick", style: `left:${zX(j) + 40}px;top:${AX}px` }, el("span", {}, j)));
  // Piktogramme (Deko, über der Achse)
  for (const e of list) {
    const ic = Z_PIKTO[e.id]; if (!ic) continue;
    world.append(el("div", { class: "z-pikto", title: e.titel, style: `left:${zX(e.jahr) + 40 - 22}px;top:${AX - 58}px`,
      html: `<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${Z_ICON[ic]}</svg>` }));
  }
  // Ereignisse auf Spuren oben/unten verteilen
  const ends = Array(LANES * 2).fill(-1e9);
  list.forEach((e, i) => {
    const x = zX(e.jahr) + 40;
    const order = []; for (let l = 0; l < LANES; l++) { order.push(l, LANES + l); }
    if (i % 2) order.sort((a, b) => (a % LANES) - (b % LANES) || (b >= LANES) - (a >= LANES));
    let lane = order.find(l => ends[l] < x - 6);
    if (lane === undefined) lane = ends.indexOf(Math.min(...ends));
    ends[lane] = x + CW;
    const up = lane < LANES, k = lane % LANES;
    const top = up ? AX - 70 - k * LH - 50 : AX + 26 + k * LH;
    const K = zKat(pack, e.kat), open = zOpen[e.id];
    world.append(el("div", { class: "z-stem", style: `left:${x}px;top:${up ? top + 44 : AX}px;height:${up ? AX - top - 44 : top - AX}px;background:${K.farbe}` }));
    world.append(el("div", { class: "z-dotx", style: `left:${x - 5}px;top:${AX - 5}px;background:${K.farbe}` }));
    world.append(el("div", { class: "z-hcard" + (open ? " open" : ""), "data-id": e.id, style: `left:${x - 12}px;top:${top}px;width:${CW}px;--c:${K.farbe}` },
      el("div", { class: "z-hdate" }, zDatum(e)),
      el("div", { class: "z-htitle" }, e.titel),
      open ? el("div", { class: "z-card-x small" }, e.text, el("div", { class: "source" }, "Quelle: " + e.quelle)) : null));
  });
  // Ebene Weltgeschehen
  if (zWelt) {
    world.append(el("div", { class: "z-welt-band", style: `top:${WY - 14}px;width:${W}px` }, el("span", {}, "Weltgeschehen")));
    const rowEnd = [-1e9, -1e9, -1e9];
    Z_WELT.forEach(([a, b, t, ic]) => {
      const x0 = zX(a) + 40, x1 = zX(b + 1) + 40;
      if (b - a >= 10) {   // lange Epochen als Balken mit Titel
        world.append(el("div", { class: "z-welt-long", style: `left:${x0}px;width:${x1 - x0}px;top:${WY + 2}px`, title: `${t} (${a}–${b})` },
          el("span", { html: `<svg viewBox="0 0 48 48" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${Z_ICON[ic]}</svg>` }), ` ${t} ${a}–${b}`));
        return;
      }
      let r = rowEnd.findIndex(e => e < x0 - 6); if (r < 0) r = rowEnd.indexOf(Math.min(...rowEnd));
      rowEnd[r] = x0 + 150;
      const y = WY + 30 + r * 44;
      if (b > a) world.append(el("div", { class: "z-welt-bar", style: `left:${x0}px;width:${x1 - x0}px;top:${y + 32}px` }));
      world.append(el("div", { class: "z-welt", style: `left:${x0}px;top:${y}px`, title: `${t} (${a === b ? a : a + "–" + b})` },
        el("span", { class: "z-welt-ic", html: `<svg viewBox="0 0 48 48" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${Z_ICON[ic]}</svg>` }),
        el("span", {}, el("b", {}, t), el("br"), a === b ? String(a) : `${a}–${b}`)));
    });
  }
  const H = zWelt ? WY + 170 : AX * 2;
  world.style.width = W + "px"; world.style.height = H + "px";

  const zl = el("span", { class: "bm-zl small" });
  function apply() { world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.s})`; zl.textContent = Math.round(v.s * 100) + "%"; }
  function zoomAt(f, cx, cy) { const ns = Math.min(2.5, Math.max(0.15, v.s * f)); v.x = cx - (cx - v.x) * ns / v.s; v.y = cy - (cy - v.y) * ns / v.s; v.s = ns; apply(); }
  function fitH() { v.s = Math.max(0.3, Math.min(1, (view.clientHeight - 20) / H)); v.y = 10; v.x = 20; apply(); }
  const zc = () => [view.clientWidth / 2, view.clientHeight / 2];
  view.addEventListener("wheel", e => {
    e.preventDefault(); const r = view.getBoundingClientRect();
    if (e.ctrlKey) zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    else { v.x -= e.deltaX + (e.shiftKey ? 0 : e.deltaY); apply(); }   // Mausrad = waagrecht durch die Zeit
  }, { passive: false });
  let drag = null;
  view.addEventListener("pointerdown", e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false, t: e.target }; view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; view.classList.add("grabbing"); }
    if (drag.moved) { v.x = drag.vx + dx; v.y = drag.vy + dy; apply(); }
  });
  view.addEventListener("pointerup", () => {
    if (!drag) return; const d = drag; drag = null; view.classList.remove("grabbing");
    if (d.moved) return;
    const c = d.t.closest && d.t.closest(".z-hcard");
    if (c) { zOpen[c.dataset.id] = !zOpen[c.dataset.id]; render(); }
  });
  const tools = el("div", { class: "bm-tools" },
    el("button", { class: "btn secondary small", onclick: () => zoomAt(1 / 1.2, ...zc()) }, "−"), zl,
    el("button", { class: "btn secondary small", onclick: () => zoomAt(1.2, ...zc()) }, "+"),
    el("button", { class: "btn secondary small", onclick: fitH }, "Einpassen"),
    el("details", { class: "z-more" }, el("summary", { class: "btn secondary small" }, "Weitere Optionen ▾"), el("div", { class: "z-menu" },
    el("button", { class: "btn small " + (zWelt ? "" : "secondary"), title: "Kriege, Krisen, Pandemien als Kontext ein-/ausblenden",
      onclick: () => { zWelt = !zWelt; try { localStorage.setItem("zWelt", zWelt ? "1" : "0"); } catch (e) {} v.s = 0; render(); } }, "🌍 Weltgeschehen"),
    el("button", { class: "btn secondary small", onclick: () => { v.x = 20; apply(); } }, "⏮ Anfang"),
    el("button", { class: "btn secondary small", onclick: () => { v.x = Math.min(20, view.clientWidth - (W + 40) * v.s); apply(); } }, "Heute ⏭"))));
  view._zoom = f => zoomAt(f, ...zc());
  return { view, tools, init: () => { if (!v.s) fitH(); else apply(); } };
}
document.addEventListener("keydown", e => {
  const vw = document.querySelector(".z-view"); if (!vw || state.session || state.zgame || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === "+" || e.key === "=") vw._zoom(1.2); else if (e.key === "-") vw._zoom(1 / 1.2);
});

function fmtMsZ(ms) { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }

/* ---------------- Spiel ---------------- */

function zPick(pack) {
  const gk = zGameKats[pack.id] || new Set(zKats(pack));
  const pool = shuffle(pack.zeitstrahl.filter(e => gk.has(e.kat)));
  const out = [], used = new Set();
  for (const e of pool) { if (!used.has(e.jahr)) { used.add(e.jahr); out.push(e); } if (out.length === ZG_N) break; }
  return out;
}

function startZGame(pack) {
  const evs = zPick(pack);
  state.session = null; state.learn = null;
  state.zgame = {
    pack, evs, t0: Date.now(), tEnd: null,
    slots: evs.map(e => e.jahr).sort((a, b) => a - b),   // Jahreszahlen auf dem Strahl
    placed: {},          // jahr -> event
    tries: {},           // event.id -> Fehlversuche
    pts: {},             // event.id -> {jahr, monat, tag}
    sel: null, bonus: null, errors: 0, msg: null,
  };
  renderZGame();
}

function zPlace(e, jahr) {
  const g = state.zgame;
  if (g.placed[jahr]) return;
  if (e.jahr === jahr) {
    g.placed[jahr] = e; g.sel = null;
    g.pts[e.id] = { jahr: g.tries[e.id] ? 0 : 1, monat: 0, tag: 0 };
    g.bonus = e.tag ? { e, step: "monat" } : null;
    g.msg = { ok: true, text: g.tries[e.id] ? `Richtig: ${e.jahr} (nach Fehlversuch, kein Punkt)` : `Richtig: ${e.jahr}  +1` };
    if (Object.keys(g.placed).length === ZG_N && !g.bonus) g.tEnd = Date.now();
  } else {
    g.tries[e.id] = (g.tries[e.id] || 0) + 1; g.errors++;
    g.msg = { ok: false, text: `Nicht ${jahr}. Versuch es nochmals.` };
    g.shake = e.id;
  }
  renderZGame();
}

function zBonusMonth(m) {
  const g = state.zgame, b = g.bonus;
  if (m === b.e.monat) { g.pts[b.e.id].monat = 1; g.bonus = { e: b.e, step: "tag" }; g.msg = { ok: true, text: `Monat stimmt: ${MONATE_LANG[m - 1]}  +1 Bonus` }; }
  else { g.msg = { ok: false, text: `Leider nicht. Richtig: ${zDatum(b.e)}` }; zEndBonus(); }
  renderZGame();
}
function zBonusDay(v) {
  const g = state.zgame, b = g.bonus, d = parseInt(v, 10);
  if (!d || d < 1 || d > 31) return toast("Bitte einen Tag zwischen 1 und 31 eingeben.");
  if (d === b.e.tag) { g.pts[b.e.id].tag = 1; g.msg = { ok: true, text: `Genau! ${zDatum(b.e)}  +1 Bonus` }; }
  else g.msg = { ok: false, text: `Fast. Richtig: ${zDatum(b.e)}` };
  zEndBonus(); renderZGame();
}
function zEndBonus() {
  const g = state.zgame; g.bonus = null;
  if (Object.keys(g.placed).length === ZG_N && !g.tEnd) g.tEnd = Date.now();
}

function zScore(g) {
  let p = 0, max = 0;
  for (const e of g.evs) { const s = g.pts[e.id] || {}; p += (s.jahr || 0) + (s.monat || 0) + (s.tag || 0); max += 1 + (e.tag ? 2 : 0); }
  return { p, max };
}

function renderZGame() {
  const g = state.zgame, pack = g.pack;
  renderSidebar();
  const done = Object.keys(g.placed).length === ZG_N && !g.bonus;
  if (done) return renderZResult();
  const placedIds = new Set(Object.values(g.placed).map(e => e.id));
  const { p } = zScore(g);

  const cards = g.evs.filter(e => !placedIds.has(e.id)).map(e => {
    const K = zKat(pack, e.kat);
    const c = el("div", { class: "z-gcard" + (g.sel === e.id ? " sel" : "") + (g.shake === e.id ? " shake" : ""), style: `--c:${K.farbe}`,
      draggable: "true", onclick: () => { if (g.bonus) zEndBonus(); g.sel = g.sel === e.id ? null : e.id; g.msg = null; renderZGame(); },
      ondragstart: ev => { ev.dataTransfer.setData("text/plain", e.id); } },
      el("div", { class: "small muted" }, K.name), el("b", {}, e.titel));
    return c;
  });
  g.shake = null;

  const slots = g.slots.map(j => {
    const e = g.placed[j];
    const K = e ? zKat(pack, e.kat) : null;
    const drop = id => { const ev = g.evs.find(x => x.id === id); if (ev) { if (g.bonus) zEndBonus(); zPlace(ev, j); } };
    return el("div", { class: "z-row" },
      el("div", { class: "z-year big" }, j),
      el("div", { class: "z-line" }, el("span", { class: "z-node", style: e ? `background:${K.farbe}` : "" })),
      e ? el("div", { class: "z-card placed", style: `--c:${K.farbe}` }, el("div", { class: "z-card-top" }, el("b", {}, e.titel), el("span", { class: "small" }, "✔")))
        : el("div", { class: "z-slot" + (g.sel ? " ready" : ""),
            onclick: () => { if (g.sel) drop(g.sel); else toast("Zuerst ein Ereignis links anklicken."); },
            ondragover: ev => { ev.preventDefault(); ev.currentTarget.classList.add("over"); },
            ondragleave: ev => ev.currentTarget.classList.remove("over"),
            ondrop: ev => { ev.preventDefault(); drop(ev.dataTransfer.getData("text/plain")); } },
            g.sel ? "hier ablegen" : "frei"));
  });

  let bonus = null;
  if (g.bonus) {
    const b = g.bonus;
    if (b.step === "monat") {
      bonus = el("div", { class: "z-bonus" },
        el("div", {}, el("b", {}, "Bonus: "), `In welchem Monat war "${b.e.titel}"?`),
        el("div", { class: "z-months" }, MONATE.map((m, i) => el("button", { class: "seg", onclick: () => zBonusMonth(i + 1) }, m))),
        el("button", { class: "btn ghost small", onclick: () => { zEndBonus(); renderZGame(); } }, "Weiss ich nicht"));
    } else {
      const inp = el("input", { type: "text", placeholder: "Tag", style: "width:80px", autocomplete: "off",
        onkeydown: ev => { if (ev.key === "Enter") { ev.stopPropagation(); zBonusDay(inp.value); } } });
      bonus = el("div", { class: "z-bonus" },
        el("div", {}, el("b", {}, "Bonus: "), `Und an welchem Tag im ${MONATE_LANG[b.e.monat - 1]}?`),
        el("div", { style: "display:flex;gap:10px;align-items:center" }, inp,
          el("button", { class: "btn", onclick: () => zBonusDay(inp.value) }, "OK"),
          el("button", { class: "btn ghost small", onclick: () => { zEndBonus(); renderZGame(); } }, "Weiss ich nicht")));
      setTimeout(() => inp.focus(), 0);
    }
  }

  const hud = el("div", { class: "game-hud small" });
  const upd = () => { if (!hud.isConnected && hud._s) { if (!nqnAlive(hud)) clearInterval(hud._iv); return; } hud._s = true;
    hud.textContent = `⏱ ${fmtMsZ(Date.now() - g.t0)}   ·   ${p} Punkte   ·   ✗ ${g.errors}`; };
  upd(); hud._iv = setInterval(upd, 500);

  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => { state.zgame = null; render(); }, title: "Abbrechen" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${Object.keys(g.placed).length / ZG_N * 100}%` })),
      el("div", { class: "muted small" }, `${Object.keys(g.placed).length} / ${ZG_N}`), hud),
    el("h2", { style: "margin-top:0" }, "Ordne die Ereignisse dem richtigen Jahr zu"),
    g.msg ? el("div", { class: "z-msg " + (g.msg.ok ? "verdict-ok" : "verdict-bad") }, g.msg.text) : null,
    bonus,
    el("div", { class: "z-game" },
      el("div", { class: "z-pool" }, el("div", { class: "small muted" }, "Ereignisse: anklicken, dann Jahr wählen (oder ziehen)"), cards),
      el("div", { class: "z-list" }, slots))));
}

function renderZResult() {
  const g = state.zgame, pack = g.pack;
  if (!g.tEnd) g.tEnd = Date.now();
  const ms = g.tEnd - g.t0, { p, max } = zScore(g);
  const prev = zBest(pack);
  if (!g.saved) {
    g.saved = true;
    if (!prev || p > prev.punkte || (p === prev.punkte && ms < prev.ms)) {
      state.progress._spiele[pack.id + ":zeit"] = { punkte: p, ms, ts: Date.now() }; saveProgress(); g.rec = true;
    }
  }
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, "Zeitstrahl – Auswertung"),
    el("div", { class: "big-score" }, `${p} / ${max}`),
    el("div", { class: "muted" }, "Punkte inkl. Bonus für Monat und Tag"),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, fmtMsZ(ms)), el("span", {}, "Zeit")),
      el("div", { class: "stat" }, el("b", {}, g.errors), el("span", {}, "Fehlversuche")),
      el("div", { class: "stat" }, el("b", {}, prev ? prev.punkte : "–"), el("span", {}, "Bestwert vorher"))),
    g.rec ? el("h3", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    el("div", { class: "z-list" }, g.evs.slice().sort((a, b) => a.jahr - b.jahr).map(e => {
      const K = zKat(pack, e.kat), s = g.pts[e.id] || {};
      return el("div", { class: "z-row" },
        el("div", { class: "z-year" }, e.jahr),
        el("div", { class: "z-line" }, el("span", { class: "z-node", style: `background:${K.farbe}` })),
        el("div", { class: "z-card open", style: `--c:${K.farbe}` },
          el("div", { class: "z-card-top" }, el("b", {}, e.titel),
            el("span", { class: "small" }, zDatum(e) + "  ·  " + (["Jahr", "Monat", "Tag"].filter((_, i) => [s.jahr, s.monat, s.tag][i]).map(x => x + " ✔").join(" ") || "0 Punkte"))),
          el("div", { class: "z-card-x" }, e.text, el("div", { class: "source" }, "Quelle: " + e.quelle))));
    })),
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => startZGame(pack) }, "Neue Runde"),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; render(); } }, "Zur Übersicht"))));
}
