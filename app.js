/* NQN-Quiz – Oberflaeche und Quiz-Logik (laeuft komplett offline). */
"use strict";

const PASS = 0.6;          // ab diesem Anteil gilt eine Antwort als richtig ("gekonnt" erst nach 2x an verschiedenen Tagen, siehe gekonnt())
const RANDOM_ROUND = 15;   // Anzahl Fragen fuer "Zufallsrunde"

const state = {
  packs: [],
  progress: {},
  activePack: null,
  session: null,
};

let api = null;

/* ---------------- Hilfsfunktionen ---------------- */

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// **fett** im Fragetext -> <b>, sonst reiner Text (kein HTML aus Paketen)
function richText(str) {
  // ```...``` = Code-Block (Prog 1), **...** = fett
  return String(str).split(/\n?```\n?([\s\S]*?)\n?```\n?/).flatMap((part, j) => j % 2 ? [el("pre", { class: "code" }, part)] :
    part.split(/\*\*(.+?)\*\*/s).map((t, i) => i % 2 ? el("b", {}, t) : t));
}

const main = () => document.getElementById("main");

function toast(msg, ms = 3500) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add("hidden"), ms);
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pct(x) { return Math.round(x * 100) + "%"; }

const LEVEL_LABEL = { dummy: "Aufwärmen", basis: "Skriptwissen", transfer: "Um die Ecke denken" };
const TYPE_LABEL = { mc: "Multiple Choice", text: "Freitext", zahl: "Rechnen", zeit: "Eintippen", zuordnen: "Zuordnen", zahlen: "Rechnen" };

function isJaNein(q) {
  if (q.typ !== "mc" || q.optionen.length !== 2) return false;
  const a = q.optionen.join("/");
  return a === "Ja/Nein" || a === "Wahr/Falsch";
}
function binLabel(q) { return q.optionen.join("/"); }

// Variante: "ki" (pack.bloecke) oder "probe" (pack.probepruefung, feste Fragen aus Probepruefungen)
const variante = {};
function hasProbe(pack) { return Array.isArray(pack.probepruefung) && pack.probepruefung.length > 0; }
function currentVariant(pack) { return variante[pack.id] || (pack.bloecke && pack.bloecke.length ? "ki" : "probe"); }
function blocksOf(pack) {
  return currentVariant(pack) === "probe" && hasProbe(pack) ? pack.probepruefung : (pack.bloecke || []);
}

function allQuestions(pack) {
  const out = [];
  blocksOf(pack).forEach((b, bi) => b.fragen.forEach(q => out.push({ block: b, bi, q })));
  return out;
}

function prog(packId) {
  if (!state.progress[packId]) state.progress[packId] = {};
  return state.progress[packId];
}

function saveProgress() {
  if (api) api.save_progress(state.progress).catch(() => toast("Fortschritt konnte nicht gespeichert werden."));
}

/* ---------------- Wiederholung (verteiltes Lernen) ----------------
   Pro Frage zusätzlich zu {n, last, best, ts}: st = richtige Tage in Folge, okd = Tag der letzten richtigen Antwort,
   due = Tag der nächsten Wiederholung (Tage wie flash.js today()).
   "Gekonnt" erst nach 2x richtig an verschiedenen Tagen (und zuletzt richtig).
   Falsch -> morgen wieder, dann nach 3, 7, 14, 30 Tagen. Vor der Prüfung höchstens die Hälfte der Tage bis dahin,
   damit alles noch mindestens einmal drankommt. Alte Einträge ohne st: zuletzt richtig und n >= 2 gilt als gekonnt. */
