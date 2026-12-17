/* NQN-Quiz – ICAM (Intercultural Communication & Management)
 * Aktiv für Pakete mit "ic": true.
 * 1) Interaktive Fragetypen, alle automatisch geprüft:
 *    baum      Organigramm/Struktur: Kacheln in die Kästchen eines Baums ziehen   {baum: Knoten, extra}
 *              Knoten = {t: fester Text} oder {s: Lösung, g: Gruppe (vertauschbar)}, h: Hinweis, v: Kinder untereinander, k: [Kinder]
 *    reihe     Reihenfolge: Kacheln in nummerierte Felder                          {reihe: [...], zyklus, extra}
 *    sortieren Kacheln in Gruppen (Körbe) ziehen                                  {gruppen: [{n, i: [...]}]}
 *    luecke    Lückentext mit Wortkacheln                                          {text: "… {{Lösung}} … {{a@g}} …", extra}
 *    kurz      Kurzantwort eintippen, Prüfung über Schlüsselbegriffe (tippfehlertolerant) {kern: [{p, w: [...]}], min}
 * 2) Übersicht mit Tabs: Fragen & Prüfungen · Theorie (ic_theorie) · Spiele
 * 3) Spiele: Kultur-Blitz (ic_blitz), Höflichkeits-Detektiv (ic_maximen, Titel/Text aus dem Paket), Funkspruch-Profi (ic_funk),
 *    Annex-Memory (ic_annex), Struktur-Baumeister (alle baum/reihe-Fragen auf Zeit)
 * Top-Level-Namen mit ic-Präfix (Kollisionen zwischen den ui-Skripten vermeiden).
 */
"use strict";

const IC_TYPES = new Set(["baum", "reihe", "sortieren", "luecke", "kurz"]);
Object.assign(TYPE_LABEL, { baum: "Organigramm", reihe: "Reihenfolge", sortieren: "Sortieren", luecke: "Lückentext", kurz: "Kurzantwort" });

/* ================= Drag and Drop (Felder mit 1 Kachel, Körbe mit vielen) ================= */

const icDD = { sel: null, drag: null };
const icTargetSel = ".ic-slot, .ic-bucket";

function icTile(label, v) {
  const t = el("div", { class: "dd-tile ic-tile" }, label);
  t.dataset.v = v;
  t.addEventListener("pointerdown", icDown);
  return t;
}
function icSlot(exp, grp, cls) {
  const s = el("span", { class: "dd-slot ic-slot" + (cls ? " " + cls : "") });
  s.dataset.exp = exp;
  if (grp) s.dataset.g = grp;
  s.addEventListener("click", e => { if (e.target === s) icTargetClick(s); });
  return s;
}
function icBucket(name) {
  const b = el("div", { class: "ic-bucket" });
  b.dataset.b = name;
  b.addEventListener("click", e => { if (e.target === b) icTargetClick(b); });
  return b;
}
const icBoardOf = n => n.closest(".ic-board");
const icPoolOf = n => icBoardOf(n).querySelector(".dd-pool");
function icPlace(tile, target) {
  const board = icBoardOf(target);
  if (target.classList.contains("ic-slot")) {
    const old = target.querySelector(".dd-tile");
    const from = tile.parentElement;
    if (old && old !== tile) {
      if (from && from.classList.contains("ic-slot")) from.append(old); else icPoolOf(target).append(old);
    }
  }
  target.append(tile);
  icChanged(board);
}
function icToPool(tile) { const b = icBoardOf(tile); icPoolOf(tile).append(tile); icChanged(b); }
function icChanged(board) {
  if (!board) return;
  board.querySelectorAll(".ic-slot").forEach(s => s.classList.toggle("filled", !!s.querySelector(".dd-tile")));
  board.querySelectorAll(".ic-slot, .ic-bucket, .dd-tile").forEach(s => s.classList.remove("ok", "bad"));
  if (board._onChange) board._onChange();
}
function icSelect(t) {
  if (icDD.sel) icDD.sel.classList.remove("sel");
  icDD.sel = t && t !== icDD.sel ? t : null;
  if (icDD.sel) icDD.sel.classList.add("sel");
}
function icTargetClick(target) {
  const board = icBoardOf(target);
  if (!board || board.classList.contains("locked")) return;
  if (icDD.sel && board.contains(icDD.sel)) { const t = icDD.sel; icSelect(null); icPlace(t, target); }
}
function icDown(e) {
  const t = e.currentTarget, board = icBoardOf(t);
  if (!board || board.classList.contains("locked") || e.button > 0) return;
  e.preventDefault();
  const r = t.getBoundingClientRect();
  icDD.drag = { t, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, w: r.width };
  document.addEventListener("pointermove", icMove);
  document.addEventListener("pointerup", icUp, { once: true });
}
function icHoverTarget(e, t) {
  const h = document.elementFromPoint(e.clientX, e.clientY);
  const s = h && h.closest(icTargetSel);
  return s && icBoardOf(t).contains(s) ? s : null;
}
function icMove(e) {
  const d = icDD.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
  if (!d.moved) {
    d.moved = true; icSelect(null);
    d.ghost = d.t.cloneNode(true); d.ghost.classList.add("dd-ghost"); d.ghost.style.width = d.w + "px";
    document.body.append(d.ghost); d.t.classList.add("dd-src");
  }
  d.ghost.style.left = e.clientX - d.dx + "px"; d.ghost.style.top = e.clientY - d.dy + "px";
  document.querySelectorAll(".ic-board .hover").forEach(s => s.classList.remove("hover"));
  const s = icHoverTarget(e, d.t); if (s) s.classList.add("hover");
}
function icUp(e) {
  document.removeEventListener("pointermove", icMove);
  const d = icDD.drag; icDD.drag = null; if (!d) return;
  if (!d.moved) {
    // Antippen: Kachel in Feld/Korb → ausgewählte Kachel dorthin oder zurück in den Vorrat; sonst auswählen
    const host = d.t.parentElement.closest(icTargetSel);
    if (host) {
      if (icDD.sel && icDD.sel !== d.t && icBoardOf(d.t).contains(icDD.sel)) { const s = icDD.sel; icSelect(null); icPlace(s, host); }
      else icToPool(d.t);
    } else icSelect(d.t);
    return;
  }
  d.ghost.remove(); d.t.classList.remove("dd-src");
  document.querySelectorAll(".ic-board .hover").forEach(s => s.classList.remove("hover"));
  const s = icHoverTarget(e, d.t);
  if (s) icPlace(d.t, s); else icToPool(d.t);
}
function icBoard(content, tiles, cls) {
  const pool = el("div", { class: "dd-pool" }, ...shuffle(tiles.map(([l, v]) => icTile(l, v))));
  return el("div", { class: "dd-board ic-board" + (cls ? " " + cls : "") }, content,
    el("div", { class: "dd-pool-label" }, "Kacheln ziehen oder antippen, dann Feld wählen"), pool);
}
const icTileVal = s => { const t = s.querySelector(".dd-tile"); return t ? t.dataset.v : null; };

