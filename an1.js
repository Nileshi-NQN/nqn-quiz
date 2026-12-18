/* NQN-Quiz – Analysis 1
 * Formeln (KaTeX), Fragetyp "zahlen", Prüfungen mit Note/Modulnote, Themen mit Stärken/Schwächen,
 * Markieren während dem Lösen, Gezielte Übungen, Ableitungsregel-Detektiv, Hornerschema, Lernspiele pro Thema
 * und ein verschiebbarer Taschenrechner. Aktiv für Pakete mit "an1": true.
 */
"use strict";

/* ================= Hilfsfunktionen ================= */

const an1Pack = () => (state.session && state.session.pack && state.session.pack.an1 ? state.session.pack
  : state.zgame && state.zgame.an1 ? state.zgame.pack : state.activePack && state.activePack.an1 ? state.activePack : null);

function an1Store() {
  const s = (state.progress._an1 = state.progress._an1 || {});
  for (const k of ["marks", "themen", "noten", "stern"]) if (!s[k] || typeof s[k] !== "object") s[k] = {};
  return s;
}
const an1Fmt = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toFixed(d);
function an1Sig3(x) {
  if (!isFinite(x)) return String(x);
  if (x === 0) return "0";
  const r = Number(x.toPrecision(3));
  return Math.abs(r) >= 1e6 || Math.abs(r) < 1e-4 ? r.toExponential(2).replace("e", "·10^") : String(r);
}

/* ---------- Formeln mit KaTeX ---------- */
function an1Math(tex, display) {
  const span = document.createElement("span");
  try { katex.render(tex, span, { throwOnError: false, displayMode: !!display, strict: "ignore" }); }
  catch (e) { span.textContent = tex; }
  return span;
}
const an1OrigRichText = richText;
richText = function (str) {
  const s = String(str);
  if (!window.katex || !/\$/.test(s)) return an1OrigRichText(s);
  // $$...$$ = abgesetzt, $...$ = im Text; der Rest normal (fett, Code)
  const out = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(...an1OrigRichText(s.slice(last, m.index)));
    out.push(an1Math(m[1] !== undefined ? m[1] : m[2], m[1] !== undefined));
    last = re.lastIndex;
  }
  if (last < s.length) out.push(...an1OrigRichText(s.slice(last)));
  return out;
};
const an1Rich = s => el("span", {}, richText(s));

/* ---------- Rechenausdrücke (Taschenrechner und Antwortfelder) ---------- */
function an1Fact(n) { if (n < 0 || n !== Math.floor(n) || n > 170) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
const AN1_FN = {
  sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, ln: 1, log: 1, sqrt: 1, abs: 1, exp: 1, cbrt: 1, root: 2, logb: 2, ncr: 2, npr: 2,
};
function an1Tokens(src) {
  const s = String(src).replace(/[−–]/g, "-").replace(/×|·/g, "*").replace(/÷/g, "/").replace(/π/g, " pi ").replace(/√/g, " sqrt ")
    .replace(/²/g, "^2").replace(/³/g, "^3").replace(/⁻¹/g, "^(-1)").replace(/\s+/g, " ").trim();
  const t = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i));
    if (num && !/^e[a-z]/i.test(s.slice(i))) { t.push({ k: "n", v: parseFloat(num[0]) }); i += num[0].length; continue; }
    const id = /^[a-z_]+/i.exec(s.slice(i));
    if (id) { t.push({ k: "id", v: id[0].toLowerCase() }); i += id[0].length; continue; }
    if ("+-*/^()!,".includes(c)) { t.push({ k: c }); i++; continue; }
    throw new Error("Zeichen " + c);
  }
  return t;
}
function an1Eval(src, opt = {}) {
  const t = an1Tokens(src), deg = !!opt.deg, toR = x => (deg ? (x * Math.PI) / 180 : x), fromR = x => (deg ? (x * 180) / Math.PI : x);
  let p = 0;
  const peek = () => t[p], take = k => { if (!t[p] || t[p].k !== k) throw new Error("erwartet " + k); return t[p++]; };
  const startsPrimary = tok => tok && (tok.k === "n" || tok.k === "id" || tok.k === "(");
  function expr() {
    let v = term();
    while (peek() && (peek().k === "+" || peek().k === "-")) { const o = t[p++].k; const r = term(); v = o === "+" ? v + r : v - r; }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      const tok = peek();
      if (tok && (tok.k === "*" || tok.k === "/")) { p++; const r = unary(); v = tok.k === "*" ? v * r : v / r; }
      else if (tok && tok.k === "id" && (tok.v === "ncr" || tok.v === "npr") && t[p + 1] && t[p + 1].k !== "(") {
        p++; const r = unary(); v = tok.v === "ncr" ? an1Fact(v) / (an1Fact(r) * an1Fact(v - r)) : an1Fact(v) / an1Fact(v - r);
      }
      else if (startsPrimary(tok)) v = v * unary();          // implizite Multiplikation: 2pi, 3(x)
      else return v;
    }
  }
  function unary() {
    if (peek() && peek().k === "-") { p++; return -unary(); }
    if (peek() && peek().k === "+") { p++; return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (peek() && peek().k === "^") { p++; return Math.pow(b, unary()); }
    return b;
  }
  function postfix() {
    let v = primary();
    while (peek() && peek().k === "!") { p++; v = an1Fact(v); }
    return v;
  }
  function args(n) {
    take("("); const a = [expr()];
    while (peek() && peek().k === ",") { p++; a.push(expr()); }
    take(")");
    if (a.length !== n) throw new Error("Argumente");
    return a;
  }
  function primary() {
    const tok = t[p++];
    if (!tok) throw new Error("Ende");
    if (tok.k === "n") return tok.v;
    if (tok.k === "(") { const v = expr(); if (peek() && peek().k === ")") p++; return v; }
    if (tok.k === "id") {
      const id = tok.v;
      if (id === "pi") return Math.PI;
      if (id === "e") return Math.E;
      if (id === "ans") return opt.ans || 0;
      if (AN1_FN[id]) {
        let a;
        if (AN1_FN[id] === 2) a = args(2);
        else a = [peek() && peek().k === "(" ? (p++, (() => { const v = expr(); if (peek() && peek().k === ")") p++; return v; })()) : power()];
        const x = a[0];
        switch (id) {
          case "sin": return Math.sin(toR(x)); case "cos": return Math.cos(toR(x)); case "tan": return Math.tan(toR(x));
          case "asin": return fromR(Math.asin(x)); case "acos": return fromR(Math.acos(x)); case "atan": return fromR(Math.atan(x));
          case "ln": return Math.log(x); case "log": return Math.log10(x); case "sqrt": return Math.sqrt(x); case "abs": return Math.abs(x);
          case "exp": return Math.exp(x); case "cbrt": return Math.cbrt(x);
          case "root": return a[0] % 2 === 1 && a[1] < 0 ? -Math.pow(-a[1], 1 / a[0]) : Math.pow(a[1], 1 / a[0]);
          case "logb": return Math.log(a[1]) / Math.log(a[0]);
          case "ncr": return an1Fact(a[0]) / (an1Fact(a[1]) * an1Fact(a[0] - a[1]));
          case "npr": return an1Fact(a[0]) / an1Fact(a[0] - a[1]);
        }
      }
      throw new Error("unbekannt: " + id);
    }
    throw new Error("unerwartet " + tok.k);
  }
  const v = expr();
  if (p < t.length) throw new Error("Rest");
  return v;
}
// Antwortfelder: auch Brüche und Ausdrücke wie -1/3, 2/e, sqrt(12), 1.5e-3 akzeptieren
const an1OrigParseNumber = parseNumber;
parseNumber = function (str) {
  const v = an1OrigParseNumber(str);
  if (!Number.isNaN(v)) return v;
  let s = String(str).trim();
  if (!s) return NaN;
  if (!/\d\.\d/.test(s)) s = s.replace(/(\d),(\d)/g, "$1.$2");
  try { const r = an1Eval(s.replace(/·10\^/g, "e")); return isFinite(r) ? r : NaN; } catch (e) { return NaN; }
};

/* ================= Fragetyp "zahlen" (mehrere Zahlenfelder) ================= */

function an1ZahlenRender(q, cur) {
  cur.inputs = q.felder.map(f => el("input", { type: "text", autocomplete: "off", placeholder: "…" }));
  cur.input = cur.inputs[0];
  return el("div", { class: "an1-felder" }, q.felder.map((f, i) =>
    el("label", { class: "an1-feld" }, el("span", { class: "an1-flabel" }, an1Math(f.label)), el("span", {}, "="), cur.inputs[i])));
}
function an1ZahlenCheck(q, cur, fb) {
  const vals = cur.inputs.map(i => parseNumber(i.value));
  if (vals.some(Number.isNaN)) { toast("Bitte in jedes Feld eine Zahl eingeben (auch Brüche wie -1/3 gehen)."); return null; }
  const ok = f => v => Math.abs(v - f.loesung) <= f.toleranz + 1e-12;
  let good = 0;
  if (q.frei) {
    const used = new Set();
    q.felder.forEach(f => { const j = vals.findIndex((v, k) => !used.has(k) && ok(f)(v)); if (j >= 0) { used.add(j); good++; } });
    cur.inputs.forEach((inp, k) => inp.classList.add(used.has(k) ? "an1-ok" : "an1-bad"));
  } else {
    q.felder.forEach((f, k) => { const r = ok(f)(vals[k]); if (r) good++; cur.inputs[k].classList.add(r ? "an1-ok" : "an1-bad"); });
  }
  cur.inputs.forEach(i => (i.disabled = true));
  fb.push(el("p", {}, el("b", {}, "Lösung: "), ...q.felder.flatMap((f, i) => [i ? ",  " : "", an1Math(f.label + "=" + f.loesung)])));
  return good / q.felder.length;
}

/* ================= Note und Modulnote ================= */

// Annahme ZHAW-Skala: 4.0 bei 50 % der Punkte, linear bis 6.0 bzw. 1.0
function an1Note(anteil) {
  const n = anteil >= 0.5 ? 4 + 4 * (anteil - 0.5) : 1 + 6 * anteil;
  return Math.max(1, Math.min(6, Math.round(n * 10) / 10));
}
function an1Modul(sep) {
  const zp = an1Store().zp;
  if (!zp || !(zp.v >= 1 && zp.v <= 6)) return null;
  const m = 0.2 * zp.v + 0.8 * sep;
  return { zp: zp.v, m: Math.round(Math.max(m, sep) * 10) / 10, zaehlt: m >= sep };
}
function an1Bedarf() {   // welche SEP-Note braucht es für eine 4.0?
  const zp = an1Store().zp;
  if (!zp) return null;
  const sep = Math.max(1, (4 - 0.2 * zp.v) / 0.8);
  return Math.min(4, Math.round(sep * 100) / 100);
}

/* ================= Statistiken ================= */

function an1Blocks(pack) { return pack.probepruefung; }
function an1BlockById(pack) {
  if (!pack._byId) pack._byId = Object.fromEntries(pack.probepruefung.map((b, bi) => [b.an1id, { b, bi }]));
  return pack._byId;
}
function an1Items(pack, tids, onlyThemen) {
  const by = an1BlockById(pack);
  return tids.flatMap(tid => { const { b, bi } = by[tid]; return b.fragen.filter(q => !onlyThemen || onlyThemen.includes(q.thema)).map(q => ({ block: b, bi, q })); });
}
function an1Mark(qid) { const m = an1Store().marks[qid]; return m && m.v ? m.v : ""; }
function an1TaskStatus(pack, b) {
  const p = prog(pack.id);
  let n = 0, sum = 0, pts = 0, schwer = 0, gut = 0;
  for (const q of b.fragen) {
    const r = p[q.id], w = q.punkte || 1;
    if (r) { n++; sum += r.last * w; pts += w; }
    const m = an1Mark(q.id); if (m === "schwer") schwer++; if (m === "gut") gut++;
  }
  const avg = pts ? sum / pts : null;
  let k, label;
  if (schwer) { k = "schwer"; label = "⚑ schwierig"; }
  else if (gut && gut >= b.fragen.length / 2) { k = "gut"; label = "★ kann ich"; }
  else if (!n) { k = "offen"; label = "○ offen"; }
  else if (n < b.fragen.length) { k = "teil"; label = `◐ ${n}/${b.fragen.length}`; }
  else if (avg >= PASS) { k = "gut"; label = "✓ gelöst"; }
  else { k = "schwer"; label = "✗ nochmal"; }
  return { k, label, n, total: b.fragen.length, avg };
}
function an1ThemaStats(pack, t) {
  const p = prog(pack.id), st = an1Store();
  let n = 0, sum = 0, pts = 0, schwer = 0, gut = 0, total = 0;
  for (const b of pack.probepruefung) for (const q of b.fragen) {
    if (q.thema !== t) continue;
    total++;
    const r = p[q.id], w = q.punkte || 1;
    if (r) { n++; sum += r.last * w; pts += w; }
    const m = an1Mark(q.id); if (m === "schwer") schwer++; if (m === "gut") gut++;
  }
  const rec = st.themen[t];
  const manuell = rec ? rec.v : (pack.start_schwach || []).includes(t) ? "schwer" : (pack.start_stark || []).includes(t) ? "gut" : "";
  const sicher = Math.min(1, n / 6);
  let w = n ? (1 - sum / pts) * sicher + 0.5 * (1 - sicher) : 0.5;
  if (schwer + gut) w += 0.25 * (schwer - gut) / (schwer + gut);
  if (manuell === "schwer") w += 0.3; else if (manuell === "gut") w -= 0.3;
  w = Math.max(0, Math.min(1, w));
  let k = !n && !schwer && !gut && !manuell ? "offen" : w >= 0.6 ? "schwer" : w <= 0.35 ? "gut" : "mittel";
  if (rec && rec.v) { k = rec.v; w = rec.v === "schwer" ? Math.max(w, 0.6) : rec.v === "gut" ? Math.min(w, 0.35) : Math.min(0.59, Math.max(0.36, w)); }
  return { t, n, total, avg: pts ? sum / pts : null, schwer, gut, manuell, w, k };
}
const AN1_STATUS = { schwer: "schwierig", mittel: "mittel", gut: "kann ich", offen: "offen" };