const WDH_IVL = [1, 3, 7, 14, 30];
const WDH_RUNDE = 20;
function wdhTag(ms) { const t = ms === undefined ? Date.now() : ms; return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 864e5); }
function wdhStufe(r) { if (!r) return 0; if (typeof r.st === "number") return r.st; return r.last >= PASS ? (r.n >= 2 ? 2 : 1) : 0; }
function gekonnt(r) { return !!r && r.last >= PASS && wdhStufe(r) >= 2; }
function wdhPruefTag(packId) {
  const eigene = (typeof kal !== "undefined" && kal && kal.pruefungen) || [];
  const e = eigene.find(x => x.pack === packId && x.datum) || (typeof KAL_DEFAULT_EXAMS !== "undefined" ? KAL_DEFAULT_EXAMS.find(x => x.pack === packId) : null);
  return e && e.datum ? wdhTag(new Date(e.datum + "T12:00:00").getTime()) : null;
}
// Abstand vor der Prüfung kappen (gilt auch für Flashcards)
function wdhKappen(tage, packId, heute = wdhTag()) {
  const pt = wdhPruefTag(packId);
  return pt && pt > heute ? Math.max(1, Math.min(tage, Math.floor((pt - heute) / 2))) : tage;
}
function wdhDue(r) {
  if (!r) return null;
  if (typeof r.due === "number") return r.due;
  return r.ts ? wdhTag(r.ts) + WDH_IVL[Math.min(wdhStufe(r), WDH_IVL.length - 1)] : null;
}
function wdhUpdate(pack, r, score) {
  const heute = wdhTag(), st = wdhStufe(r);
  if (score >= PASS) { r.st = r.okd === heute ? Math.max(1, st) : st + 1; r.okd = heute; }
  else r.st = 0;
  r.due = heute + wdhKappen(WDH_IVL[Math.min(r.st, WDH_IVL.length - 1)], pack.id, heute);
}
// Woher die Fragen eines Fachs kommen (Unterpakete wie Prog-1-/Physik-Übungen brauchen ihr eigenes Paket in der Session)
function wdhQuellen(pack) {
  const out = [];
  const add = (src, name, blocks) => {
    const items = [], seen = new Set();
    (blocks || []).forEach((b, bi) => (b.fragen || []).forEach(q => { if (!seen.has(q.id)) { seen.add(q.id); items.push({ block: b, bi, q }); } }));
    const o = out.find(x => x.src === src);
    if (o) { const ids = new Set(o.items.map(it => it.q.id)); o.items.push(...items.filter(it => !ids.has(it.q.id))); }
    else if (items.length) out.push({ src, name, items });
  };
  if (pack.p1_uebungen && typeof p1Sub === "function") add(p1Sub(pack), "Übungen", p1Sub(pack).probepruefung);
  if (pack.ph_uebungen && typeof ph1Sub === "function") add(ph1Sub(pack), "Übungsaufgaben", ph1Sub(pack).probepruefung);
  add(pack, pack.p1_uebungen || pack.ph_uebungen ? variantName(pack, "probe") : "Fragen", pack.bloecke);
  add(pack, pack.p1_uebungen || pack.ph_uebungen ? variantName(pack, "probe") : "Fragen", pack.probepruefung);
  return out;
}
function wdhFaellig(pack) {
  const p = prog(pack.id), heute = wdhTag();
  return wdhQuellen(pack).map(q => {
    const f = q.items.filter(it => { const d = wdhDue(p[it.q.id]); return d !== null && d <= heute; });
    f.sort((a, b) => wdhDue(p[a.q.id]) - wdhDue(p[b.q.id]) || (p[a.q.id].last || 0) - (p[b.q.id].last || 0));
    const bald = q.items.filter(it => wdhDue(p[it.q.id]) === heute + 1).length;
    return Object.assign({}, q, { faellig: f, bald });
  });
}
function wdhBox(pack) {
  if (!pack || pack.zeitstrahl || pack.baum) return null;
  const Q = wdhFaellig(pack), n = Q.reduce((s, q) => s + q.faellig.length, 0), bald = Q.reduce((s, q) => s + q.bald, 0);
  const p = prog(pack.id);
  if (!Q.some(q => q.items.some(it => p[it.q.id]))) return null;           // noch nichts bearbeitet
  const erkl = el("div", { class: "muted small" }, "Falsches kommt morgen wieder, Richtiges nach 3, 7, 14 Tagen. „Gekonnt“ = 2× richtig an verschiedenen Tagen."
    + (wdhPruefTag(pack.id) > wdhTag() ? " Vor der Prüfung werden die Abstände kürzer, damit alles nochmals drankommt." : ""));
  if (!n) return el("div", { class: "wdh-box leer" },
    el("div", {}, el("b", {}, "Heute nichts fällig."), bald ? ` Morgen: ${bald} ${bald === 1 ? "Frage" : "Fragen"}.` : ""), erkl);
  return el("div", { class: "wdh-box" },
    el("div", { class: "wdh-text" }, el("b", {}, `Heute fällig: ${n} ${n === 1 ? "Frage" : "Fragen"}`), erkl),
    el("div", { class: "btn-row wdh-btns" }, Q.filter(q => q.faellig.length).map(q => {
      const k = Math.min(WDH_RUNDE, q.faellig.length);
      return el("button", { class: "btn", onclick: () => startSession(q.src, q.faellig.slice(0, k), "Wiederholung · heute fällig") },
        (Q.filter(x => x.faellig.length).length > 1 ? q.name + ": " : "") + (k < q.faellig.length ? `${k} von ${q.faellig.length} wiederholen` : `${k} wiederholen`));
    })));
}

function blockStats(pack, block) {
  const p = prog(pack.id);
  let done = 0, good = 0;
  for (const q of block.fragen) {
    const r = p[q.id];
    if (r) { done++; if (gekonnt(r)) good++; }
  }
  return { total: block.fragen.length, done, good };
}

function wrongItems(pack) {
  const p = prog(pack.id);
  return allQuestions(pack).filter(it => p[it.q.id] && p[it.q.id].last < PASS);
}

/* ---------------- Sidebar ---------------- */

// Kategorie eines Fachs wie im NQN Calendar (tech = blau, fach = orange, kontext = gruen)
const SIDE_KAT_ORDER = ["tech", "fach", "kontext"];
const SIDE_KAT_NAME = { tech: "Technisch", fach: "Fachmodule", kontext: "Kontext" };
function packKat(pack) {
  const exams = (typeof kal !== "undefined" && kal && kal.pruefungen) || [];
  const e = exams.find(x => x.pack === pack.id) || (typeof KAL_DEFAULT_EXAMS !== "undefined" ? KAL_DEFAULT_EXAMS.find(x => x.pack === pack.id) : null);
  if (e && typeof kalKat === "function") return kalKat(e);
  return /analysis|algebra|physik|mathe|statistik|chemie/i.test(pack.fach) ? "tech"
    : /icam|intercultural|kommunikation|englisch|kontext/i.test(pack.fach) ? "kontext" : "fach";
}

