/* NQN-Quiz – Programmieren 1: Theorie pro Semesterwoche, Übungen (an1-Ansichten), Fragetyp "ausgabe", drei Spiele
 * Aktiv für Pakete mit "p1": true. Felder: p1_theorie (Lektionen), p1_uebungen (Unterpaket mit Blöcken und Themen),
 * p1_info (Prüfung), p1_typen (Typ-Blitz), p1_tracer (Code-Tracer), p1_bugs + p1_fehler (Fehlerjagd), glossar.
 * Die bisherige Semesterendprüfung bleibt als eigener Tab (normale Fach-Übersicht).
 */
"use strict";

let p1View = "theorie";
const p1Open = {};
let p1Opt = { typStufe: 1, tracerKat: "mix" };
try { Object.assign(p1Opt, JSON.parse(localStorage.getItem("p1Opt")) || {}); } catch (e) {}
const p1SaveOpt = () => { try { localStorage.setItem("p1Opt", JSON.stringify(p1Opt)); } catch (e) {} };

function p1Sub(pack) {
  if (!pack.p1_uebungen) return null;
  if (!pack._p1) {
    pack._p1 = Object.assign({}, pack.p1_uebungen, {
      id: pack.id, fach: pack.fach, an1: true, an1_ohne_note: true, an1_nur_gezielt: true, _parent: pack,
      an1_text_gezielt: "Zieht ganze Übungsblöcke zu deinen schwächsten Themen. Bevorzugt Blöcke, die du noch nicht kannst oder als schwierig markiert hast.",
    });
  }
  return pack._p1;
}

/* ---------- kleiner Markdown-Renderer für die Theorie ---------- */
function p1Inline(s) {
  return String(s).split(/(`[^`]+`|\*\*[^*]+\*\*)/).filter(x => x !== "").map(t =>
    t.startsWith("`") ? el("code", { class: "p1-ic" }, t.slice(1, -1)) : t.startsWith("**") ? el("b", {}, t.slice(2, -2)) : t);
}
function p1Md(text) {
  const out = [];
  String(text).split(/```\n?([\s\S]*?)\n?```/).forEach((part, j) => {
    if (j % 2) { out.push(el("pre", { class: "code" }, part)); return; }
    let ul = null, para = [];
    const flushP = () => { if (para.length) out.push(el("p", {}, p1Inline(para.join(" ")))); para = []; };
    for (const line of part.split("\n")) {
      if (/^- /.test(line)) { flushP(); if (!ul) { ul = el("ul"); out.push(ul); } ul.append(el("li", {}, p1Inline(line.slice(2)))); }
      else if (!line.trim()) { flushP(); ul = null; }
      else { ul = null; para.push(line); }
    }
    flushP();
  });
  return out;
}

/* ---------- Übersicht ---------- */
function p1LessonStats(pack, les) {
  const sub = p1Sub(pack), p = prog(pack.id), by = an1BlockById(sub);
  const qs = les.aufgaben.flatMap(id => by[id].b.fragen);
  return { n: qs.length, d: qs.filter(q => p[q.id]).length, g: qs.filter(q => p[q.id] && p[q.id].last >= PASS).length, qs };
}

const p1OrigRenderOverview = renderOverview;
renderOverview = function (pack) {
  if (pack && pack._parent && pack._parent.p1) { pack = pack._parent; state.activePack = pack; }
  if (!pack || !pack.p1) return p1OrigRenderOverview(pack);
  p1View = tabOf("p1:" + pack.id, "theorie");
  const sub = p1Sub(pack);
  const tabs = el("div", { class: "variant-switch an1-tabs" },
    [["theorie", "Theorie & Übungen"], ["themen", "Nach Thema"], ["gezielt", "Gezielte Übungen"], ...(typeof p1CodeView === "function" ? [["code", "Code schreiben"]] : []), ["spiele", "Spiele"], ["sep", "Semesterendprüfung (Original)"]].map(([k, l]) =>
      el("button", { class: "seg" + (p1View === k ? " active" : ""), onclick: () => { p1View = k; setTab("p1:" + pack.id, k); render(); } }, l)));
  if (p1View === "sep") {
    p1OrigRenderOverview(pack);
    const wrap = main().querySelector(".wrap");
    if (wrap) wrap.insertBefore(tabs, wrap.children[1] || null);
    return;
  }
  const p = prog(pack.id);
  const qs = sub.probepruefung.flatMap(b => b.fragen);
  const done = qs.filter(q => p[q.id]).length, good = qs.filter(q => p[q.id] && p[q.id].last >= PASS).length;
  const lessonsDone = pack.p1_theorie.filter(l => { const s = p1LessonStats(pack, l); return s.d === s.n; }).length;
  const view = p1View === "themen" ? an1ThemenView(sub) : p1View === "gezielt" ? an1TrainingView(sub) : p1View === "spiele" ? p1SpieleView(pack) : p1View === "code" && typeof p1CodeView === "function" ? p1CodeView(pack) : p1TheorieView(pack);
  const I = pack.p1_info || {};
  const tage = I.datum ? Math.ceil((new Date(I.datum + "T09:00:00") - new Date()) / 864e5) : 0;
  main().replaceChildren(el("div", { class: "wrap an1" },
    el("h1", {}, pack.fach),
    I.datum ? el("div", { class: "muted" }, `Semesterendprüfung ${new Date(I.datum).toLocaleDateString("de-CH")} · ${I.dauer} · ${I.punkte} Punkte` + (tage > 0 ? ` · noch ${tage} Tage` : "")) : null,
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, lessonsDone + "/" + pack.p1_theorie.length), el("span", {}, "Wochen erledigt")),
      el("div", { class: "stat" }, el("b", {}, done + "/" + qs.length), el("span", {}, "Übungsfragen bearbeitet")),
      el("div", { class: "stat" }, el("b", {}, done ? pct(good / done) : "–"), el("span", {}, "gekonnt")),
      el("div", { class: "stat" }, el("b", {}, qs.filter(q => an1Mark(q.id) === "schwer").length), el("span", {}, "markiert schwierig"))),
    p1InfoBox(pack),
    tabs, view,
    typeof renderGlossarSection === "function" && p1View === "theorie" ? renderGlossarSection(pack) : null));
};