/* ================= Übersicht ================= */

let an1View = "pruefungen";
const an1Open = {};

const an1OrigRenderOverview = renderOverview;
renderOverview = function (pack) {
  if (!pack || !pack.an1) return an1OrigRenderOverview(pack);
  an1View = tabOf("an1:" + pack.id, "pruefungen");
  const qs = allQuestions(pack), p = prog(pack.id);
  const done = qs.filter(it => p[it.q.id]).length;
  const good = qs.filter(it => p[it.q.id] && p[it.q.id].last >= PASS).length;
  const tage = Math.ceil((new Date(pack.pruefung.datum + "T13:30:00") - new Date()) / 864e5);
  const tabs = el("div", { class: "variant-switch an1-tabs" },
    [["pruefungen", "Prüfungen"], ["themen", "Nach Thema"], ["training", "Training & Spiele"]].map(([k, l]) =>
      el("button", { class: "seg" + (an1View === k ? " active" : ""), onclick: () => { an1View = k; setTab("an1:" + pack.id, k); render(); } }, l)));
  const view = an1View === "themen" ? an1ThemenView(pack) : an1View === "training" ? an1TrainingView(pack) : an1PruefungenView(pack);
  main().replaceChildren(el("div", { class: "wrap an1" },
    el("h1", {}, pack.fach),
    el("div", { class: "muted" }, `Semesterendprüfung ${new Date(pack.pruefung.datum).toLocaleDateString("de-CH")} · ${pack.pruefung.zeit} · ${pack.pruefung.ort}` + (tage > 0 ? ` · noch ${tage} Tage` : "")),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, qs.length), el("span", {}, "Teilaufgaben")),
      el("div", { class: "stat" }, el("b", {}, done), el("span", {}, "bearbeitet")),
      el("div", { class: "stat" }, el("b", {}, done ? pct(good / done) : "–"), el("span", {}, "gekonnt")),
      el("div", { class: "stat" }, el("b", {}, Object.values(an1Store().marks).filter(m => m.v === "schwer").length), el("span", {}, "markiert schwierig"))),
    an1NotizenBox(pack),
    an1ZpBox(pack),
    tabs, view,
    el("div", { class: "btn-row" }, el("button", { class: "btn ghost small", onclick: () => resetProgress(pack) }, "Fortschritt zurücksetzen"))));
};

function an1NotizenBox(pack) {
  const box = el("div", { class: "utc-box" + (an1Open.notiz ? " open" : "") });
  const head = el("button", { class: "utc-head", onclick: () => { an1Open.notiz = !an1Open.notiz; box.classList.toggle("open", an1Open.notiz); } },
    el("span", { class: "utc-chev" }, "▸"), el("span", {}, "Notizen: Hilfsmittel & Prüfung"),
    el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, pack.an1_notiz_kurz || "Formelsammlung · 10 A4-Seiten · TR gemäss Liste"));
  const P = pack.pruefung;
  box.append(head, el("div", { class: "utc-body an1-notiz" },
    el("h3", {}, "Erlaubte Hilfsmittel"), el("ul", {}, pack.hilfsmittel.map(h => el("li", {}, h))),
    el("h3", {}, "Prüfung"), el("ul", {},
      el("li", {}, `${new Date(P.datum).toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${P.zeit}, ${P.ort}, ${P.dauer}`),
      el("li", {}, P.format), el("li", {}, pack.modulnote), P.fragestunde ? el("li", {}, "Fragestunde: " + P.fragestunde) : null),
    el("h3", {}, "Tipps"), el("ul", {}, pack.tipps.map(h => el("li", {}, h)))));
  return box;
}

function an1ZpBox(pack) {
  const st = an1Store(), zp = st.zp;
  const inp = el("input", { type: "text", class: "an1-zp-in", placeholder: "z.B. 4.5", value: zp ? String(zp.v) : "" });
  const save = () => {
    const v = parseFloat(String(inp.value).replace(",", "."));
    if (!(v >= 1 && v <= 6)) return toast("Bitte eine Note zwischen 1 und 6 eingeben.");
    st.zp = { v: Math.round(v * 100) / 100, ts: Date.now() }; an1Open.zp = false; saveProgress(); toast("Zwischenprüfungsnote gespeichert."); render();
  };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") save(); });
  const bedarf = an1Bedarf();
  if (zp && !an1Open.zp) return el("div", { class: "an1-zp-mini muted small" },
    `Zwischenprüfung: ${zp.v} · für eine 4.0 im Modul brauchst du an der SEP mindestens ${an1Fmt(bedarf, 2)} · `,
    el("button", { class: "an1-link", onclick: () => { an1Open.zp = true; render(); } }, "ändern"));
  return el("div", { class: "an1-zp" },
    el("div", {}, el("b", {}, zp ? "Note Zwischenprüfung: " + zp.v : "Welche Note hast du in der Zwischenprüfung erreicht?"),
      el("div", { class: "muted small" }, zp
        ? `Daraus berechnet die App nach jedem Prüfungsdurchlauf deine Modulnote. Für eine 4.0 im Modul brauchst du an der SEP mindestens eine ${an1Fmt(bedarf, 2)}.`
        : "Damit rechnet die App nach jedem Prüfungsdurchlauf die Modulnote aus (0.2 · ZP + 0.8 · SEP, mindestens die SEP-Note).")),
    el("div", { class: "an1-zp-row" }, inp, el("button", { class: "btn secondary", onclick: save }, zp ? "Ändern" : "Speichern")));
}

// Prüfungen so benennen, dass klar ist, was es war
function an1ExamName(e) {
  return String(e.titel).replace(/^Alte SEP/, "Alte Semesterendprüfung").replace(/^SEP /, "Semesterendprüfung ");
}

function an1Chip(st) { return el("span", { class: "an1-chip an1-" + st.k }, st.label); }

function an1TaskRow(pack, b, extra) {
  const st = an1TaskStatus(pack, b), by = an1BlockById(pack);
  const th = (b.themen || [b.thema]).map(t => pack.themen[t].split(" ")[0]).join(", ");
  const fertig = (pack._parent || pack.la1) && st.n === st.total;
  return el("div", { class: "block-item an1-task" + (fertig ? " ph1-done" : ""), onclick: () => an1StartTasks(pack, [b.an1id], b.titel) },
    el("div", { class: "block-num" }, extra != null ? extra : by[b.an1id].bi + 1),
    el("div", { class: "block-title" }, b.titel, el("div", { class: "muted small" }, (b.kategorie ? b.kategorie + " · " : "") + th + " · " + b.fragen.length + " Teilaufgaben · " + b.fragen.reduce((a, q) => a + (q.punkte || 1), 0) + " P")),
    el("div", { class: "block-score small" }, an1Chip(st)));
}

function an1PruefungenView(pack) {
  const by = an1BlockById(pack), p = prog(pack.id), noten = an1Store().noten;
  return el("div", {},
    el("p", { class: "muted small" }, pack.an1_text_pruefungen || "Alles echte Prüfungen der letzten Jahre (Semesterend-, Zwischen-, Übungs- und Testprüfungen), Lösungen teils von Claude gerechnet. Mit ☆ markierte Prüfungen stehen zuoberst. Starten = alle Aufgaben in Originalreihenfolge, am Schluss Note und Modulnote. Einzelne Aufgaben über den Pfeil öffnen. Aufgaben, die in mehreren Prüfungen vorkommen, teilen sich den Fortschritt."),
    el("div", { class: "block-list" }, pack.pruefungen.map((e, i) => ({ e, i, s: !!(an1Store().stern[e.id] || {}).v }))
      .sort((a, b) => b.s - a.s || a.i - b.i).map(({ e, s: stern }) => {
      const items = an1Items(pack, e.aufgaben), d = items.filter(it => p[it.q.id]).length;
      const n = noten[e.id];
      const open = !!an1Open["ex:" + e.id];
      const row = el("div", { class: "block-item an1-exam" + (open ? " open" : "") + ((pack._parent || pack.la1) && d === items.length ? " ph1-done" : "") },
        el("button", { class: "an1-exp", title: "Aufgaben anzeigen", onclick: ev => { ev.stopPropagation(); an1Open["ex:" + e.id] = !open; render(); } }, open ? "▾" : "▸"),
        el("button", { class: "an1-star" + (stern ? " on" : ""), title: stern ? "Stern entfernen" : "Mit Stern nach oben", onclick: ev => {
          ev.stopPropagation(); an1Store().stern[e.id] = { v: !stern, ts: Date.now() }; saveProgress(); render(); } }, stern ? "★" : "☆"),
        el("div", { class: "block-title" }, an1ExamName(e), el("div", { class: "muted small" }, e.info)),
        el("div", { class: "block-score small muted" },
          n ? el("div", { class: "an1-note" }, "Note " + an1Fmt(n.last) + (n.best !== n.last ? ` (beste ${an1Fmt(n.best)})` : "")) : null,
          `${d}/${items.length} bearbeitet`, el("div", { class: "bar" }, el("div", { style: `width:${(d / items.length) * 100}%` }))),
        typeof simExamButton === "function" ? simExamButton(pack, e) : null,
        el("button", { class: "btn small", onclick: ev => { ev.stopPropagation(); an1StartExam(pack, e); } }, "Starten"));
      return open ? el("div", {}, row, el("div", { class: "an1-sub" }, e.aufgaben.map((tid, i) => an1TaskRow(pack, by[tid].b, i + 1)))) : row;
    })));
}

function an1ThemenView(pack) {
  const all = Object.keys(pack.themen).map(t => an1ThemaStats(pack, t)).sort((a, b) => b.w - a.w);
  const st = an1Store();
  return el("div", {},
    el("p", { class: "muted small" }, "Sortiert nach Handlungsbedarf. Der Status kommt aus deinen Resultaten, deinen Markierungen beim Lösen und deiner Einschätzung (auf den Status rechts klicken, um ihn selbst festzulegen: schwierig, mittel, kann ich oder wieder automatisch)."),
    all.map(s => {
      const key = "th:" + s.t, open = !!an1Open[key];
      const tasks = pack.probepruefung.filter(b => (b.themen || [b.thema]).includes(s.t));
      const pk = "pick:" + s.t, picking = !!an1Open[pk];
      const eigen = st.themen[s.t] && st.themen[s.t].v;
      const chip = el("button", { class: "an1-chip an1-chipbtn an1-" + s.k, title: "Status selbst einstellen", onclick: ev => { ev.stopPropagation(); an1Open[pk] = !picking; render(); } },
        AN1_STATUS[s.k] + (eigen ? " (selbst)" : "") + " ▾");
      const picker = picking ? el("div", { class: "an1-picker", onclick: ev => ev.stopPropagation() },
        [["", "Automatisch"], ["schwer", "Schwierig"], ["mittel", "Mittel"], ["gut", "Kann ich"]].map(([v, l]) =>
          el("button", { class: "an1-pick" + ((eigen || "") === v ? " on" : "") + (v ? " an1-" + v : ""), onclick: () => {
            st.themen[s.t] = { v, ts: Date.now() }; an1Open[pk] = false; saveProgress(); render(); } }, l))) : null;
      const head = el("div", { class: "block-item an1-thema", onclick: () => { an1Open[key] = !open; render(); } },
        el("div", { class: "an1-exp" }, open ? "▾" : "▸"),
        el("div", { class: "block-title" }, pack.themen[s.t],
          el("div", { class: "muted small" }, `${tasks.length} Aufgaben · ${s.n}/${s.total} Teilaufgaben bearbeitet` + (s.avg != null ? ` · Ø ${pct(s.avg)}` : "") + (s.schwer ? ` · ${s.schwer}× schwierig markiert` : ""))),
        el("div", { class: "block-score small an1-statuscol" }, chip, picker));
      if (!open) return head;
      return el("div", {}, head, el("div", { class: "an1-sub" },
        el("div", { class: "btn-row", style: "margin:4px 0 10px" },
          el("button", { class: "btn small", onclick: () => an1StartThema(pack, s.t) }, "Alle Teilaufgaben zu diesem Thema üben"),
          an1LernAvailable(s.t) ? el("button", { class: "btn secondary small", onclick: () => an1StartLern(pack, s.t) }, "Lernspiel: kleine Rechnungen") : null),
        tasks.map(b => an1TaskRow(pack, b))));
    }));
}