// Zeitstrahl- und Aviatikbaum-Pakete sind Unter-Tabs von Aviation Basics (keine eigenen Sidebar-Einträge)
const AVBA_ID = "avba-hs2026";
function isSubPack(p) { return (Array.isArray(p.zeitstrahl) || !!p.baum) && !p.bloecke && !p.probepruefung; }
function avbaPack() { return state.packs.find(p => p.id === AVBA_ID); }
function avbaSubs() { return avbaPack() ? state.packs.filter(isSubPack) : []; }
// Gewählte Unter-Tabs pro Fach merken (bleiben nach Startseite und Neuladen erhalten)
const nqnTabs = (() => { try { return JSON.parse(localStorage.getItem("nqnTabs") || "{}"); } catch (e) { return {}; } })();
function tabOf(key, def) { return nqnTabs[key] || def; }
function setTab(key, v) { nqnTabs[key] = v; try { localStorage.setItem("nqnTabs", JSON.stringify(nqnTabs)); } catch (e) {} }
function openPack(pack) {
  // Wechsel in einen anderen Fach-Tab: offene Übung des alten Tabs merken, gemerkte des neuen zurückholen
  if (tabKey(pack) !== tabKey(state.activePack)) { tcLeave(); if (tcEnter(pack)) return; }
  state.session = null; state.learn = null; state.zgame = null; state.fc = null; state.fcm = null; state.activePack = pack; render();
}

/* Offene Spiele/Übungen pro Fach-Tab: Wer auf die Startseite (oder in einen anderen Tab) wechselt und danach
   wieder auf das Fach klickt, findet Quiz, Spiel oder Flashcards genau so wieder, wie er sie verlassen hat
   (eingetippte Antworten, Scroll-Position). Ohne Zeitlimit, solange die Seite offen bleibt. Spiel-Uhren pausieren. */
const TC_VIEW = ["session", "learn", "zgame", "fc", "fcm"];
const tabCache = new Map();   // Tab-Schlüssel -> { nodes, view, scroll, focus, away }
let tcPending = null, tcFocus = null;
document.getElementById("main").addEventListener("focusin", e => { tcFocus = e.target; });   // Klick in die Sidebar nimmt den Fokus weg
// Ein Schlüssel pro Sidebar-Eintrag (Unterpakete wie Zeitstrahl/Aviatikbaum oder Physik-Übungen zählen zum Fach)
function tabKey(pack) {
  if (!pack) return null;
  if (pack._parent) pack = pack._parent;
  return isSubPack(pack) && avbaPack() ? AVBA_ID : pack.id;
}
// Vor dem Verlassen des aktuellen Fach-Tabs aufrufen (Startseite, Kalender, Tagesplaner, anderes Fach)
function tcLeave() {
  const key = tabKey(state.activePack);
  if (!key) return;
  if (!TC_VIEW.some(k => state[k])) { tabCache.delete(key); return; }   // nur Übersicht offen: nichts zu merken
  const m = main(), view = { activePack: state.activePack };
  TC_VIEW.forEach(k => { view[k] = state[k]; });
  tabCache.set(key, { nodes: [...m.childNodes], view, scroll: m.scrollTop, focus: tcFocus && m.contains(tcFocus) ? tcFocus : null, away: Date.now() });
}
// Gemerkte Ansicht des Tabs zurückholen; false = keine vorhanden
function tcEnter(pack) {
  const key = tabKey(pack), c = tabCache.get(key);
  if (!c) return false;
  tabCache.delete(key);
  TC_VIEW.forEach(k => { state[k] = c.view[k]; });
  const ap = c.view.activePack;
  state.activePack = (ap && !ap._parent && state.packs.find(p => p.id === ap.id)) || ap;
  state.kal = null; state.tp = null;
  const d = Date.now() - c.away;   // Spielzeit läuft nicht weiter, solange man weg war
  [state.zgame, state.session && state.session.game].forEach(g => {
    if (!g || typeof g.t0 !== "number" || g.done || g.tEnd) return;
    g.t0 += d;
    if (g.cur && typeof g.cur.t === "number") g.cur.t += d;
  });
  tcPending = c;
  render();   // Sidebar & Co. wie gewohnt, der Inhalt kommt aus tcRestoreView()
  return true;
}
function tcRestoreView() {
  const c = tcPending;
  tcPending = null;
  const m = main();
  m.replaceChildren(...c.nodes);
  m.scrollTop = c.scroll;
  if (c.focus && c.focus.isConnected) c.focus.focus({ preventScroll: true });
}
// Gehört ein Element zur sichtbaren Seite oder zu einem gemerkten Tab? (Spiel-Uhren laufen dann weiter)
function nqnAlive(node) {
  if (node.isConnected) return true;
  for (const c of tabCache.values()) if (c.nodes.some(n => n.contains(node))) return true;
  return false;
}
// Laufende Anzeige (z.B. Spielzeit): zählt, solange sichtbar; pausiert in einem gemerkten Tab
function nqnTick(node, fn, ms) {
  const iv = setInterval(() => { if (node.isConnected) node.textContent = fn(); else if (!nqnAlive(node)) clearInterval(iv); }, ms);
}
function avbaTabs(pack) {
  const av = avbaPack(), subs = avbaSubs();
  if (!av || !subs.length || (pack !== av && !subs.includes(pack))) return null;
  const tabs = [[av, "Prüfung & Lernen"]].concat(subs.map(p => [p, p.baum ? "Aviatikbaum" : (p.fach || "Zeitstrahl")]));
  return el("div", { class: "variant-switch avba-tabs" }, tabs.map(([p, label]) =>
    el("button", { class: "seg" + (p === pack ? " active" : ""), onclick: () => { setTab("avba", p.id); openPack(p); } }, label)));
}

