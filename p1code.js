/* NQN-Quiz: Programmieren 1, Tab "Code schreiben".
   Pro Aufgabe drei Stufen: 1 Puzzle (Zeilen ordnen, mit Ablenkern), 2 Lückencode, 3 selbst schreiben.
   Der Code läuft mit echtem Python im Browser (Pyodide in pyworker.js) und wird mit den Tests aus dem Paket geprüft.
   Aufgaben: pack.p1_code (Generator quiz-app/generatoren/p1/make_prog1_code.py, Upload 15_prog1_code.sql).
   Fortschritt: state.progress._p1code[id] = {s1, s2, s3 (Zeitpunkt gelöst), a3 (Stufe 3 beim ersten Testlauf), ts}.
   Entwürfe aus Stufe 3 nur lokal: localStorage nqnP1Code. */
const P1C_V = ((document.currentScript && document.currentScript.src) || "").split("?")[1] || "";
const P1C_STUFEN = ["Puzzle", "Lückencode", "Selbst schreiben"];
const P1C_XP = [60, 90, 150];
const P1C_LIMIT = 6000;          // ms pro Testlauf, danach gilt es als Endlosschleife

/* ---------- Python (Pyodide im Worker) ---------- */
const P1PY = { w: null, warm: null, seq: 0, pend: new Map(), st: "aus" };
const p1pyBase = () => window.P1PY_BASE || "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/";
const P1PY_TEXT = {
  aus: "Python startet, sobald du prüfst.",
  laedt: "Python wird geladen … (beim ersten Mal ca. 13 MB, danach aus dem Cache)",
  bereit: "Python bereit",
  fehler: "Python konnte nicht geladen werden (keine Internetverbindung?). Stufe 1 und 2 gehen trotzdem, Stufe 3 braucht Python.",
};
function p1pySet(st) {
  P1PY.st = st;
  document.querySelectorAll(".p1c-py").forEach(n => { n.textContent = P1PY_TEXT[st]; n.dataset.st = st; });
}
function p1pyBadge() { return el("div", { class: "p1c-py muted small", "data-st": P1PY.st }, P1PY_TEXT[P1PY.st]); }
function p1pyKill(err) {
  if (P1PY.w) P1PY.w.terminate();
  P1PY.w = null; P1PY.warm = null;
  for (const p of P1PY.pend.values()) { clearTimeout(p.t); p.rej(err); }
  P1PY.pend.clear();
  p1pySet("aus");
}
function p1pyWorker() {
  if (P1PY.w) return P1PY.w;
  const w = new Worker("pyworker.js" + (P1C_V ? "?" + P1C_V : ""), { type: "module" });
  w.onmessage = e => {
    const m = e.data || {}, p = P1PY.pend.get(m.id);
    if (!p) return;
    P1PY.pend.delete(m.id); clearTimeout(p.t);
    if (m.error) p.rej(Object.assign(new Error(m.error), { load: m.load })); else p.res(m);
  };
  w.onerror = e => { e.preventDefault(); p1pyKill(Object.assign(new Error(e.message || "Python-Worker abgestürzt"), { load: !P1PY.warm || P1PY.st !== "bereit" })); };
  return (P1PY.w = w);
}
function p1pyCall(msg, limit) {
  return new Promise((res, rej) => {
    const id = ++P1PY.seq, p = { res, rej };
    if (limit) p.t = setTimeout(() => p1pyKill(Object.assign(new Error("Zeitlimit"), { timeout: true })), limit);
    P1PY.pend.set(id, p);
    p1pyWorker().postMessage(Object.assign({ id, base: p1pyBase() }, msg));
  });
}
function p1pyReady() {
  if (!P1PY.warm) {
    p1pySet("laedt");
    const w = P1PY.warm = p1pyCall({ warm: true }, 180000).then(
      () => { if (P1PY.warm === w) p1pySet("bereit"); },
      err => { if (P1PY.warm === w) { P1PY.warm = null; if (P1PY.w) { P1PY.w.terminate(); P1PY.w = null; } p1pySet("fehler"); } throw Object.assign(err, { load: true }); });
  }
  return P1PY.warm;
}
async function p1pyRun(code, tests) {
  await p1pyReady();
  const m = await p1pyCall({ code, tests }, P1C_LIMIT);
  return JSON.parse(m.res);
}

