/* NQN-Quiz – Lineare Algebra 1
 * Nutzt die Analysis-1-Ansichten (an1.js) für Pakete mit "la1": true und ergänzt:
 * Notenskala und Modulnote gemäss Kursvereinbarung (Quiz, Zwischentest, SEP), Musterlösungen als Bild,
 * Lernspiele zu Vektoren, Matrizen, LGS, Determinanten und Geometrie.
 */
"use strict";

/* ---------- Note und Modulnote (Kursvereinbarung adel) ---------- */
// Note = 4.5 · Punkte/Maximum + 1.5, auf Zehntel gerundet
const la1OrigNote = an1Note;
an1Note = function (anteil) {
  const p = an1Pack();
  if (!p || !p.la1) return la1OrigNote(anteil);
  return Math.max(1, Math.min(6, Math.round((4.5 * anteil + 1.5) * 10) / 10));
};
function la1Rec() { const st = an1Store(); st.la1 = st.la1 && typeof st.la1 === "object" ? st.la1 : {}; return st.la1; }
function la1M(S, Z, Q) {
  const zb = Z != null && Z > S, qb = Q != null && Q > S;
  const m = zb && qb ? 0.7 * S + 0.2 * Z + 0.1 * Q : zb ? 0.8 * S + 0.2 * Z : qb ? 0.9 * S + 0.1 * Q : S;
  return { m: Math.round(m * 2) / 2, zb, qb };
}
const la1Val = k => { const r = la1Rec()[k]; return r && r.v >= 1 && r.v <= 6 ? r.v : null; };
const la1OrigModul = an1Modul;
an1Modul = function (sep) {
  const p = an1Pack();
  if (!p || !p.la1) return la1OrigModul(sep);
  const Z = la1Val("z"), Q = la1Val("q");
  if (Z == null && Q == null) return null;
  const r = la1M(sep, Z, Q);
  const teile = [r.zb ? "0.2 · ZT" : null, r.qb ? "0.1 · Quiz" : null].filter(Boolean);
  return { m: r.m, zp: Z, label: "Modulnote" + (Z != null ? " mit ZT " + Z : "") + (Q != null ? (Z != null ? " und" : " mit") + " Quiz " + Q : ""),
    text: teile.length ? `${teile.length === 2 ? "0.7" : teile[0].includes("ZT") ? "0.8" : "0.9"} · SEP + ${teile.join(" + ")}, auf halbe Note gerundet` : "ZT und Quiz verbessern nichts, es zählt die SEP-Note" };
};
function la1Bedarf() {
  const Z = la1Val("z"), Q = la1Val("q");
  for (let s = 10; s <= 60; s++) if (la1M(s / 10, Z, Q).m >= 4) return s / 10;
  return 6;
}

