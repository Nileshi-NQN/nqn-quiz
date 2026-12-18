/* NQN-Quiz – Prüfungssimulation
 * Wie eine echte Prüfung: Countdown, keine Lösungen und keine XP während der Prüfung, Aufgaben überspringen
 * und später nochmals ansehen, Abgeben. Danach Selbstbewertung der Freitext-Antworten, Auswertung
 * (mit Note, wo das Fach eine hat) und eine Korrektur aller Aufgaben mit deiner Antwort und der Lösung.
 * Nutzt die normalen Fragetypen: die Prüf-Logik läuft wie immer, nur die Rückmeldung wird bis zum Schluss zurückgehalten.
 * Top-Level-Namen mit sim-Präfix.
 */
"use strict";

const SIM_MINUTEN = [30, 45, 60, 90, 120];
let simMinPref = {};
try { simMinPref = JSON.parse(localStorage.getItem("nqnSimMin") || "{}"); } catch (e) {}

function simDefaultMin(pack, info) {
  if (simMinPref[pack.id]) return simMinPref[pack.id];
  const txt = [info, pack.pruefung && pack.pruefung.dauer, pack.p1_info && pack.p1_info.dauer, pack.beschreibung].filter(Boolean).join(" ");
  const m = txt.match(/(\d{2,3})\s*(?:min|Min)/);
  return m ? +m[1] : 90;
}

// Knopf in der normalen Fach-Übersicht (app.js renderOverview)
function simButton(pack) {
  const qs = allQuestions(pack);
  if (!qs.length) return null;
  const start = pack.pruefung_zufall && typeof phStartZufall === "function"
    ? () => phStartZufall(pack)
    : () => startSession(pack, allQuestions(pack), variantName(pack, currentVariant(pack)));
  return el("button", { class: "btn secondary sim-btn", title: "Mit Countdown, Lösungen erst am Schluss", onclick: () => simAsk(pack, start) }, "⏱ Prüfungssimulation");
}

function simAsk(pack, start, info) {
  let min = simDefaultMin(pack, info);
  const segs = el("div", { class: "variant-switch" });
  const draw = () => segs.replaceChildren(...[...new Set(SIM_MINUTEN.concat(min))].sort((a, b) => a - b).map(m =>
    el("button", { class: "seg" + (m === min ? " active" : ""), onclick: () => { min = m; draw(); } }, m + " Min.")));
  draw();
  const go = el("button", { class: "btn", onclick: () => {
    simMinPref[pack.id] = min;
    try { localStorage.setItem("nqnSimMin", JSON.stringify(simMinPref)); } catch (e) {}
    close(); simStart(start, min);
  } }, "Prüfung starten");
  const ov = el("div", { class: "fc-modal", onclick: e => { if (e.target === ov) close(); } }, el("div", { class: "fc-modal-box sim-ask" },
    el("h2", { style: "margin-top:0" }, "Prüfungssimulation"),
    el("ul", { class: "muted sim-regeln" },
      el("li", {}, "Die Zeit läuft, auch wenn du kurz in ein anderes Fach wechselst. Ist sie abgelaufen, wird automatisch abgegeben."),
      el("li", {}, "Du siehst keine Lösungen und bekommst keine XP, bis du abgibst."),
      el("li", {}, "„Weiter“ speichert deine Antwort. „Überspringen“ legt die Aufgabe zur Seite, sie kommt am Schluss nochmals."),
      el("li", {}, "Nach dem Abgeben bewertest du deine Freitext-Antworten selbst, danach kommt die Auswertung mit allen Lösungen.")),
    el("div", { class: "small muted", style: "margin:14px 0 6px" }, "Dauer"), segs,
    el("div", { class: "btn-row" }, go, el("button", { class: "btn secondary", onclick: () => close() }, "Abbrechen"))));
  function close() { ov.remove(); document.removeEventListener("keydown", kd, true); }
  function kd(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); go.click(); } }
  document.addEventListener("keydown", kd, true);
  document.body.append(ov);
  go.focus();
}

function simStart(start, min) {
  start();
  const s = state.session;
  if (!s) return;
  s.sim = { min, t0: Date.now(), end: Date.now() + min * 60e3, beantwortet: new Set(), pending: [], done: false };
  s.sim.iv = setInterval(() => simTick(s), 500);
  render();
}