/* ================= Fragetypen ================= */

// --- baum ---
function icTreeSlots(node, out = []) { if (node.s !== undefined) out.push(node); (node.k || []).forEach(c => icTreeSlots(c, out)); return out; }
function icTreeNode(node, solved, narrow) {
  const box = node.s !== undefined
    ? (solved ? el("span", { class: "ic-fixed ic-sol" }, node.s) : icSlot(node.s, node.g, "ic-tslot"))
    : el("span", { class: "ic-fixed" }, node.t);
  const inner = el("div", { class: "ic-node" }, box, node.h ? el("div", { class: "ic-hint" }, node.h) : null);
  const hasKids = !!(node.k && node.k.length);
  // auf schmalen Bildschirmen wird der ganze Baum untereinander (wie ein Dateibaum) gezeigt
  const vert = node.v || (narrow && hasKids);
  const kids = hasKids ? el("ul", { class: vert ? "ic-vert" : null }, node.k.map(c => icTreeNode(c, solved, narrow))) : null;
  return el("li", { class: vert ? "ic-vli" : null }, inner, kids);
}
function icTree(q, solved) {
  const narrow = !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches);
  return el("div", { class: "ic-tree" + (narrow ? " ic-narrow" : "") }, el("ul", {}, icTreeNode(q.baum, solved, narrow)));
}

// Felder prüfen, Gruppen (data-g) sind untereinander vertauschbar
function icScoreSlots(board) {
  const slots = [...board.querySelectorAll(".ic-slot")];
  const left = {};
  slots.forEach(s => { if (s.dataset.g) (left[s.dataset.g] = left[s.dataset.g] || []).push(s.dataset.exp); });
  let ok = 0;
  slots.forEach(s => {
    const v = icTileVal(s);
    let good;
    if (s.dataset.g) { const L = left[s.dataset.g], i = L.indexOf(v); good = i >= 0; if (good) L.splice(i, 1); }
    else good = v === s.dataset.exp;
    s.classList.add(good ? "ok" : "bad");
    if (good) ok++;
  });
  return { ok, n: slots.length };
}

// --- reihe ---
function icReiheArea(q) {
  const parts = [];
  q.reihe.forEach((it, i) => {
    if (i) parts.push(el("span", { class: "ic-arrow" }, q.pfeil || "→"));
    parts.push(el("span", { class: "ic-rstep" }, el("span", { class: "ic-rnum" }, q.labels ? q.labels[i] : i + 1), icSlot(it, null, "ic-rslot")));
  });
  if (q.zyklus) parts.push(el("span", { class: "ic-arrow" }, "↻ zurück zu 1"));
  return el("div", { class: "ic-reihe" + (q.vertikal ? " ic-reihe-v" : "") }, parts);
}

// --- sortieren ---
function icSortArea(q) {
  return el("div", { class: "ic-buckets", style: `grid-template-columns:repeat(${Math.min(q.gruppen.length, 3)},minmax(0,1fr))` },
    q.gruppen.map((g, gi) => el("div", { class: "ic-bwrap" }, el("div", { class: "ic-bhead" }, g.n), icBucket(String(gi)))));
}

// --- luecke ---
function icLueckeParts(q) {
  return q.text.split(/\{\{(.+?)\}\}/).map((p, i) => {
    if (i % 2 === 0) return { text: p };
    const [ans, g] = p.split("@");
    return { ans: ans.split("|")[0], alt: ans.split("|"), g };
  });
}
function icLueckeArea(q) {
  return el("div", { class: "ic-luecke" }, icLueckeParts(q).map(p => p.text !== undefined ? richText(p.text) : icSlot(p.ans, p.g, "ic-lslot")));
}

// --- kurz: tippfehlertolerante Schlüsselbegriffe ---
function icNorm(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’'`´]/g, "").replace(/[^a-z0-9äöüß%+*]+/g, " ").trim();
}
function icLev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const icTol = len => (len <= 3 ? 0 : len <= 6 ? 1 : 2);
function icWordMatch(tok, kw) {
  if (/^\d+$/.test(kw)) return tok === kw;
  if (kw.endsWith("*")) {
    const stem = kw.slice(0, -1);
    return tok.length >= stem.length - 1 && icLev(tok.slice(0, stem.length), stem) <= icTol(stem.length);
  }
  return icLev(tok, kw) <= icTol(kw.length);
}
function icHasKey(tokens, key) {
  const kw = icNorm(key).split(" ").filter(Boolean);
  if (!kw.length) return false;
  for (let i = 0; i + kw.length <= tokens.length; i++) if (kw.every((w, j) => icWordMatch(tokens[i + j], w))) return true;
  return false;
}
function icKurzScore(q, text) {
  const tokens = icNorm(text).split(" ").filter(Boolean);
  const hits = q.kern.map(k => k.w.some(w => icHasKey(tokens, w)));
  const need = q.min || q.kern.length;
  return { hits, score: Math.min(1, hits.filter(Boolean).length / need), need };
}

/* ---------- Rendern & Prüfen (auch für den Struktur-Baumeister) ---------- */

function icRenderArea(q, cur) {
  if (q.typ === "kurz") {
    const ta = el("textarea", { placeholder: "Kurz auf Englisch antworten … (Enter prüft, Shift+Enter = neue Zeile)", class: "ic-kurz-in" });
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && e.shiftKey) e.stopPropagation(); });
    cur.input = ta;
    return ta;
  }
  let content, tiles;
  if (q.typ === "baum") {
    content = icTree(q);
    tiles = icTreeSlots(q.baum).map(n => n.s);
  } else if (q.typ === "reihe") {
    content = icReiheArea(q);
    tiles = q.reihe.slice();
  } else if (q.typ === "sortieren") {
    content = icSortArea(q);
    tiles = q.gruppen.flatMap((g, gi) => g.i.map(x => [x, gi + "::" + x]));
  } else {
    content = icLueckeArea(q);
    tiles = icLueckeParts(q).filter(p => p.ans).map(p => p.ans);
  }
  tiles = tiles.concat(q.extra || []).map(t => Array.isArray(t) ? t : [t, t]);
  // gleiche Beschriftung nur einmal, wenn sie in Gruppen vorkommt? Nein: jede Lücke bekommt ihre Kachel.
  const board = icBoard(content, tiles, "ic-" + q.typ);
  cur.board = board;
  return board;
}