const la1OrigZpBox = an1ZpBox;
an1ZpBox = function (pack) {
  if (!pack.la1) return la1OrigZpBox(pack);
  const rec = la1Rec(), Z = la1Val("z"), Q = la1Val("q");
  const inZ = el("input", { type: "text", class: "an1-zp-in", placeholder: "ZT, z.B. 4.5", value: Z != null ? String(Z) : "" });
  const inQ = el("input", { type: "text", class: "an1-zp-in", placeholder: "Quiz (optional)", value: Q != null ? String(Q) : "" });
  const save = () => {
    const z = parseFloat(String(inZ.value).replace(",", ".")), q = parseFloat(String(inQ.value).replace(",", "."));
    if (inZ.value.trim() && !(z >= 1 && z <= 6)) return toast("Zwischentest: bitte eine Note zwischen 1 und 6 eingeben.");
    if (inQ.value.trim() && !(q >= 1 && q <= 6)) return toast("Quiz: bitte eine Note zwischen 1 und 6 eingeben.");
    rec.z = { v: inZ.value.trim() ? Math.round(z * 10) / 10 : 0, ts: Date.now() };
    rec.q = { v: inQ.value.trim() ? Math.round(q * 10) / 10 : 0, ts: Date.now() };
    an1Open.zp = false; saveProgress(); toast("Noten gespeichert."); render();
  };
  [inZ, inQ].forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") save(); }));
  const hat = Z != null || Q != null;
  if (hat && !an1Open.zp) return el("div", { class: "an1-zp-mini muted small" },
    [Z != null ? "Zwischentest: " + Z : null, Q != null ? "Quiz: " + Q : null].filter(Boolean).join(" · ") +
    ` · für eine 4.0 im Modul brauchst du an der SEP mindestens ${an1Fmt(la1Bedarf())} · `,
    el("button", { class: "an1-link", onclick: () => { an1Open.zp = true; render(); } }, "ändern"));
  return el("div", { class: "an1-zp" },
    el("div", {}, el("b", {}, "Welche Noten hast du im Zwischentest und in den Moodle-Quiz?"),
      el("div", { class: "muted small" }, "Damit rechnet die App nach jeder Muster-SEP die Modulnote aus. Zwischentest (20 %) und Quiz (10 %) zählen nur, wenn sie besser als die SEP sind. Quiznote kannst du leer lassen, solange sie noch nicht feststeht.")),
    el("div", { class: "an1-zp-row" }, inZ, inQ, el("button", { class: "btn secondary", onclick: save }, hat ? "Ändern" : "Speichern")));
};

/* ---------- Musterlösung als Bild ---------- */
function la1LoesungBild(q, pack) {
  const src = q.loesung_bild && pack && pack.bilder && pack.bilder[q.loesung_bild];
  if (!src) return null;
  return el("div", { class: "la1-loesung" }, el("div", { class: "muted small" }, "Offizielle Musterlösung"),
    el("img", { class: "an1-bild la1-gross", src, alt: "Musterlösung" }));
}
const la1OrigSelf = showSelfGrading;
showSelfGrading = function (q) {
  la1OrigSelf(q);
  const s = state.session, img = s && la1LoesungBild(q, s.pack);
  if (!img) return;
  const fb = s.current.feedbackHost.querySelector(".feedback"), h = fb && fb.querySelector("p");
  if (h) h.after(img);
};
const la1OrigFinish = finish;
finish = function (score, fbExtra, appendOnly) {
  la1OrigFinish(score, fbExtra, appendOnly);
  const s = state.session;
  if (!s || !s.current || appendOnly) return;
  const q = s.current.q, img = la1LoesungBild(q, s.pack);
  const fb = img && s.current.feedbackHost.querySelector(".feedback .btn-row");
  if (fb) fb.before(img);
};
const la1OrigRenderQ = renderQuestion;
renderQuestion = function () {
  la1OrigRenderQ();
  const s = state.session;
  if (s && s.pack && s.pack.la1) document.querySelectorAll(".q-card .an1-bild").forEach(i => i.classList.add("la1-gross"));
};

/* ---------- Lernspiele ---------- */
const la1R = (a, b, ohne0) => { let v; do v = an1Rnd(a, b); while (ohne0 && v === 0); return v; };
const la1V = n => Array.from({ length: n }, () => la1R(-5, 5));
const la1Vt = v => `\\begin{pmatrix}${v.join("\\\\")}\\end{pmatrix}`;
const la1Mt = M => `\\begin{pmatrix}${M.map(r => r.join("&")).join("\\\\")}\\end{pmatrix}`;
const la1Dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const la1Cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const la1Len = a => Math.sqrt(la1Dot(a, a));
const la1Det2 = M => M[0][0] * M[1][1] - M[0][1] * M[1][0];
const la1Det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
const la1Mat = (r, c, a = -4, b = 5) => Array.from({ length: r }, () => Array.from({ length: c }, () => la1R(a, b)));
const la1Nz = () => { let v; do v = la1V(3); while (!v.some(x => x)); return v; };
const la1Pt = p => `(${p.join(";\\,")})`;