// Liegt die Prüfung in einem gemerkten Fach-Tab (app.js tabCache)? Dann läuft die Zeit weiter wie in einer echten Prüfung.
function simGemerkt(s) {
  return typeof tabCache !== "undefined" && [...tabCache.values()].some(c => c.view && c.view.session === s);
}
function simTick(s) {
  if (!s.sim || s.sim.done) return clearInterval(s.sim && s.sim.iv);
  if (state.session !== s) {
    if (!simGemerkt(s)) { s.sim.done = true; clearInterval(s.sim.iv); }   // Prüfung verworfen
    return;   // sonst: ist die Zeit um, wird beim Zurückkommen abgegeben
  }
  const rest = s.sim.end - Date.now();
  const c = document.getElementById("sim-clock");
  if (c) { c.textContent = "⏱ " + fmtMs(Math.max(0, rest)); c.classList.toggle("sim-warn", rest < 5 * 60e3); }
  if (rest <= 0) { toast("Die Zeit ist abgelaufen. Deine Prüfung wurde abgegeben.", 5000); simEnd(s, true); }
}

// nächste noch offene Aufgabe (zuerst vorwärts, dann die übersprungenen)
function simNextIdx(s) {
  const n = s.items.length, B = s.sim.beantwortet;
  for (let i = s.idx + 1; i < n; i++) if (!B.has(i)) return i;
  for (let i = 0; i < s.idx; i++) if (!B.has(i)) return i;
  return -1;
}
function simOffen(s) { return s.items.length - s.sim.beantwortet.size; }

function simAdvance(s) {
  // nach allen anderen Wrappern von finish/checkAnswer weiterschalten, aber bevor der Browser zeichnet
  queueMicrotask(() => {
    if (state.session !== s || s.sim.done) return;
    const j = simNextIdx(s);
    if (j < 0) return simEnd(s, false);
    if (j < s.idx && !s.sim.rundeHinweis) { s.sim.rundeHinweis = true; toast("Jetzt kommen die übersprungenen Aufgaben.", 3000); }
    s.idx = j;
    renderQuestion();
  });
}

function simSkip(s) {
  if (s.answered || s.sim.done) return;
  if (simOffen(s) <= 1) return toast("Das ist die letzte offene Aufgabe. Beantworte sie oder gib ab.");
  s.answered = true;
  simAdvance(s);
}

function simAbgeben(s) {
  const offen = simOffen(s);
  if (!confirmInline(offen ? `Prüfung abgeben? ${offen} Aufgabe${offen === 1 ? " ist" : "n sind"} noch offen und zählen 0 Punkte.` : "Prüfung abgeben?")) return;
  simEnd(s, false);
}

function simSnapshot() {
  const q = document.querySelector("#main .q-card"), a = document.querySelector("#main .a-card");
  return { q: q ? q.cloneNode(true) : null, a: a ? a.cloneNode(true) : null };
}

/* ---------------- Anbindung an die Fragen ---------------- */

const simOrigRenderQuestion = renderQuestion;
renderQuestion = function () {
  simOrigRenderQuestion();
  const s = state.session;
  if (!s || !s.sim || s.sim.done) return;
  document.querySelector("#main .wrap")?.classList.add("sim-on");
  const top = document.querySelector("#main .quiz-top");
  if (top) {
    const x = top.querySelector("button");
    if (x) { const nx = el("button", { class: "btn secondary small sim-abgeben", title: "Prüfung abgeben", onclick: () => simAbgeben(s) }, "Abgeben"); x.replaceWith(nx); }
    const bar = top.querySelector(".bar > div");
    if (bar) bar.style.width = (s.sim.beantwortet.size / s.items.length * 100) + "%";
    const cnt = [...top.children].find(c => /^\d+ \/ \d+$/.test(c.textContent));
    if (cnt) cnt.textContent = `Aufgabe ${s.idx + 1} / ${s.items.length} · ${s.sim.beantwortet.size} beantwortet`;
    top.append(el("div", { id: "sim-clock", class: "sim-clock" }, "⏱ " + fmtMs(Math.max(0, s.sim.end - Date.now()))));
  }
  const c = s.current;
  const letzte = simOffen(s) <= 1;
  if (c && c.checkBtn) {
    c.checkBtn.textContent = letzte ? "Speichern und abgeben" : "Weiter";
    c.checkBtn.after(el("button", { class: "btn secondary", disabled: letzte, onclick: () => simSkip(s) }, "Überspringen"));
  }
  const hint = document.querySelector("#main .kbd-hint");
  if (hint) hint.textContent += " · Prüfungssimulation: Lösungen erst nach dem Abgeben";
};

const simOrigCheck = checkAnswer;
checkAnswer = function () {
  const s = state.session;
  if (!s || !s.sim || s.sim.done) return simOrigCheck.apply(this, arguments);
  if (s.answered) return;
  const q = s.current.q;
  if (q.typ === "text") {   // Freitext: am Schluss selbst bewerten
    const text = s.current.input ? s.current.input.value.trim() : "";
    s.answered = true;
    s.sim.beantwortet.add(s.idx);
    s.sim.pending.push({ item: s.items[s.idx], idx: s.idx, text, snap: simSnapshot() });
    return simAdvance(s);
  }
  return simOrigCheck.apply(this, arguments);
};