function renderSidebar() {
  const list = document.getElementById("subject-list");
  const av = avbaPack(), subs = avbaSubs();
  const active = state.activePack && subs.includes(state.activePack) ? av : state.activePack;
  const btn = (pack, cls) => el("button", {
    class: "side-btn " + cls + (active === pack ? " active" : ""),
    title: pack.fach, onclick: () => openPack(pack === av ? (subs.find(p => p.id === tabOf("avba")) || av) : pack),
  }, pack.kuerzel || pack.fach);
  const faecher = state.packs.filter(p => !subs.includes(p) && !isSubPack(p));
  const groups = SIDE_KAT_ORDER.map(k => [k, faecher.filter(p => packKat(p) === k)]).filter(([, ps]) => ps.length);
  const out = [];
  groups.forEach(([k, ps]) => {
    out.push(el("div", { class: "side-group side-group-" + k }, SIDE_KAT_NAME[k]));
    ps.forEach(p => out.push(btn(p, "kat-" + k)));
  });
  // Falls Aviation Basics fehlt: Zeitstrahl/Baum wie bisher einzeln
  state.packs.filter(p => isSubPack(p) && !subs.includes(p)).forEach(p => out.push(btn(p, "side-zeit")));
  list.replaceChildren(...out);
}

// Import ueber einen versteckten <input type=file> (stabiler als der native Dialog).
function importPack() {
  if (!api) return;
  const inp = el("input", { type: "file", accept: ".json,application/json", multiple: true, style: "display:none" });
  inp.addEventListener("change", async () => {
    const ok = [], errs = [];
    for (const f of inp.files) {
      try {
        const res = await api.save_pack(f.name, await f.text());
        res.ok ? ok.push(res.fach) : errs.push(res.error);
      } catch (e) { errs.push(f.name + ": " + e); }
    }
    inp.remove();
    if (errs.length) toast("Fehler: " + errs.join("; "), 7000);
    if (ok.length) {
      toast("Importiert: " + ok.join(", "));
      await loadPacks();
      render();
    }
  });
  document.body.append(inp);
  inp.click();
}

/* ---------------- Ansichten ---------------- */

function render() {
  renderSidebar();
  if (tcPending) return tcRestoreView();   // gemerkte Ansicht eines Fach-Tabs
  if (state.fc && !state.session) return renderFc();
  if (state.fcm && !state.session) return renderFcManage();
  if (state.zgame && !state.session) return renderZGame();
  if (state.learn && !state.session) return renderUtcLearn();
  if (state.session) return renderQuestion();
  if (state.activePack) return renderOverview(state.activePack);
  renderHome();
}

function renderHome() {
  const lid = el("img", { class: "cover-lid", src: "cover_lid.png", alt: "" });
  const blink = () => { lid.classList.remove("blink"); void lid.offsetWidth; lid.classList.add("blink"); };
  const cover = el("div", { class: "cover", title: "NQN – Nid Ganz Gwöhlech", onclick: () => { blink(); countBlink(); } },
    el("img", { class: "cover-img", src: "cover.jpg", alt: "NQN" }), lid);
  if (!state._blinked) { state._blinked = true; setTimeout(blink, 900); }
  main().replaceChildren(el("div", { class: "home-page" }, el("div", { class: "home-split" },
    el("div", { class: "home-half" }, el("img", { class: "home-logo", src: "nqn_schrift.png", alt: "NQN" })), el("div", { class: "home-half" }, el("div", { class: "home-text" },
    window.nqnGreeting ? el("div", { class: "greet" }, el("h1", {}, nqnGreeting()), el("p", { class: "muted" }, "Willkommen bei NQN-Quiz")) : null,
    state.packs.length
      ? el("p", { class: "muted" }, "Wähle links ein Fach, um zu lernen.")
      : el("p", { class: "muted" }, "Noch keine Fächer vorhanden. Importiere ein Fragenpaket (.json)."),
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: importPack }, "Fragenpaket importieren"),
      el("button", { class: "btn secondary info-btn", title: "Wie erstelle ich ein Fragenpaket?", onclick: () => showPackInfo() }, "i")),
    el("div", { class: "btn-row" },
      el("button", { class: "btn secondary", onclick: () => window.openFeedback && openFeedback() }, "💬 Feedback"))))),
    el("div", { class: "home-cover" }, cover)));
}