function p1InfoBox(pack) {
  const I = pack.p1_info;
  if (!I) return null;
  const box = el("div", { class: "utc-box" + (p1Open.info ? " open" : "") });
  box.append(
    el("button", { class: "utc-head", onclick: () => { p1Open.info = !p1Open.info; box.classList.toggle("open", p1Open.info); } },
      el("span", { class: "utc-chev" }, "▸"), el("span", {}, "Notizen: Hilfsmittel & Prüfung"),
      el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, "1 A4-Blatt Notizen · 90 Min. · 80 P")),
    el("div", { class: "utc-body an1-notiz" },
      el("h3", {}, "Erlaubte Hilfsmittel"), el("ul", {}, I.hilfsmittel.map(h => el("li", {}, h))),
      el("h3", {}, "Prüfung"), el("ul", {}, I.format.map(h => el("li", {}, h)))));
  return box;
}

function p1TheorieView(pack) {
  const sub = p1Sub(pack), by = an1BlockById(sub);
  return el("div", {},
    el("p", { class: "muted small" }, "Der Stoff aus den Vorlesungen V01–V14 und den Praktika, pro Semesterwoche zusammengefasst. Aufklappen = Theorie lesen, danach die Übungsblöcke lösen. Die Fragen werden automatisch geprüft: Ausgabe eintippen oder Antwort wählen. Eine Woche wird grün, wenn du alle ihre Fragen bearbeitet hast."),
    el("div", { class: "block-list" }, pack.p1_theorie.map(les => {
      const st = p1LessonStats(pack, les), open = !!p1Open[les.id];
      const row = el("div", { class: "block-item an1-exam" + (open ? " open" : "") + (st.d === st.n ? " ph1-done" : ""), onclick: () => { p1Open[les.id] = !open; render(); } },
        el("div", { class: "an1-exp" }, open ? "▾" : "▸"),
        el("div", { class: "block-num" }, les.sw),
        el("div", { class: "block-title" }, les.titel, el("div", { class: "muted small" }, `SW ${les.sw} · ${les.quelle} · ${st.n} Fragen`)),
        el("div", { class: "block-score small muted" }, st.d ? `${st.g}/${st.n} gekonnt` : "noch offen",
          el("div", { class: "bar" }, el("div", { style: `width:${(st.d / st.n) * 100}%` }))),
        el("button", { class: "btn small", onclick: ev => { ev.stopPropagation(); startSession(sub, an1Items(sub, les.aufgaben), "SW " + les.sw + " · " + les.titel); } }, "Üben"));
      if (!open) return row;
      return el("div", {}, row, el("div", { class: "an1-sub p1-theorie" },
        el("div", { class: "p1-ziele" }, el("b", {}, "Lernziele: "), les.ziele.join(" · ")),
        les.text.map(s => el("div", { class: "p1-abschnitt" }, el("h3", {}, s.h), p1Md(s.t))),
        el("h3", {}, "Übungsblöcke"),
        les.aufgaben.map((id, i) => an1TaskRow(sub, by[id].b, i + 1))));
    })));
}