const simOrigFinish = finish;
finish = function (score, fbExtra, appendOnly) {
  const s = state.session;
  if (!s || !s.sim || s.sim.done) return simOrigFinish.apply(this, arguments);
  const q = s.current.q;
  s.answered = true;
  s.sim.beantwortet.add(s.idx);
  s.results.push({ item: s.items[s.idx], idx: s.idx, score, fb: Array.isArray(fbExtra) ? fbExtra : [], snap: simSnapshot() });
  if (!q._utcLevel && !s.game) recordResult(s.pack, q, score);
  simAdvance(s);
};

/* ---------------- Abgeben, Selbstbewertung, Auswertung ---------------- */

function simEnd(s, zeitAus) {
  if (s.sim.done) return;
  s.sim.done = true; s.sim.zeitAus = zeitAus; s.sim.used = Math.min(Date.now(), s.sim.end) - s.sim.t0;
  clearInterval(s.sim.iv);
  if (!zeitAus) document.getElementById("toast")?.classList.add("hidden");   // Bestätigungs-Hinweis weg
  s.items.forEach((item, i) => { if (!s.sim.beantwortet.has(i)) s.results.push({ item, idx: i, score: 0, skipped: true }); });
  state.session = null;
  if (s.sim.pending.length) simRenderSelbst(s); else simShowResult(s);
}

function simRenderSelbst(s) {
  renderSidebar();
  const rows = s.sim.pending.map((p, k) => {
    const q = p.item.q, kp = q.kernpunkte || [];
    const boxes = kp.map(() => el("input", { type: "checkbox" }));
    p.boxes = boxes;
    const bild = typeof la1LoesungBild === "function" ? la1LoesungBild(q, s.pack) : null;
    return el("div", { class: "sim-selbst an1-card" },
      el("div", { class: "q-meta" }, `Aufgabe ${p.idx + 1} · ${p.item.block.titel}` + (q.punkte ? ` · ${q.punkte} P` : "")),
      el("div", { class: "sim-frage" }, richText(q.frage)),
      el("h3", {}, "Deine Antwort"),
      p.text ? el("div", { class: "sim-mine" }, p.text) : el("p", { class: "muted" }, "Leer abgegeben: 0 Punkte."),
      el("h3", {}, "Musterlösung"),
      el("div", { class: "sim-muster" }, richText(q.musterloesung || "")), bild,
      p.text && kp.length ? el("h3", {}, "Welche Kernpunkte hast du genannt?") : null,
      p.text && kp.length ? el("ul", { class: "kp-list" }, kp.map((t, i) => el("li", {}, el("label", {}, boxes[i], el("span", {}, richText(t)))))) : null);
  });
  const btn = el("button", { class: "btn", onclick: () => {
    for (const p of s.sim.pending) {
      const kp = p.item.q.kernpunkte || [];
      const score = !p.text ? 0 : kp.length ? p.boxes.filter(b => b.checked).length / kp.length : 1;
      recordResult(s.pack, p.item.q, score);
      s.results.push({ item: p.item, idx: p.idx, score, selbst: true, text: p.text, snap: p.snap });
    }
    s.sim.pending = [];
    simShowResult(s);
  } }, "Bewertung übernehmen und Auswertung zeigen");
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, s.label + " – Selbstbewertung"),
    el("p", { class: "muted" }, `Abgegeben nach ${fmtMs(s.sim.used)} von ${s.sim.min} Min.` + (s.sim.zeitAus ? " Die Zeit war abgelaufen." : "") +
      ` Bewerte jetzt deine ${s.sim.pending.length} Freitext-Antwort${s.sim.pending.length === 1 ? "" : "en"}: Hake nur an, was du wirklich geschrieben hast.`),
    rows, el("div", { class: "btn-row" }, btn)));
  window.scrollTo(0, 0);
}

function simShowResult(s) {
  s.results.sort((a, b) => a.idx - b.idx);
  renderResult(s);
}

const simOrigResult = renderResult;
renderResult = function (sess) {
  const s = sess || state.session;
  const r = simOrigResult.apply(this, arguments);
  if (s && s.sim && s.sim.done) simAppendKorrektur(s);
  return r;
};