function renderOverview(pack) {
  const sub = (typeof isTimelinePack === "function" && isTimelinePack(pack)) ? renderTimelineOverview
    : (typeof isBaumPack === "function" && isBaumPack(pack)) ? renderBaumOverview : null;
  if (sub) {
    sub(pack);
    const t = avbaTabs(pack);
    if (t) main().firstElementChild?.prepend(t);
    return;
  }
  const qs = allQuestions(pack);
  const p = prog(pack.id);
  const done = qs.filter(it => p[it.q.id]).length;
  const good = qs.filter(it => gekonnt(p[it.q.id])).length;
  const wrong = wrongItems(pack);

  const blocks = blocksOf(pack).map((b, bi) => {
    const s = blockStats(pack, b);
    return el("div", { class: "block-item" + (pack.ph_uebungen && s.done === s.total ? " ph1-done" : ""), onclick: () => startSession(pack, b.fragen.map(q => ({ block: b, bi, q })), b.titel) },
      el("div", { class: "block-num" }, bi + 1),
      el("div", { class: "block-title" }, b.titel,
        b.kapitel ? el("div", { class: "muted small" }, b.kapitel) : null),
      el("div", { class: "block-score small muted" },
        s.done ? `${s.good}/${s.total} gekonnt` : "noch offen",
        el("div", { class: "bar" }, el("div", { style: `width:${(s.good / s.total) * 100}%` })))
    );
  });

  main().replaceChildren(el("div", { class: "wrap" },
    avbaTabs(pack),
    el("h1", {}, pack.fach),
    pack.beschreibung ? el("div", { class: "muted" }, pack.beschreibung) : null,
    hasProbe(pack) && pack.bloecke && pack.bloecke.length ? el("div", { class: "variant-switch" },
      ["ki", "probe"].map(v => [v, `${variantName(pack, v)} (${(v === "ki" ? pack.bloecke : pack.probepruefung).reduce((n, b) => n + b.fragen.length, 0)})`]).map(([v, label]) =>
        el("button", { class: "seg" + (currentVariant(pack) === v ? " active" : ""),
          onclick: () => { variante[pack.id] = v; render(); } }, label))) : null,
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, qs.length), el("span", {}, "Fragen")),
      el("div", { class: "stat" }, el("b", {}, done), el("span", {}, "bearbeitet")),
      el("div", { class: "stat" }, el("b", {}, done ? pct(good / done) : "–"), el("span", {}, "gekonnt")),
      el("div", { class: "stat" }, el("b", {}, wrong.length), el("span", {}, "zuletzt falsch"))
    ),
    wdhBox(pack),
    el("div", { class: "btn-row" },
      pack.pruefung_zufall && typeof phStartZufall === "function"
        ? el("button", { class: "btn", onclick: () => phStartZufall(pack) }, `${variantName(pack, currentVariant(pack))} (${pack.pruefung_zufall} zufällige Aufgaben)`)
        : el("button", { class: "btn", onclick: () => startSession(pack, qs, variantName(pack, currentVariant(pack))) }, `${variantName(pack, currentVariant(pack))} starten (${qs.length} Fragen)`),
      el("button", { class: "btn secondary", onclick: () => startSession(pack, shuffle(qs).slice(0, RANDOM_ROUND), "Zufallsrunde") }, `Zufallsrunde (${Math.min(RANDOM_ROUND, qs.length)})`),
      el("button", { class: "btn secondary", disabled: !wrong.length, onclick: () => startSession(pack, shuffle(wrong), "Fehler wiederholen") }, `Fehler wiederholen (${wrong.length})`),
      typeof simButton === "function" ? simButton(pack) : null
    ),
    typeof renderFcSection === "function" ? renderFcSection(pack) : null,
    Array.isArray(pack.spiele) && pack.spiele.includes("utc") && typeof renderUtcSection === "function" ? renderUtcSection(pack) : null,
    Array.isArray(pack.spiele) && pack.spiele.includes("formellabor") && typeof renderFormelSection === "function" ? renderFormelSection(pack) : null,
    Array.isArray(pack.spiele) && pack.spiele.includes("freiheiten") && typeof renderFreiSection === "function" ? renderFreiSection(pack) : null,
    el("h2", {}, pack.pruefung_zufall ? "Aufgaben einzeln" : "Themenblöcke"),
    el("div", { class: "block-list" }, blocks),
    typeof renderGlossarSection === "function" ? renderGlossarSection(pack) : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn ghost small", onclick: () => resetProgress(pack) }, "Fortschritt zurücksetzen"))
  ));
}

// Einheitliche Namen: KI-generierte Prüfungen heissen überall "KI-Übungsprüfung",
// echte Prüfungen beschreiben, was sie waren.
const PRUEF_NAMEN = {
  "avba-hs2026": { probe: "Sample Exam (Original)" },
  "aviation-law-hs2026": { probe: "Probeprüfung (Original)" },
  "icam-hs2026": { probe: "Übungsfragen aus den Folien (Original)" },
  "prog1-hs2026": { probe: "Semesterendprüfung PROG 1 (Original)" },
  "physik1-hs2026": { probe: "KI-Übungsprüfung" },
};
function variantName(pack, v) {
  const m = PRUEF_NAMEN[pack.id] || {};
  if (m[v]) return m[v];
  return v === "ki" ? "KI-Übungsprüfung" : "Probeprüfung (Original)";
}

function resetProgress(pack) {
  if (!confirmInline("Fortschritt für " + pack.fach + " wirklich löschen?")) return;
  state.progress[pack.id] = {};
  (state.progress._resets = state.progress._resets || {})[pack.id] = Date.now();   // damit andere Geräte den Reset übernehmen
  saveProgress();
  render();
}

// Bestaetigung ohne Browser-Dialog: erster Klick fragt, zweiter Klick innerhalb 4s bestaetigt.
function confirmInline(msg) {
  const now = Date.now();
  if (confirmInline._msg === msg && now - confirmInline._t < 4000) { confirmInline._msg = null; return true; }
  confirmInline._msg = msg; confirmInline._t = now;
  toast(msg + " Zum Bestätigen nochmals klicken.", 4000);
  return false;
}

/* ---------------- Quiz ---------------- */

function startSession(pack, items, label, game = null) {
  if (!items.length) return;
  state.learn = null; state.zgame = null; state.fc = null; state.fcm = null;
  state.session = { pack, items, label, idx: 0, results: [], answered: false, game };
  render();
}