function icCheck(q, cur, fb) {
  if (q.typ === "kurz") {
    const text = cur.input.value.trim();
    if (!text) { toast("Bitte zuerst eine Antwort eintippen."); return null; }
    const r = icKurzScore(q, text);
    cur.input.readOnly = true;
    fb.push(el("div", { class: "ic-kern" }, el("div", { class: "muted small" }, `Automatisch geprüft über Schlüsselbegriffe (Tippfehler zählen nicht). Nötig: ${r.need} von ${q.kern.length} Punkten.`),
      el("ul", {}, q.kern.map((k, i) => el("li", { class: r.hits[i] ? "ic-hit" : "ic-miss" }, (r.hits[i] ? "✓ " : "✗ ") + k.p)))));
    if (q.musterloesung) fb.push(el("p", {}, el("b", {}, "Musterlösung: "), richText(q.musterloesung)));
    return r.score;
  }
  const b = cur.board;
  if (q.typ === "sortieren") {
    if (b.querySelector(".dd-pool .dd-tile")) { toast("Bitte zuerst alle Kacheln einer Gruppe zuordnen."); return null; }
    let ok = 0; const wrong = [];
    b.querySelectorAll(".ic-bucket").forEach(bk => bk.querySelectorAll(".dd-tile").forEach(t => {
      const gi = t.dataset.v.split("::")[0], good = gi === bk.dataset.b;
      t.classList.add(good ? "ok" : "bad");
      if (good) ok++; else wrong.push([t.textContent, q.gruppen[+gi].n]);
    }));
    b.classList.add("locked"); icSelect(null);
    const n = q.gruppen.reduce((a, g) => a + g.i.length, 0);
    if (wrong.length) fb.push(el("p", {}, el("b", {}, "Falsch eingeordnet:"), el("br"), ...wrong.flatMap(([x, g]) => [`„${x}“ gehört zu: ${g}`, el("br")])));
    return ok / n;
  }
  if ([...b.querySelectorAll(".ic-slot")].some(s => !s.querySelector(".dd-tile"))) { toast("Bitte zuerst alle Felder füllen."); return null; }
  const { ok, n } = icScoreSlots(b);
  b.classList.add("locked"); icSelect(null);
  if (ok < n) {
    if (q.typ === "baum") fb.push(el("p", {}, el("b", {}, "So ist es richtig:")), icTree(q, true));
    else if (q.typ === "reihe") fb.push(el("p", {}, el("b", {}, "Richtige Reihenfolge: "), q.reihe.map((x, i) => (q.labels ? q.labels[i] : i + 1) + ". " + x).join("  →  ")));
    else fb.push(el("p", {}, el("b", {}, "Richtig: "), icLueckeParts(q).map(p => p.text !== undefined ? p.text : "[" + p.ans + "]").join("").replace(/\*\*/g, "")));
  }
  return ok / n;
}

const icOrigRenderQuestion = renderQuestion;
renderQuestion = function () {
  icOrigRenderQuestion();
  const s = state.session;
  if (!s || !s.current || !IC_TYPES.has(s.current.q.typ)) return;
  const q = s.current.q;
  s.current.input = null;
  const area = icRenderArea(q, s.current);
  const card = document.querySelector(".a-card");
  if (card) { card.replaceChildren(area); card.classList.add("ic-acard"); }
  const qc = document.querySelector(".q-card");
  if (qc && q.typ !== "kurz") qc.classList.add("ic-qcard");
  const hint = document.querySelector(".kbd-hint");
  if (hint) hint.textContent = q.typ === "kurz" ? "Enter prüfen · Shift+Enter neue Zeile" : q.typ === "sortieren" ? "Kacheln in die passende Gruppe ziehen (oder antippen, dann Gruppe wählen) · Enter prüfen" : "Kacheln in die Felder ziehen (oder antippen, dann Feld wählen) · Enter prüfen";
  if (s.current.input) s.current.input.focus();
  else if (document.activeElement) document.activeElement.blur();
};

const icOrigCheck = checkAnswer;
checkAnswer = function () {
  const s = state.session;
  if (!s || s.answered || !s.current || !IC_TYPES.has(s.current.q.typ)) return icOrigCheck();
  const fb = [];
  const sc = icCheck(s.current.q, s.current, fb);
  if (sc === null) return;
  finish(sc, fb);
};

/* ================= Übersicht mit Tabs ================= */

let icView = "fragen";
const icOpen = {};
let icOpt = { blitz: "kontext", maxime: "strategie", funk: "woerter", memory: "alle" };
try { Object.assign(icOpt, JSON.parse(localStorage.getItem("icOpt")) || {}); } catch (e) {}
const icSaveOpt = () => { try { localStorage.setItem("icOpt", JSON.stringify(icOpt)); } catch (e) {} };

function icTabs() {
  return el("div", { class: "variant-switch an1-tabs ic-tabs" },
    [["fragen", "Fragen & Prüfungen"], ["theorie", "Theorie"], ["spiele", "Spiele"]].map(([k, l]) =>
      el("button", { class: "seg" + (icView === k ? " active" : ""), onclick: () => { icView = k; render(); } }, l)));
}
function icInfoLine(pack) {
  const I = pack.ic_info;
  if (!I) return null;
  const tage = I.datum ? Math.ceil((new Date(I.datum + "T09:00:00") - new Date()) / 864e5) : 0;
  return el("div", { class: "muted" }, `Semesterendprüfung ${new Date(I.datum).toLocaleDateString("de-CH")} · ${I.kurz}` + (tage > 0 ? ` · noch ${tage} Tage` : ""));
}
function icInfoBox(pack) {
  const I = pack.ic_info;
  if (!I) return null;
  const box = el("div", { class: "utc-box" + (icOpen.info ? " open" : "") });
  box.append(
    el("button", { class: "utc-head", onclick: () => { icOpen.info = !icOpen.info; box.classList.toggle("open", icOpen.info); } },
      el("span", { class: "utc-chev" }, "▸"), el("span", {}, "Prüfung: Format & Stoff"),
      el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, I.kurz)),
    el("div", { class: "utc-body an1-notiz" },
      el("h3", {}, "Format"), el("ul", {}, I.format.map(h => el("li", {}, h))),
      el("h3", {}, "Stoff"), el("ul", {}, I.stoff.map(h => el("li", {}, h))),
      I.hinweis ? el("p", { class: "muted small" }, I.hinweis) : null));
  return box;
}

const icOrigRenderOverview = renderOverview;
renderOverview = function (pack) {
  if (!pack || !pack.ic) return icOrigRenderOverview(pack);
  if (icView === "fragen") {
    icOrigRenderOverview(pack);
    const wrap = main().querySelector(".wrap"), h1 = wrap && wrap.querySelector("h1");
    if (h1) h1.after(...[icInfoLine(pack), icTabs(), icInfoBox(pack)].filter(Boolean));
    return;
  }
  main().replaceChildren(el("div", { class: "wrap an1 ic" },
    el("h1", {}, pack.fach), icInfoLine(pack), icTabs(),
    icView === "theorie" ? icTheorieView(pack) : icSpieleView(pack),
    icView === "theorie" && typeof renderGlossarSection === "function" ? renderGlossarSection(pack) : null));
};