/* ---------- Fragetyp "ausgabe": Konsolenausgabe eintippen ---------- */
const p1NormLines = s => String(s).replace(/\r/g, "").split("\n").map(l => l.replace(/\s+$/, "")).join("\n").replace(/^\n+|\n+$/g, "");
const p1Squash = s => p1NormLines(s).replace(/[“”„"‘’`]/g, "'").replace(/\s+/g, "");
function p1Compare(mine, soll) {
  if (p1NormLines(mine) === p1NormLines(soll)) return { ok: true, lax: false };
  const a = p1Squash(mine), b = p1Squash(soll);
  if (a === b || (/Error$/.test(soll) && a.toLowerCase() === b.toLowerCase())) return { ok: true, lax: true };
  return { ok: false };
}
function p1OutArea(ph, onEnter, rows) {
  const ta = el("textarea", { class: "p1-out", spellcheck: "false", autocapitalize: "off", autocomplete: "off", rows: rows || 2,
    placeholder: ph || "Ausgabe genau so eintippen, wie sie auf der Konsole erscheint. Stürzt das Programm ab: Name des Fehlers, z.B. TypeError" });
  ta.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    if (e.shiftKey) { e.stopPropagation(); return; }   // neue Zeile
    if (onEnter) { e.preventDefault(); e.stopPropagation(); onEnter(); }
  });
  return ta;
}

const p1OrigRenderQuestion = renderQuestion;
renderQuestion = function () {
  p1OrigRenderQuestion();
  const s = state.session;
  if (!s || !s.current || s.current.q.typ !== "ausgabe") return;
  const q = s.current.q;
  const ta = p1OutArea(null, null, Math.min(7, Math.max(2, q.loesung.split("\n").length + 1)));
  s.current.input = ta;
  const card = document.querySelector(".a-card");
  if (card) card.replaceChildren(ta);
  const hint = document.querySelector(".kbd-hint");
  if (hint) hint.textContent = "Enter prüfen · Shift+Enter neue Zeile";
  ta.focus();
};