function renderQuestion() {
  const s = state.session;
  const { q, block, bi } = s.items[s.idx];
  s.answered = false;
  s.current = { q };

  const meta = q._utcLevel ? block.titel : [`Block ${bi + 1}: ${block.titel}`, isJaNein(q) ? binLabel(q) : TYPE_LABEL[q.typ], LEVEL_LABEL[q.stufe], q.punkte ? q.punkte + (q.punkte === 1 ? " Punkt" : " Punkte") : null].filter(Boolean).join("  ·  ");

  let answerArea;
  if (isJaNein(q)) {
    s.current.order = [0, 1];
    s.current.selected = new Set();
    const opts = el("div", { class: "options yesno" },
      [0, 1].map(oi => el("button", {
        class: "option yn", "data-oi": oi,
        onclick: () => { if (!s.answered) { selectOption(oi, false); checkAnswer(); } },
      }, q.optionen[oi]))
    );
    s.current.optsEl = opts;
    answerArea = opts;
  } else if (q.typ === "mc") {
    const multi = q.richtig.length > 1;
    const order = q.fixe_reihenfolge ? q.optionen.map((_, i) => i) : shuffle(q.optionen.map((_, i) => i));
    s.current.order = order;
    s.current.selected = new Set();
    const opts = el("div", { class: "options" + (q.optSvg ? " svg-opts" : "") },
      order.map((oi, pos) => el("div", {
        class: "option", "data-oi": oi,
        onclick: () => selectOption(oi, multi),
      }, el("span", { class: "key" }, pos + 1), q.optSvg ? el("span", { class: "opt-svg", html: q.optSvg[oi] }) : el("span", {}, q.optionen[oi])))
    );
    s.current.optsEl = opts;
    answerArea = el("div", {},
      multi ? el("div", { class: "small", style: "margin-bottom:10px;opacity:.7" }, "Mehrere Antworten richtig") : null,
      opts);
  } else if (q.typ === "zeit") {
    const inp = el("input", { type: "text", placeholder: "hh:mm", autocomplete: "off", style: "width:140px" });
    s.current.input = inp;
    s.current.day = null;
    const days = el("div", { class: "variant-switch day-pick" }, q.tage.map(t =>
      el("button", { class: "seg", "data-day": t, onclick: () => {
        if (s.answered) return;
        s.current.day = t;
        for (const b of days.children) b.classList.toggle("active", b.dataset.day === t);
        inp.focus();
      } }, t)));
    s.current.daysEl = days;
    answerArea = el("div", {},
      el("div", { class: "small", style: "margin-bottom:6px;opacity:.7" }, "Datum / Tag"), days,
      el("div", { class: "small", style: "margin:14px 0 6px;opacity:.7" }, "Lokalzeit (LT)"),
      el("div", { style: "display:flex;align-items:baseline" }, inp, el("span", { class: "unit" }, "LT")));
  } else if (q.typ === "zuordnen" && typeof phZuRender === "function") {
    answerArea = phZuRender(q, s.current);
  } else if (q.typ === "zahlen" && typeof an1ZahlenRender === "function") {
    answerArea = an1ZahlenRender(q, s.current);
  } else if (q.typ === "zahl") {
    const inp = el("input", { type: "text", placeholder: "Ergebnis eingeben…", autocomplete: "off" });
    s.current.input = inp;
    answerArea = el("div", { style: "display:flex;align-items:baseline" }, inp, q.einheit ? el("span", { class: "unit" }, q.einheit) : null);
  } else {
    const ta = el("textarea", { placeholder: "Deine Antwort…" });
    s.current.input = ta;
    answerArea = ta;
  }

  const checkBtn = el("button", { class: "btn" + (isJaNein(q) ? " hidden" : ""), onclick: checkAnswer }, "Prüfen");
  s.current.checkBtn = checkBtn;
  s.current.feedbackHost = el("div");

  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: endSession, title: "Abbrechen" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${(s.idx / s.items.length) * 100}%` })),
      el("div", { class: "muted small" }, `${s.idx + 1} / ${s.items.length}`),
      typeof utcHud === "function" ? utcHud() : null
    ),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card" + (/\*\*|```/.test(q.frage) ? " rich" : "") }, el("div", { class: "q-meta" }, meta), richText(q.frage),
        q.svg ? el("div", { class: "q-svg", html: q.svg }) : null),
      el("div", { class: "a-card" }, answerArea)
    ),
    el("div", { class: "btn-row", style: "margin-left:90px" }, checkBtn),
    el("div", { class: "kbd-hint" },
      q.typ === "mc" ? (isJaNein(q) ? (q.optionen[0] === "Wahr" ? "Klicken oder Taste W / F" : "Klicken oder Taste J / N") : "Tasten 1–" + q.optionen.length + " wählen · Enter prüfen") : q.typ === "text" ? "Strg+Enter prüfen" : q.typ === "zeit" ? "Tag anklicken, Zeit tippen (z.B. 06:30 oder 0630) · Enter prüfen" : q.typ === "zuordnen" ? "Kacheln in die Felder ziehen (oder antippen, dann Feld wählen)" : "Enter prüfen"),
    s.current.feedbackHost
  ));
  if (s.current.input) s.current.input.focus();
}

function selectOption(oi, multi) {
  const c = state.session.current;
  if (state.session.answered) return;
  if (multi) { c.selected.has(oi) ? c.selected.delete(oi) : c.selected.add(oi); }
  else { c.selected = new Set([oi]); }
  for (const o of c.optsEl.children) o.classList.toggle("selected", c.selected.has(+o.dataset.oi));
}