function an1TrainingView(pack) {
  const themen = Object.keys(pack.themen).map(t => an1ThemaStats(pack, t)).sort((a, b) => b.w - a.w);
  const vorschlag = themen.filter(s => s.k === "schwer").map(s => s.t);
  if (an1Opt.schwaechen) an1Opt.schwaechen = an1Opt.schwaechen.filter(t => pack.themen[t]);
  if (!an1Opt.schwaechen || !an1Opt.schwaechen.length) an1Opt.schwaechen = (vorschlag.length ? vorschlag : themen.slice(0, 2).map(s => s.t)).slice(0, 4);
  const chip = s => el("button", {
    class: "z-chip" + (an1Opt.schwaechen.includes(s.t) ? " on" : ""), style: "--c:" + (s.k === "schwer" ? "var(--wrong)" : s.k === "gut" ? "var(--green)" : "var(--red)"),
    onclick: () => { an1Opt.schwaechen = an1Opt.schwaechen.includes(s.t) ? an1Opt.schwaechen.filter(x => x !== s.t) : an1Opt.schwaechen.concat(s.t); an1SaveOpt(); render(); } },
    el("span", { class: "z-dot" }), pack.themen[s.t]);
  const schwer = themen.filter(s => s.k === "schwer"), rest = themen.filter(s => s.k !== "schwer");
  const mehr = el("div", { class: "utc-box an1-mehr" + (an1Open.mehr ? " open" : "") },
    el("button", { class: "utc-head", onclick: () => { an1Open.mehr = !an1Open.mehr; render(); } },
      el("span", { class: "utc-chev" }, "▸"), el("span", {}, `Weitere Themen (${rest.length})`),
      el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, rest.filter(s => an1Opt.schwaechen.includes(s.t)).length ? rest.filter(s => an1Opt.schwaechen.includes(s.t)).length + " gewählt" : "")),
    el("div", { class: "utc-body" }, el("div", { class: "z-chips" }, rest.map(chip))));
  const chips = el("div", {},
    schwer.length ? el("div", { class: "z-chips" }, schwer.map(chip)) : el("p", { class: "muted small" }, "Kein Thema ist als schwierig eingestuft. Wähle unten Themen aus."),
    rest.length ? mehr : null);
  const anz = el("div", { class: "variant-switch" }, [4, 6, 8].map(n => el("button", { class: "seg" + (an1Opt.anzahl === n ? " active" : ""), onclick: () => { an1Opt.anzahl = n; an1SaveOpt(); render(); } }, n + " Aufgaben")));
  const regel = el("div", { class: "variant-switch" }, Object.entries(AN1_REGEL_MODI).map(([k, m]) =>
    el("button", { class: "seg" + (an1Opt.regelModus === k ? " active" : ""), title: m.info, onclick: () => { an1Opt.regelModus = k; an1SaveOpt(); render(); } }, m.titel)));
  const stufe = el("div", { class: "variant-switch" }, [["leicht", "Leicht"], ["mittel", "Mittel"], ["schwer", "Schwer"]].map(([k, l]) =>
    el("button", { class: "seg" + (an1Opt.regelStufe === k ? " active" : ""), onclick: () => { an1Opt.regelStufe = k; an1SaveOpt(); render(); } }, l)));
  const rb = an1Best(pack, "regel:" + an1Opt.regelModus + ":" + an1Opt.regelStufe);
  const gezielt = el("div", { class: "an1-card" },
      el("h2", {}, "Gezielte Übungen"),
      el("p", { class: "muted small" }, pack.an1_text_gezielt || "Zieht ganze Aufgaben aus alten Prüfungen zu deinen schwächsten Themen. Bevorzugt Aufgaben, die du noch nicht kannst oder als schwierig markiert hast. Oben stehen die Themen mit Status „schwierig“, die anderen findest du unter „Weitere Themen“."),
      chips, anz,
      el("div", { class: "btn-row" }, el("button", { class: "btn", disabled: !an1Opt.schwaechen.length, onclick: () => an1StartSchwaechen(pack) }, "Gezielte Übungen starten")));
  if (pack.an1_nur_gezielt) return el("div", {}, gezielt);
  const lernKeys = Object.keys(AN1_LERN).filter(t => pack.themen[t]);
  return el("div", {}, gezielt,
    pack.la1 ? (typeof la1SpieleCards === "function" ? la1SpieleCards(pack) : null) : el("div", { class: "an1-card" },
      el("h2", {}, "Ableitungsregel-Detektiv"),
      el("p", { class: "muted small" }, "Du siehst eine Funktion und wählst, welche Ableitungsregeln du brauchst. Nicht rechnen, nur erkennen. 10 Funktionen pro Runde."),
      regel, stufe,
      el("div", { class: "muted small", style: "margin:8px 0" }, rb ? `Bestwert ${rb.correct}/${rb.n} in ${fmtMs(rb.ms)}` : "noch nicht gespielt"),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => an1StartRegel(pack) }, "Runde starten"))),
    pack.la1 ? null : an1HornerCard(pack),
    el("div", { class: "an1-card" },
      el("h2", {}, "Lernspiele pro Thema"),
      el("p", { class: "muted small" }, "Kurze, zufällig erzeugte Rechenaufgaben (10 pro Runde). Antwort auf 3 signifikante Ziffern, Brüche" + (pack.la1 ? " wie 3/4" : " und Ausdrücke wie 2/e") + " gehen auch. Der Taschenrechner unten rechts hilft."),
      el("div", { class: "an1-hint" }, "Wähle einen Block zum Spielen:"),
      el("div", { class: "an1-lern-grid" }, lernKeys.map(t => {
        const b = an1Best(pack, "lern:" + t), s = themen.find(x => x.t === t);
        return el("button", { class: "an1-lern-btn an1-b-" + (s ? s.k : "offen"), onclick: () => an1StartLern(pack, t) },
          el("b", {}, pack.themen[t]), el("span", { class: "muted small" }, b ? `Bestwert ${b.correct}/${b.n}` : "noch nicht gespielt"));
      }))));
}

/* ================= Sessions ================= */

function an1StartTasks(pack, tids, label) {
  startSession(pack, an1Items(pack, tids), label);
}
function an1StartExam(pack, e) {
  startSession(pack, an1Items(pack, e.aufgaben), an1ExamName(e));
  if (state.session) state.session.an1exam = e;
}
function an1StartThema(pack, t) {
  const tids = pack.probepruefung.filter(b => (b.themen || [b.thema]).includes(t)).map(b => b.an1id);
  startSession(pack, an1Items(pack, tids, [t]), pack.themen[t]);
}
function an1StartSchwaechen(pack) {
  const sel = an1Opt.schwaechen, n = an1Opt.anzahl || 6;
  const gew = Object.fromEntries(sel.map(t => [t, 0.3 + an1ThemaStats(pack, t).w]));
  // Kandidaten: Aufgaben mit mindestens einer Teilaufgabe zu einem gewählten Thema
  const cand = pack.probepruefung.map(b => {
    const st = an1TaskStatus(pack, b);
    const rel = b.fragen.filter(q => sel.includes(q.thema));
    if (!rel.length) return null;
    const thema = rel.reduce((a, q) => (gew[q.thema] > gew[a] ? q.thema : a), rel[0].thema);
    let score = gew[thema] * (rel.length / b.fragen.length + 0.5);
    score *= st.k === "schwer" ? 2 : st.k === "offen" ? 1.4 : st.k === "teil" ? 1.2 : st.k === "gut" ? 0.35 : 1;
    return { b, thema, score: score * (0.6 + Math.random() * 0.8) };
  }).filter(Boolean);
  // Themen reihum nach Gewicht füllen, damit jedes gewählte Thema vorkommt
  const pick = [], byT = {};
  cand.sort((a, b) => b.score - a.score).forEach(c => (byT[c.thema] = byT[c.thema] || []).push(c));
  const order = sel.slice().sort((a, b) => gew[b] - gew[a]);
  let guard = 0;
  while (pick.length < n && guard++ < 100) {
    for (const t of order) {
      const c = (byT[t] || []).shift();
      if (c && !pick.includes(c)) pick.push(c);
      if (pick.length >= n) break;
    }
    if (order.every(t => !(byT[t] || []).length)) break;
  }
  if (!pick.length) return toast("Keine passenden Aufgaben gefunden.");
  startSession(pack, pick.flatMap(c => an1Items(pack, [c.b.an1id])), "Gezielte Übungen");
}

/* ---------- Markieren während dem Lösen ---------- */
const an1OrigRenderQuestion = renderQuestion;
renderQuestion = function () {
  an1OrigRenderQuestion();
  const s = state.session;
  if (!s || !s.pack || !s.pack.an1) return;
  const { q } = s.items[s.idx];
  const card = document.querySelector(".q-card");
  if (card) {
    card.classList.add("an1-q");
    const meta = card.querySelector(".q-meta"), { block } = s.items[s.idx];
    if (meta) meta.textContent = [block.titel, s.pack.themen[q.thema], q.punkte ? q.punkte + (q.punkte === 1 ? " Punkt" : " Punkte") : null].filter(Boolean).join("  ·  ");
    if (q.bild && s.pack.bilder && s.pack.bilder[q.bild]) {
      const box = el("div", { class: "q-svg an1-bildbox" });
      const img = el("img", { class: "an1-bild", src: s.pack.bilder[q.bild], alt: "Abbildung" });
      // Skizze nicht erreichbar (z.B. Eduwiki nur im ZHAW-Netz): Hinweis statt kaputtem Bild
      img.addEventListener("error", () => box.replaceChildren(el("div", { class: "muted small", style: "padding:6px 4px" }, "Skizze konnte nicht geladen werden. ",
        block.quelle ? el("a", { href: block.quelle, target: "_blank", rel: "noopener" }, "Aufgabe im Eduwiki öffnen (ZHAW-Netz oder VPN)") : null)));
      box.append(img); card.append(box);
    }
  }
  const top = document.querySelector(".quiz-top");
  if (!top) return;
  const st = an1Store();
  const btn = (v, label, tip) => el("button", { class: "an1-mark an1-mark-" + v + (an1Mark(q.id) === v ? " on" : ""), title: tip, onclick: ev => {
    st.marks[q.id] = { v: an1Mark(q.id) === v ? "" : v, ts: Date.now() }; saveProgress();
    top.querySelectorAll(".an1-mark").forEach(b => b.classList.toggle("on", b.classList.contains("an1-mark-" + an1Mark(q.id))));
    toast(an1Mark(q.id) === "schwer" ? "Als schwierig markiert" : an1Mark(q.id) === "gut" ? "Als „kann ich“ markiert" : "Markierung entfernt", 1500);
    ev.currentTarget.blur();
  } }, label);
  const r = prog(s.pack.id)[q.id];
  top.append(el("div", { class: "an1-marks" },
    r ? el("span", { class: "muted small", title: "Letztes Resultat dieser Teilaufgabe" }, (r.last >= 0.99 ? "✓" : r.last >= PASS ? "◐" : "✗") + " zuletzt") : null,
    btn("schwer", "⚑ schwierig", "Diese Teilaufgabe als schwierig markieren"), btn("gut", "★ kann ich", "Diese Teilaufgabe als gekonnt markieren")));
};

/* ---------- Auswertung mit Note ---------- */
const an1OrigRenderResult = renderResult;
renderResult = function (sess) {
  const s = sess || state.session;
  an1OrigRenderResult(sess);
  if (!s || !s.pack || !s.pack.an1 || !s.an1exam || s.pack.an1_ohne_note || s.an1exam.ohne_note) return;
  const e = s.an1exam, pts = r => r.item.q.punkte || 1;
  const got = s.results.reduce((a, r) => a + r.score * pts(r), 0);
  const max = an1Items(s.pack, e.aufgaben).reduce((a, it) => a + (it.q.punkte || 1), 0);
  const note = an1Note(got / max), mod = s.an1exam.ohne_modul ? null : an1Modul(note);
  const st = an1Store(), old = st.noten[e.id];
  st.noten[e.id] = { last: note, best: Math.max(note, old ? old.best : 0), n: (old ? old.n : 0) + 1, ts: Date.now() };
  saveProgress();
  const wrap = document.querySelector("#main .wrap");
  if (!wrap) return;
  const box = el("div", { class: "an1-result" },
    el("div", {}, el("div", { class: "muted small" }, e.notenlabel || "SEP-Note (Schätzung)"), el("div", { class: "an1-big" }, an1Fmt(note))),
    mod ? el("div", {}, el("div", { class: "muted small" }, mod.label || "Modulnote mit ZP " + mod.zp), el("div", { class: "an1-big" }, an1Fmt(mod.m)),
      el("div", { class: "muted small" }, mod.text || (mod.zaehlt ? "0.2 · ZP + 0.8 · SEP" : "ZP verbessert nichts, es zählt die SEP-Note")))
      : s.an1exam.ohne_modul ? null : el("div", { class: "muted small", style: "max-width:260px" }, "Trag in der Übersicht deine Zwischenprüfungsnote ein, dann rechnet die App hier die Modulnote aus."),
    el("div", { class: "muted small", style: "flex-basis:100%" },
      `${an1Fmt(got)} von ${max} Punkten` + (s.results.length < s.items.length ? ` (nur ${s.results.length} von ${s.items.length} Teilaufgaben bearbeitet, Rest zählt 0)` : "") +
      ". " + (s.pack.an1_skala || "Notenskala angenommen: 4.0 bei 50 % der Punkte, linear bis 6.0.") + " Freitext-Aufgaben zählen nach deiner Selbstbewertung."));
  wrap.insertBefore(box, wrap.children[2] || null);
};

/* ================= Spiele: gemeinsamer Rahmen ================= */