const p1OrigCheck = checkAnswer;
checkAnswer = function () {
  const s = state.session;
  if (!s || s.answered || !s.current || s.current.q.typ !== "ausgabe") return p1OrigCheck();
  const q = s.current.q, ta = s.current.input;
  if (!ta.value.trim()) return toast("Bitte die Ausgabe eintippen (bei einem Absturz den Fehlernamen).");
  const r = p1Compare(ta.value, q.loesung);
  ta.readOnly = true; ta.classList.add(r.ok ? "an1-ok" : "an1-bad");
  const fb = [el("p", {}, el("b", {}, "Richtige Ausgabe:")), el("pre", { class: "code" }, q.loesung)];
  if (r.lax) fb.push(el("p", { class: "muted small" }, "Zählt als richtig. Kleine Unterschiede bei Leerzeichen, Anführungszeichen oder Gross-/Kleinschreibung. In echt gibt Python es genau so aus wie oben."));
  finish(r.ok ? 1 : 0, fb);
};

/* ================= Spiele ================= */

const P1_TK = [["KeyA", "A", "int"], ["KeyS", "S", "float"], ["KeyD", "D", "bool"], ["KeyF", "F", "str"],
  ["KeyQ", "Q", "list"], ["KeyW", "W", "tuple"], ["KeyE", "E", "dict"], ["KeyR", "R", "set"], ["Space", "Leertaste", "None"], ["KeyG", "G", "Fehler"]];
const P1_STUFEN = { 1: "Literale", 2: "Ausdrücke", 3: "Fallen & Fehler" };
const P1_TRACER = { strings: "Strings & Slicing", schleifen: "Schleifen", listen: "Listen & Dicts", mix: "Gemischt" };
const P1_RUNDE = { typ: 30, tracer: 10, bug: 10 };
const P1_STRAFE = 2000;   // Typ-Blitz: +2 s pro Fehler

const p1BestKey = k => "prog1-hs2026:p1:" + k;
function p1Best(k) { return (state.progress._spiele || {})[p1BestKey(k)] || null; }
function p1SaveBest(g) {
  const all = (state.progress._spiele = state.progress._spiele || {}), key = p1BestKey(g.key), b = all[key];
  const better = g.kind === "typ" ? !b || g.score < b.score : !b || g.correct > b.correct || (g.correct === b.correct && g.ms < b.ms);
  if (better) { all[key] = { correct: g.correct, n: g.tasks.length, ms: g.ms, score: g.score, ts: Date.now() }; g.rec = !!b || g.correct > 0; }
  saveProgress();
}
const p1KeyName = g => g.kind === "typ" ? "typ:" + g.stufe : g.kind === "tracer" ? "tracer:" + g.kat : "bug";
function p1BestText(k, typ) {
  const b = p1Best(k);
  if (!b) return "noch nicht gespielt";
  return typ ? `Bestwert ${fmtMs(b.score)} (${b.correct}/${b.n} richtig, inkl. ${P1_STRAFE / 1000} s pro Fehler)` : `Bestwert ${b.correct}/${b.n} in ${fmtMs(b.ms)}`;
}
function p1Weighted(pool, lvl) {
  const w = pool.map(t => (t.l === lvl ? 3 : 1));
  const tot = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

function p1Seg(opts, cur, set) {
  return el("div", { class: "variant-switch" }, Object.entries(opts).map(([k, l]) =>
    el("button", { class: "seg" + (String(cur) === String(k) ? " active" : ""), onclick: () => { set(k); p1SaveOpt(); render(); } }, l)));
}
const P1_ROWS = [["KeyQ", "KeyW", "KeyE", "KeyR"], ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG"], ["Space"]];
function p1Legend(stufe, onPick) {
  const key = code => {
    const [, k, t] = P1_TK.find(x => x[0] === code);
    if (t === "Fehler" && stufe < 3) return null;
    return el(onPick ? "button" : "div", { class: "p1-key" + (code === "Space" ? " p1-space" : "") + (t === "Fehler" ? " p1-err" : ""), "data-t": t,
      onclick: onPick ? ev => { ev.currentTarget.blur(); onPick(t); } : null }, el("b", {}, k), el("span", {}, t));
  };
  return el("div", { class: "p1-keys" }, P1_ROWS.map((r, i) => el("div", { class: "p1-krow p1-krow" + i }, r.map(key))));
}

function p1SpieleView(pack) {
  const st = +p1Opt.typStufe || 1;
  return el("div", {},
    el("div", { class: "an1-card" },
      el("h2", {}, "Typ-Blitz"),
      el("p", { class: "muted small" }, `Ein Ausdruck nach dem anderen: Welchen Typ hat das Resultat? Jeder Typ hat immer dieselbe Taste, alles mit der linken Hand. ${P1_RUNDE.typ} Ausdrücke pro Runde, jeder Fehler kostet ${P1_STRAFE / 1000} Sekunden. Stufe „Fallen & Fehler“: G drücken, wenn Python abstürzt.`),
      p1Seg(P1_STUFEN, st, v => (p1Opt.typStufe = +v)),
      p1Legend(st),
      el("div", { class: "muted small", style: "margin:8px 0" }, p1BestText("typ:" + st, true)),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => p1Start(pack, "typ") }, "Los (oder Leertaste)"))),
    el("div", { class: "an1-card" },
      el("h2", {}, "Code-Tracer"),
      el("p", { class: "muted small" }, `Kurzer Code wie in Aufgabe 1 und 6 der Prüfung: Was steht danach auf der Konsole? Im Kopf durchspielen und die Ausgabe eintippen, die App prüft selbst. ${P1_RUNDE.tracer} Snippets pro Runde, Enter = prüfen und weiter.`),
      p1Seg(P1_TRACER, p1Opt.tracerKat, v => (p1Opt.tracerKat = v)),
      el("div", { class: "muted small", style: "margin:8px 0" }, p1BestText("tracer:" + p1Opt.tracerKat)),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => p1Start(pack, "tracer") }, "Runde starten"))),
    el("div", { class: "an1-card" },
      el("h2", {}, "Fehlerjagd"),
      el("p", { class: "muted small" }, `Stürzt das Programm ab? Wenn ja: Zeile anklicken (oder Ziffer drücken) und den Fehlertyp wählen. Sonst „Kein Fehler“. Die Lösung kommt direkt von Python. ${P1_RUNDE.bug} Programme pro Runde.`),
      el("div", { class: "muted small", style: "margin:8px 0" }, p1BestText("bug")),
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => p1Start(pack, "bug") }, "Runde starten"))));
}