/* ---------- Fortschritt ---------- */
function p1cProg() { return (state.progress._p1code = state.progress._p1code || {}); }
function p1cRec(id) { return p1cProg()[id] || {}; }
function p1cMark(id, stufe, extra) {
  const P = p1cProg(), r = Object.assign({}, P[id] || {});
  const neu = !r["s" + stufe];
  if (neu) r["s" + stufe] = Date.now();
  Object.assign(r, extra || {});
  r.ts = Date.now();
  P[id] = r; saveProgress();
  return neu;
}
function p1cDrafts() { try { return JSON.parse(localStorage.getItem("nqnP1Code") || "{}"); } catch (e) { return {}; } }
function p1cSaveDraft(id, code) {
  const d = p1cDrafts();
  if (code === null) delete d[id]; else d[id] = code;
  try { localStorage.setItem("nqnP1Code", JSON.stringify(d)); } catch (e) { /* voll */ }
}
const p1cNorm = s => String(s).replace(/\r/g, "").split("\n").map(l => l.replace(/\s+$/, "")).join("\n").replace(/^\n+|\n+$/g, "");
const p1cSquash = s => String(s).replace(/[“”„'‘’`]/g, "\"").replace(/\s+/g, "");
const p1cSig = a => { const m = /\*\*(.+?)\*\*/.exec(a.text); return m ? m[1] : ""; };
const p1cFn = a => { const m = /^\s*([A-Za-z_]\w*)\s*\(/.exec((a.tests[0] || {}).call || ""); return m ? m[1] : ""; };

/* ---------- Übersicht (Tab im Fach) ---------- */
function p1CodeView(pack) {
  const A = pack.p1_code;
  if (!A || !A.length) return el("div", { class: "an1-card" }, el("h2", {}, "Code schreiben"),
    el("p", { class: "muted" }, "Die Aufgaben sind noch nicht im Paket. Die Datei 15_prog1_code.sql im Supabase SQL Editor ausführen und die Seite neu laden."));
  const themen = (pack.p1_uebungen && pack.p1_uebungen.themen) || {};
  const keys = [...new Set(A.map(a => a.thema))];       // Reihenfolge wie im Paket (leicht → schwer)
  const cnt = k => A.filter(a => p1cRec(a.id)[k]).length;
  let nr = 0;
  return el("div", {},
    el("p", { class: "muted small" }, "In der Prüfung schreibst du Code von Hand. Hier übst du das in drei Stufen: ",
      el("b", {}, "1 Puzzle"), " (die richtigen Zeilen in die richtige Reihenfolge bringen, ein paar Ablenker sind dabei), ",
      el("b", {}, "2 Lückencode"), " (die entscheidenden Stellen selbst eintippen), ",
      el("b", {}, "3 Selbst schreiben"), ". Dein Code läuft direkt hier mit echtem Python und wird mit Tests geprüft. Tipp: Stufe 3 zuerst auf Papier lösen, dann eintippen und testen."),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, cnt("s3") + "/" + A.length), el("span", {}, "selbst geschrieben")),
      el("div", { class: "stat" }, el("b", {}, cnt("a3")), el("span", {}, "davon auf Anhieb")),
      el("div", { class: "stat" }, el("b", {}, cnt("s1") + " · " + cnt("s2")), el("span", {}, "Puzzles · Lückencodes"))),
    keys.map(k => el("div", { class: "p1c-gruppe" },
      el("h3", {}, themen[k] || k),
      el("div", { class: "block-list" }, A.filter(a => a.thema === k).map(a => p1cRow(pack, a, ++nr))))));
}
function p1cNextStufe(a) { const r = p1cRec(a.id); return !r.s1 ? 1 : !r.s2 ? 2 : 3; }
function p1cRow(pack, a, nr) {
  const r = p1cRec(a.id);
  return el("div", { class: "block-item p1c-row" + (r.s3 ? " ph1-done" : ""), onclick: () => p1cOpen(pack, a, p1cNextStufe(a)) },
    el("div", { class: "block-num" }, nr),
    el("div", { class: "block-title" }, a.titel, el("div", { class: "muted small" }, p1cSig(a) || "Programm")),
    el("div", { class: "p1c-chips" }, P1C_STUFEN.map((n, i) => el("button", {
      class: "p1c-chip" + (r["s" + (i + 1)] ? " ok" : ""), title: n + (r["s" + (i + 1)] ? " (gelöst)" : ""),
      onclick: ev => { ev.stopPropagation(); p1cOpen(pack, a, i + 1); },
    }, (r["s" + (i + 1)] ? "✓ " : (i + 1) + " ") + n))));
}