/* ---------- Theorie ---------- */
function icBlocksByTitle(pack) {
  const m = {};
  (pack.bloecke || []).forEach((b, bi) => { m[b.titel] = { b, bi }; });
  (pack.probepruefung || []).forEach((b, bi) => { if (!m[b.titel]) m[b.titel] = { b, bi }; });
  return m;
}
function icTheorieView(pack) {
  const by = icBlocksByTitle(pack), p = prog(pack.id);
  return el("div", {}, (pack.ic_theorie || []).map(T => {
    const items = (T.bloecke || []).filter(t => by[t]).flatMap(t => by[t].b.fragen.map(q => ({ block: by[t].b, bi: by[t].bi, q })));
    const d = items.filter(it => p[it.q.id]).length, g = items.filter(it => p[it.q.id] && p[it.q.id].last >= PASS).length;
    const box = el("div", { class: "utc-box ic-theo" + (icOpen[T.id] ? " open" : "") });
    box.append(
      el("button", { class: "utc-head", onclick: () => { icOpen[T.id] = !icOpen[T.id]; box.classList.toggle("open", !!icOpen[T.id]); } },
        el("span", { class: "utc-chev" }, "▸"), el("span", {}, T.titel),
        el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, items.length ? `${g}/${items.length} gekonnt` : "")),
      el("div", { class: "utc-body p1-theorie" },
        T.quelle ? el("div", { class: "muted small", style: "margin-bottom:8px" }, "Quelle: " + T.quelle) : null,
        typeof p1Md === "function" ? p1Md(T.text) : el("p", {}, T.text),
        items.length ? el("div", { class: "btn-row" },
          el("button", { class: "btn", onclick: () => startSession(pack, items, T.titel) }, `Fragen dazu üben (${items.length})`),
          el("button", { class: "btn secondary", disabled: !d, onclick: () => { const w = items.filter(it => p[it.q.id] && p[it.q.id].last < PASS); w.length ? startSession(pack, shuffle(w), T.titel + " · Fehler") : toast("Keine Fehler in diesem Thema."); } }, "Nur Fehler")) : null));
    return box;
  }));
}

/* ================= Spiele ================= */

const IC_RUNDE = { blitz: 20, maxime: 10, funk: 10, bau: 0, memory: 8 };
const IC_STRAFE = 2000;
const icBestKey = k => "icam-hs2026:ic:" + k;
function icBest(k) { return (state.progress._spiele || {})[icBestKey(k)] || null; }
function icSaveBest(g) {
  const all = (state.progress._spiele = state.progress._spiele || {}), key = icBestKey(g.key), b = all[key];
  let better;
  if (g.kind === "blitz") better = !b || g.score < b.score;
  else if (g.kind === "memory") better = !b || g.zuege < b.zuege || (g.zuege === b.zuege && g.ms < b.ms);
  else better = !b || g.correct > b.correct || (g.correct === b.correct && g.ms < b.ms);
  if (better) { all[key] = { correct: g.correct, n: g.tasks.length, ms: g.ms, score: g.score, zuege: g.zuege, ts: Date.now() }; g.rec = !!b || g.correct > 0; }
  saveProgress();
}
function icBestText(k, kind) {
  const b = icBest(k);
  if (!b) return "noch nicht gespielt";
  if (kind === "blitz") return `Bestwert ${fmtMs(b.score)} (${b.correct}/${b.n} richtig, inkl. ${IC_STRAFE / 1000} s pro Fehler)`;
  if (kind === "memory") return `Bestwert ${b.zuege} Züge in ${fmtMs(b.ms)}`;
  return `Bestwert ${Math.round(b.correct * 10) / 10}/${b.n} in ${fmtMs(b.ms)}`;
}
function icSeg(opts, cur, set) {
  return el("div", { class: "variant-switch" }, opts.map(([k, l]) =>
    el("button", { class: "seg" + (String(cur) === String(k) ? " active" : ""), onclick: () => { set(k); icSaveOpt(); render(); } }, l)));
}
function icBauTasks(pack) {
  return (pack.bloecke || []).concat(pack.probepruefung || []).flatMap(b => b.fragen).filter(q => q.typ === "baum" || q.typ === "reihe");
}

// gespeicherten Modus prüfen: die Modi kommen aus dem Paket und können wegfallen
function icModus(cur, modi) {
  if (cur === "mix" && modi.length > 1) return cur;
  return modi.some(m => m.id === cur) ? cur : modi[0].id;
}
function icModusOpts(X) {
  return X && X.modi.length > 1 ? X.modi.map(m => [m.id, m.titel]).concat([["mix", "Gemischt"]]) : [];
}
function icSpieleView(pack) {
  const B = pack.ic_blitz, M = pack.ic_maximen, F = pack.ic_funk;
  if (B && B.modi.length) icOpt.blitz = icModus(icOpt.blitz, B.modi);
  if (M && M.modi.length) icOpt.maxime = icModus(icOpt.maxime, M.modi);
  const bOpts = icModusOpts(B), mOpts = icModusOpts(M);
  const fOpts = [["woerter", "Standardwörter"], ["zahlen", "Zahlen"], ["alphabet", "Buchstabieren"], ["notfall", "MAYDAY oder PAN PAN?"], ["mix", "Gemischt"]];
  const bau = icBauTasks(pack);
  return el("div", {},
    B ? el("div", { class: "an1-card" },
      el("h2", {}, "Kultur-Blitz"),
      el("p", { class: "muted small" }, `Eine Aussage nach der anderen, so schnell wie möglich einordnen: High oder Low Context, monochron oder polychron, welche Hofstede-Dimension, welcher Pol, welche DMIS-Stufe. Ziffern 1–6 (bei zwei Möglichkeiten auch ← →). ${IC_RUNDE.blitz} Aussagen pro Runde, jeder Fehler kostet ${IC_STRAFE / 1000} Sekunden.`),
      bOpts.length ? icSeg(bOpts, icOpt.blitz, v => (icOpt.blitz = v)) : null,
      el("div", { class: "muted small", style: "margin:8px 0" }, icBestText("blitz:" + icOpt.blitz, "blitz")),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => icStart(pack, "blitz") }, "Los (oder Leertaste)"))) : null,
    M && M.modi.length ? el("div", { class: "an1-card" },
      el("h2", {}, M.titel || "Maximen-Detektiv"),
      el("p", { class: "muted small" }, `${M.text || "Kurze Szenen aus Cockpit, Kabine und Alltag. Nach jeder Szene kommt die Begründung."} ${IC_RUNDE.maxime} Szenen pro Runde.`),
      mOpts.length ? icSeg(mOpts, icOpt.maxime, v => (icOpt.maxime = v)) : null,
      el("div", { class: "muted small", style: "margin:8px 0" }, icBestText("maxime:" + icOpt.maxime)),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => icStart(pack, "maxime") }, "Runde starten"))) : null,
    F ? el("div", { class: "an1-card" },
      el("h2", {}, "Funkspruch-Profi"),
      el("p", { class: "muted small" }, `Standardsprechfunk nach ICAO Annex 10 Vol. II (das Low-Context-System aus dem Hall-Kapitel): Bedeutung der Standardwörter, Zahlen und Rufzeichen richtig aussprechen, MAYDAY oder PAN PAN. Zahlen und Buchstabieren tippst du ein, die App prüft selbst. ${IC_RUNDE.funk} Aufgaben pro Runde.`),
      icSeg(fOpts, icOpt.funk, v => (icOpt.funk = v)),
      el("div", { class: "muted small", style: "margin:8px 0" }, icBestText("funk:" + icOpt.funk)),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => icStart(pack, "funk") }, "Runde starten"))) : null,
    pack.ic_annex ? el("div", { class: "an1-card" },
      el("h2", {}, "Annex-Memory"),
      el("p", { class: "muted small" }, "Memory mit den 19 Annexes der Chicago Convention: Nummer und Titel finden zusammen. Zwei Karten aufdecken, passen sie, bleiben sie offen. Möglichst wenige Züge."),
      icSeg([["1-10", "Annex 1–10"], ["11-19", "Annex 11–19"], ["alle", "8 zufällige"]], icOpt.memory, v => (icOpt.memory = v)),
      el("div", { class: "muted small", style: "margin:8px 0" }, icBestText("memory:" + icOpt.memory, "memory")),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => icStart(pack, "memory") }, "Karten mischen"))) : null,
    bau.length ? el("div", { class: "an1-card" },
      el("h2", {}, "Struktur-Baumeister"),
      el("p", { class: "muted small" }, `Alle Organigramme, Hierarchien und Abläufe nacheinander auf Zeit: ICAO-Organigramm, Dokumenten-Hierarchie, SARP-Prozess, FTA-Strategien, DMIS, Deardorff und mehr. ${bau.length} Strukturen, jedes richtige Feld zählt.`),
      el("div", { class: "muted small", style: "margin:8px 0" }, icBestText("bau")),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => icStart(pack, "bau") }, "Bauen"))) : null);
}