let an1Opt = { schwaechen: null, anzahl: 6, regelModus: "alle", regelStufe: "mittel" };
try { Object.assign(an1Opt, JSON.parse(localStorage.getItem("an1Opt")) || {}); } catch (e) {}
const an1SaveOpt = () => { try { localStorage.setItem("an1Opt", JSON.stringify(an1Opt)); } catch (e) {} };
const an1BestKey = (pack, k) => pack.id + ":an1:" + k;
function an1Best(pack, k) { const g = state.progress._spiele || {}; return g[an1BestKey(pack, k)] || null; }
function an1SaveBest(g) {
  const all = (state.progress._spiele = state.progress._spiele || {}), key = an1BestKey(g.pack, g.key), b = all[key];
  const { correct, n } = an1BaseScore(g);   // Zwillingsaufgaben zählen nicht für den Bestwert
  const better = !b || correct > b.correct || (correct === b.correct && g.ms < b.ms);
  if (better) { all[key] = { correct, n, ms: g.ms, ts: Date.now() }; g.rec = !!b || correct > 0; }
  saveProgress();
}
function an1BaseScore(g) { return { correct: g.correct - (g.zwOk || 0), n: g.tasks.filter(t => !t.zw).length }; }

/* ---------- Zwillingsaufgabe: nach einem Fehler kommt zwei Aufgaben später die gleiche Art mit neuen Zahlen ---------- */
const an1Skel = q => String(q).replace(/[0-9.,+\-−]/g, "").replace(/\s+/g, "");
function an1Zwilling(g, task) {
  if (g.kind === "horner") return an1HornerTask(task.modus, g.stufe);
  if (g.kind === "regel") {
    let any = null;
    for (let i = 0; i < 200; i++) {
      const t = an1RegelTask(g.stufe || an1Opt.regelStufe);
      if (t.q === task.q) continue;
      any = any || t;
      const same = g.modus === "aussen" ? t.aussen === task.aussen : [...t.regeln].sort().join() === [...task.regeln].sort().join();
      if (same) return t;
    }
    return any;
  }
  const gen = AN1_LERN[g.thema];
  if (!gen) return null;
  const sk = an1Skel(task.q);
  let near = null, any = null;
  for (let i = 0; i < 400; i++) {
    const t = gen();
    if (!isFinite(t.a) || t.q === task.q) continue;
    const s2 = an1Skel(t.q);
    if (s2 === sk) return t;
    if (!near && s2.slice(0, 24) === sk.slice(0, 24)) near = t;
    any = any || t;
  }
  return near || any;
}

const an1OrigRenderZGame = renderZGame;
renderZGame = function () { return state.zgame && state.zgame.an1 ? an1RenderGame() : an1OrigRenderZGame(); };
let an1Timer = null;