/* ---------- Aufgabenseite ---------- */
function p1cOpen(pack, a, stufe) {
  state.session = null; state.fc = null; state.learn = null;
  state.zgame = { p1code: true, pack, a, stufe, versuche: 0, gesehen: false };
  if (document.activeElement) document.activeElement.blur();
  render();
  p1pyReady().catch(() => {});      // Python im Hintergrund laden
}
function p1cBack(g) { state.zgame = null; if (typeof p1View !== "undefined") p1View = "code"; render(); }
const p1cOrigRenderZGame = renderZGame;
renderZGame = function () { return state.zgame && state.zgame.p1code ? p1cRender(state.zgame) : p1cOrigRenderZGame(); };

function p1cRender(g) {
  const a = g.a, r = p1cRec(a.id);
  const steps = el("div", { class: "variant-switch p1c-steps" }, P1C_STUFEN.map((n, i) =>
    el("button", { class: "seg" + (g.stufe === i + 1 ? " active" : "") + (r["s" + (i + 1)] ? " ok" : ""), onclick: () => p1cOpen(g.pack, a, i + 1) },
      (r["s" + (i + 1)] ? "✓ " : (i + 1) + " ") + n)));
  g.ui = { res: el("div", { class: "p1c-res" }) };
  const body = g.stufe === 1 ? p1cPuzzle(g) : g.stufe === 2 ? p1cLuecke(g) : p1cEditor(g);
  main().replaceChildren(el("div", { class: "wrap p1-game p1c" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => p1cBack(g), title: "Zur Übersicht" }, "✕"),
      el("div", { class: "p1c-titel" }, "Code schreiben · ", el("b", {}, a.titel)),
      steps),
    el("div", { class: "p1c-aufgabe" }, p1Md(a.text)),
    body, g.ui.res, p1pyBadge()));
  if (g.stufe === 3 && g.ui.ta) setTimeout(() => { if (nqnAlive(g.ui.ta)) { g.ui.ta.focus(); const n = g.ui.ta.value.length; g.ui.ta.setSelectionRange(n, n); } }, 0);
  if (g.stufe === 2 && g.ui.inputs && g.ui.inputs[0]) setTimeout(() => { if (nqnAlive(g.ui.inputs[0])) g.ui.inputs[0].focus(); }, 0);
}

function p1cSet(node, ...kids) { node.replaceChildren(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); }
function p1cBtns(...b) { return el("div", { class: "btn-row p1c-btns" }, b); }
function p1cTippBtn(g) {
  return el("button", { class: "btn secondary", onclick: ev => { ev.currentTarget.replaceWith(el("div", { class: "p1c-tipp" }, el("b", {}, "Tipp: "), g.a.tipp)); } }, "Tipp");
}
function p1cLoesBtn(g, label) {
  return el("button", { class: "btn ghost", onclick: ev => {
    g.gesehen = true;
    ev.currentTarget.replaceWith(el("div", { class: "p1c-loes" }, el("div", { class: "muted small" }, "Musterlösung"), el("pre", { class: "code" }, g.a.loesung), el("p", { class: "small" }, g.a.erkl)));
  } }, label || "Lösung zeigen");
}

/* Erfolg: Stufe eintragen, XP, Erklärung und Weiter-Knöpfe */
function p1cGeschafft(g, note) {
  const a = g.a, extra = {};
  let zaehlt = true;
  if (g.stufe === 3 && g.gesehen) zaehlt = false;
  if (g.stufe === 3 && zaehlt && g.versuche === 1) extra.a3 = true;
  const neu = zaehlt ? p1cMark(a.id, g.stufe, extra) : false;
  if (neu && window.nqnGameAward) window.nqnGameAward(P1C_XP[g.stufe - 1] + (extra.a3 ? 50 : 0), { fromTop: true });
  const A = g.pack.p1_code, i = A.indexOf(a);
  const naechste = A.slice(i + 1).concat(A.slice(0, i)).find(x => !p1cRec(x.id).s3) || A[(i + 1) % A.length];
  const btns = [];
  if (g.stufe < 3) btns.push(el("button", { class: "btn", onclick: () => p1cOpen(g.pack, a, g.stufe + 1) }, `Weiter: Stufe ${g.stufe + 1} (${P1C_STUFEN[g.stufe]})`));
  if (naechste && naechste !== a) btns.push(el("button", { class: g.stufe < 3 ? "btn secondary" : "btn", onclick: () => p1cOpen(g.pack, naechste, p1cNextStufe(naechste)) }, "Nächste Aufgabe: " + naechste.titel));
  btns.push(el("button", { class: "btn secondary", onclick: () => p1cBack(g) }, "Zur Übersicht"));
  const box = el("div", { class: "p1c-ok" },
    el("div", { class: "p1c-ok-head" }, zaehlt ? (g.stufe === 3 && extra.a3 ? "Geschafft, auf Anhieb!" : "Geschafft!") : "Läuft!"),
    !zaehlt ? el("p", {}, "Weil du die Lösung angeschaut hast, zählt Stufe 3 noch nicht. Versuch es in ein paar Tagen nochmals ohne Hilfe, dann sitzt es.") : null,
    note ? el("p", {}, note) : null,
    el("p", {}, a.erkl),
    g.stufe === 3 ? el("details", { class: "p1c-vergleich" }, el("summary", {}, "Mit der Musterlösung vergleichen"), el("pre", { class: "code" }, a.loesung)) : null,
    p1cBtns(...btns));
  return box;
}