function icPickMode(list, mode) {
  return mode === "mix" ? list.flatMap(m => m.items.map(it => Object.assign({ _m: m }, it))) : list.filter(m => m.id === mode).flatMap(m => m.items.map(it => Object.assign({ _m: m }, it)));
}
function icDrawRound(pool, n) {
  const out = [];
  while (out.length < n && pool.length) out.push(...shuffle(pool.slice()).slice(0, n - out.length));
  return out;
}

function icStart(pack, kind) {
  let tasks, extra = {}, titel, key;
  if (kind === "blitz") {
    const B = pack.ic_blitz, mode = icModus(icOpt.blitz, B.modi);
    const modi = B.modi.map(m => Object.assign({}, m, { items: B.items[m.id] || [] }));
    tasks = icDrawRound(icPickMode(modi, mode), IC_RUNDE.blitz);
    extra = { fehler: [] }; key = "blitz:" + mode;
    titel = "Kultur-Blitz" + (B.modi.length > 1 ? " · " + (mode === "mix" ? "Gemischt" : B.modi.find(m => m.id === mode).titel) : "");
  } else if (kind === "maxime") {
    const M = pack.ic_maximen, mode = icModus(icOpt.maxime, M.modi);
    const modi = M.modi.map(m => Object.assign({}, m, { items: M.items[m.id] || [] }));
    tasks = icDrawRound(icPickMode(modi, mode), IC_RUNDE.maxime);
    key = "maxime:" + mode;
    titel = (M.titel || "Maximen-Detektiv") + (M.modi.length > 1 ? " · " + (mode === "mix" ? "Gemischt" : M.modi.find(m => m.id === mode).titel) : "");
  } else if (kind === "funk") {
    const mode = icOpt.funk;
    tasks = icFunkTasks(pack, mode);
    key = "funk:" + mode; titel = "Funkspruch-Profi";
  } else if (kind === "memory") {
    const mode = icOpt.memory, A = pack.ic_annex;
    const pool = mode === "1-10" ? A.filter(a => a.n <= 10) : mode === "11-19" ? A.filter(a => a.n >= 11) : A;
    tasks = shuffle(pool.slice()).slice(0, IC_RUNDE.memory);
    const cards = shuffle(tasks.flatMap(a => [{ n: a.n, label: "Annex " + a.n, num: true }, { n: a.n, label: a.t }]));
    extra = { cards, open: [], found: new Set(), zuege: 0 };
    key = "memory:" + mode; titel = "Annex-Memory";
  } else {
    tasks = icBauTasks(pack);
    key = "bau"; titel = "Struktur-Baumeister";
  }
  if (!tasks.length) return toast("Keine Aufgaben vorhanden.");
  state.session = null; state.fc = null; state.learn = null;
  state.zgame = Object.assign({ ic: true, kind, pack, tasks, idx: 0, correct: 0, t0: Date.now(), titel, key }, extra);
  if (document.activeElement) document.activeElement.blur();
  render();
}

const icOrigRenderZGame = renderZGame;
renderZGame = function () { return state.zgame && state.zgame.ic ? icRenderGame() : icOrigRenderZGame(); };
let icTimer = null;

function icTop(g) {
  const timer = el("div", { class: "muted small" }, fmtMs(Date.now() - g.t0));
  clearInterval(icTimer);
  icTimer = setInterval(() => { if (!document.body.contains(timer)) return clearInterval(icTimer); timer.textContent = fmtMs(Date.now() - g.t0); }, 200);
  const prog = g.kind === "memory" ? g.found.size / g.tasks.length : g.idx / g.tasks.length;
  return el("div", { class: "quiz-top" },
    el("button", { class: "btn ghost", onclick: () => { state.zgame = null; icView = "spiele"; render(); }, title: "Abbrechen" }, "✕"),
    el("div", { class: "bar" }, el("div", { style: `width:${prog * 100}%` })),
    el("div", { class: "muted small" }, g.kind === "memory" ? `${g.found.size} / ${g.tasks.length} Paare · ${g.zuege} ${g.zuege === 1 ? "Zug" : "Züge"}` : `${Math.min(g.idx + 1, g.tasks.length)} / ${g.tasks.length}`),
    timer, g.kind === "memory" ? null : el("div", { class: "muted small" }, `✓ ${Math.round(g.correct * 10) / 10}`));
}
function icNext(g) {
  g.idx++;
  g.onKey = null;
  if (g.idx >= g.tasks.length) icDone(g);
  render();
}
function icDone(g) {
  g.done = true; g.ms = Date.now() - g.t0;
  g.score = g.ms + (g.tasks.length - g.correct) * IC_STRAFE;
  icSaveBest(g);
}
function icRenderGame() {
  const g = state.zgame;
  if (g.done) return icGameResult();
  if (g.kind === "blitz") return icRenderBlitz(g);
  if (g.kind === "maxime") return icRenderMaxime(g);
  if (g.kind === "funk") return icRenderFunk(g);
  if (g.kind === "memory") return icRenderMemory(g);
  return icRenderBau(g);
}