function p1Start(pack, kind) {
  let tasks, extra = {};
  if (kind === "typ") {
    const stufe = +p1Opt.typStufe || 1, pool = pack.p1_typen.filter(t => t.l <= stufe);
    tasks = []; let last = null;
    while (tasks.length < P1_RUNDE.typ) { const t = p1Weighted(pool, stufe); if (t !== last) { tasks.push(t); last = t; } }
    extra = { stufe, fehler: [] };
  } else if (kind === "tracer") {
    const kat = p1Opt.tracerKat || "mix";
    tasks = shuffle(pack.p1_tracer.filter(t => kat === "mix" || t.k === kat)).slice(0, P1_RUNDE.tracer);
    extra = { kat };
  } else {
    tasks = shuffle(pack.p1_bugs.slice()).slice(0, P1_RUNDE.bug);
  }
  state.session = null; state.fc = null; state.learn = null;
  state.zgame = Object.assign({ p1: true, kind, pack, tasks, idx: 0, correct: 0, t0: Date.now(), titel: kind === "typ" ? "Typ-Blitz · " + P1_STUFEN[extra.stufe] : kind === "tracer" ? "Code-Tracer · " + P1_TRACER[extra.kat] : "Fehlerjagd" }, extra);
  state.zgame.key = p1KeyName(state.zgame);
  if (document.activeElement) document.activeElement.blur();
  render();
}

const p1OrigRenderZGame = renderZGame;
renderZGame = function () { return state.zgame && state.zgame.p1 ? p1RenderGame() : p1OrigRenderZGame(); };