/* ---------- Stufe 1: Puzzle ---------- */
function p1cPuzzle(g) {
  const a = g.a;
  if (!g.blocks) {
    g.blocks = [...a.puzzle.map(t => ({ t })), ...a.ablenker.map(t => ({ t, abl: true }))];
    g.pool = shuffle(g.blocks.map((_, i) => i));
    g.prog = [];
  }
  const wrap = el("div", { class: "p1c-puzzle" });
  const zeile = (i, inProg, pos) => {
    const b = g.blocks[i], ind = (/^ */.exec(b.t)[0].length) / 4;
    return el("div", { class: "p1c-line" + (inProg ? " in" : "") },
      inProg ? el("span", { class: "p1c-ln" }, pos + 1) : null,
      el("button", { class: "p1c-code", style: `--ind:${ind}`, title: inProg ? "Zurück zu den Bausteinen" : "Ins Programm übernehmen",
        onclick: () => { if (inProg) { g.prog.splice(pos, 1); g.pool.push(i); } else { g.pool.splice(g.pool.indexOf(i), 1); g.prog.push(i); } p1cSet(g.ui.res, ); malen(); } },
        el("code", {}, b.t.trimStart() || " ")),
      inProg ? el("span", { class: "p1c-move" },
        el("button", { class: "btn ghost small", disabled: pos === 0, title: "nach oben", onclick: () => { [g.prog[pos - 1], g.prog[pos]] = [g.prog[pos], g.prog[pos - 1]]; malen(); } }, "↑"),
        el("button", { class: "btn ghost small", disabled: pos === g.prog.length - 1, title: "nach unten", onclick: () => { [g.prog[pos + 1], g.prog[pos]] = [g.prog[pos], g.prog[pos + 1]]; malen(); } }, "↓")) : null);
  };
  const malen = () => wrap.replaceChildren(
    el("div", { class: "p1c-col" }, el("div", { class: "muted small p1c-colh" }, "Bausteine (antippen = ins Programm)"),
      g.pool.length ? g.pool.map(i => zeile(i, false)) : el("div", { class: "muted small p1c-leer" }, "Alle Bausteine verwendet.")),
    el("div", { class: "p1c-col p1c-prog" }, el("div", { class: "muted small p1c-colh" }, "Dein Programm (Einrückung ist schon vorgegeben)"),
      g.prog.length ? g.prog.map((i, pos) => zeile(i, true, pos)) : el("div", { class: "muted small p1c-leer" }, "Noch leer. Tippe links die Zeilen in der richtigen Reihenfolge an.")));
  malen();
  const pruef = el("button", { class: "btn", onclick: () => p1cPuzzleCheck(g, pruef) }, "Prüfen");
  return el("div", {},
    el("p", { class: "muted small" }, `Bringe die Zeilen in die richtige Reihenfolge. ${a.ablenker.length === 1 ? "Ein Baustein gehört" : a.ablenker.length + " Bausteine gehören"} nicht ins Programm.`),
    wrap, p1cBtns(pruef, p1cTippBtn(g)));
}
async function p1cPuzzleCheck(g, btn) {
  const a = g.a, code = g.prog.map(i => g.blocks[i].t).join("\n");
  const res = g.ui.res;
  if (!g.prog.length) { p1cSet(res, el("div", { class: "p1c-bad" }, "Dein Programm ist noch leer.")); return; }
  g.versuche++;
  if (p1cNorm(code) === p1cNorm(a.puzzle.join("\n"))) { p1cSet(res, p1cGeschafft(g)); btn.disabled = true; return; }
  const abl = g.prog.some(i => g.blocks[i].abl);
  // andere Reihenfolge kann auch richtig sein: dann entscheiden die Tests
  if (!abl && g.prog.length === a.puzzle.length) {
    btn.disabled = true;
    p1cSet(res, el("div", { class: "muted small" }, "Wird getestet …"));
    try {
      const out = await p1pyRun(code, a.tests);
      if (!out.syntax && out.tests.every(t => t.ok)) { p1cSet(res, p1cGeschafft(g, "Deine Reihenfolge ist anders als die Musterlösung, besteht aber alle Tests.")); return; }
    } catch (e) { /* ohne Python: nur der Vergleich zählt */ }
    btn.disabled = false;
  }
  const ref = a.puzzle;
  let k = 0;
  while (k < g.prog.length && k < ref.length && g.blocks[g.prog[k]].t === ref[k]) k++;
  const msg = [k ? `Die ersten ${k === 1 ? "Zeile stimmt" : k + " Zeilen stimmen"}, danach passt etwas noch nicht.` : "Schon die erste Zeile passt noch nicht."];
  if (g.prog.length < ref.length && k === g.prog.length) msg[0] = `Bis hier stimmt alles (${k} Zeilen). Es fehlen noch Zeilen.`;
  if (abl && g.versuche >= 2) msg.push("Hinweis: Mindestens ein Ablenker steckt in deinem Programm.");
  p1cSet(res, el("div", { class: "p1c-bad" }, msg.join(" ")), g.versuche >= 3 && !g.gesehen ? p1cBtns(p1cLoesBtn(g)) : null);
}