function an1RenderGame() {
  const g = state.zgame;
  if (g.done) return an1GameResult();
  const task = g.tasks[g.idx];
  const fb = el("div");
  const checkBtn = el("button", { class: "btn" }, "Prüfen");
  const nextBtn = el("button", { class: "btn hidden" }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  let answer, answered = false;
  const timer = el("div", { class: "muted small" }, fmtMs(Date.now() - g.t0));
  clearInterval(an1Timer); an1Timer = setInterval(() => { if (!document.body.contains(timer)) return clearInterval(an1Timer); timer.textContent = fmtMs(Date.now() - g.t0); }, 1000);
  const finishTask = (ok, body) => {
    answered = true;
    if (ok) { g.correct++; g.streak = (g.streak || 0) + 1; if (task.zw) g.zwOk = (g.zwOk || 0) + 1; } else g.streak = 0;
    let zwHint = null;
    if (!ok && !task.zw) {
      const t = an1Zwilling(g, task);
      if (t) {
        t.zw = true; g.tasks.splice(Math.min(g.tasks.length, g.idx + 3), 0, t);
        zwHint = el("p", { class: "muted small zw-hint" }, "Gleich kommt eine Zwillingsaufgabe: gleiche Art, neue Zahlen. Wende den Lösungsweg dort an.");
        nextBtn.textContent = "Weiter";
      }
    }
    checkBtn.classList.add("hidden"); nextBtn.classList.remove("hidden");
    fb.replaceChildren(el("div", { class: "feedback" }, el("h3", { class: ok ? "verdict-ok" : "verdict-bad" }, ok ? "Richtig!" + (g.streak >= 3 ? `  🔥 ${g.streak} in Folge` : "") : "Leider falsch"), body, zwHint, el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  };
  nextBtn.onclick = () => { g.idx++; if (g.idx >= g.tasks.length) { g.done = true; g.ms = Date.now() - g.t0; an1SaveBest(g); } render(); };
  let area;
  if (g.kind === "regel") {
    const R = AN1_REGEL_MODI[g.modus];
    const sel = new Set();
    const chips = el("div", { class: "an1-rules" }, R.optionen.map(o => el("button", { class: "an1-rule", "data-o": o, onclick: ev => {
      if (answered) return;
      if (R.single) sel.clear();
      sel.has(o) ? sel.delete(o) : sel.add(o);
      chips.querySelectorAll(".an1-rule").forEach(b => b.classList.toggle("on", sel.has(b.dataset.o)));
      if (R.single) checkBtn.click();
    } }, o)));
    area = el("div", {}, el("div", { class: "muted small", style: "margin-bottom:10px" }, R.frage), chips);
    checkBtn.onclick = () => {
      if (answered) return nextBtn.click();
      const soll = R.single ? new Set([task.aussen]) : task.regeln;
      if (!R.single && !sel.size && soll.size) return toast("Bitte mindestens eine Regel wählen (oder „keine“).");
      const mine = new Set(sel); if (!R.single && mine.has("keine")) mine.delete("keine");
      const ok = mine.size === soll.size && [...mine].every(x => soll.has(x));
      chips.querySelectorAll(".an1-rule").forEach(b => { const o = b.dataset.o, want = soll.has(o) || (!soll.size && o === "keine"); b.classList.add(want ? "ok" : sel.has(o) ? "bad" : "off"); });
      finishTask(ok, el("div", {}, el("p", {}, el("b", {}, R.single ? "Äusserste Regel: " : "Benötigt: "), R.single ? task.aussen : (soll.size ? [...soll].join(", ") : "keine (nur Grundableitungen)")),
        el("p", { class: "an1-erkl" }, richText(task.erkl)),
        el("p", { class: "muted small" }, "Ableitung: ", an1Math("f'(x)=" + task.ableitung))));
    };
  } else if (g.kind === "horner") {
    area = an1HornerArea(g, task, finishTask, checkBtn, () => answered);
  } else {
    const inp = el("input", { type: "text", placeholder: "Ergebnis (3 signifikante Ziffern)…", autocomplete: "off" });
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); checkBtn.click(); } });
    area = el("div", { style: "display:flex;align-items:baseline" }, inp, task.einheit ? el("span", { class: "unit" }, task.einheit) : null);
    answer = inp;
    checkBtn.onclick = () => {
      if (answered) return nextBtn.click();
      const v = parseNumber(inp.value);
      if (Number.isNaN(v)) return toast("Bitte eine Zahl oder einen Ausdruck eingeben.");
      const tol = task.a === 0 ? 1e-3 : Math.pow(10, Math.floor(Math.log10(Math.abs(Number(task.a.toPrecision(3))))) - 2) * 1.0001;
      const ok = Math.abs(v - task.a) <= tol;
      inp.disabled = true; inp.classList.add(ok ? "an1-ok" : "an1-bad");
      finishTask(ok, el("div", {}, el("p", {}, el("b", {}, "Lösung: "), an1Sig3(task.a), task.einheit ? " " + task.einheit : ""), el("p", { class: "an1-erkl" }, richText(task.e))));
    };
  }
  main().replaceChildren(el("div", { class: "wrap" + (g.kind === "regel" ? " an1-regel" : g.kind === "horner" ? " an1-regel an1-horner-game" : "") },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => { state.zgame = null; render(); }, title: "Abbrechen" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${(g.idx / g.tasks.length) * 100}%` })),
      el("div", { class: "muted small" }, `${g.idx + 1} / ${g.tasks.length}`), timer, el("div", { class: "muted small" }, `✓ ${g.correct}`)),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card an1-q" }, el("div", { class: "q-meta" }, g.titel, task.zw ? el("span", { class: "zw-tag" }, "Zwillingsaufgabe") : null), richText(task.q)),
      el("div", { class: "a-card" }, area)),
    el("div", { class: "btn-row an1-checkrow" }, checkBtn),
    fb));
  if (answer) answer.focus();
  if (g.kind === "horner" && task.focus) task.focus();
}

function an1GameResult() {
  const g = state.zgame, base = an1BaseScore(g), zwN = g.tasks.length - base.n;
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, g.titel),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, `${base.correct}/${base.n}`), el("span", {}, "richtig")),
      zwN ? el("div", { class: "stat" }, el("b", {}, `${g.zwOk || 0}/${zwN}`), el("span", {}, "Zwillinge richtig")) : null,
      el("div", { class: "stat" }, el("b", {}, fmtMs(g.ms)), el("span", {}, "Zeit"))),
    g.rec ? el("p", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => (g.kind === "regel" ? an1StartRegel(g.pack) : g.kind === "horner" ? an1StartHorner(g.pack) : an1StartLern(g.pack, g.thema)) }, "Nochmal"),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; an1View = "training"; setTab("an1:" + g.pack.id, "training"); render(); } }, "Zur Übersicht"))));
}

/* ================= Ableitungsregel-Detektiv ================= */

const AN1_REGELN = ["Summenregel", "Produktregel", "Quotientenregel", "Kettenregel"];
const AN1_REGEL_MODI = {
  alle: { titel: "Alle Regeln", info: "Wähle alle Regeln, die beim Ableiten vorkommen", frage: "Welche Regeln brauchst du zum Ableiten? (alle anklicken, dann Prüfen)", optionen: [...AN1_REGELN, "keine"] },
  aussen: { titel: "Äusserste Regel", info: "Mit welcher Regel fängst du an?", frage: "Mit welcher Regel fängst du an (äusserste Struktur)?", optionen: [...AN1_REGELN, "keine (Grundableitung)"], single: true },
};
const an1Rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const an1Pick = a => a[Math.floor(Math.random() * a.length)];

// Ausdrucksbaum: { k, tex(), f(x), d (tex der Ableitung), regeln:Set, erkl }
function an1Wrap(tex, k) { return ["sum", "lin"].includes(k) ? `\\left(${tex}\\right)` : tex; }
const AN1_ATOM = {
  pow: () => { const n = an1Pick([2, 3, 4, 5, -1, -2, 0.5]); return n === 0.5 ? { k: "sqrt" } : { k: "pow", n }; },
  sin: () => ({ k: "sin" }), cos: () => ({ k: "cos" }), exp: () => ({ k: "exp" }), ln: () => ({ k: "ln" }), tan: () => ({ k: "tan" }),
};
function an1Tex(n, inner = "x") {
  const u = inner, uw = /^[a-z0-9]+$/i.test(inner) ? inner : `\\left(${inner}\\right)`;
  switch (n.k) {
    case "x": return "x";
    case "lin": return `${n.a === 1 ? "" : n.a}x${n.b > 0 ? "+" + n.b : n.b < 0 ? n.b : ""}`;
    case "pow": return n.n < 0 ? `\\frac{1}{${n.n === -1 ? uw : uw + "^{" + -n.n + "}"}}` : `${uw}^{${n.n}}`;
    case "sqrt": return `\\sqrt{${u}}`;
    case "sin": case "cos": case "tan": case "ln": return `\\${n.k}${/^[a-z0-9]+$/i.test(inner) ? "(" + inner + ")" : `\\left(${inner}\\right)`}`;
    case "exp": return `e^{${u}}`;
  }
}
function an1Build(depth) {
  // Blatt: Grundfunktion von x (ggf. mit Faktor) oder verkettet mit linearer innerer Funktion
  if (depth <= 0) {
    const a = AN1_ATOM[an1Pick(Object.keys(AN1_ATOM))]();
    const c = Math.random() < 0.3 ? an1Pick([2, 3, 4, 5, 7]) : 1;
    return { k: "leaf", node: a, inner: "x", c, regeln: new Set(), tex: (c === 1 ? "" : c) + an1Tex(a), beschr: "Grundfunktion" };
  }
  const op = an1Pick(depth === 1 ? ["prod", "quot", "chain", "sum", "chain"] : ["prod", "quot", "chain", "sum", "prod", "chain"]);
  if (op === "chain") {
    const outer = AN1_ATOM[an1Pick(Object.keys(AN1_ATOM))]();
    let inner;
    if (depth === 1) {
      inner = Math.random() < 0.4 ? { k: "leaf", node: { k: "lin", a: an1Rnd(2, 5), b: an1Pick([-3, -1, 1, 2, 4]) }, c: 1, regeln: new Set(), tex: "", beschr: "linear" } : an1Build(0);
      if (inner.node && inner.node.k === "lin") inner.tex = an1Tex(inner.node);
    } else inner = an1Build(depth - 1);
    if (inner.node && inner.node.k === outer.k && outer.k !== "pow") return an1Build(depth);
    const regeln = new Set(["Kettenregel", ...inner.regeln]);
    return { k: "chain", outer, inner, regeln, tex: an1Tex(outer, inner.tex), beschr: "Verkettung" };
  }
  const a = an1Build(depth - 1), b = an1Build(Math.random() < 0.5 ? depth - 1 : 0);
  const regeln = new Set([op === "prod" ? "Produktregel" : op === "quot" ? "Quotientenregel" : "Summenregel", ...a.regeln, ...b.regeln]);
  const tex = op === "prod" ? `${an1Wrap(a.tex, a.k)}\\cdot ${an1Wrap(b.tex, b.k)}` : op === "quot" ? `\\frac{${a.tex}}{${b.tex}}` : `${a.tex}+${b.tex}`;
  return { k: op, a, b, regeln, tex };
}
function an1Aussen(t) { return t.k === "prod" ? "Produktregel" : t.k === "quot" ? "Quotientenregel" : t.k === "sum" ? "Summenregel" : t.k === "chain" ? "Kettenregel" : "keine (Grundableitung)"; }
function an1Erkl(t, tief = 0) {
  if (t.k === "leaf") return "";
  const p = tief ? "" : "Äusserste Struktur: ";
  if (t.k === "chain") return `${p}Verkettung, äussere Funktion $${an1Tex(t.outer, "u")}$ mit innerer $u=${t.inner.tex}$ → **Kettenregel**. ` + an1Erkl(t.inner, 1);
  const name = { prod: "Produkt", quot: "Quotient", sum: "Summe" }[t.k], regel = { prod: "Produktregel", quot: "Quotientenregel", sum: "Summenregel" }[t.k];
  return `${p}${name} aus $${t.a.tex}$ und $${t.b.tex}$ → **${regel}**. ` + an1Erkl(t.a, 1) + an1Erkl(t.b, 1);
}
// symbolische Ableitung (TeX), nur zur Anzeige
function an1D(t) {
  const dLeaf = (node, u, du) => {
    const uw = /^[a-z0-9]+$/i.test(u) ? u : `\\left(${u}\\right)`;
    const mul = du === "1" ? "" : `\\cdot ${du.includes("+") || du.includes("-") ? `\\left(${du}\\right)` : du}`;
    switch (node.k) {
      case "lin": return String(node.a);
      case "pow": return node.n === -1 ? `-\\frac{1}{${uw}^{2}}${mul}` : node.n < 0 ? `-\\frac{${-node.n}}{${uw}^{${-node.n + 1}}}${mul}` : `${node.n}${uw}${node.n - 1 === 1 ? "" : "^{" + (node.n - 1) + "}"}${mul}`;
      case "sqrt": return `\\frac{1}{2\\sqrt{${u}}}${mul}`;
      case "sin": return `\\cos\\left(${u}\\right)${mul}`;
      case "cos": return `-\\sin\\left(${u}\\right)${mul}`;
      case "tan": return `\\frac{1}{\\cos^2\\left(${u}\\right)}${mul}`;
      case "ln": return `\\frac{1}{${u}}${mul}`;
      case "exp": return `e^{${u}}${mul}`;
    }
  };
  if (t.k === "leaf") { const d = dLeaf(t.node, "x", "1"); return t.c === 1 ? d : `${t.c}\\cdot ${d.startsWith("-") ? `\\left(${d}\\right)` : d}`; }
  if (t.k === "chain") return dLeaf(t.outer, t.inner.tex, an1D(t.inner));
  const da = an1D(t.a), db = an1D(t.b), w = s => `\\left(${s}\\right)`;
  if (t.k === "sum") return `${da}+${db}`;
  if (t.k === "prod") return `${w(da)}\\cdot ${an1Wrap(t.b.tex, t.b.k)}+${an1Wrap(t.a.tex, t.a.k)}\\cdot ${w(db)}`;
  return `\\frac{${w(da)}\\cdot ${an1Wrap(t.b.tex, t.b.k)}-${an1Wrap(t.a.tex, t.a.k)}\\cdot ${w(db)}}{\\left(${t.b.tex}\\right)^2}`;
}
function an1RegelTask(stufe) {
  let t;
  for (let i = 0; i < 20; i++) {
    t = an1Build(stufe === "leicht" ? 1 : stufe === "mittel" ? an1Pick([1, 2, 2]) : an1Pick([2, 3]));
    if (t.tex.length < 90) break;
  }
  return { q: `$$f(x)=${t.tex}$$`, regeln: t.regeln, aussen: an1Aussen(t), erkl: an1Erkl(t) || "Nur Grundableitungen.", ableitung: an1D(t) };
}
function an1StartRegel(pack) {
  const tasks = [];
  const seen = new Set();
  while (tasks.length < 10) { const t = an1RegelTask(an1Opt.regelStufe); if (!seen.has(t.q)) { seen.add(t.q); tasks.push(t); } }
  state.session = null;
  state.zgame = { an1: true, kind: "regel", pack, modus: an1Opt.regelModus, stufe: an1Opt.regelStufe, key: "regel:" + an1Opt.regelModus + ":" + an1Opt.regelStufe,
    titel: "Ableitungsregel-Detektiv · " + AN1_REGEL_MODI[an1Opt.regelModus].titel, tasks, idx: 0, correct: 0, t0: Date.now() };
  render();
}

/* ================= Hornerschema ================= */

const AN1_HORNER_MODI = {
  wert: { titel: "Funktionswert", info: "p(x₀) mit dem Hornerschema berechnen" },
  abspalten: { titel: "Nullstelle abspalten", info: "Bekannte Nullstelle abspalten (Polynomdivision durch x − x₀)" },
  suchen: { titel: "Nullstelle suchen", info: "Ganzzahlige Nullstelle unter den Teilern des Absolutglieds finden, dann abspalten" },
};
if (!AN1_HORNER_MODI[an1Opt.hornerModus]) an1Opt.hornerModus = "wert";
if (!["leicht", "mittel", "schwer"].includes(an1Opt.hornerStufe)) an1Opt.hornerStufe = "leicht";
const an1HNum = v => { const r = Math.round(v * 1e9) / 1e9; return Number.isInteger(r) ? String(r) : String(Number(r.toPrecision(10))); };
const an1HPar = v => (v < 0 ? `(${an1HNum(v)})` : an1HNum(v));

function an1HornerCard(pack) {
  const modus = el("div", { class: "variant-switch" }, Object.entries(AN1_HORNER_MODI).map(([k, m]) =>
    el("button", { class: "seg" + (an1Opt.hornerModus === k ? " active" : ""), title: m.info, onclick: () => { an1Opt.hornerModus = k; an1SaveOpt(); render(); } }, m.titel)));
  const stufe = el("div", { class: "variant-switch" }, [["leicht", "Leicht"], ["mittel", "Mittel"], ["schwer", "Schwer"]].map(([k, l]) =>
    el("button", { class: "seg" + (an1Opt.hornerStufe === k ? " active" : ""), onclick: () => { an1Opt.hornerStufe = k; an1SaveOpt(); render(); } }, l)));
  const b = an1Best(pack, "horner:" + an1Opt.hornerModus + ":" + an1Opt.hornerStufe);
  return el("div", { class: "an1-card" },
    el("h2", {}, "Hornerschema"),
    el("p", { class: "muted small" }, "Fülle das Hornerschema Feld für Feld aus: herunterholen, mit x₀ multiplizieren, addieren. Fehlende Potenzen bekommen eine 0. Leicht zeigt bei jedem Schritt einen Tipp, sonst erscheint er erst nach einem Fehler. 5 Polynome pro Runde."),
    modus, stufe,
    el("div", { class: "muted small", style: "margin:8px 0" }, b ? `Bestwert ${b.correct}/${b.n} in ${fmtMs(b.ms)}` : "noch nicht gespielt"),
    el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => an1StartHorner(pack) }, "Runde starten")));
}

function an1HornerTask(modus, stufe) {
  const grad = stufe === "leicht" ? 3 : stufe === "mittel" ? 4 : an1Pick([4, 5]);
  const nz = () => an1Pick([-1, 1]) * an1Rnd(1, stufe === "leicht" ? 5 : 9);
  let c, x0, wurzeln = null;
  if (modus === "wert") {
    c = [an1Pick(stufe === "schwer" ? [1, 2, -2, 3, -1] : [1, 2, -1, 3])];
    for (let i = 1; i <= grad; i++) c.push(stufe !== "leicht" && i < grad && Math.random() < 0.3 ? 0 : nz());
    x0 = stufe === "schwer" ? an1Pick([-2, -1.5, -0.5, 0.5, 1.5, 2, 3, -3]) : an1Pick(stufe === "leicht" ? [-2, -1, 1, 2, 3] : [-3, -2, -1, 2, 3, 4]);
  } else {
    const n = Math.min(grad, 4), lead = stufe === "schwer" ? an1Pick([1, 2, -1]) : 1;
    for (let k = 0; k < 50; k++) {
      wurzeln = Array.from({ length: n }, () => an1Pick(stufe === "leicht" ? [-3, -2, -1, 1, 2, 3] : [-4, -3, -2, -1, 1, 2, 3, 4, 5]));
      if (stufe !== "leicht" && Math.random() < 0.4) wurzeln[0] = 0;
      c = mulRoots(wurzeln).map(v => v * lead);
      if (c[c.length - 1] !== 0 || modus === "abspalten") break;
    }
    x0 = modus === "suchen" ? wurzeln.find(r => r !== 0) : an1Pick(wurzeln);
    if (x0 === undefined) return an1HornerTask(modus, stufe);
  }
  const n = c.length - 1, mid = [null], bot = [c[0]];
  for (let i = 1; i <= n; i++) { mid.push(bot[i - 1] * x0); bot.push(c[i] + mid[i]); }
  const p = `p(x)=${polyTex(c)}`;
  let q;
  if (modus === "wert") q = `Berechne $p(${an1HNum(x0)})$ mit dem Hornerschema.$$${p}$$`;
  else if (modus === "abspalten") q = `$x_0=${an1HNum(x0)}$ ist eine Nullstelle. Spalte $(x${x0 < 0 ? "+" : "-"}${Math.abs(x0)})$ mit dem Hornerschema ab.$$${p}$$`;
  else q = `Finde eine ganzzahlige Nullstelle $x_0\\neq 0$ und spalte sie ab.$$${p}$$`;
  // Kandidaten für "suchen": Teiler des Absolutglieds (ohne Nullstelle 0 -> durch x teilen)
  let kand = null;
  if (modus === "suchen") {
    let k = n; while (k > 0 && c[k] === 0) k--;
    const a0 = Math.abs(c[k]) / Math.abs(c[0]), t = [];
    for (let d = 1; d <= Math.min(a0, 12); d++) if (a0 % d === 0) t.push(d, -d);
    kand = [...new Set(t)].sort((a, b) => Math.abs(a) - Math.abs(b) || b - a).slice(0, 10);
    if (!kand.includes(x0)) kand.push(x0);
  }
  return { q, c, x0, mid, bot, modus, kand, wurzeln, grad: n };
}

function an1StartHorner(pack) {
  const tasks = [], seen = new Set();
  for (let i = 0; tasks.length < 5 && i < 100; i++) { const t = an1HornerTask(an1Opt.hornerModus, an1Opt.hornerStufe); if (!seen.has(t.q)) { seen.add(t.q); tasks.push(t); } }
  state.session = null;
  state.zgame = { an1: true, kind: "horner", pack, key: "horner:" + an1Opt.hornerModus + ":" + an1Opt.hornerStufe, stufe: an1Opt.hornerStufe,
    titel: "Hornerschema · " + AN1_HORNER_MODI[an1Opt.hornerModus].titel, tasks, idx: 0, correct: 0, t0: Date.now() };
  render();
}

function an1HornerArea(g, task, finishTask, checkBtn, isAnswered) {
  const n = task.grad;
  let x0 = task.x0;
  let fehler = 0, wrongHere = 0, step = 0;
  // Reihenfolge der Felder: unten 0, Mitte 1, unten 1, Mitte 2, ...
  const order = [["bot", 0]];
  for (let i = 1; i <= n; i++) order.push(["mid", i], ["bot", i]);
  const cells = { mid: [], bot: [] };
  const hint = el("div", { class: "an1-h-hint muted small" });
  const grid = el("div", { class: "an1-horner", style: `grid-template-columns: auto repeat(${n + 1}, minmax(52px, 76px))` });
  const lab = t => el("div", { class: "an1-h-lab" }, an1Math(t));
  grid.append(lab(""), ...task.c.map((k, i) => el("div", { class: "an1-h-koef", title: n - i > 0 ? `Koeffizient von x^${n - i}` : "Absolutglied" }, an1HNum(k))));
  grid.append(lab(`x_0=${an1HNum(x0)}`));
  for (let i = 0; i <= n; i++) {
    if (i === 0) { grid.append(el("div", { class: "an1-h-leer" })); cells.mid.push(null); continue; }
    const inp = el("input", { type: "text", autocomplete: "off", inputmode: "decimal", disabled: true, class: "an1-h-in" });
    cells.mid.push(inp); grid.append(inp);
  }
  grid.append(lab(""));
  for (let i = 0; i <= n; i++) {
    const inp = el("input", { type: "text", autocomplete: "off", inputmode: "decimal", disabled: true, class: "an1-h-in an1-h-bot" + (i === n ? " an1-h-rest" : "") });
    cells.bot.push(inp); grid.append(inp);
  }
  const tipp = () => {
    const [r, i] = order[step];
    if (r === "bot" && i === 0) return "Leitkoeffizient herunterholen: " + an1HNum(task.c[0]);
    if (r === "mid") return `Multiplizieren: ${an1HPar(task.bot[i - 1])} · ${an1HPar(x0)}`;
    return `Addieren: ${an1HPar(task.c[i])} + ${an1HPar(task.mid[i])}`;
  };
  const was = () => {
    const [r, i] = order[step];
    return r === "bot" && i === 0 ? "Herunterholen" : r === "mid" ? "Wert unten links × x₀" : i === n ? "Koeffizient + Mitte = Rest" : "Koeffizient + Mitte";
  };
  const showHint = () => hint.replaceChildren(el("b", {}, was()), (g.stufe === "leicht" || wrongHere) ? "  ·  " + tipp() : "");
  const activate = () => {
    const [r, i] = order[step], inp = cells[r][i];
    inp.disabled = false; inp.classList.add("an1-h-akt"); inp.value = ""; showHint();
    task.focus = () => inp.focus(); inp.focus();
  };
  const sollVon = () => { const [r, i] = order[step]; return task[r][i]; };
  const close = () => {
    const ok = fehler === 0, rest = task.bot[n], quot = task.bot.slice(0, n);
    const fak = `\\left(x${x0 < 0 ? "+" : "-"}${Math.abs(x0)}\\right)\\cdot\\left(${polyTex(quot.map(v => Math.round(v * 1e9) / 1e9))}\\right)`;
    const body = el("div", {},
      task.modus === "wert"
        ? el("p", {}, el("b", {}, "Ergebnis: "), an1Math(`p(${an1HNum(x0)})=${an1HNum(rest)}`), " (die letzte Zahl unten ist der Rest)")
        : el("p", {}, el("b", {}, "Rest 0, also: "), an1Math(`p(x)=${fak}`)),
      task.modus === "wert" ? el("p", { class: "muted small" }, "Die übrigen Zahlen unten sind die Koeffizienten des Quotienten: ", an1Math(`p(x)=${fak}${rest ? (rest > 0 ? "+" : "") + an1HNum(rest) : ""}`)) : null,
      task.modus === "suchen" ? el("p", { class: "muted small" }, "Alle Nullstellen: ", an1Math(`x\\in\\{${[...new Set(task.wurzeln)].sort((a, b) => a - b).join(",\\ ")}\\}`)) : null,
      fehler ? el("p", { class: "muted small" }, `${fehler} Fehleingabe${fehler > 1 ? "n" : ""} in dieser Aufgabe.`) : null);
    hint.replaceChildren();
    task.focus = null;
    finishTask(ok, body);
  };
  const check = () => {
    if (isAnswered() || !order[step]) return;
    const [r, i] = order[step], inp = cells[r][i], soll = sollVon();
    const v = parseNumber(inp.value);
    if (Number.isNaN(v)) return toast("Bitte eine Zahl eingeben.");
    const tol = soll === 0 ? 1e-6 : Math.max(1e-9, Math.pow(10, Math.floor(Math.log10(Math.abs(soll))) - 2) * 0.5001);
    const reveal = Math.abs(v - soll) > tol && wrongHere >= 1;
    if (Math.abs(v - soll) <= tol || reveal) {
      inp.value = an1HNum(soll); inp.disabled = true; inp.classList.remove("an1-h-akt", "an1-h-falsch");
      inp.classList.add(reveal ? "an1-h-zeig" : "an1-h-ok");
      wrongHere = 0; step++;
      if (step >= order.length) return close();
      activate();
    } else {
      wrongHere++; fehler++; inp.classList.remove("an1-h-falsch"); void inp.offsetWidth; inp.classList.add("an1-h-falsch");
      showHint(); inp.select();
    }
  };
  checkBtn.textContent = "Feld prüfen";
  checkBtn.onclick = () => (isAnswered() ? null : check());
  Object.values(cells).flat().forEach(inp => inp && inp.addEventListener("keydown", e => { if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) { e.preventDefault(); check(); } }));
  const wrapT = el("div", { class: "an1-h-wrap" }, grid, hint);
  if (task.modus !== "suchen") { activate(); return wrapT; }
  // Phase 1: Nullstelle unter den Kandidaten suchen
  grid.classList.add("hidden"); checkBtn.classList.add("hidden");
  const info = el("div", { class: "muted small", style: "margin:8px 0" });
  const kchips = el("div", { class: "an1-rules" }, task.kand.map(k => el("button", { class: "an1-rule", onclick: ev => {
    const btn = ev.currentTarget;
    if (btn.classList.contains("bad") || isAnswered()) return;
    const w = polyEval(task.c, k);
    if (Math.abs(w) > 1e-9) { fehler++; btn.classList.add("bad"); info.replaceChildren(an1Math(`p(${k})=${an1HNum(w)}\\neq 0`), " – keine Nullstelle, nimm einen anderen Teiler."); return; }
    task.x0 = x0 = k; btn.classList.add("ok");
    kchips.querySelectorAll(".an1-rule").forEach(b => { b.disabled = true; if (!b.classList.contains("ok") && !b.classList.contains("bad")) b.classList.add("off"); });
    // Tabelle für gewählte Nullstelle neu rechnen
    task.mid = [null]; task.bot = [task.c[0]];
    for (let i = 1; i <= n; i++) { task.mid.push(task.bot[i - 1] * k); task.bot.push(task.c[i] + task.mid[i]); }
    grid.children[n + 2].replaceChildren(an1Math(`x_0=${k}`));
    info.replaceChildren(an1Math(`p(${k})=0`), " ✓ Jetzt abspalten.");
    grid.classList.remove("hidden"); checkBtn.classList.remove("hidden");
    activate();
  } }, String(k))));
  return el("div", {}, el("div", { class: "muted small", style: "margin-bottom:8px" }, "Kandidaten = Teiler des Absolutglieds. Wähle eine Nullstelle:"), kchips, info, wrapT);
}

/* ================= Lernspiele pro Thema ================= */

const fr = (p, q) => `\\frac{${p}}{${q}}`;
const sgn = v => (v ? (v < 0 ? "-" : "+") + Math.abs(v) : "");
function polyTex(c) {   // c[0] = höchster Koeffizient
  const n = c.length - 1;
  let s = "";
  c.forEach((a, i) => {
    const e = n - i;
    if (!a) return;
    const abs = Math.abs(a), sign = a < 0 ? "-" : s ? "+" : "";
    const coef = abs === 1 && e > 0 ? "" : String(abs);
    s += sign + coef + (e > 1 ? `x^{${e}}` : e === 1 ? "x" : "");
  });
  return s || "0";
}
const polyEval = (c, x) => c.reduce((a, k) => a * x + k, 0);
const polyInt = (c, a, b) => { const n = c.length - 1; const F = x => c.reduce((s, k, i) => s + (k * Math.pow(x, n - i + 1)) / (n - i + 1), 0); return F(b) - F(a); };
const mulRoots = roots => roots.reduce((c, r) => { const o = new Array(c.length + 1).fill(0); c.forEach((k, i) => { o[i] += k; o[i + 1] -= k * r; }); return o; }, [1]);

const AN1_LERN = {
  gw: () => an1Pick([
    () => { const a = an1Rnd(2, 9), b = an1Rnd(2, 9), k = an1Rnd(2, 4), c = an1Rnd(1, 9), d = an1Rnd(1, 9);
      return { q: `$$\\lim_{n\\to\\infty}\\frac{${a}n^{${k}}${sgn(c)}n}{${b}n^{${k}}${sgn(-d)}}$$`, a: a / b, e: `Durch $n^{${k}}$ teilen: nur die Leitkoeffizienten bleiben, $${fr(a, b)}$` }; },
    () => { const a = an1Pick([1, 2, 3, 4, 5]), b = an1Pick([2, 3, 4, 5]), s = an1Pick([1, -1]), m = an1Pick([1, 2, 3]);
      return { q: `$$\\lim_{n\\to\\infty}\\left(1${s < 0 ? "-" : "+"}${fr(a, b + "n")}\\right)^{${m === 1 ? "" : m}n}$$`, a: Math.exp((s * a * m) / b), e: `$\\left(1+\\frac{c}{n}\\right)^{mn}\\to e^{cm}$ mit $c=${s < 0 ? "-" : ""}${fr(a, b)}$, $m=${m}$: $e^{${s < 0 ? "-" : ""}${fr(a * m, b)}}$` }; },
    () => { const a = an1Rnd(1, 6), b = -an1Rnd(1, 6);
      return { q: `$$\\lim_{n\\to\\infty}\\left(\\sqrt{n^2+${a}n}-\\sqrt{n^2${b}n}\\right)$$`, a: (a - b) / 2, e: `Mit der Summe der Wurzeln erweitern: $\\frac{${a - b}n}{\\sqrt{\\dots}+\\sqrt{\\dots}}\\to${fr(a - b, 2)}$` }; },
    () => { const r = an1Pick([-3, -2, -1, 1, 2, 3, 4]), s = an1Pick([-4, -1, 2, 5].filter(x => x !== r));
      const c = mulRoots([r, s]);
      return { q: `$$\\lim_{x\\to ${r}}\\frac{${polyTex(c)}}{x${sgn(-r)}}$$`, a: r - s, e: `Zähler faktorisieren: $(x${sgn(-r)})(x${sgn(-s)})$, kürzen, einsetzen: $${r}${sgn(-s)}=${r - s}$` }; },
    () => { const a = an1Rnd(2, 5), b = an1Rnd(2, 9), c = an1Rnd(1, 9);
      return { q: `$$\\lim_{n\\to\\infty}\\frac{${b}\\cdot${a}^{n+1}+${c}}{${a}^{n}-${c}}$$`, a: b * a, e: `Durch $${a}^n$ teilen: $\\frac{${b}\\cdot${a}+\\dots}{1-\\dots}\\to${b * a}$` }; },
  ])(),
  reihe: () => an1Pick([
    () => { const a1 = an1Rnd(-5, 9), d = an1Pick([2, 3, 4, 5, -2]), n = an1Rnd(10, 40);
      return { q: `Arithmetische Folge mit $a_1=${a1}$ und $d=${d}$. Berechne $s_{${n}}=a_1+\\dots+a_{${n}}$.`, a: n * a1 + (n * (n - 1) / 2) * d, e: `$s_n=n\\,a_1+\\frac{n(n-1)}{2}d=${n}\\cdot${a1}+${(n * (n - 1)) / 2}\\cdot${d}$` }; },
    () => { const a1 = an1Rnd(1, 9) * 10, q = an1Pick([0.5, 0.8, 0.9, 0.75, 0.6]);
      return { q: `Geometrische Reihe mit $a_1=${a1}$ und $q=${q}$. Berechne $\\sum_{k=1}^{\\infty}a_k$.`, a: a1 / (1 - q), e: `$|q|<1$: $s=\\frac{a_1}{1-q}=\\frac{${a1}}{${Math.round((1 - q) * 100) / 100}}$` }; },
    () => { const a1 = an1Rnd(50, 200), p = an1Pick([2, 3, 5, 10]), n = an1Rnd(8, 25), q = 1 - p / 100;
      return { q: `Jede Etappe ist ${p} % kürzer als die vorige, die erste misst ${a1} km. Wie lang sind die ersten ${n} Etappen zusammen?`, a: (a1 * (1 - q ** n)) / (1 - q), einheit: "km", e: `Geometrisch, $q=${q}$: $s_{${n}}=${a1}\\cdot\\frac{1-${q}^{${n}}}{1-${q}}$` }; },
    () => { const a1 = an1Rnd(1, 9), d = an1Rnd(2, 6), k = an1Rnd(5, 9), m = an1Rnd(15, 30);
      return { q: `Arithmetische Folge mit $a_{${k}}=${a1 + (k - 1) * d}$ und $a_{${m}}=${a1 + (m - 1) * d}$. Bestimme $a_1$.`, a: a1, e: `$d=\\frac{a_{${m}}-a_{${k}}}{${m}-${k}}=${d}$, dann $a_1=a_{${k}}-${k - 1}d=${a1}$` }; },
    () => { const a = an1Rnd(2, 6), q = an1Pick([2, 3]), n = an1Rnd(4, 8);
      return { q: `Berechne $\\displaystyle\\sum_{k=1}^{${n}} ${a}\\cdot${q}^{k-1}$.`, a: (a * (q ** n - 1)) / (q - 1), e: `Geometrische Summe: $${a}\\cdot\\frac{${q}^{${n}}-1}{${q}-1}$` }; },
    () => { const a = an1Rnd(1, 4), n = an1Rnd(10, 30), m = an1Rnd(2, 9);
      return { q: `Berechne $\\displaystyle\\sum_{k=${m}}^{${n}}(${a}k+1)$.`, a: Array.from({ length: n - m + 1 }, (_, i) => a * (m + i) + 1).reduce((x, y) => x + y, 0), e: `${n - m + 1} Glieder, arithmetisch: $\\frac{\\text{erstes}+\\text{letztes}}{2}\\cdot\\text{Anzahl}=\\frac{${a * m + 1}+${a * n + 1}}{2}\\cdot${n - m + 1}$` }; },
  ])(),
  poly: () => an1Pick([
    () => { const r = [an1Rnd(-4, 4), an1Rnd(-4, 4)], x3 = an1Pick([-5, -3, -2, 2, 3, 5, 6].filter(v => !r.includes(v))); const c = mulRoots([...r, x3]);
      return { q: `$p(x)=${polyTex(c)}$ hat die Nullstellen $${r[0]}$ und $${r[1]}$. Bestimme die dritte Nullstelle.`, a: x3, e: `Vieta oder Polynomdivision: Produkt der Nullstellen $=-(\\text{Konstante})=${-c[3]}$, also $x_3=${x3}$` }; },
    () => { const c = [an1Rnd(1, 3) * an1Pick([1, -1]), an1Rnd(-5, 5), an1Rnd(-5, 5), an1Rnd(-9, 9)], x = an1Rnd(-3, 3);
      return { q: `Berechne $p(${x})$ für $p(x)=${polyTex(c)}$.`, a: polyEval(c, x), e: `Einsetzen (Horner-Schema): $p(${x})=${polyEval(c, x)}$` }; },
    () => { const r = an1Rnd(-3, 3), s = an1Pick([-2, 1, 3, 4].filter(v => v !== r)); const c = mulRoots([r, r, s]);
      return { q: `$p(x)=${polyTex(c)}$ hat eine doppelte Nullstelle. Wo liegt sie?`, a: r, e: `$p(x)=(x${sgn(-r)})^2(x${sgn(-s)})$: doppelte Nullstelle bei $${r}$ (dort ist auch $p'=0$)` }; },
  ])(),
  abl: () => { const t = an1Build(an1Pick([0, 1, 1])), x = an1Pick([0.5, 1, 1.5, 2]); const f = an1NumF(t);
    const d = (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;
    if (!isFinite(d) || Math.abs(d) > 1e5) return AN1_LERN.abl();
    return { q: `Berechne $f'(${x})$ für $$f(x)=${t.tex}$$`, a: d, e: `$f'(x)=${an1D(t)}$, Bogenmass, dann $x=${x}$ einsetzen.` }; },
  int: () => an1Pick([
    () => { const c = [an1Rnd(1, 4) * an1Pick([1, -1]), an1Rnd(-4, 4), an1Rnd(-5, 5)], a = an1Rnd(-2, 1), b = a + an1Rnd(1, 3);
      return { q: `Berechne $\\displaystyle\\int_{${a}}^{${b}}\\left(${polyTex(c)}\\right)dx$.`, a: polyInt(c, a, b), e: `Stammfunktion $F(x)=${polyTex([c[0] / 3, c[1] / 2, c[2], 0]).replace(/(\d+\.\d{3})\d+/g, "$1")}$, dann $F(${b})-F(${a})$` }; },
    () => { const r = an1Rnd(-3, 0), s = r + an1Rnd(2, 5), k = an1Rnd(1, 3); const c = mulRoots([r, s]).map(v => -k * v);
      return { q: `Berechne die Fläche zwischen $f(x)=${polyTex(c)}$ und der $x$-Achse.`, a: Math.abs(polyInt(c, r, s)), e: `Nullstellen $${r}$ und $${s}$, $A=\\left|\\int_{${r}}^{${s}}f\\,dx\\right|=\\frac{${k}\\cdot${s - r}^3}{6}$` }; },
    () => { const k = an1Rnd(2, 6), a = 1, b = an1Pick([2, 3, 4, 9]);
      return { q: `Berechne $\\displaystyle\\int_{${a}}^{${b}}\\frac{${k}}{x^2}\\,dx$.`, a: k * (1 / a - 1 / b), e: `$\\int\\frac{${k}}{x^2}dx=-\\frac{${k}}{x}$, also $${k}\\left(1-\\frac1{${b}}\\right)$` }; },
  ])(),
  kurve: () => an1Pick([
    () => { const a = an1Rnd(1, 3) * an1Pick([1, -1]), b = an1Rnd(-6, 6), c = an1Rnd(-9, 9), d = an1Rnd(-5, 5);
      return { q: `Bestimme die $x$-Koordinate des Wendepunktes von $f(x)=${polyTex([a, b, c, d])}$.`, a: -b / (3 * a), e: `$f''(x)=${6 * a}x${sgn(2 * b)}=0 \\Rightarrow x=${fr(-2 * b, 6 * a)}$` }; },
    () => { const p = an1Rnd(-3, 0), q = p + an1Rnd(1, 4), a = an1Pick([1, 2]); // f' = 3a(x-p)(x-q)
      const c = [a, (-3 * a * (p + q)) / 2, 3 * a * p * q, an1Rnd(-4, 4)];
      return { q: `$f(x)=${polyTex(c)}$. Wo liegt das lokale **Minimum** ($x$-Koordinate)?`, a: q, e: `$f'(x)=${3 * a}(x${sgn(-p)})(x${sgn(-q)})$, $f''$ bei $x=${q}$ positiv: Minimum bei $${q}$ (Maximum bei $${p}$)` }; },
    () => { const p = an1Rnd(-3, 0), q = p + an1Rnd(1, 4), a = an1Pick([1, 2]), d = an1Rnd(-4, 4);
      const c = [a, (-3 * a * (p + q)) / 2, 3 * a * p * q, d];
      return { q: `$f(x)=${polyTex(c)}$. Berechne den $y$-Wert des lokalen **Maximums**.`, a: polyEval(c, p), e: `$f'(x)=${3 * a}(x${sgn(-p)})(x${sgn(-q)})=0$; Maximum bei $x=${p}$, $f(${p})=${polyEval(c, p)}$` }; },
    () => { const m = an1Rnd(1, 3), c = an1Rnd(-4, 4);
      return { q: `Bestimme die $x$-Koordinate des Extremums von $f(x)=x\\cdot e^{-${m === 1 ? "" : m}x}${c ? sgn(c) : ""}$.`, a: 1 / m, e: `$f'(x)=(1-${m}x)e^{-${m}x}=0 \\Rightarrow x=${fr(1, m)}$` }; },
  ])(),
  extrem: () => an1Pick([
    () => { const L = an1Pick([20, 24, 30, 40, 60, 100]);
      return { q: `Mit ${L} m Zaun soll ein rechteckiges Feld eingezäunt werden. Wie gross ist die maximale Fläche?`, a: (L * L) / 16, einheit: "m²", e: `$2x+2y=${L}$, $A(x)=x\\left(${L / 2}-x\\right)$, $A'=0 \\Rightarrow x=${L / 4}$: Quadrat, $A=${(L * L) / 16}$` }; },
    () => { const L = an1Pick([20, 30, 40, 50, 80]);
      return { q: `Ein rechteckiges Feld liegt an einer Mauer, nur 3 Seiten brauchen Zaun (${L} m). Maximale Fläche?`, a: (L * L) / 8, einheit: "m²", e: `$2x+y=${L}$, $A(x)=x(${L}-2x)$, $A'=${L}-4x=0 \\Rightarrow x=${L / 4}$, $y=${L / 2}$, $A=${(L * L) / 8}$` }; },
    () => { const S = an1Pick([10, 12, 20, 24, 30]);
      return { q: `Zwei positive Zahlen haben die Summe ${S}. Wie gross ist ihr Produkt höchstens?`, a: (S * S) / 4, e: `$P(x)=x(${S}-x)$, $P'=${S}-2x=0 \\Rightarrow x=${S / 2}$, $P=${(S * S) / 4}$` }; },
    () => { const V = an1Pick([300, 500, 1000, 2000]);
      return { q: `Eine Dose (Zylinder mit Deckel) soll ${V} cm³ fassen. Für welchen Radius ist die Oberfläche minimal?`, a: Math.cbrt(V / (2 * Math.PI)), einheit: "cm", e: `$S(r)=2\\pi r^2+\\frac{2V}{r}$, $S'(r)=4\\pi r-\\frac{2V}{r^2}=0 \\Rightarrow r=\\sqrt[3]{\\frac{V}{2\\pi}}$` }; },
    () => { const a = an1Pick([12, 18, 24, 30]);
      return { q: `Aus einem quadratischen Blech mit Seite ${a} cm werden an den Ecken Quadrate (Seite $x$) ausgeschnitten und eine offene Schachtel gefaltet. Für welches $x$ ist das Volumen maximal?`, a: a / 6, einheit: "cm", e: `$V(x)=x(${a}-2x)^2$, $V'(x)=(${a}-2x)(${a}-6x)=0 \\Rightarrow x=${a / 6}$ (die Lösung $${a / 2}$ ergibt $V=0$)` }; },
    () => { const R = an1Pick([2, 3, 5, 10]);
      return { q: `Einem Halbkreis mit Radius ${R} wird ein Rechteck einbeschrieben (eine Seite auf dem Durchmesser). Maximale Rechtecksfläche?`, a: R * R, e: `$A(x)=2x\\sqrt{${R * R}-x^2}$, Maximum bei $x=\\frac{${R}}{\\sqrt2}$, $A=R^2=${R * R}$` }; },
  ])(),
  newton: () => an1Pick([
    () => { const c = [1, 0, an1Rnd(-6, -1), an1Rnd(-5, 5)], x0 = an1Pick([1, 2, 3, -2]); const f = x => polyEval(c, x), d = x => 3 * x * x + c[2];
      if (Math.abs(d(x0)) < 0.5) return AN1_LERN.newton();
      return { q: `Ein Newton-Schritt für $f(x)=${polyTex(c)}$ mit $x_0=${x0}$. Berechne $x_1$.`, a: x0 - f(x0) / d(x0), e: `$x_1=x_0-\\frac{f(x_0)}{f'(x_0)}=${x0}-\\frac{${f(x0)}}{${d(x0)}}$` }; },
    () => { const k = an1Pick([2, 3]), x0 = an1Pick([0.5, 1, 1.5]);
      const f = x => Math.cos(x) - x / k, d = x => -Math.sin(x) - 1 / k;
      return { q: `Löse $\\cos(x)=\\frac{x}{${k}}$: ein Newton-Schritt mit $x_0=${x0}$ für $h(x)=\\cos x-\\frac x${k}$. Berechne $x_1$ (Bogenmass!).`, a: x0 - f(x0) / d(x0), e: `$h'(x)=-\\sin x-\\frac1${k}$, $x_1=x_0-\\frac{h(x_0)}{h'(x_0)}$` }; },
    () => { const a = an1Pick([2, 3, 5, 7, 10]), x0 = an1Pick([1, 2, 3]);
      return { q: `Näherung für $\\sqrt{${a}}$: ein Newton-Schritt für $f(x)=x^2-${a}$ mit $x_0=${x0}$.`, a: x0 - (x0 * x0 - a) / (2 * x0), e: `$x_1=x_0-\\frac{x_0^2-${a}}{2x_0}$` }; },
    () => { const x0 = an1Pick([1, 1.5, 2]), b = an1Pick([2, 3]);
      const f = x => Math.log(x) + x - b, d = x => 1 / x + 1;
      return { q: `Löse $\\ln(x)=${b}-x$: ein Newton-Schritt für $g(x)=\\ln x+x-${b}$ mit $x_0=${x0}$.`, a: x0 - f(x0) / d(x0), e: `$g'(x)=\\frac1x+1$, $x_1=x_0-\\frac{g(x_0)}{g'(x_0)}$` }; },
  ])(),
  rat: () => an1Pick([
    () => { const a = an1Rnd(-3, 3), b = an1Pick([-4, -1, 2, 5].filter(v => v !== a)), c = an1Pick([-5, -2, 1, 4].filter(v => v !== a && v !== b));
      return { q: `$f(x)=\\frac{${polyTex(mulRoots([a, b]))}}{${polyTex(mulRoots([a, c]))}}$ hat bei $x=${a}$ eine hebbare Lücke. Mit welchem Wert wird sie „gestopft“?`, a: (a - b) / (a - c), e: `Kürzen: $\\frac{x${sgn(-b)}}{x${sgn(-c)}}$, bei $x=${a}$: $${fr(a - b, a - c)}$` }; },
    () => { const p = an1Rnd(-4, 4), q = an1Rnd(-5, 5), r = an1Pick([-3, -1, 2, 4].filter(v => v !== p));
      const num = mulRoots([p, r]).map((v, i) => v + (i === 2 ? q : 0));
      return { q: `Asymptote von $f(x)=\\frac{${polyTex(num)}}{x${sgn(-p)}}$ ist eine Gerade $y=x+c$. Bestimme $c$.`, a: -r, e: `Polynomdivision: $(${polyTex(num)}):(x${sgn(-p)})=x${sgn(-r)}${q ? sgn(q) : ""}${q ? `\\cdot\\frac{1}{x${sgn(-p)}}` : ""}$, also $c=${-r}$` }; },
    () => { const a = an1Rnd(1, 6), b = an1Rnd(2, 6), c = an1Rnd(-9, 9);
      return { q: `Gegen welchen Wert strebt $f(x)=\\frac{${a}x^2${sgn(c)}}{${b}x^2-1}$ für $x\\to\\infty$ (waagrechte Asymptote)?`, a: a / b, e: `Gleicher Grad: Verhältnis der Leitkoeffizienten $${fr(a, b)}$` }; },
  ])(),
  stetig: () => an1Pick([
    () => { const c = an1Pick([1, 2, 3]), k = an1Rnd(1, 4), m = an1Rnd(-3, 3);
      // f = a x^2 + k (x<c), b x + m (x>=c): 2ac = b, a c^2 + k = b c + m  -> a c^2 + k = 2 a c^2 + m -> a = (k - m)/c^2
      const a = (k - m) / (c * c);
      if (!a) return AN1_LERN.stetig();
      return { q: `Bestimme $a$, damit $f(x)=\\begin{cases}a x^2+${k} & x<${c}\\\\ b x${sgn(m)} & x\\ge ${c}\\end{cases}$ differenzierbar ist (mit passendem $b$).`, a, e: `Stetig: $${c * c}a+${k}=${c}b${sgn(m)}$, gleiche Steigung: $${2 * c}a=b$. Einsetzen: $a=${fr(k - m, c * c)}$` }; },
    () => { const r = an1Rnd(-3, 3), s = an1Pick([-4, -1, 2, 5].filter(v => v !== r));
      return { q: `Welcher Wert $y_0$ macht $f(x)=\\frac{${polyTex(mulRoots([r, s]))}}{x${sgn(-r)}}$ (für $x\\neq${r}$), $f(${r})=y_0$ stetig?`, a: r - s, e: `Kürzen: $f(x)=x${sgn(-s)}$, also $y_0=${r - s}$` }; },
  ])(),
  fkt: () => an1Pick([
    () => { const a = an1Rnd(2, 9), k = an1Pick([0.1, 0.2, 0.5, 2, 3]), b = a * an1Rnd(2, 20);
      return { q: `Löse $${a}\\,e^{${k}x}=${b}$ nach $x$ auf.`, a: Math.log(b / a) / k, e: `$x=\\frac{\\ln(${b}/${a})}{${k}}$` }; },
    () => { const a = an1Rnd(100, 900), p = an1Pick([3, 5, 8, 10]), z = an1Pick([2, 3]);
      return { q: `Ein Bestand von ${a} wächst jährlich um ${p} %. Nach wie vielen Jahren hat er sich ver${z === 2 ? "doppelt" : "dreifacht"}?`, a: Math.log(z) / Math.log(1 + p / 100), einheit: "Jahre", e: `$${1 + p / 100}^t=${z} \\Rightarrow t=\\frac{\\ln ${z}}{\\ln ${1 + p / 100}}$` }; },
    () => { const b = an1Pick([2, 3, 5]), y = an1Rnd(2, 40);
      return { q: `Berechne $\\log_{${b}}(${y})$.`, a: Math.log(y) / Math.log(b), e: `$\\log_{${b}}${y}=\\frac{\\ln ${y}}{\\ln ${b}}$` }; },
    () => { const a = an1Rnd(2, 5), c = an1Rnd(1, 9);
      return { q: `$f(x)=${a}x${sgn(c)}$. Berechne $f^{-1}(${a * 3 + c + 1})$.`, a: (a * 3 + 1) / a, e: `Umkehrfunktion $f^{-1}(y)=\\frac{y${sgn(-c)}}{${a}}$` }; },
  ])(),
};
const an1LernAvailable = t => !!AN1_LERN[t];
function an1NumF(t) {
  const leaf = (node, u) => {
    switch (node.k) {
      case "lin": return node.a * u + node.b;
      case "pow": return Math.pow(u, node.n);
      case "sqrt": return Math.sqrt(u);
      case "sin": return Math.sin(u); case "cos": return Math.cos(u); case "tan": return Math.tan(u);
      case "ln": return Math.log(u); case "exp": return Math.exp(u);
    }
  };
  if (t.k === "leaf") return x => t.c * leaf(t.node, x);
  if (t.k === "chain") { const g = t.inner.node && t.inner.node.k === "lin" ? x => leaf(t.inner.node, x) : an1NumF(t.inner); return x => leaf(t.outer, g(x)); }
  const a = an1NumF(t.a), b = an1NumF(t.b);
  return t.k === "sum" ? x => a(x) + b(x) : t.k === "prod" ? x => a(x) * b(x) : x => a(x) / b(x);
}
function an1StartLern(pack, thema) {
  const tasks = [];
  for (let i = 0; tasks.length < 10 && i < 200; i++) {
    const t = AN1_LERN[thema]();
    if (isFinite(t.a) && !tasks.some(x => x.q === t.q)) tasks.push(t);
  }
  state.session = null;
  state.zgame = { an1: true, kind: "lern", pack, thema, key: "lern:" + thema, titel: "Lernspiel · " + pack.themen[thema], tasks, idx: 0, correct: 0, t0: Date.now() };
  render();
}

/* ================= Taschenrechner (frei verschiebbar) ================= */

const AN1_TR_KEYS = {
  xiis: [
    ["2nd", "mode", "del", "clear"],
    ["sin", "cos", "tan", "π"],
    ["ln", "log", "x²", "√"],
    ["^", "x⁻¹", "(", ")"],
    ["7", "8", "9", "÷"],
    ["4", "5", "6", "×"],
    ["1", "2", "3", "−"],
    ["0", ".", "(−)", "+"],
    ["EE", "ans", "◄", "enter"],
  ],
  pro: [
    ["2nd", "mode", "del", "clear"],
    ["sin", "cos", "tan", "π"],
    ["ln", "log", "eˣ", "10ˣ"],
    ["x²", "√", "ˣ√", "^"],
    ["x⁻¹", "n/d", "nCr", "x!"],
    ["(", ")", "|x|", "S⇔D"],
    ["7", "8", "9", "÷"],
    ["4", "5", "6", "×"],
    ["1", "2", "3", "−"],
    ["0", ".", "(−)", "+"],
    ["EE", "ans", "◄", "enter"],
  ],
};
const AN1_TR_2ND = { sin: ["asin(", "sin⁻¹"], cos: ["acos(", "cos⁻¹"], tan: ["atan(", "tan⁻¹"], ln: ["e^(", "eˣ"], log: ["10^(", "10ˣ"], "x²": ["√(", "√"], "√": ["^(1/3)", "∛"], "^": ["root(", "ˣ√"], "x⁻¹": ["!", "x!"] };
const an1Tr = { el: null, expr: "", ans: 0, hist: [], deg: false, second: false, frac: false, last: null, mode: "xiis" };
try { Object.assign(an1Tr, JSON.parse(localStorage.getItem("an1Tr")) || {}, { el: null, second: false }); } catch (e) {}
const an1TrSave = () => { try { const { el, ...rest } = an1Tr; localStorage.setItem("an1Tr", JSON.stringify(rest)); } catch (e) {} };

function an1Frac(x) {
  if (!isFinite(x) || Number.isInteger(x)) return null;
  let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = x;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    [h1, h2] = [a * h1 + h2, h1]; [k1, k2] = [a * k1 + k2, k1];
    if (Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, Math.abs(x))) break;
    b = 1 / (b - a);
  }
  return k1 > 1 && k1 <= 10000 && Math.abs(x - h1 / k1) < 1e-10 ? `${h1}/${k1}` : null;
}
function an1TrFmt(v) {
  if (!isFinite(v)) return "Error";
  if (an1Tr.mode === "pro" && an1Tr.frac) { const f = an1Frac(v); if (f) return f; }
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e10 || a < 1e-9)) return v.toExponential(6).replace(/\.?0+e/, "E").replace("e", "E");
  return String(Number(v.toPrecision(10)));
}
function an1TrPress(k) {
  const T = an1Tr;
  const ins = s => { T.expr += s; };
  if (T.second && AN1_TR_2ND[k]) { ins(AN1_TR_2ND[k][0]); T.second = false; return an1TrDraw(); }
  T.second = false;
  switch (k) {
    case "2nd": T.second = true; break;
    case "mode": T.deg = !T.deg; break;
    case "del": T.expr = T.expr.slice(0, -1); break;
    case "◄": T.expr = T.expr.replace(/([a-z]+\(|.)$/, ""); break;
    case "clear": T.expr = ""; T.last = null; break;
    case "sin": case "cos": case "tan": case "ln": case "log": ins(k + "("); break;
    case "π": ins("π"); break;
    case "x²": ins("²"); break;
    case "√": ins("√("); break;
    case "ˣ√": ins("root("); break;
    case "eˣ": ins("e^("); break;
    case "10ˣ": ins("10^("); break;
    case "^": ins("^"); break;
    case "x⁻¹": ins("⁻¹"); break;
    case "x!": ins("!"); break;
    case "nCr": ins(" nCr "); break;
    case "n/d": ins("/"); break;
    case "|x|": ins("abs("); break;
    case "÷": ins("÷"); break; case "×": ins("×"); break; case "−": ins("−"); break; case "+": ins("+"); break;
    case "(−)": ins("-"); break;
    case "EE": ins("E"); break;
    case "ans": ins("ans"); break;
    case "S⇔D": T.frac = !T.frac; break;
    case "enter": {
      if (!T.expr.trim() && T.hist.length) { T.expr = T.hist[T.hist.length - 1].e; break; }
      try {
        const src = T.expr.replace(/(\d)E([-+−]?\d)/g, "$1e$2").replace(/−/g, "-");
        const v = an1Eval(src, { deg: T.deg, ans: T.ans });
        T.ans = v; T.last = v; T.hist.push({ e: T.expr, v }); T.hist = T.hist.slice(-20); T.expr = "";
      } catch (e) { T.last = NaN; }
      break;
    }
    default: ins(k);
  }
  an1TrSave(); an1TrDraw();
}
function an1TrDraw() {
  const T = an1Tr, box = T.el;
  if (!box) return;
  box.classList.toggle("pro", T.mode === "pro");
  box.querySelector(".tr-model").textContent = T.mode === "pro" ? "TI-30X Pro-ähnlich (nicht an der SEP erlaubt)" : "TI-30 XIIS-ähnlich (an der SEP erlaubt)";
  box.querySelector(".tr-ind").textContent = (T.second ? "2nd  " : "") + (T.deg ? "DEG" : "RAD") + (T.mode === "pro" && T.frac ? "  n/d" : "");
  const h = T.hist[T.hist.length - 1];
  box.querySelector(".tr-l1").textContent = T.expr || (h ? h.e : "");
  box.querySelector(".tr-l2").textContent = T.expr ? "" : T.last === null ? "0" : an1TrFmt(T.last);
  box.querySelectorAll(".tr-keys button").forEach(b => {
    const k = b.dataset.k, s = T.second && AN1_TR_2ND[k];
    b.textContent = s ? s[1] : k === "mode" ? (T.deg ? "→RAD" : "→DEG") : k;
    b.classList.toggle("sec", !!s);
  });
}
function an1TrBuild() {
  const T = an1Tr;
  const keys = el("div", { class: "tr-keys" });
  const fill = () => keys.replaceChildren(...AN1_TR_KEYS[T.mode].flat().map(k => el("button", {
    "data-k": k, class: "tr-k" + (/^[0-9.]$/.test(k) ? " num" : k === "enter" ? " enter" : k === "2nd" ? " second" : ["÷", "×", "−", "+"].includes(k) ? " op" : ""),
    onclick: () => an1TrPress(k) }, k)));
  fill();
  const modeBtn = el("button", { class: "tr-switch", title: "Modell wechseln", onclick: () => { T.mode = T.mode === "pro" ? "xiis" : "pro"; fill(); an1TrSave(); an1TrDraw(); } }, "XIIS ⇄ Pro");
  const head = el("div", { class: "tr-head" }, el("span", { class: "tr-title" }, "Taschenrechner"), modeBtn,
    el("button", { class: "tr-x", title: "Ausblenden", onclick: () => an1TrToggle(false) }, "✕"));
  const box = el("div", { class: "an1-tr", tabindex: "0" }, head, el("div", { class: "tr-model muted" }),
    el("div", { class: "tr-screen" }, el("div", { class: "tr-ind" }), el("div", { class: "tr-l1" }), el("div", { class: "tr-l2" })), keys,
    el("div", { class: "tr-hint muted" }, "Tastatur geht auch: Ziffern, + − * / ^ ( ), sin( ln( pi …, Enter, Esc"));
  // Verschieben am Kopf (Maus und Touch); Position bleibt gespeichert
  let drag = null;
  head.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    const r = box.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; head.setPointerCapture(e.pointerId);
  });
  head.addEventListener("pointermove", e => {
    if (!drag) return;
    const x = Math.max(0, Math.min(window.innerWidth - 60, e.clientX - drag.dx)), y = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.dy));
    box.style.left = x + "px"; box.style.top = y + "px"; T.pos = { x, y };
  });
  head.addEventListener("pointerup", () => { drag = null; an1TrSave(); });
  box.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT") return;
    const map = { "*": "×", "/": "÷", "-": "−", Enter: "enter", "=": "enter", Backspace: "del", Escape: "clear" };
    const k = map[e.key] || (/^[0-9.+^()!,a-z]$/.test(e.key) && !e.ctrlKey && !e.metaKey ? e.key : null);
    if (k) { e.preventDefault(); e.stopPropagation(); an1TrPress(k); }
  });
  document.body.append(box);
  const p = T.pos || { x: window.innerWidth - 330, y: 80 };
  box.style.left = Math.max(0, Math.min(window.innerWidth - 300, p.x)) + "px"; box.style.top = Math.max(0, Math.min(window.innerHeight - 200, p.y)) + "px";
  T.el = box;
  an1TrDraw();
}
function an1TrToggle(show) {
  const T = an1Tr;
  if (show === undefined) show = !(T.el && !T.el.classList.contains("hidden"));
  if (show && !T.el) an1TrBuild();
  if (T.el) T.el.classList.toggle("hidden", !show);
  T.open = show; an1TrSave();
  if (show) T.el.focus();
  const b = document.getElementById("an1-tr-btn"); if (b) b.classList.toggle("on", show);
}
// Knopf unten rechts: nur sichtbar im Fach Analysis 1 (der Rechner selbst bleibt liegen, bis er ausgeblendet wird)
function an1TrButton() {
  let b = document.getElementById("an1-tr-btn");
  if (!b) { b = el("button", { id: "an1-tr-btn", class: "an1-tr-btn", title: "Taschenrechner ein-/ausblenden", onclick: () => an1TrToggle() }, "TR"); document.body.append(b); }
  b.classList.toggle("hidden", !an1Pack());
  b.classList.toggle("on", !!(an1Tr.el && !an1Tr.el.classList.contains("hidden")));
}
const an1OrigRender = render;
render = function () {
  an1OrigRender();
  an1TrButton();
  if (an1Tr.open && !an1Tr.el && an1Pack()) an1TrToggle(true);
};