document.addEventListener("keydown", e => {
  const g = state.zgame;
  if (!g || !g.ic || g.done || state.session) {
    if (!state.zgame && !state.session && e.code === "Space" && state.activePack && state.activePack.ic && icView === "spiele" && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) {
      e.preventDefault(); icStart(state.activePack, "blitz");
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (g.onKey) g.onKey(e);
});

/* ---------- Auswahl-Knöpfe mit Tasten ---------- */
function icKeyBtns(labels, onPick, cls) {
  return el("div", { class: "ic-keys" + (cls ? " " + cls : "") }, labels.map((l, i) =>
    el("button", { class: "ic-key", "data-i": i, onclick: ev => { ev.currentTarget.blur(); onPick(i); } }, el("b", {}, i + 1), el("span", {}, l))));
}
function icDigit(e, n) {
  if (/^[1-9]$/.test(e.key) && +e.key <= n) return +e.key - 1;
  if (n === 2 && e.key === "ArrowLeft") return 0;
  if (n === 2 && e.key === "ArrowRight") return 1;
  return -1;
}

/* ---------- Kultur-Blitz ---------- */
function icRenderBlitz(g) {
  const task = g.tasks[g.idx], m = task._m, labels = task.o || m.kat;
  const card = el("div", { class: "p1-typ-card ic-blitz-card" + (g.flash ? " p1-flash-" + g.flash : "") }, el("div", { class: "ic-blitz-x" }, task.x));
  g.flash = null;
  const L = g.last;
  const last = L ? el("div", { class: "p1-last" }, el("span", { class: "verdict-bad" }, "✗ "), `„${L.task.x}“ → ${(L.task.o || L.task._m.kat)[L.task.t]} (du: ${(L.task.o || L.task._m.kat)[L.mine]}). `, L.task.e || "")
    : el("div", { class: "p1-last muted small" }, " ");
  const pick = i => {
    if (state.zgame !== g || g.done) return;
    const ok = i === task.t;
    if (ok) g.correct++; else g.fehler.push({ task, mine: i });
    g.flash = ok ? "ok" : "bad"; g.last = ok ? null : { task, mine: i };
    icNext(g);
  };
  g.onKey = e => { const i = icDigit(e, labels.length); if (i >= 0) { e.preventDefault(); pick(i); } };
  main().replaceChildren(el("div", { class: "wrap p1-game" },
    icTop(g),
    el("div", { class: "muted small p1-frage" }, task.f || m.frage),
    card, last,
    icKeyBtns(labels, pick, labels.length === 2 ? "ic-keys2" : "")));
}

/* ---------- Höflichkeits-Detektiv (ic_maximen) ---------- */
function icRenderMaxime(g) {
  const task = g.tasks[g.idx], m = task._m, labels = m.kat;
  let answered = false;
  const fb = el("div");
  const nextBtn = el("button", { class: "btn", onclick: () => icNext(g) }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  const btns = icKeyBtns(labels, i => pick(i), "ic-keys-wide");
  const pick = i => {
    if (answered) return;
    answered = true;
    const ok = i === task.t;
    if (ok) { g.correct++; g.streak = (g.streak || 0) + 1; } else g.streak = 0;
    btns.querySelectorAll(".ic-key").forEach(b => { const j = +b.dataset.i; if (j === task.t) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); });
    fb.replaceChildren(el("div", { class: "feedback ic-fb" },
      el("h3", { class: ok ? "verdict-ok" : "verdict-bad" }, ok ? "Richtig!" + (g.streak >= 3 ? `  🔥 ${g.streak} in Folge` : "") : "Leider falsch: " + labels[task.t]),
      el("p", {}, richText(task.e)),
      el("div", { class: "muted small" }, "Enter = weiter"),
      el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  };
  g.onKey = e => {
    if (answered) { if (e.key === "Enter") { e.preventDefault(); icNext(g); } return; }
    const i = icDigit(e, labels.length); if (i >= 0) { e.preventDefault(); pick(i); }
  };
  main().replaceChildren(el("div", { class: "wrap p1-game" },
    icTop(g),
    el("div", { class: "muted small p1-frage" }, task.f || m.frage),
    el("div", { class: "ic-szene" }, richText(task.s)),
    btns, fb));
}

/* ---------- Funkspruch-Profi ---------- */
const IC_ALPHA = { A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliett", K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu" };
const IC_ALT = { alpha: "alfa", juliet: "juliett", whisky: "whiskey", xray: "x ray", "x-ray": "x ray" };
const IC_DIG = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const IC_DIG_ALT = { "ze ro": "zero", wun: "one", too: "two", tree: "three", fower: "four", "fow er": "four", fife: "five", "sev en": "seven", ait: "eight", niner: "nine", "nin er": "nine", "day see mal": "decimal", "hun dred": "hundred", "tou sand": "thousand", tousand: "thousand" };
const icRnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const icDigits = s => String(s).split("").map(c => c === "." ? "decimal" : IC_DIG[+c]).join(" ");
function icHundreds(n) { // Höhe/Sicht/RVR: Tausender und Hunderter mit THOUSAND/HUNDRED
  const th = Math.floor(n / 1000), h = Math.floor((n % 1000) / 100);
  return [th ? icDigits(th) + " thousand" : "", h ? IC_DIG[h] + " hundred" : ""].filter(Boolean).join(" ");
}
function icZahlTask() {
  const typ = pick1(["callsign", "heading", "runway", "fl", "fl100", "qnh", "squawk", "squawk1000", "alt", "freq", "wind"]);
  function pick1(a) { return a[Math.floor(Math.random() * a.length)]; }
  switch (typ) {
    case "callsign": { const [c, n] = pick1([["Swiss", "SWR"], ["Edelweiss", "EDW"], ["Speedbird", "BAW"], ["Lufthansa", "DLH"], ["Air China", "CCA"]]); const num = icRnd(12, 989); return { x: `Rufzeichen: ${n} ${num} (${c})`, a: `${c.toLowerCase()} ${icDigits(num)}`, r: "Rufzeichen-Nummern Ziffer für Ziffer (5.2.1.4.1.1)." }; }
    case "heading": { const h = String(icRnd(1, 36) * 10).padStart(3, "0"); return { x: `Steuerkurs ${h}°`, a: `heading ${icDigits(h)}`, r: "Headings immer dreistellig, Ziffer für Ziffer: HEADING ZERO EIGHT ZERO." }; }
    case "runway": { const r = String(icRnd(1, 36)).padStart(2, "0"); return { x: `Piste ${r}`, a: `runway ${icDigits(r)}`, r: "Pistennummern Ziffer für Ziffer." }; }
    case "fl": { let f; do f = icRnd(5, 41) * 10; while (f % 100 === 0); return { x: `Flugfläche FL ${f}`, a: `flight level ${icDigits(f)}`, r: "Flight Levels Ziffer für Ziffer, ausser ganze Hunderter." }; }
    case "fl100": { const f = pick1([100, 200, 300, 400]); return { x: `Flugfläche FL ${f}`, a: `flight level ${IC_DIG[f / 100]} hundred`, r: "Ganze Hunderter: Ziffer + HUNDRED (FL 200 = FLIGHT LEVEL TWO HUNDRED)." }; }
    case "qnh": { const q = pick1([icRnd(985, 1035), 1000]); return { x: `Höhenmessereinstellung QNH ${q} hPa`, a: q === 1000 ? "qnh one thousand" : `qnh ${icDigits(q)}`, r: "QNH Ziffer für Ziffer, ausser 1000 hPa = QNH ONE THOUSAND." }; }
    case "squawk": { let c; do c = [0, 0, 0, 0].map(() => icRnd(0, 7)).join(""); while (/^[1-7]000$/.test(c)); return { x: `Transpondercode ${c}`, a: `squawk ${icDigits(c)}`, r: "Transpondercodes Ziffer für Ziffer." }; }
    case "squawk1000": { const t = icRnd(1, 7); return { x: `Transpondercode ${t}000`, a: `squawk ${IC_DIG[t]} thousand`, r: "Nur ganze Tausender: Ziffer + THOUSAND (SQUAWK TWO THOUSAND)." }; }
    case "alt": { const v = pick1([icRnd(5, 95) * 100, icRnd(10, 25) * 1000]); return { x: `Höhe ${v.toLocaleString("de-CH")} ft`, a: icHundreds(v) + " feet", alt: [icHundreds(v)], r: "Höhen mit ganzen Hundertern/Tausendern: 3 400 = THREE THOUSAND FOUR HUNDRED, 12 000 = ONE TWO THOUSAND." }; }
    case "freq": { const f = (icRnd(118, 136) + pick1([0.1, 0.25, 0.4, 0.55, 0.7, 0.825, 0.9])).toFixed(3).replace(/0+$/, "").replace(/\.$/, ".0"); return { x: `Frequenz ${f} MHz`, a: icDigits(f), r: "Frequenzen Ziffer für Ziffer, Komma = DECIMAL." }; }
    default: { const d = String(icRnd(1, 36) * 10).padStart(3, "0"), k = icRnd(4, 28); return { x: `Wind ${d}° / ${k} kt`, a: `wind ${icDigits(d)} degrees ${icDigits(k)} knots`, r: "Wind: Richtung und Stärke Ziffer für Ziffer, mit DEGREES und KNOTS." }; }
  }
}
function icAlphaTask() {
  const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const r = () => L[icRnd(0, 25)];
  const reg = Math.random() < 0.5 ? "HB-" + r() + r() + r() : pick2(["D-", "F-", "G-", "OE-", "I-"]) + r() + r() + r() + r();
  function pick2(a) { return a[Math.floor(Math.random() * a.length)]; }
  const letters = reg.replace(/-/g, "").split("");
  return { x: `Kennzeichen ${reg} buchstabieren`, a: letters.map(c => IC_ALPHA[c].toLowerCase()).join(" "), r: "ICAO-Buchstabieralphabet (Annex 10 Vol. II, Figure 5-1). Schreibweise ALFA und JULIETT, ALPHA/JULIET zählen auch." };
}
function icFunkNorm(s) {
  let t = " " + icNorm(String(s).replace(/-/g, " ")) + " ";
  for (const [k, v] of Object.entries(IC_DIG_ALT)) t = t.split(" " + k + " ").join(" " + v + " ");
  for (const [k, v] of Object.entries(IC_ALT)) t = t.split(" " + k + " ").join(" " + v + " ");
  t = t.replace(/ point /g, " decimal ").replace(/ x ray /g, " x ray ");
  return t.trim().replace(/\s+/g, " ");
}
function icFunkTasks(pack, mode) {
  const F = pack.ic_funk, n = IC_RUNDE.funk;
  const mk = m => {
    if (m === "woerter") { const w = F.woerter[icRnd(0, F.woerter.length - 1)]; const opts = shuffle([w].concat(shuffle(F.woerter.filter(x => x.w !== w.w)).slice(0, 3)));
      return Math.random() < 0.6 ? { k: "mc", f: "Welches Standardwort bedeutet …", x: `„${w.m}“`, o: opts.map(o => o.w), t: opts.indexOf(w), e: `${w.w}: „${w.m}“${w.n ? " " + w.n : ""}` }
        : { k: "mc", f: `Was bedeutet ${w.w}?`, x: w.w, o: opts.map(o => o.m), t: opts.indexOf(w), e: `${w.w}: „${w.m}“${w.n ? " " + w.n : ""}` }; }
    if (m === "notfall") { const it = F.notfall[icRnd(0, F.notfall.length - 1)]; return { k: "mc", f: "Mit welchem Signal beginnt dieser Funkspruch?", x: it.x, o: F.notfall_kat, t: it.t, e: it.e }; }
    if (m === "zahlen") return Object.assign({ k: "tipp", f: "Wie wird das im Sprechfunk gesagt? (Englisch, ausgeschrieben)" }, icZahlTask());
    return Object.assign({ k: "tipp", f: "Buchstabiere mit dem ICAO-Alphabet:" }, icAlphaTask());
  };
  const modes = mode === "mix" ? ["woerter", "zahlen", "alphabet", "notfall"] : [mode];
  const out = [];
  for (let i = 0; i < n; i++) out.push(mk(modes[i % modes.length]));
  return mode === "mix" ? shuffle(out) : out;
}
function icRenderFunk(g) {
  const task = g.tasks[g.idx];
  let answered = false;
  const fb = el("div");
  const nextBtn = el("button", { class: "btn", onclick: () => icNext(g) }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  const done = (ok, solution, extraTxt) => {
    answered = true;
    if (ok) { g.correct++; g.streak = (g.streak || 0) + 1; } else g.streak = 0;
    fb.replaceChildren(el("div", { class: "feedback ic-fb" },
      el("h3", { class: ok ? "verdict-ok" : "verdict-bad" }, ok ? "Richtig!" + (g.streak >= 3 ? `  🔥 ${g.streak} in Folge` : "") : "Leider falsch"),
      solution ? el("p", {}, el("b", {}, "Richtig: "), solution) : null,
      el("p", {}, richText(extraTxt || "")),
      el("div", { class: "muted small" }, "Enter = weiter"),
      el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  };
  let body;
  if (task.k === "mc") {
    const btns = icKeyBtns(task.o, i => pick(i), "ic-keys-wide");
    const pick = i => {
      if (answered) return;
      btns.querySelectorAll(".ic-key").forEach(b => { const j = +b.dataset.i; if (j === task.t) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); });
      done(i === task.t, null, task.e);
    };
    g.onKey = e => {
      if (answered) { if (e.key === "Enter") { e.preventDefault(); icNext(g); } return; }
      const i = icDigit(e, task.o.length); if (i >= 0) { e.preventDefault(); pick(i); }
    };
    body = [el("div", { class: "ic-szene ic-funk-x" }, task.x), btns];
  } else {
    const inp = el("input", { type: "text", class: "ic-funk-in", placeholder: "z.B. flight level one eight zero", autocomplete: "off", spellcheck: "false" });
    const check = () => {
      if (answered) return icNext(g);
      if (!inp.value.trim()) return toast("Bitte eintippen.");
      const mine = icFunkNorm(inp.value), ok = [task.a].concat(task.alt || []).some(a => icFunkNorm(a) === mine);
      inp.readOnly = true; inp.classList.add(ok ? "an1-ok" : "an1-bad");
      done(ok, ok ? null : task.a.toUpperCase(), task.r);
    };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); check(); } });
    g.onKey = null;
    body = [el("div", { class: "ic-szene ic-funk-x" }, task.x), el("div", { class: "ic-funk-row" }, inp, el("button", { class: "btn", onclick: check }, "Prüfen")),
      el("div", { class: "kbd-hint ic-kbd" }, "Enter prüfen · Ziffern als Wörter (one, two … niner geht auch)")];
    setTimeout(() => inp.focus(), 0);
  }
  main().replaceChildren(el("div", { class: "wrap p1-game" }, icTop(g), el("div", { class: "muted small p1-frage" }, task.f), ...body, fb));
}

/* ---------- Annex-Memory ---------- */
function icRenderMemory(g) {
  const grid = el("div", { class: "ic-memory" }, g.cards.map((c, i) => {
    const open = g.open.includes(i) || g.found.has(c.n);
    return el("button", { class: "ic-mcard" + (open ? " open" : "") + (g.found.has(c.n) ? " found" : "") + (c.num ? " num" : ""),
      onclick: () => flip(i) }, open ? c.label : "");
  }));
  const flip = i => {
    if (g.lock || g.open.includes(i) || g.found.has(g.cards[i].n)) return;
    g.open.push(i);
    if (g.open.length === 2) {
      g.zuege++;
      const [a, b] = g.open.map(j => g.cards[j]);
      if (a.n === b.n) { g.found.add(a.n); g.correct = g.found.size; g.idx = g.found.size; g.open = [];
        if (g.found.size === g.tasks.length) { icDone(g); }
      } else { g.lock = true; setTimeout(() => { g.open = []; g.lock = false; if (state.zgame === g) render(); }, 1100); }
    }
    render();
  };
  g.onKey = null;
  main().replaceChildren(el("div", { class: "wrap p1-game" }, icTop(g),
    el("div", { class: "muted small p1-frage" }, "Finde zu jeder Annex-Nummer den passenden Titel."), grid));
}

/* ---------- Struktur-Baumeister ---------- */
function icRenderBau(g) {
  const q = g.tasks[g.idx], cur = {};
  let answered = false;
  const fb = el("div");
  const nextBtn = el("button", { class: "btn", onclick: () => icNext(g) }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  const check = () => {
    if (answered) return icNext(g);
    const out = [];
    const sc = icCheck(q, cur, out);
    if (sc === null) return;
    answered = true; g.correct += sc;
    checkBtn.classList.add("hidden");
    fb.replaceChildren(el("div", { class: "feedback ic-fb" },
      el("h3", { class: sc >= 0.99 ? "verdict-ok" : sc >= PASS ? "verdict-mid" : "verdict-bad" }, sc >= 0.99 ? "Alles richtig!" : `${pct(sc)} richtig`),
      out, el("div", { class: "muted small" }, "Enter = weiter"), el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  };
  const checkBtn = el("button", { class: "btn", onclick: check }, "Prüfen");
  g.onKey = e => { if (e.key === "Enter" && !(document.activeElement && document.activeElement.tagName === "BUTTON")) { e.preventDefault(); check(); } };
  main().replaceChildren(el("div", { class: "wrap p1-game" }, icTop(g),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card ic-qcard" }, el("div", { class: "q-meta" }, g.titel + " · " + TYPE_LABEL[q.typ]), richText(q.frage)),
      el("div", { class: "a-card ic-acard" }, icRenderArea(q, cur))),
    el("div", { class: "btn-row an1-checkrow" }, checkBtn),
    fb));
}

/* ---------- Auswertung ---------- */
function icGameResult() {
  const g = state.zgame;
  const blitz = g.kind === "blitz", mem = g.kind === "memory";
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, g.titel),
    el("div", { class: "stats" },
      mem ? el("div", { class: "stat" }, el("b", {}, g.zuege), el("span", {}, `${g.zuege === 1 ? "Zug" : "Züge"} für ${g.tasks.length} Paare`))
        : el("div", { class: "stat" }, el("b", {}, `${Math.round(g.correct * 10) / 10}/${g.tasks.length}`), el("span", {}, "richtig")),
      el("div", { class: "stat" }, el("b", {}, fmtMs(g.ms)), el("span", {}, "Zeit")),
      blitz ? el("div", { class: "stat" }, el("b", {}, fmtMs(g.score)), el("span", {}, `Wertung (+${IC_STRAFE / 1000} s pro Fehler)`)) : null),
    g.rec ? el("p", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    blitz && g.fehler.length ? el("div", { class: "an1-card" }, el("h2", {}, "Deine Fehler"),
      el("ul", { class: "p1-fehlerliste" }, g.fehler.map(f => { const lab = f.task.o || f.task._m.kat; return el("li", {}, `„${f.task.x}“ → ${lab[f.task.t]} (du: ${lab[f.mine]}). `, f.task.e || ""); }))) : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => icStart(g.pack, g.kind) }, "Nochmal" + (blitz ? " (Leertaste)" : "")),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; icView = "spiele"; render(); } }, "Zur Übersicht"))));
  if (blitz) {
    const again = e => {
      if (state.zgame !== g) return document.removeEventListener("keydown", again);
      if (e.code === "Space") { e.preventDefault(); document.removeEventListener("keydown", again); icStart(g.pack, "blitz"); }
    };
    setTimeout(() => document.addEventListener("keydown", again), 400);
  }
}