function simAppendKorrektur(s) {
  const wrap = document.querySelector("#main .wrap");
  if (!wrap) return;
  const h1 = wrap.querySelector("h1");
  if (h1) h1.textContent = s.label + " – Prüfungssimulation";
  const info = el("div", { class: "muted sim-info" }, `Zeit: ${fmtMs(s.sim.used)} von ${s.sim.min} Min.` + (s.sim.zeitAus ? " (abgelaufen)" : "") +
    ` · ${s.results.filter(r => r.skipped).length} Aufgaben nicht bearbeitet`);
  const big = wrap.querySelector(".big-score");
  if (big) big.after(info);
  let nurFehler = true;
  const list = el("div", { class: "sim-list" });
  const seg = el("div", { class: "variant-switch" });
  const draw = () => {
    seg.replaceChildren(...[[true, "Nur Fehler"], [false, "Alle Aufgaben"]].map(([v, l]) =>
      el("button", { class: "seg" + (nurFehler === v ? " active" : ""), onclick: () => { nurFehler = v; draw(); } }, l)));
    const rs = s.results.filter(r => !nurFehler || r.score < 0.99);
    list.replaceChildren(...(rs.length ? rs.map(r => simKorrRow(s, r)) : [el("p", { class: "muted" }, "Keine Fehler. Stark!")]));
  };
  draw();
  wrap.append(el("div", { class: "sim-korr" }, el("h2", {}, "Korrektur"),
    el("p", { class: "muted small" }, "Deine Antwort so, wie du sie abgegeben hast, darunter die Lösung."), seg, list));
}

function simKorrRow(s, r) {
  const q = r.item.q;
  const v = r.skipped ? ["Nicht bearbeitet", "verdict-bad"] : r.score >= 0.99 ? ["Richtig", "verdict-ok"] : r.score >= PASS ? ["Teilweise richtig (" + pct(r.score) + ")", "verdict-mid"] : ["Falsch" + (r.selbst ? " (" + pct(r.score) + ")" : ""), "verdict-bad"];
  const kopf = el("div", { class: "sim-kopf" }, el("b", {}, `Aufgabe ${r.idx + 1}`), el("span", { class: v[1] }, v[0] + (r.selbst ? " · selbst bewertet" : "")),
    q.punkte ? el("span", { class: "muted small" }, `${String(Math.round(r.score * q.punkte * 10) / 10).replace(".", ",")} von ${q.punkte} P`) : null);
  const teile = [kopf];
  if (r.snap && r.snap.q) teile.push(el("div", { class: "card-stack sim-snap" }, r.snap.q, r.snap.a));
  else {
    teile.push(el("div", { class: "sim-frage" }, richText(q.frage)));
    if (r.selbst) teile.push(el("div", { class: "sim-mine" }, r.text || "(leer)"));
  }
  const fb = el("div", { class: "feedback" },
    q.typ === "mc" ? el("p", {}, el("b", {}, "Richtig: "), q.richtig.map(i => q.optionen[i]).join(" · ")) : null,
    q.typ === "text" && q.musterloesung ? el("div", {}, el("b", {}, "Musterlösung: "), richText(q.musterloesung)) : null,
    q.typ === "text" && typeof la1LoesungBild === "function" ? la1LoesungBild(q, s.pack) : null,
    r.fb && r.fb.length ? r.fb : simLoesung(q),
    q.erklaerung ? el("p", {}, richText(q.erklaerung)) : null,
    q.quelle ? el("div", { class: "source" }, "Quelle: " + q.quelle) : null);
  teile.push(fb);
  return el("div", { class: "sim-row" }, ...teile);
}

// Lösung für nicht bearbeitete Aufgaben (sonst liefert die normale Prüfung sie mit)
function simLoesung(q) {
  if (q.typ === "zahl") return el("p", {}, el("b", {}, "Lösung: "), `${q.loesung}${q.einheit ? " " + q.einheit : ""}`);
  if (q.typ === "zeit") return el("p", {}, el("b", {}, "Lösung: "), `${q.loesung_tag}, ${q.loesung_zeit} LT`);
  if (q.typ === "ausgabe") return [el("p", {}, el("b", {}, "Richtige Ausgabe:")), el("pre", { class: "code" }, q.loesung)];
  if (q.typ === "zahlen" && Array.isArray(q.felder) && typeof an1Math === "function")
    return el("p", {}, el("b", {}, "Lösung: "), ...q.felder.flatMap((f, i) => [i ? ",  " : "", an1Math(f.label + "=" + f.loesung)]));
  return null;
}

// Analysis / LinAlg: Knopf pro Prüfung in der Prüfungsliste
function simExamButton(pack, e) {
  if (pack._parent) return null;
  return el("button", { class: "btn small secondary", title: "Als Prüfungssimulation mit Countdown", onclick: ev => { ev.stopPropagation(); simAsk(pack, () => an1StartExam(pack, e), e.info); } }, "⏱");
}