function parseNumber(str) {
  const s = String(str).trim().replace(/['’\s]/g, "").replace(",", ".");
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return NaN;
  return parseFloat(s);
}

function checkAnswer() {
  const s = state.session;
  if (s.answered) return nextQuestion();
  const { q } = s.current;
  const fb = [];

  if (q.typ === "mc") {
    const c = s.current;
    if (!c.selected.size) return toast("Bitte zuerst eine Antwort wählen.");
    const correct = new Set(q.richtig);
    const ok = c.selected.size === correct.size && [...c.selected].every(i => correct.has(i));
    c.optsEl.classList.add("locked");
    for (const o of c.optsEl.children) {
      const oi = +o.dataset.oi;
      if (correct.has(oi)) o.classList.add("correct");
      else if (c.selected.has(oi)) o.classList.add("wrong");
    }
    finish(ok ? 1 : 0, fb);
  } else if (q.typ === "zeit") {
    const c = s.current;
    const t = parseClock(c.input.value);
    if (!c.day) return toast("Bitte zuerst den Tag wählen.");
    if (!t) return toast("Bitte die Uhrzeit als hh:mm eingeben, z.B. 06:30.");
    const dayOk = c.day === q.loesung_tag, timeOk = t === q.loesung_zeit;
    c.input.value = t; c.input.disabled = true;
    for (const b of c.daysEl.children) {
      if (b.dataset.day === q.loesung_tag) b.classList.add("correct");
      else if (b.dataset.day === c.day) b.classList.add("wrong");
    }
    fb.push(el("p", {}, el("b", {}, "Lösung: "), `${q.loesung_tag}, ${q.loesung_zeit} LT`));
    if (!dayOk && timeOk) fb.push(el("p", {}, "Uhrzeit stimmt, aber der Tag nicht. In der Prüfung wäre das falsch."));
    if (dayOk && !timeOk) fb.push(el("p", {}, `Tag stimmt, Uhrzeit nicht (deine: ${t}).`));
    finish(dayOk && timeOk ? 1 : 0, fb);
  } else if (q.typ === "zuordnen") {
    const sc = phZuCheck(q, s.current, fb);
    if (sc === null) return;
    finish(sc, fb);
  } else if (q.typ === "zahlen") {
    const sc = an1ZahlenCheck(q, s.current, fb);
    if (sc === null) return;
    finish(sc, fb);
  } else if (q.typ === "zahl") {
    const v = parseNumber(s.current.input.value);
    if (Number.isNaN(v)) return toast("Bitte eine Zahl eingeben.");
    const tol = q.toleranz !== undefined ? q.toleranz : Math.abs(q.loesung) * 0.01;
    const ok = Math.abs(v - q.loesung) <= tol + 1e-12;
    s.current.input.disabled = true;
    fb.push(el("p", {}, el("b", {}, "Lösung: "), `${q.loesung}${q.einheit ? " " + q.einheit : ""}`));
    finish(ok ? 1 : 0, fb);
  } else {
    // Freitext: Musterloesung zeigen, Kernpunkte selbst abhaken
    const text = s.current.input.value.trim();
    if (!text && !s.current.skipConfirmed) {
      s.current.skipConfirmed = true;
      return toast("Antwortfeld ist leer. Nochmals prüfen, um die Lösung trotzdem zu sehen.");
    }
    s.current.input.readOnly = true;
    showSelfGrading(q);
  }
}

function showSelfGrading(q) {
  const s = state.session;
  const kp = q.kernpunkte || [];
  const boxes = kp.map(k => el("input", { type: "checkbox" }));
  const host = s.current.feedbackHost;
  const gradeBtn = el("button", { class: "btn" }, "Bewertung übernehmen");

  host.replaceChildren(el("div", { class: "feedback" },
    el("h3", {}, "Musterlösung"),
    el("p", {}, richText(q.musterloesung)),
    kp.length ? el("h3", { style: "margin-top:18px" }, "Welche Kernpunkte hast du genannt?") : null,
    kp.length ? el("ul", { class: "kp-list" }, kp.map((k, i) => el("li", {}, el("label", {}, boxes[i], el("span", {}, typeof richText === "function" ? richText(k) : k))))) : null,
    q.erklaerung ? el("p", { class: "muted" }, richText(q.erklaerung)) : null,
    q.quelle ? el("div", { class: "source" }, "Quelle: " + q.quelle) : null,
    el("div", { class: "btn-row" }, gradeBtn)
  ));
  s.current.checkBtn.classList.add("hidden");
  s.selfGrading = true;
  gradeBtn.onclick = () => {
    s.selfGrading = false;
    const score = kp.length ? boxes.filter(b => b.checked).length / kp.length : 1;
    boxes.forEach(b => (b.disabled = true));
    gradeBtn.remove();
    finish(score, [], true);
  };
  gradeBtn.focus();
}

// Resultat einer Frage im Fortschritt speichern (auch von der Prüfungssimulation genutzt)
function recordResult(pack, q, score) {
  const p = prog(pack.id);
  const r = p[q.id] || { n: 0 };
  // bestes Ergebnis seit dem letzten Zurücksetzen im Kalender (kumulativer Fortschrittsbalken)
  const rs = (state.progress._kalReset || {})[pack.id] || 0;
  const prevBest = (r.ts || 0) > rs ? (r.best ?? r.last ?? 0) : 0;
  wdhUpdate(pack, r, score);
  r.n += 1; r.last = score; r.ts = Date.now(); r.best = Math.max(prevBest, score);
  p[q.id] = r;
  saveProgress();
}

function finish(score, fbExtra, appendOnly = false) {
  const s = state.session;
  const { q } = s.current;
  s.answered = true;
  s.results.push({ item: s.items[s.idx], score });

  if (s.game) utcOnAnswer(score);
  else if (!q._utcLevel) recordResult(s.pack, q, score);

  const verdict = score >= 0.99 ? ["Richtig!", "verdict-ok"] : score >= PASS ? ["Teilweise richtig (" + pct(score) + ")", "verdict-mid"] : ["Leider falsch" + (q.typ === "text" ? " (" + pct(score) + ")" : ""), "verdict-bad"];
  const isLast = s.idx === s.items.length - 1;
  const nextBtn = el("button", { class: "btn", onclick: nextQuestion }, isLast ? "Auswertung" : "Weiter");

  const block = el("div", { class: "feedback" },
    el("h3", { class: verdict[1] }, verdict[0]),
    fbExtra,
    !appendOnly && q.erklaerung ? el("p", {}, richText(q.erklaerung)) : null,
    !appendOnly && q.quelle ? el("div", { class: "source" }, "Quelle: " + q.quelle) : null,
    el("div", { class: "btn-row" }, nextBtn)
  );
  if (appendOnly) s.current.feedbackHost.append(block);
  else s.current.feedbackHost.replaceChildren(block);
  s.current.checkBtn.classList.add("hidden");
  nextBtn.focus();
  block.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function nextQuestion() {
  const s = state.session;
  if (s.idx < s.items.length - 1) { s.idx++; renderQuestion(); }
  else renderResult();
}

function endSession() {
  const s = state.session;
  state.session = null;
  if (s && s.results.length) renderResult(s);
  else render();
}

function renderResult(sess) {
  const s = sess || state.session;
  state.session = null;
  if (s.game && !s.game.tEnd) s.game.tEnd = Date.now();
  renderSidebar();
  const pts = r => r.item.q.punkte || 1;
  const total = s.results.reduce((a, r) => a + r.score * pts(r), 0);
  const max = s.results.reduce((a, r) => a + pts(r), 0);

  const perBlock = new Map();
  for (const r of s.results) {
    const key = r.item.bi;
    if (!perBlock.has(key)) perBlock.set(key, { titel: r.item.block.titel, sum: 0, n: 0 });
    const b = perBlock.get(key); b.sum += r.score * pts(r); b.n += pts(r);
  }
  const wrongHere = s.results.filter(r => r.score < PASS).map(r => r.item);

  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, s.label + " – Auswertung"),
    el("div", { class: "big-score" }, max ? pct(total / max) : "–"),
    el("div", { class: "muted" }, `${String(Math.round(total * 10) / 10).replace(".", ",")} von ${max} Punkten · ${wrongHere.length} Fragen zum Wiederholen`),
    s.game ? utcResultExtra(s) : null,
    perBlock.size > 1 ? el("h2", {}, "Nach Themenblock") : null,
    perBlock.size > 1 ? el("div", { class: "block-list" }, [...perBlock.entries()].map(([bi, b]) =>
      el("div", { class: "block-item", style: "cursor:default" },
        el("div", { class: "block-num" }, bi + 1),
        el("div", { class: "block-title" }, b.titel),
        el("div", { class: "block-score small muted" }, pct(b.sum / b.n),
          el("div", { class: "bar" }, el("div", { style: `width:${(b.sum / b.n) * 100}%` })))))) : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", disabled: !wrongHere.length, onclick: () => startSession(s.pack, shuffle(wrongHere), "Fehler wiederholen") }, "Fehler dieser Runde wiederholen"),
      el("button", { class: "btn secondary", onclick: () => { state.activePack = s.pack; render(); } }, "Zur Übersicht"))
  ));
}