Object.assign(AN1_LERN, {
  vek: () => an1Pick([
    () => { const A = la1V(3), B = la1V(3); const d = B.map((x, i) => x - A[i]);
      return { q: `$A=${la1Pt(A)}$, $B=${la1Pt(B)}$. Berechne die Länge $|\\vec{AB}|$.`, a: la1Len(d), e: `$\\vec{AB}=${la1Vt(d)}$, $|\\vec{AB}|=\\sqrt{${la1Dot(d, d)}}$` }; },
    () => { const A = la1V(3), B = la1V(3), k = an1Rnd(0, 2);
      return { q: `$A=${la1Pt(A)}$, $B=${la1Pt(B)}$. Welche ${"xyz"[k]}-Koordinate hat der Mittelpunkt $M$ von $AB$?`, a: (A[k] + B[k]) / 2, e: `$\\vec{OM}=\\tfrac12(\\vec{OA}+\\vec{OB})$` }; },
    () => { const A = la1V(3), S = la1V(3), k = an1Rnd(0, 2);
      return { q: `Parallelogramm $ABCD$ mit $A=${la1Pt(A)}$ und Diagonalenschnittpunkt $S=${la1Pt(S)}$. Welche ${"xyz"[k]}-Koordinate hat $C$?`, a: 2 * S[k] - A[k], e: `$\\vec{OC}=\\vec{OA}+2\\,\\vec{AS}=2\\,\\vec{OS}-\\vec{OA}$` }; },
  ])(),
  skal: () => an1Pick([
    () => { const a = la1V(3), b = la1V(3); return { q: `Berechne $${la1Vt(a)}\\cdot${la1Vt(b)}$.`, a: la1Dot(a, b), e: `Komponentenweise multiplizieren und addieren: $${a.map((x, i) => `(${x})(${b[i]})`).join("+")}$` }; },
    () => { const a = la1Nz(), b = la1Nz(); const c = la1Dot(a, b) / (la1Len(a) * la1Len(b));
      return { q: `Winkel zwischen $\\vec a=${la1Vt(a)}$ und $\\vec b=${la1Vt(b)}$ in Grad?`, a: Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI, einheit: "°", e: `$\\cos\\varphi=\\frac{\\vec a\\cdot\\vec b}{|\\vec a|\\,|\\vec b|}=\\frac{${la1Dot(a, b)}}{\\sqrt{${la1Dot(a, a)}}\\sqrt{${la1Dot(b, b)}}}$` }; },
    () => { const a = la1V(3), b = [la1R(-4, 4), la1R(-4, 4), la1R(1, 4)];
      const a2 = [a[0], a[1], la1R(1, 4)], z = -(a2[0] * b[0] + a2[1] * b[1]) / a2[2];
      return { q: `Für welches $z$ ist $${la1Vt([a2[0], a2[1], a2[2]])}$ orthogonal zu $${la1Vt([b[0], b[1], "z"])}$?`, a: z, e: `Skalarprodukt $=0$: $${a2[0] * b[0] + a2[1] * b[1]}+${a2[2]}z=0$` }; },
    () => { const a = la1Nz(), b = la1Nz();
      return { q: `Länge der orthogonalen Projektion von $\\vec a=${la1Vt(a)}$ auf $\\vec b=${la1Vt(b)}$?`, a: Math.abs(la1Dot(a, b)) / la1Len(b), e: `$|\\vec a_b|=\\frac{|\\vec a\\cdot\\vec b|}{|\\vec b|}=\\frac{${Math.abs(la1Dot(a, b))}}{\\sqrt{${la1Dot(b, b)}}}$` }; },
  ])(),
  kreuz: () => an1Pick([
    () => { const a = la1V(3), b = la1V(3), k = an1Rnd(0, 2);
      return { q: `$\\vec a=${la1Vt(a)}$, $\\vec b=${la1Vt(b)}$. Welche ${"xyz"[k]}-Komponente hat $\\vec a\\times\\vec b$?`, a: la1Cross(a, b)[k], e: `$\\vec a\\times\\vec b=${la1Vt(la1Cross(a, b))}$` }; },
    () => { const A = la1V(3), B = la1V(3), C = la1V(3); const c = la1Cross(B.map((x, i) => x - A[i]), C.map((x, i) => x - A[i]));
      return { q: `Fläche des Dreiecks $A=${la1Pt(A)}$, $B=${la1Pt(B)}$, $C=${la1Pt(C)}$?`, a: la1Len(c) / 2, e: `$F=\\tfrac12|\\vec{AB}\\times\\vec{AC}|=\\tfrac12\\sqrt{${la1Dot(c, c)}}$` }; },
    () => { const a = la1V(3), b = la1V(3), c = la1V(3);
      return { q: `Volumen des Spats aus $${la1Vt(a)}$, $${la1Vt(b)}$, $${la1Vt(c)}$?`, a: Math.abs(la1Dot(la1Cross(a, b), c)), e: `$V=|(\\vec a\\times\\vec b)\\cdot\\vec c|$, $\\vec a\\times\\vec b=${la1Vt(la1Cross(a, b))}$` }; },
  ])(),
  mat: () => an1Pick([
    () => { const A = la1Mat(2, 3), B = la1Mat(2, 3), k = la1R(-3, 3, true), i = an1Rnd(0, 1), j = an1Rnd(0, 2);
      return { q: `$A=${la1Mt(A)}$, $B=${la1Mt(B)}$. Welches Element steht in $${k}A-B$ an der Stelle $(${i + 1},${j + 1})$?`, a: k * A[i][j] - B[i][j], e: `$${k}\\cdot(${A[i][j]})-(${B[i][j]})$` }; },
    () => { const A = la1Mat(3, 2), i = an1Rnd(0, 1), j = an1Rnd(0, 2);
      return { q: `$A=${la1Mt(A)}$. Wie lautet das Element $(A^T)_{${i + 1}${j + 1}}$?`, a: A[j][i], e: `$(A^T)_{ij}=a_{ji}$` }; },
  ])(),
  matprod: () => an1Pick([
    () => { const A = la1Mat(2, 3), B = la1Mat(3, 2), i = an1Rnd(0, 1), j = an1Rnd(0, 1);
      return { q: `$A=${la1Mt(A)}$, $B=${la1Mt(B)}$. Berechne das Element $(AB)_{${i + 1}${j + 1}}$.`, a: A[i].reduce((s, x, k) => s + x * B[k][j], 0), e: `Zeile ${i + 1} von $A$ mal Spalte ${j + 1} von $B$` }; },
    () => { let A; do A = la1Mat(2, 2); while (!la1Det2(A)); const d = la1Det2(A), i = an1Rnd(0, 1), j = an1Rnd(0, 1);
      const inv = [[A[1][1], -A[0][1]], [-A[1][0], A[0][0]]];
      return { q: `$A=${la1Mt(A)}$. Welches Element steht in $A^{-1}$ an der Stelle $(${i + 1},${j + 1})$?`, a: inv[i][j] / d, e: `$A^{-1}=\\frac1{${d}}${la1Mt(inv)}$` }; },
  ])(),
  gauss: () => an1Pick([
    () => { const x = la1V(3), A = la1Mat(3, 3, -3, 3); if (!la1Det3(A)) return AN1_LERN.gauss(); const b = A.map(r => la1Dot(r, x)), k = an1Rnd(0, 2);
      return { q: `Löse $${la1Mt(A.map((r, i) => [...r, "|" + b[i]]))}$ (erweiterte Koeffizientenmatrix). Wie gross ist $x_${k + 1}$?`, a: x[k], e: `Lösung $\\vec x=${la1Vt(x)}$ (Gauss: Vorwärtselimination, Rückwärtseinsetzen)` }; },
    () => { const x = [la1R(-5, 5), la1R(-5, 5)], A = la1Mat(2, 2); if (!la1Det2(A)) return AN1_LERN.gauss(); const b = A.map(r => la1Dot(r, x)), k = an1Rnd(0, 1);
      return { q: `$${A[0][0]}x_1${sgn(A[0][1])}x_2=${b[0]}$ und $${A[1][0]}x_1${sgn(A[1][1])}x_2=${b[1]}$. Wie gross ist $x_${k + 1}$?`, a: x[k], e: `Lösung $x_1=${x[0]}$, $x_2=${x[1]}$` }; },
  ])(),
  det: () => an1Pick([
    () => { const A = la1Mat(2, 2, -9, 9); return { q: `Berechne $\\det${la1Mt(A)}$.`, a: la1Det2(A), e: `$ad-bc=${A[0][0]}\\cdot${A[1][1]}-(${A[0][1]})\\cdot(${A[1][0]})$` }; },
    () => { const A = la1Mat(3, 3); return { q: `Berechne $\\det${la1Mt(A)}$.`, a: la1Det3(A), e: `Sarrus oder Entwicklung nach der 1. Zeile` }; },
    () => { const a = la1R(1, 4), b = la1R(-3, 3), c = la1R(-3, 3), d = la1R(1, 4), e = la1R(-3, 3), f = la1R(1, 4);
      return { q: `Berechne $\\det${la1Mt([[a, b, c], [0, d, e], [0, 0, f]])}$.`, a: a * d * f, e: `Dreiecksmatrix: Produkt der Diagonale $${a}\\cdot${d}\\cdot${f}$` }; },
  ])(),
  deteig: () => an1Pick([
    () => { const dA = la1R(-5, 5, true), dB = la1R(-5, 5, true), n = an1Pick([2, 3]);
      const v = an1Pick([[`\\det(A\\cdot B)`, dA * dB], [`\\det(A^T)`, dA], [`\\det(A^{-1})`, 1 / dA], [`\\det(2A)`, 2 ** n * dA], [`\\det(A^2B^{-1})`, dA * dA / dB]]);
      return { q: `$A,B\\in\\mathbb R^{${n}\\times${n}}$ mit $\\det A=${dA}$, $\\det B=${dB}$. Berechne $${v[0]}$.`, a: v[1], e: `Regeln: $\\det(AB)=\\det A\\det B$, $\\det A^T=\\det A$, $\\det A^{-1}=\\frac1{\\det A}$, $\\det(kA)=k^n\\det A$` }; },
    () => { const a = la1R(1, 5), b = la1R(-5, 5), c = la1R(1, 5), d = la1R(-6, 6);
      // det [[t, b],[c, a]] = a t - b c = 0 -> t = bc/a ; mit d verschoben: [[t+d, b],[c,a]]
      return { q: `Für welches $t$ ist $${la1Mt([[`t${sgn(d)}`, b], [c, a]])}$ **nicht** invertierbar?`, a: (b * c) / a - d, e: `$\\det=${a}(t${sgn(d)})-(${b})(${c})=0$` }; },
  ])(),
  gerade: () => an1Pick([
    () => { const P = la1V(3), v = la1Nz(), t = la1R(-3, 3, true), k = an1Pick([0, 1, 2].filter(i => v[i]));
      const Q = P.map((x, i) => x + t * v[i]);
      return { q: `$g:\\ \\vec x=${la1Vt(P)}+t${la1Vt(v)}$. Für welches $t$ liegt der Punkt $${la1Pt(Q)}$ auf $g$?`, a: t, e: `Aus der ${"xyz"[k]}-Koordinate: $${P[k]}+${v[k]}t=${Q[k]}$` }; },
    () => { const u = la1Nz(), v = la1Nz(); const c = Math.abs(la1Dot(u, v)) / (la1Len(u) * la1Len(v));
      return { q: `Spitzer Schnittwinkel zweier Geraden mit Richtungen $${la1Vt(u)}$ und $${la1Vt(v)}$ (in Grad)?`, a: Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI, einheit: "°", e: `$\\cos\\varphi=\\frac{|\\vec u\\cdot\\vec v|}{|\\vec u||\\vec v|}$` }; },
  ])(),
  ebene: () => an1Pick([
    () => { const n = la1Nz(), P = la1V(3);
      return { q: `Ebene mit Normalenvektor $${la1Vt(n)}$ durch $P=${la1Pt(P)}$: $${n[0]}x${sgn(n[1])}y${sgn(n[2])}z+d=0$. Wie gross ist $d$?`, a: -la1Dot(n, P), e: `$P$ einsetzen: $d=-\\vec n\\cdot\\vec{OP}$` }; },
    () => { const n = la1Nz(), P = la1V(3), v = la1Nz(); if (!la1Dot(n, v)) return AN1_LERN.ebene(); const d = la1R(-9, 9);
      return { q: `$E: ${n[0]}x${sgn(n[1])}y${sgn(n[2])}z${sgn(d)}=0$ und $g:\\ \\vec x=${la1Vt(P)}+t${la1Vt(v)}$. Für welches $t$ schneidet $g$ die Ebene?`, a: -(la1Dot(n, P) + d) / la1Dot(n, v), e: `Einsetzen: $${la1Dot(n, P) + d}+${la1Dot(n, v)}t=0$` }; },
  ])(),
  abstand: () => an1Pick([
    () => { const n = la1Nz(), P = la1V(3), d = la1R(-9, 9);
      return { q: `Abstand von $P=${la1Pt(P)}$ zur Ebene $${n[0]}x${sgn(n[1])}y${sgn(n[2])}z${sgn(d)}=0$?`, a: Math.abs(la1Dot(n, P) + d) / la1Len(n), e: `$D=\\frac{|\\vec n\\cdot\\vec{OP}+d|}{|\\vec n|}=\\frac{${Math.abs(la1Dot(n, P) + d)}}{\\sqrt{${la1Dot(n, n)}}}$` }; },
    () => { const A = la1V(3), v = la1Nz(), P = la1V(3); const c = la1Cross(P.map((x, i) => x - A[i]), v);
      return { q: `Abstand von $P=${la1Pt(P)}$ zur Geraden $\\vec x=${la1Vt(A)}+t${la1Vt(v)}$?`, a: la1Len(c) / la1Len(v), e: `$D=\\frac{|\\vec{AP}\\times\\vec v|}{|\\vec v|}=\\frac{\\sqrt{${la1Dot(c, c)}}}{\\sqrt{${la1Dot(v, v)}}}$` }; },
  ])(),
});
const LA1_MIX = ["vek", "skal", "kreuz", "mat", "matprod", "gauss", "det", "deteig", "gerade", "ebene", "abstand"];
AN1_LERN.la1mix = () => AN1_LERN[an1Pick(LA1_MIX)]();

function la1SpieleCards(pack) {
  const b = an1Best(pack, "lern:la1mix");
  return el("div", { class: "an1-card" },
    el("h2", {}, "Lineare-Algebra-Sprint"),
    el("p", { class: "muted small" }, "10 gemischte Kurzaufgaben quer durch alle Kapitel: Skalar- und Vektorprodukt, Matrizen, LGS, Determinanten, Geraden, Ebenen und Abstände. Gut als Aufwärmen vor einer Muster-SEP."),
    el("div", { class: "muted small", style: "margin:8px 0" }, b ? `Bestwert ${b.correct}/${b.n} in ${fmtMs(b.ms)}` : "noch nicht gespielt"),
    el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => {
      an1StartLern(pack, "la1mix");
      if (state.zgame) { state.zgame.titel = "Lineare-Algebra-Sprint"; render(); }
    } }, "Sprint starten")));
}