function p1Top(g, extra) {
  const timer = el("div", { class: "muted small" }, fmtMs(Date.now() - g.t0));
  nqnTick(timer, () => fmtMs(Date.now() - g.t0), 200);
  return el("div", { class: "quiz-top" },
    el("button", { class: "btn ghost", onclick: () => { state.zgame = null; render(); }, title: "Abbrechen" }, "✕"),
    el("div", { class: "bar" }, el("div", { style: `width:${(g.idx / g.tasks.length) * 100}%` })),
    el("div", { class: "muted small" }, `${Math.min(g.idx + 1, g.tasks.length)} / ${g.tasks.length}`), timer, el("div", { class: "muted small" }, `✓ ${g.correct}`), extra || null);
}
function p1Next(g) {
  g.idx++;
  if (g.idx >= g.tasks.length) {
    g.done = true; g.ms = Date.now() - g.t0;
    g.score = g.ms + (g.tasks.length - g.correct) * P1_STRAFE;
    p1SaveBest(g);
  }
  render();
}

function p1RenderGame() {
  const g = state.zgame;
  if (g.done) return p1GameResult();
  if (g.kind === "typ") return p1RenderTyp(g);
  if (g.kind === "tracer") return p1RenderTracer(g);
  return p1RenderBug(g);
}

/* ---------- Typ-Blitz ---------- */
function p1TypAnswer(t) {
  const g = state.zgame;
  if (!g || !g.p1 || g.kind !== "typ" || g.done) return;
  const task = g.tasks[g.idx], ok = t === task.t;
  if (ok) g.correct++; else g.fehler.push({ task, mine: t });
  g.flash = ok ? "ok" : "bad"; g.last = ok ? null : { task, mine: t };
  p1Next(g);
}
function p1RenderTyp(g) {
  const task = g.tasks[g.idx];
  const card = el("div", { class: "p1-typ-card" + (g.flash ? " p1-flash-" + g.flash : "") }, el("code", {}, task.x));
  g.flash = null;
  const L = g.last, ist = t => (t === "Fehler" ? "stürzt ab" : "ist " + t);
  const last = L ? el("div", { class: "p1-last" }, el("span", { class: "verdict-bad" }, "✗ "), el("code", {}, L.task.x), ` ${ist(L.task.t)} (du: ${L.mine === "Fehler" ? "Absturz" : L.mine}). `, L.task.e || "")
    : el("div", { class: "p1-last muted small" }, " ");
  main().replaceChildren(el("div", { class: "wrap p1-game" },
    p1Top(g),
    el("div", { class: "muted small p1-frage" }, g.stufe >= 3 ? "Welchen Typ hat das Resultat? (G = Python stürzt ab)" : "Welchen Typ hat das Resultat?"),
    card, last,
    p1Legend(g.stufe, p1TypAnswer)));
}
document.addEventListener("keydown", e => {
  const g = state.zgame;
  if (!g || !g.p1 || g.done || state.session) {
    // Leertaste auf der Spiele-Seite startet den Typ-Blitz
    if (!state.zgame && !state.session && e.code === "Space" && state.activePack && state.activePack.p1 && p1View === "spiele" && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) {
      e.preventDefault(); p1Start(state.activePack, "typ");
    }
    return;
  }
  if (g.kind === "typ") {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const k = P1_TK.find(([code]) => code === e.code);
    if (!k || (k[2] === "Fehler" && g.stufe < 3)) return;
    e.preventDefault();
    p1TypAnswer(k[2]);
  } else if (g.kind === "bug" && g.onKey) g.onKey(e);
});