/* ---------------- Tastatur ---------------- */

document.addEventListener("keydown", e => {
  const s = state.session;
  if (!s || !s.current) return;
  const { q } = s.current;
  if (e.key === "Enter") {
    if (s.selfGrading) return;                         // Button hat Fokus
    if (q.typ === "text" && !s.answered && !e.ctrlKey) return; // Zeilenumbruch erlauben
    if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
    e.preventDefault();
    checkAnswer();
  } else if (isJaNein(q) && !s.answered && /^[jnwf12]$/i.test(e.key)) {
    selectOption(/^[jw1]$/i.test(e.key) ? 0 : 1, false);
    checkAnswer();
  } else if (q.typ === "mc" && !s.answered && /^[1-9]$/.test(e.key)) {
    const pos = +e.key - 1;
    if (pos < s.current.order.length) selectOption(s.current.order[pos], q.richtig.length > 1);
  }
});

/* ---------------- Start ---------------- */

async function loadPacks() {
  const res = await api.list_packs();
  state.packs = res.packs.sort((a, b) => (a.fach || "").localeCompare(b.fach || ""));
  if (res.errors.length) toast("Einige Pakete konnten nicht geladen werden: " + res.errors.join("; "), 7000);
  if (state.activePack) state.activePack = state.packs.find(p => p.id === state.activePack.id) || null;
}

async function init() {
  api = window.pywebview.api;
  state.progress = (await api.load_progress()) || {};
  await loadPacks();
  if (state.packs.length === 1) state.activePack = state.packs[0];
  render();
}

document.getElementById("add-subject").addEventListener("click", importPack);

if (window.pywebview && window.pywebview.api) init();
else window.addEventListener("pywebviewready", init);