/* ---------- Stufe 2: Lückencode ---------- */
function p1cLuecke(g) {
  const a = g.a;
  g.ui.inputs = [];
  const gaps = a.luecke.filter(p => p.l);
  const pre = el("pre", { class: "code p1c-luecke" }, a.luecke.map(p => {
    if (p.t !== undefined) return p.t;
    const k = g.ui.inputs.length, len = Math.max(...p.l.map(s => s.length));
    const inp = el("input", { class: "p1c-gap", spellcheck: "false", autocapitalize: "off", autocomplete: "off", style: `width:${Math.max(3, len + 1.5)}ch`, "aria-label": "Lücke " + (k + 1) });
    if (g.werte && g.werte[k] !== undefined) inp.value = g.werte[k];
    inp.addEventListener("input", () => { inp.classList.remove("ok", "bad"); inp.style.width = Math.max(3, len + 1.5, inp.value.length + 1.5) + "ch"; });
    inp.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault(); e.stopPropagation();
      const nx = g.ui.inputs[k + 1];
      if (nx) { nx.focus(); nx.select(); } else pruef.click();
    });
    g.ui.inputs.push(inp);
    return inp;
  }));
  const pruef = el("button", { class: "btn", onclick: () => p1cLueckeCheck(g, pruef) }, "Prüfen");
  return el("div", {},
    el("p", { class: "muted small" }, `Ergänze die ${gaps.length === 1 ? "Lücke" : gaps.length + " Lücken"}. Enter = nächste Lücke, in der letzten Lücke prüfen.`),
    pre, p1cBtns(pruef, p1cTippBtn(g)));
}
async function p1cLueckeCheck(g, btn) {
  const a = g.a, inputs = g.ui.inputs, res = g.ui.res;
  const gaps = a.luecke.filter(p => p.l);
  g.werte = inputs.map(i => i.value);
  const ok = gaps.map((p, k) => p.l.some(alt => p1cSquash(alt) === p1cSquash(g.werte[k])));
  const leer = g.werte.map(v => !v.trim());
  if (leer.some(Boolean)) { inputs.forEach((inp, k) => inp.classList.toggle("bad", leer[k])); p1cSet(res, el("div", { class: "p1c-bad" }, "Noch nicht alle Lücken ausgefüllt.")); return; }
  g.versuche++;
  const fertig = note => { inputs.forEach(inp => { inp.classList.add("ok"); inp.classList.remove("bad"); inp.readOnly = true; }); btn.disabled = true; p1cSet(res, p1cGeschafft(g, note)); };
  if (ok.every(Boolean)) return fertig();
  let code = "", k = 0;
  for (const p of a.luecke) code += p.t !== undefined ? p.t : g.werte[k++];
  btn.disabled = true;
  p1cSet(res, el("div", { class: "muted small" }, "Wird getestet …"));
  let out = null;
  try { out = await p1pyRun(code, a.tests); } catch (e) { out = e.timeout ? { timeout: true } : null; }
  btn.disabled = false;
  if (out && !out.timeout && !out.syntax && out.tests.every(t => t.ok)) return fertig("Deine Lösung ist anders als die Musterlösung, besteht aber alle Tests.");
  inputs.forEach((inp, i) => { inp.classList.toggle("ok", ok[i]); inp.classList.toggle("bad", !ok[i]); });
  const n = ok.filter(x => !x).length;
  p1cSet(res, 
    el("div", { class: "p1c-bad" }, n === 1 ? "Eine Lücke stimmt noch nicht (rot markiert)." : `${n} Lücken stimmen noch nicht (rot markiert).`),
    out ? p1cTestTabelle(a, out) : null,
    g.versuche >= 3 && !g.gesehen ? p1cBtns(p1cLoesBtn(g)) : null);
  const erste = inputs.find((_, i) => !ok[i]);
  if (erste) erste.focus();
}