/* ---------- Code-Tracer ---------- */
function p1RenderTracer(g) {
  const task = g.tasks[g.idx];
  const fb = el("div");
  let answered = false;
  const nextBtn = el("button", { class: "btn hidden", onclick: () => p1Next(g) }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  const check = () => {
    if (answered) return p1Next(g);
    if (!ta.value.trim()) return toast("Bitte die Ausgabe eintippen.");
    const r = p1Compare(ta.value, task.o);
    answered = true; ta.readOnly = true; ta.classList.add(r.ok ? "an1-ok" : "an1-bad");
    if (r.ok) { g.correct++; g.streak = (g.streak || 0) + 1; } else g.streak = 0;
    checkBtn.classList.add("hidden"); nextBtn.classList.remove("hidden");
    fb.replaceChildren(el("div", { class: "feedback" },
      el("h3", { class: r.ok ? "verdict-ok" : "verdict-bad" }, r.ok ? "Richtig!" + (g.streak >= 3 ? `  🔥 ${g.streak} in Folge` : "") : "Leider falsch"),
      el("p", {}, el("b", {}, "Ausgabe:")), el("pre", { class: "code" }, task.o),
      r.lax ? el("p", { class: "muted small" }, "Bis auf Leerzeichen oder Anführungszeichen richtig.") : null,
      el("div", { class: "muted small" }, "Enter = weiter"),
      el("div", { class: "btn-row" }, nextBtn)));
    ta.focus();
  };
  const ta = p1OutArea("Ausgabe eintippen …", check, Math.min(6, Math.max(2, task.o.split("\n").length + 1)));
  const checkBtn = el("button", { class: "btn", onclick: check }, "Prüfen");
  main().replaceChildren(el("div", { class: "wrap p1-game" },
    p1Top(g),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card rich" }, el("div", { class: "q-meta" }, g.titel + " · Was gibt der Code aus?"), el("pre", { class: "code" }, task.c)),
      el("div", { class: "a-card" }, ta)),
    el("div", { class: "btn-row an1-checkrow" }, checkBtn),
    el("div", { class: "kbd-hint" }, "Enter prüfen · Shift+Enter neue Zeile"),
    fb));
  ta.focus();
}