/* ---------- Stufe 3: selbst schreiben ---------- */
function p1cEditor(g) {
  const a = g.a;
  const entwurf = p1cDrafts()[a.id];
  const ta = el("textarea", { class: "p1c-ta", spellcheck: "false", autocapitalize: "off", autocomplete: "off", wrap: "off", "aria-label": "Dein Code" });
  ta.value = g.code !== undefined ? g.code : entwurf !== undefined ? entwurf : a.start;
  const gutter = el("div", { class: "p1c-gutter" });
  g.ui.ta = ta;
  const sync = () => {
    const n = ta.value.split("\n").length;
    ta.rows = Math.max(8, n + 1);
    if (gutter.childElementCount !== Math.max(8, n + 1)) gutter.replaceChildren(...Array.from({ length: Math.max(8, n + 1) }, (_, i) => el("div", {}, i + 1)));
  };
  g.markLine = z => { [...gutter.children].forEach((d, i) => d.classList.toggle("bad", i + 1 === z)); };
  ta.addEventListener("input", () => {
    g.code = ta.value; sync(); g.markLine(0);
    clearTimeout(g.tm); g.tm = setTimeout(() => p1cSaveDraft(a.id, ta.value === a.start ? null : ta.value), 400);
  });
  ta.addEventListener("keydown", e => p1cEditorKey(e, ta, () => run.click()));
  sync();
  const run = el("button", { class: "btn", onclick: () => p1cEditorRun(g, run) }, "Testen (Ctrl+Enter)");
  return el("div", {},
    el("p", { class: "muted small" }, "Schreibe die Lösung selbst. Tab rückt ein (4 Leerzeichen), Enter übernimmt die Einrückung, nach einem Doppelpunkt rückt es automatisch ein. ",
      a.tests.length === 1 && !a.tests[0].call ? "Getestet wird die Ausgabe deines Programms." : `Getestet wird mit ${a.tests.length} Aufrufen${a.pruefe === "ret" ? " (Rückgabewert mit return)" : " (Ausgabe mit print)"}.`),
    el("div", { class: "p1c-editor" }, gutter, ta),
    p1cBtns(run, p1cTippBtn(g), p1cLoesBtn(g),
      el("button", { class: "btn ghost", onclick: () => { clearTimeout(g.tm); ta.value = a.start; g.code = a.start; p1cSaveDraft(a.id, null); sync(); p1cSet(g.ui.res); ta.focus(); } }, "Neu beginnen")));
}
function p1cEditorKey(e, ta, onRun) {
  const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
  const ls = v.lastIndexOf("\n", s - 1) + 1;
  const put = (text, from, to, cur) => { ta.setRangeText(text, from, to, "end"); if (cur !== undefined) ta.setSelectionRange(cur, cur); ta.dispatchEvent(new Event("input")); };
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); onRun(); return; }
  if (e.key === "Tab") {
    e.preventDefault(); e.stopPropagation();
    if (s !== en && v.slice(s, en).includes("\n")) {         // mehrere Zeilen ein-/ausrücken
      const end = v.indexOf("\n", en - 1) === -1 ? v.length : v.indexOf("\n", en - 1);
      const blk = v.slice(ls, end).split("\n").map(l => e.shiftKey ? l.replace(/^ {1,4}/, "") : "    " + l).join("\n");
      ta.setRangeText(blk, ls, end, "select"); ta.dispatchEvent(new Event("input"));
    } else if (e.shiftKey) {
      const m = /^ {1,4}/.exec(v.slice(ls));
      if (m) put("", ls, ls + m[0].length, Math.max(ls, s - m[0].length));
    } else put("    ", s, en);
    return;
  }
  if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
    e.preventDefault(); e.stopPropagation();
    const line = v.slice(ls, s), ind = /^ */.exec(line)[0];
    put("\n" + ind + (/:\s*$/.test(line) ? "    " : ""), s, en);
    return;
  }
  if (e.key === "Backspace" && s === en && s > ls) {
    const vor = v.slice(ls, s);
    if (/^ +$/.test(vor)) { e.preventDefault(); e.stopPropagation(); const n = vor.length % 4 || 4; put("", s - n, s, s - n); }
  }
  e.stopPropagation();
}
async function p1cEditorRun(g, btn) {
  const a = g.a, res = g.ui.res, code = g.ui.ta.value;
  if (!code.trim() || p1cNorm(code) === p1cNorm(a.start)) { p1cSet(res, el("div", { class: "p1c-bad" }, "Schreibe zuerst deinen Code.")); return; }
  btn.disabled = true;
  p1cSet(res, el("div", { class: "muted small" }, P1PY.st === "bereit" ? "Wird getestet …" : "Python wird geladen, danach wird getestet …"));
  let out;
  try { out = await p1pyRun(code, a.tests); }
  catch (e) {
    btn.disabled = false;
    if (e.timeout) {
      g.versuche++;
      p1pyReady().catch(() => {});      // Python gleich wieder starten
      p1cSet(res, el("div", { class: "p1c-bad" }, el("b", {}, "Zeitlimit: "), `Dein Code läuft länger als ${P1C_LIMIT / 1000} Sekunden und wurde gestoppt. Vermutlich eine Endlosschleife: wird die while-Bedingung irgendwann falsch, ändert sich die Schleifenvariable?`));
      return;
    }
    p1cSet(res, el("div", { class: "p1c-bad" }, e.load ? P1PY_TEXT.fehler : "Fehler beim Ausführen: " + e.message),
      p1cBtns(el("button", { class: "btn secondary", onclick: () => btn.click() }, "Nochmals versuchen")));
    return;
  }
  btn.disabled = false;
  g.versuche++;
  const alle = !out.syntax && out.tests.every(t => t.ok);
  if (alle) { clearTimeout(g.tm); p1cSaveDraft(a.id, null); p1cSet(res, p1cTestTabelle(a, out), p1cGeschafft(g)); return; }
  const z = out.syntax ? out.syntax.zeile : ((out.tests.find(t => t.err && t.err.zeile) || {}).err || {}).zeile;
  if (g.markLine) g.markLine(z || 0);
  const n = out.syntax ? 0 : out.tests.filter(t => t.ok).length;
  p1cSet(res, 
    el("div", { class: "p1c-bad" }, out.syntax ? "Python kann deinen Code nicht lesen." : `${n} von ${a.tests.length} Tests bestanden.`),
    p1cTestTabelle(a, out));
}