/* ---------- Fehlerjagd ---------- */
function p1RenderBug(g) {
  const task = g.tasks[g.idx], lines = task.c.split("\n");
  const sel = { z: null, f: null };
  let answered = false;
  const fb = el("div");
  const nextBtn = el("button", { class: "btn hidden", onclick: () => p1Next(g) }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  const codeBox = el("div", { class: "p1-bugcode" }, lines.map((l, i) => el("div", { class: "p1-line", "data-z": i + 1, onclick: () => pickLine(i + 1) },
    el("span", { class: "p1-ln" }, i + 1), el("span", { class: "p1-lc" }, l || " "))));
  const errs = el("div", { class: "p1-errs" },
    el("button", { class: "p1-err-btn p1-none", "data-f": "", onclick: ev => { ev.currentTarget.blur(); pickErr(""); } }, "Kein Fehler"),
    g.pack.p1_fehler.map(f => el("button", { class: "p1-err-btn", "data-f": f, onclick: ev => { ev.currentTarget.blur(); pickErr(f); } }, f)));
  const paint = () => {
    codeBox.querySelectorAll(".p1-line").forEach(d => d.classList.toggle("on", +d.dataset.z === sel.z));
    errs.querySelectorAll(".p1-err-btn").forEach(b => b.classList.toggle("on", sel.f !== null && b.dataset.f === sel.f));
  };
  const evaluate = () => {
    answered = true; g.onKey = e => { if (e.key === "Enter") { e.preventDefault(); p1Next(g); } };
    let score;
    if (!task.f) score = sel.f === "" ? 1 : 0;
    else score = (sel.f === task.f ? 0.5 : 0) + (task.z.includes(sel.z) ? 0.5 : 0);
    if (score === 1) { g.correct++; g.streak = (g.streak || 0) + 1; } else { g.streak = 0; g.correct += score === 0.5 ? 0.5 : 0; }
    codeBox.querySelectorAll(".p1-line").forEach(d => { const z = +d.dataset.z; if (task.z.includes(z)) d.classList.add("ok"); else if (z === sel.z) d.classList.add("bad"); });
    errs.querySelectorAll(".p1-err-btn").forEach(b => { if (b.dataset.f === task.f) b.classList.add("ok"); else if (b.dataset.f === sel.f) b.classList.add("bad"); });
    nextBtn.classList.remove("hidden");
    const wo = task.z.length > 1 ? `Zeile ${task.z[task.z.length - 1]} (aufgerufen aus Zeile ${task.z.slice(0, -1).join(", ")}, beides zählt)` : `Zeile ${task.z[0]}`;
    fb.replaceChildren(el("div", { class: "feedback" },
      el("h3", { class: score === 1 ? "verdict-ok" : score ? "verdict-mid" : "verdict-bad" }, score === 1 ? "Richtig!" + (g.streak >= 3 ? `  🔥 ${g.streak} in Folge` : "") : score ? "Halb richtig" : "Leider falsch"),
      el("p", {}, el("b", {}, "Python: "), task.f ? `${task.f} in ${wo}` : "läuft ohne Fehler durch"),
      el("p", {}, task.e),
      el("div", { class: "muted small" }, "Enter = weiter"),
      el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  };
  const pickLine = z => { if (answered) return; sel.z = z; if (sel.f === "") sel.f = null; paint(); if (sel.f) evaluate(); };
  const pickErr = f => { if (answered) return; sel.f = f; if (f && lines.length === 1) sel.z = 1; paint(); if (f === "" || sel.z) evaluate(); else toast("Jetzt noch die Zeile anklicken, in der es abstürzt.", 1800); };
  g.onKey = e => {
    if (answered || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key) && +e.key <= lines.length) { e.preventDefault(); pickLine(+e.key); }
    else if (e.key === "0" || e.key.toLowerCase() === "k") { e.preventDefault(); pickErr(""); }
  };
  main().replaceChildren(el("div", { class: "wrap p1-game" },
    p1Top(g),
    el("div", { class: "muted small p1-frage" }, "Wo stürzt das Programm ab und mit welchem Fehler? (Ziffer = Zeile, 0 oder K = kein Fehler)"),
    codeBox, errs, fb));
}

function p1GameResult() {
  const g = state.zgame;
  const typ = g.kind === "typ";
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, g.titel),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, `${g.correct}/${g.tasks.length}`), el("span", {}, "richtig")),
      el("div", { class: "stat" }, el("b", {}, fmtMs(g.ms)), el("span", {}, "Zeit")),
      typ ? el("div", { class: "stat" }, el("b", {}, fmtMs(g.score)), el("span", {}, `Wertung (+${P1_STRAFE / 1000} s pro Fehler)`)) : null),
    g.rec ? el("p", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    typ && g.fehler.length ? el("div", { class: "an1-card" }, el("h2", {}, "Deine Fehler"),
      el("ul", { class: "p1-fehlerliste" }, g.fehler.map(f => el("li", {}, el("code", {}, f.task.x), ` → ${f.task.t} (du: ${f.mine}). `, f.task.e || "")))) : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => p1Start(g.pack, g.kind) }, "Nochmal" + (typ ? " (Leertaste)" : "")),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; p1View = "spiele"; setTab("p1:" + g.pack.id, "spiele"); render(); } }, "Zur Übersicht"))));
  if (typ) {
    const page = main().firstElementChild;   // bleibt gültig, solange die Auswertung in einem gemerkten Tab liegt
    const again = e => {
      if (state.zgame !== g) { if (!nqnAlive(page)) document.removeEventListener("keydown", again); return; }
      if (e.code === "Space") { e.preventDefault(); document.removeEventListener("keydown", again); p1Start(g.pack, "typ"); }
    };
    setTimeout(() => document.addEventListener("keydown", again), 400);
  }
}

// Taschenrechner-Knopf (aus Analysis 1) braucht es in Programmieren 1 nicht
const p1OrigRender = render;
render = function () {
  p1OrigRender();
  const P = typeof an1Pack === "function" ? an1Pack() : null;
  if (P && (P.p1 || (P._parent && P._parent.p1))) { const b = document.getElementById("an1-tr-btn"); if (b) b.classList.add("hidden"); }
};