/* ---------- Testresultate + Hinweise ---------- */
const P1C_ERR = {
  IndentationError: "Die Einrückung stimmt nicht: Nach einer Zeile mit Doppelpunkt wird eingerückt (4 Leerzeichen), alle Zeilen eines Blocks gleich weit.",
  TabError: "Tabs und Leerzeichen gemischt: nur Leerzeichen verwenden.",
  SyntaxError: "Python versteht eine Zeile nicht: fehlt ein Doppelpunkt, eine Klammer oder ein Anführungszeichen? Steht = statt ==?",
  NameError: "Ein Name ist nicht definiert: Tippfehler, oder wird eine Variable benutzt, bevor sie einen Wert hat?",
  UnboundLocalError: "Eine Variable wird in der Funktion benutzt, bevor sie dort einen Wert bekommt.",
  TypeError: "Falscher Typ: z.B. str + int, len() von einer Zahl oder eine Funktion mit falscher Anzahl Argumente.",
  IndexError: "Index ausserhalb der Liste: der letzte gültige Index ist len(liste) − 1.",
  KeyError: "Der Schlüssel ist nicht im Dictionary: vorher mit in prüfen oder .get(schlüssel, 0) verwenden.",
  ZeroDivisionError: "Division durch 0.",
  ValueError: "Ein Wert passt nicht, z.B. int(\"abc\").",
  AttributeError: "Diese Methode gibt es für den Typ nicht (z.B. .append bei einem String).",
  RecursionError: "Die Rekursion hört nicht auf: fehlt der Basisfall, oder wird das Problem bei jedem Aufruf kleiner?",
  EOFError: "input() brauchst du hier nicht: die Werte kommen als Parameter der Funktion.",
};
function p1cErrText(err) { return `${err.typ}${err.zeile ? " in Zeile " + err.zeile : ""}: ${err.msg}`; }
function p1cHinweise(a, out) {
  const h = new Set(), fn = p1cFn(a);
  if (out.syntax) { h.add(P1C_ERR[out.syntax.typ] || P1C_ERR.SyntaxError); return [...h]; }
  out.tests.forEach((r, i) => {
    const t = a.tests[i];
    if (r.ok) return;
    if (r.err) {
      if (r.err.typ === "NameError" && fn && r.err.msg.includes("'" + fn + "'")) h.add(`Die Funktion ${fn} fehlt oder heisst anders. Den Namen genau wie in der Aufgabe schreiben.`);
      else h.add(P1C_ERR[r.err.typ] || "");
      return;
    }
    if (t.ret !== undefined && r.ret === "None" && r.out) h.add("Deine Funktion gibt das Resultat mit print aus. Gefragt ist return: der Wert soll zurückgegeben werden.");
    else if (t.ret !== undefined && r.ret === "None") h.add("Deine Funktion gibt nichts zurück (None). Fehlt ein return, oder steht es in einem Zweig, der nicht erreicht wird?");
    else if (t.ret !== undefined && /^['"]/.test(t.ret) !== /^['"]/.test(r.ret || "")) h.add("Der Typ stimmt nicht: " + (/^['"]/.test(t.ret) ? "erwartet wird ein String." : "erwartet wird kein String."));
    else if (t.ret !== undefined && /^-?\d+$/.test(t.ret) && /^-?\d+\.\d*$/.test(r.ret || "")) h.add("Erwartet wird eine ganze Zahl (int), du gibst eine Kommazahl (float) zurück: // statt / ?");
    if (t.out !== undefined && !r.out && r.ret && r.ret !== "None") h.add("Deine Funktion gibt das Resultat mit return zurück. Gefragt ist eine Ausgabe mit print.");
    else if (t.out !== undefined && r.out && t.out.split("\n").length !== r.out.split("\n").length) h.add(`Die Anzahl Zeilen stimmt nicht (erwartet ${t.out.split("\n").length}, bei dir ${r.out.split("\n").length}). Steht print in der richtigen Schleife? Für Ausgabe ohne Zeilenumbruch: print(..., end="").`);
  });
  h.delete("");
  return [...h];
}
function p1cTestTabelle(a, out) {
  if (out.syntax) return el("div", { class: "p1c-tests" },
    el("div", { class: "p1c-err" }, p1cErrText(out.syntax)),
    p1cHinweise(a, out).map(t => el("div", { class: "p1c-hint" }, t)));
  const code = s => el("code", {}, s);
  const ausgabe = s => s ? el("pre", { class: "p1c-pre" }, s) : el("span", { class: "muted small" }, "(keine Ausgabe)");
  return el("div", { class: "p1c-tests" },
    el("table", { class: "p1c-tab" },
      el("thead", {}, el("tr", {}, el("th", {}, ""), el("th", {}, "Test"), el("th", {}, "Erwartet"), el("th", {}, "Dein Code"))),
      el("tbody", {}, out.tests.map((r, i) => {
        const t = a.tests[i];
        const soll = t.out !== undefined ? ausgabe(t.out) : code(t.ret);
        const ist = r.err ? el("span", { class: "p1c-errtxt" }, p1cErrText(r.err))
          : t.out !== undefined ? ausgabe(r.out)
          : el("span", {}, code(r.ret), r.out ? el("div", { class: "muted small" }, "Ausgabe: ", el("code", {}, r.out.length > 60 ? r.out.slice(0, 60) + " …" : r.out)) : null);
        return el("tr", { class: r.ok ? "ok" : "bad" },
          el("td", { class: "p1c-v" }, r.ok ? "✓" : "✗"),
          el("td", {}, t.call ? code(t.call) : el("span", { class: "muted small" }, "Programm ausführen")),
          el("td", {}, soll), el("td", {}, ist));
      }))),
    p1cHinweise(a, out).map(t => el("div", { class: "p1c-hint" }, t)));
}
