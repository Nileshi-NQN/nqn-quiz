/* NQN-Quiz – Physik 1
 * 1) Drag-and-Drop-Baukasten (Maus + Touch, alternativ antippen: Kachel wählen, dann Feld).
 * 2) Fragetyp "zuordnen": {paare: [[links, rechts], …], extra: [Ablenker]} → Bewertung anteilig.
 * 3) Mini-Game "Formel-Labor" (Paket-Feld "spiele": ["formellabor"]):
 *    Formeln bauen · Einheitenkontrolle · Systematik der Impulsbilanz · Translation ↔ Rotation.
 * 4) Paket-Feld "pruefung_zufall": N → Probeprüfung zieht N zufällige Aufgaben (Blöcke).
 * Top-Level-Namen mit ph-Präfix (Kollisionen zwischen den ui-Skripten vermeiden).
 */
"use strict";

/* ================= Drag and Drop ================= */

const phDD = { sel: null, drag: null };

function phTile(label, value, unit) {
  const t = el("div", { class: "dd-tile" + (unit ? " u" : ""), html: unit ? phU(label) : phFmt(label) });
  t.dataset.v = value;
  t.addEventListener("pointerdown", phDown);
  return t;
}
function phSlot(expected, extraClass = "") {
  const s = el("span", { class: "dd-slot " + extraClass });
  s.dataset.exp = expected;
  s.addEventListener("click", () => phSlotClick(s));
  return s;
}
function phPoolOf(node) { return node.closest(".dd-board").querySelector(".dd-pool"); }
function phPlace(tile, slot) {
  const board = slot.closest(".dd-board");
  const old = slot.querySelector(".dd-tile");
  const from = tile.parentElement;
  if (old && old !== tile) {
    if (from && from.classList.contains("dd-slot")) from.append(old); else phPoolOf(slot).append(old);
  }
  slot.append(tile);
  phChanged(board);
}
function phToPool(tile) { const board = tile.closest(".dd-board"); phPoolOf(tile).append(tile); phChanged(board); }
function phChanged(board) {
  if (!board) return;
  board.querySelectorAll(".dd-slot").forEach(s => {
    s.classList.toggle("filled", !!s.querySelector(".dd-tile"));
    s.classList.remove("ok", "bad");
  });
  if (board._onChange) board._onChange();
}
function phSelect(t) {
  if (phDD.sel) phDD.sel.classList.remove("sel");
  phDD.sel = t && t !== phDD.sel ? t : null;
  if (phDD.sel) phDD.sel.classList.add("sel");
}
function phSlotClick(slot) {
  const board = slot.closest(".dd-board");
  if (!board || board.classList.contains("locked")) return;
  if (phDD.sel && board.contains(phDD.sel)) { const t = phDD.sel; phSelect(null); phPlace(t, slot); }
}
function phDown(e) {
  const t = e.currentTarget, board = t.closest(".dd-board");
  if (!board || board.classList.contains("locked") || e.button > 0) return;
  e.preventDefault();
  const r = t.getBoundingClientRect();
  phDD.drag = { t, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, w: r.width };
  document.addEventListener("pointermove", phMove);
  document.addEventListener("pointerup", phUp, { once: true });
}
function phMove(e) {
  const d = phDD.drag; if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
  if (!d.moved) {
    d.moved = true; phSelect(null);
    d.ghost = d.t.cloneNode(true); d.ghost.classList.add("dd-ghost"); d.ghost.style.width = d.w + "px";
    document.body.append(d.ghost); d.t.classList.add("dd-src");
  }
  d.ghost.style.left = e.clientX - d.dx + "px"; d.ghost.style.top = e.clientY - d.dy + "px";
  document.querySelectorAll(".dd-slot.hover").forEach(s => s.classList.remove("hover"));
  const h = document.elementFromPoint(e.clientX, e.clientY);
  const s = h && h.closest(".dd-slot"); if (s && d.t.closest(".dd-board").contains(s)) s.classList.add("hover");
}
function phUp(e) {
  document.removeEventListener("pointermove", phMove);
  const d = phDD.drag; phDD.drag = null; if (!d) return;
  if (!d.moved) {
    // Antippen: liegt die Kachel in einem Feld → zurück in den Vorrat, sonst auswählen
    if (d.t.parentElement.classList.contains("dd-slot")) {
      if (phDD.sel && phDD.sel !== d.t && d.t.closest(".dd-board").contains(phDD.sel)) { const s = phDD.sel; phSelect(null); phPlace(s, d.t.parentElement); }
      else phToPool(d.t);
    } else if (d.t.closest(".dd-board").classList.contains("dd-auto")) {
      const free = [...d.t.closest(".dd-board").querySelectorAll(".dd-slot")].find(s => !s.querySelector(".dd-tile"));
      phSelect(null);
      if (free) phPlace(d.t, free); else toast("Alle Felder sind belegt: Kachel oben antippen, um sie zurückzulegen.");
    } else phSelect(d.t);
    return;
  }
  d.ghost.remove(); d.t.classList.remove("dd-src");
  document.querySelectorAll(".dd-slot.hover").forEach(s => s.classList.remove("hover"));
  const h = document.elementFromPoint(e.clientX, e.clientY);
  const s = h && h.closest(".dd-slot");
  if (s && d.t.closest(".dd-board").contains(s)) phPlace(d.t, s); else phToPool(d.t);
}

// Board: content = Knoten mit Feldern, tiles = [[label, value]]
function phBoard(content, tiles, auto, unit) {
  const pool = el("div", { class: "dd-pool" }, ...shuffle(tiles.map(([l, v]) => phTile(l, v, unit))));
  return el("div", { class: "dd-board" + (auto ? " dd-auto" : "") }, content, el("div", { class: "dd-pool-label" },
    auto ? "Kachel anklicken: kommt ins nächste freie Feld (von links nach rechts). Ziehen geht auch, antippen oben legt zurück." : "Kacheln ziehen oder antippen, dann Feld wählen"), pool);
}
function phAllFilled(board) { return [...board.querySelectorAll(".dd-slot")].every(s => s.querySelector(".dd-tile")); }

// Text mit _Index und ² → HTML (Index: Zeichenfolge nach _ bis Leerzeichen/Ende)
function phEsc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }
function phFmt(s) { return phEsc(s).replace(/_([A-Za-z0-9äöüÄÖÜ]+)/g, "<sub>$1</sub>"); }
// Einheit → HTML mit echtem Bruchstrich ("kg·m/s²" → kg·m über s²); Teile mit " = " einzeln
function phU(u) {
  return String(u).split(" = ").map(part => {
    const i = part.indexOf("/");
    if (i < 0) return phEsc(part);
    const den = part.slice(i + 1).replace(/^\((.*)\)$/, "$1");
    return `<span class="u-frac"><span class="u-num">${phEsc(part.slice(0, i))}</span><span class="u-den">${phEsc(den)}</span></span>`;
  }).join(" = ");
}

/* ================= Fragetyp "zuordnen" ================= */

function phZuRender(q, cur) {
  const rows = el("div", { class: "dd-rows" }, ...q.paare.map(([l, r]) =>
    el("div", { class: "dd-row" }, el("div", { class: "dd-left", html: phFmt(l) }), phSlot(r, "wide"))));
  const tiles = q.paare.map(([, r]) => [r, r]).concat((q.extra || []).map(x => [x, x]));
  const board = phBoard(rows, tiles);
  cur.board = board;
  return board;
}
function phZuCheck(q, cur, fb) {
  const b = cur.board;
  if (!phAllFilled(b)) return toast("Bitte zuerst alle Felder füllen.") || null;
  let ok = 0;
  const wrong = [];
  b.querySelectorAll(".dd-slot").forEach((s, i) => {
    const t = s.querySelector(".dd-tile"), good = t && t.dataset.v === s.dataset.exp;
    s.classList.add(good ? "ok" : "bad");
    if (good) ok++; else wrong.push(q.paare[i]);
  });
  b.classList.add("locked"); phSelect(null);
  if (wrong.length) fb.push(el("p", { html: "<b>Richtig wäre:</b><br>" + wrong.map(([l, r]) => phFmt(l) + " → " + phFmt(r)).join("<br>") }));
  return ok / q.paare.length;
}

/* ================= Einheiten (Dimensionen kg, m, s) ================= */

const PH_ATOM = { kg: [1, 0, 0], m: [0, 1, 0], s: [0, 0, 1], N: [1, 1, -2], J: [1, 2, -2], W: [1, 2, -3], Pa: [1, -1, -2], rad: [0, 0, 0], "1": [0, 0, 0] };
const PH_SUP = { "²": 2, "³": 3 };
function phDim(u) {
  const out = [0, 0, 0];
  const [num, den] = String(u).replace(/[()]/g, "").split("/");
  [[num, 1], [den, -1]].forEach(([part, sign]) => {
    if (!part) return;
    part.split("·").forEach(a => {
      const m = a.trim().match(/^([A-Za-z]+|1)([²³]?)$/);
      if (!m || !PH_ATOM[m[1]]) return;
      const e = m[2] ? PH_SUP[m[2]] : 1;
      PH_ATOM[m[1]].forEach((x, i) => out[i] += sign * e * x);
    });
  });
  return out;
}
const phDimEq = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
function phDimStr(d) {
  if (d.every(x => Math.abs(x) < 1e-9)) return "1 (dimensionslos)";
  const sup = e => (Math.abs(e) === 1 ? "" : Math.abs(e) === 2 ? "²" : Math.abs(e) === 3 ? "³" : "^" + Math.abs(e));
  const names = ["kg", "m", "s"];
  const up = [], dn = [];
  d.forEach((e, i) => { if (e > 0) up.push(names[i] + sup(e)); else if (e < 0) dn.push(names[i] + sup(e)); });
  let s = (up.join("·") || "1") + (dn.length ? "/" + (dn.length > 1 ? "(" + dn.join("·") + ")" : dn[0]) : "");
  const named = Object.entries({ N: PH_ATOM.N, J: PH_ATOM.J, W: PH_ATOM.W, Pa: PH_ATOM.Pa }).find(([, v]) => phDimEq(v, d));
  return named ? s + " = " + named[0] : s;
}

/* ================= Formeln ================= */

// Symbol → [Einheit, Bedeutung]
const PH_SYM = {
  p: ["kg·m/s", "Impuls"], m: ["kg", "Masse"], v: ["m/s", "Geschwindigkeit"], F: ["N", "Kraft"], "Δp": ["kg·m/s", "Impulsänderung"],
  "Δt": ["s", "Zeitspanne"], a: ["m/s²", "Beschleunigung"], F_G: ["N", "Gewichtskraft"], g: ["m/s²", "Erdbeschleunigung"],
  F_R: ["N", "Reibungskraft"], "μ": ["1", "Reibungszahl"], F_N: ["N", "Normalkraft"], W: ["J", "Arbeit"], s: ["m", "Weg"],
  "cos φ": ["1", "Winkelfaktor"], "sin φ": ["1", "Winkelfaktor"], P: ["W", "Leistung"], E_kin: ["J", "kinetische Energie"],
  "v²": ["m²/s²", "Geschwindigkeit im Quadrat"], E_pot: ["J", "potenzielle Energie"], h: ["m", "Höhe"], E_F: ["J", "Federenergie"],
  D: ["N/m", "Federkonstante"], "x²": ["m²", "Federweg im Quadrat"], F_A: ["N", "Auftriebskraft"], "ρ_Fl": ["kg/m³", "Dichte des Fluids"],
  V: ["m³", "Volumen"], F_L: ["N", "Auftrieb (Lift)"], "ρ": ["kg/m³", "Dichte"], c_L: ["1", "Auftriebsbeiwert"], A: ["m²", "Fläche"],
  F_D: ["N", "Widerstand (Drag)"], c_D: ["1", "Widerstandsbeiwert"], q: ["Pa", "Staudruck"], I_V: ["m³/s", "Volumenstrom"],
  I_m: ["kg/s", "Massenstrom"], F_S: ["N", "Schub"], v_out: ["m/s", "Austrittsgeschwindigkeit"], v_in: ["m/s", "Eintrittsgeschwindigkeit"],
  "Δv": ["m/s", "Geschwindigkeitszuwachs"], c: ["m/s", "Ausströmgeschwindigkeit"], "m₀": ["kg", "Startmasse"], a_r: ["m/s²", "Radialbeschleunigung"],
  r: ["m", "Radius"], "ω": ["1/s", "Winkelgeschwindigkeit (rad/s)"], T: ["s", "Periodendauer"], F_ZF: ["N", "Zentrifugalkraft"],
  "ω²": ["1/s²", "Winkelgeschwindigkeit im Quadrat"], F_C: ["N", "Corioliskraft"], G: ["N·m²/kg²", "Gravitationskonstante"],
  "m₁": ["kg", "Masse 1"], "m₂": ["kg", "Masse 2"], "r²": ["m²", "Abstand im Quadrat"], M: ["N·m", "Drehmoment"],
  L: ["kg·m²/s", "Drehimpuls"], J: ["kg·m²", "Trägheitsmoment"], "α": ["1/s²", "Winkelbeschleunigung (rad/s²)"], E_rot: ["J", "Rotationsenergie"],
  J_MMP: ["kg·m²", "Trägheitsmoment um MMP"], "d²": ["m²", "Achsabstand im Quadrat"], a_t: ["m/s²", "Tangentialbeschleunigung"],
  "θ": ["1", "Winkel (rad)"],
};
const PH_THEMEN = { imp: "Impuls & Kraft", en: "Energie & Leistung", str: "Strömung & Auftrieb", kreis: "Kreisbewegung & Gravitation", rot: "Rotation" };
const PH_FORMELN = [
  { n: "Impuls", t: "imp", f: ["p", "=", "m", "·", "v"] },
  { n: "Impulsbilanz (Newton 2)", t: "imp", f: ["F", "=", { n: ["Δp"], d: ["Δt"] }] },
  { n: "Kraft und Beschleunigung", t: "imp", f: ["F", "=", "m", "·", "a"] },
  { n: "Gewichtskraft", t: "imp", f: ["F_G", "=", "m", "·", "g"] },
  { n: "Gleitreibung", t: "imp", f: ["F_R", "=", "μ", "·", "F_N"] },
  { n: "Arbeit", t: "en", f: ["W", "=", "F", "·", "s", "·", "cos φ"] },
  { n: "Leistung", t: "en", f: ["P", "=", "F", "·", "v"] },
  { n: "Kinetische Energie", t: "en", f: ["E_kin", "=", "½", "·", "m", "·", "v²"] },
  { n: "Potenzielle Energie", t: "en", f: ["E_pot", "=", "m", "·", "g", "·", "h"] },
  { n: "Federenergie", t: "en", f: ["E_F", "=", "½", "·", "D", "·", "x²"] },
  { n: "Statischer Auftrieb", t: "str", f: ["F_A", "=", "ρ_Fl", "·", "V", "·", "g"] },
  { n: "Dynamischer Auftrieb", t: "str", f: ["F_L", "=", "½", "·", "ρ", "·", "v²", "·", "c_L", "·", "A"] },
  { n: "Luftwiderstand", t: "str", f: ["F_D", "=", "½", "·", "ρ", "·", "v²", "·", "c_D", "·", "A"] },
  { n: "Staudruck", t: "str", f: ["q", "=", "½", "·", "ρ", "·", "v²"] },
  { n: "Volumenstrom", t: "str", f: ["I_V", "=", "A", "·", "v"] },
  { n: "Massenstrom", t: "str", f: ["I_m", "=", "ρ", "·", "I_V"] },
  { n: "Ausfluss (Torricelli)", t: "str", f: ["v", "=", "√(", "2", "·", "g", "·", "h", ")"] },
  { n: "Bernoulli", t: "str", u: { p: ["Pa", "statischer Druck"] }, f: ["p", "+", "½", "·", "ρ", "·", "v²", "+", "ρ", "·", "g", "·", "h", "=", "konst."] },
  { n: "Schub Strahltriebwerk", t: "str", f: ["F_S", "=", "I_m", "·", "(", "v_out", "−", "v_in", ")"] },
  { n: "Raketengleichung", t: "imp", f: ["Δv", "=", "c", "·", "ln(", { n: ["m₀"], d: ["m"] }, ")"] },
  { n: "Radialbeschleunigung", t: "kreis", f: ["a_r", "=", { n: ["v²"], d: ["r"] }] },
  { n: "Bahngeschwindigkeit", t: "kreis", f: ["v", "=", "ω", "·", "r"] },
  { n: "Winkelgeschwindigkeit", t: "kreis", f: ["ω", "=", { n: ["2π"], d: ["T"] }] },
  { n: "Zentrifugalkraft", t: "kreis", f: ["F_ZF", "=", "m", "·", "ω²", "·", "r"] },
  { n: "Corioliskraft", t: "kreis", f: ["F_C", "=", "2", "·", "m", "·", "ω", "·", "v"] },
  { n: "Gravitationsgesetz", t: "kreis", f: ["F_G", "=", "G", "·", { n: ["m₁", "·", "m₂"], d: ["r²"] }] },
  { n: "Drehmoment", t: "rot", f: ["M", "=", "r", "·", "F", "·", "sin φ"] },
  { n: "Drehimpuls", t: "rot", f: ["L", "=", "J", "·", "ω"] },
  { n: "Drehimpulsbilanz", t: "rot", f: ["M", "=", "J", "·", "α"] },
  { n: "Rotationsenergie", t: "rot", f: ["E_rot", "=", "½", "·", "J", "·", "ω²"] },
  { n: "Leistung bei Rotation", t: "rot", f: ["P", "=", "M", "·", "ω"] },
  { n: "Trägheitsmoment Punktmasse", t: "rot", f: ["J", "=", "m", "·", "r²"] },
  { n: "Satz von Steiner", t: "rot", f: ["J", "=", "J_MMP", "+", "m", "·", "d²"] },
  { n: "Tangentialbeschleunigung", t: "rot", f: ["a_t", "=", "α", "·", "r"] },
  { n: "Arbeit bei Rotation", t: "rot", f: ["W", "=", "M", "·", "θ"] },
];
const phName = s => s.replace(/ \((rad\/s²?|rad)\)$/, "");
const phIsSym = (F, tok) => typeof tok === "string" && (PH_SYM[tok] || (F.u && F.u[tok]));
const phSymInfo = (F, tok) => (F.u && F.u[tok]) || PH_SYM[tok];
const PH_BREAK = new Set(["=", "+", "−", "(", ")", "√(", "ln("]);

// Formel rendern. mode: "show" | "sym" (Symbole als Felder) | "unit" (Einheiten-Felder unter Symbolen)
// blanks: Set von Symbol-Positionen (Index im flachen Durchlauf), die zu Feldern werden
function phRenderFormel(F, mode, blanks, showUnits) {
  let k = 0, grp = 0;
  const slots = [];
  function tok(t) {
    if (t && typeof t === "object") {
      grp++; const num = el("span", { class: "fx-num" }, ...t.n.map(tok));
      grp++; const den = el("span", { class: "fx-den" }, ...t.d.map(tok)); grp++;
      return el("span", { class: "fx-frac" }, num, den);
    }
    if (PH_BREAK.has(t)) grp++;
    if (!phIsSym(F, t)) return el("span", { class: "fx-op", html: phFmt(t) });
    const idx = k++;
    const info = phSymInfo(F, t);
    if (mode === "sym" && blanks.has(idx)) {
      const s = phSlot(t); s.dataset.grp = grp; slots.push(s);
      return el("span", { class: "fx-sym" }, s);
    }
    if (mode === "unit") {
      const s = phSlot(info[0], "unit"); s.dataset.sym = t; slots.push(s);
      return el("span", { class: "fx-sym col" }, el("span", { class: "fx-s", html: phFmt(t) }), s);
    }
    if (showUnits) return el("span", { class: "fx-sym col fx-box", title: info[1] }, el("span", { class: "fx-s", html: phFmt(t) }),
      el("span", { class: "fx-u", html: phU(info[0]) }), el("span", { class: "fx-name" }, phName(info[1])));
    return el("span", { class: "fx-sym col", title: info[1] }, el("span", { class: "fx-s", html: phFmt(t) }));
  }
  const node = el("div", { class: "fx" }, ...F.f.map(tok));
  return { node, slots };
}
function phSymbols(F) {
  const out = [];
  (function walk(list) { list.forEach(t => { if (t && typeof t === "object") { walk(t.n); walk(t.d); } else if (phIsSym(F, t)) out.push(t); }); })(F.f);
  return out;
}

// Dimension der Formelseiten berechnen (für die Einheitenkontrolle)
function phSides(F) {
  const toks = [];
  (function flat(list) { list.forEach(t => { if (t && typeof t === "object") { toks.push("{"); flat(t.n); toks.push("|"); flat(t.d); toks.push("}"); } else toks.push(t); }); })(F.f);
  let i = 0;
  function term() { // Produkt bis + − = ) | } Ende
    let d = [0, 0, 0];
    while (i < toks.length) {
      const t = toks[i];
      if (["+", "−", "=", ")", "|", "}"].includes(t)) break;
      i++;
      if (t === "{") { const a = sum(); i++; const b = sum(); i++; d = d.map((x, j) => x + a[j] - b[j]); }
      else if (t === "(" || t === "ln(" || t === "√(") { const a = sum(); i++; if (t === "(") d = d.map((x, j) => x + a[j]); if (t === "√(") d = d.map((x, j) => x + a[j] / 2); }
      else if (phIsSym(F, t)) { const u = phDim(phSymInfo(F, t)[0]); d = d.map((x, j) => x + u[j]); }
    }
    return d;
  }
  function sum() { const d = term(); while (toks[i] === "+" || toks[i] === "−") { i++; term(); } return d; }
  const sides = [];
  while (i < toks.length) { sides.push(sum()); if (toks[i] === "=") i++; else break; }
  return sides;
}
function phUnitCheckText(F) {
  const syms = [...new Set(phSymbols(F))];
  const sides = phSides(F);
  const left = sides[0], right = sides[sides.length - 1];
  const rhs = F.f.includes("konst.") ? "jeder Summand: " + phU(phDimStr(left)) : "links " + phU(phDimStr(left)) + " &nbsp;·&nbsp; rechts " + phU(phDimStr(right));
  return `<b>Einheitenkontrolle:</b> ${rhs} ✓`;
}

/* ================= Systematik & Translation/Rotation ================= */

const PH_SYS = [
  ["Freischneiden", "Körper isoliert von allen anderen Körpern aufzeichnen oder Systemgrenzen einzeichnen"],
  ["Kräfte identifizieren", "Körperkräfte und Oberflächenkräfte identifizieren und vektoriell einzeichnen"],
  ["Impulsbilanz vektoriell", "Impulsbilanz in vektorieller Form aufstellen"],
  ["Bezugssystem", "Geeignetes Bezugssystem wählen"],
  ["Vektorkomponenten", "Vektoren im gewählten Bezugssystem in Komponentenform ausdrücken"],
  ["Impulsbilanz Komponentenform", "Impulsbilanzen für die Komponenten aufstellen"],
  ["Randbedingungen", "Eventuelle Rand- oder Zwangsbedingungen einfliessen lassen"],
  ["Lösung", "Resultierendes Gleichungssystem lösen, um die gestellte Frage zu klären"],
];
const PH_SYS_BSP = [
  { titel: "Steigflug", s: [
    "Flugzeug als Punktmasse isoliert zeichnen", "F_G, F_L, F_D und F_S einzeichnen", "dp/dt = F_G + F_L + F_D + F_S",
    "x entlang der Flugbahn, y senkrecht dazu", "F_G = (−m·g·sin γ, −m·g·cos γ)", "x: 0 = F_S − F_D − m·g·sin γ  ·  y: 0 = F_L − m·g·cos γ",
    "v konstant, Schub = 25 % von F_G", "F_L ≈ 117 kN, F_D ≈ 16.4 kN"] },
  { titel: "Crash PKW / LKW", s: [
    "Beide Fahrzeuge zusammen als ein System", "Gewicht und Normalkräfte; Stosskräfte sind innere Kräfte", "Σp vorher = Σp nachher (äussere Kräfte im Stoss ≈ 0)",
    "x nach Osten (PKW), y nach Norden (LKW)", "p_C = M·v_C·(cos α, sin α)", "x: m_P·v_P = M·v_C·cos α  ·  y: m_L·v_L = M·v_C·sin α",
    "verkeilt → gemeinsame Geschwindigkeit v_C; v_C aus der Schleifspur", "v_P und v_L ausrechnen"] },
  { titel: "Klotz mit Reibung", s: [
    "Nur den Klotz zeichnen, Unterlage weglassen", "F_G, Normalkraft F_N, Zugkraft F, Reibung F_R", "dp/dt = F_G + F_N + F + F_R",
    "x horizontal in Zugrichtung, y nach oben", "F_G = (0, −m·g), F_R = (−F_R, 0)", "x: m·dv/dt = F − F_R  ·  y: 0 = F_N − m·g",
    "F_R = μ_G·F_N, erst ab F > μ_H·F_N rutscht er", "v(t) durch Integrieren von (F − F_R)/m"] },
];
const PH_TR = [
  ["Weg s", "Winkel θ"], ["Geschwindigkeit v", "Winkelgeschwindigkeit ω"], ["Beschleunigung a", "Winkelbeschleunigung α"],
  ["Masse m", "Trägheitsmoment J"], ["Kraft F", "Drehmoment M"], ["Impuls p = m·v", "Drehimpuls L = J·ω"],
  ["F = m·a", "M = J·α"], ["E_kin = ½·m·v²", "E_rot = ½·J·ω²"], ["P = F·v", "P = M·ω"], ["W = F·s", "W = M·θ"],
  ["dp/dt = ΣF", "dL/dt = ΣM"], ["[v] = m/s", "[ω] = rad/s"], ["[F] = N", "[M] = N·m"], ["[p] = kg·m/s", "[L] = kg·m²/s"],
  ["[m] = kg", "[J] = kg·m²"], ["[a] = m/s²", "[α] = rad/s²"],
];
const PH_LINK = "Brücke über den Radius: s = r·θ, v = ω·r, a_t = α·r, M = r·F, J = m·r², L = r·p.";

/* ================= Mini-Game ================= */

const PH_MODI = {
  formel: { titel: "Formeln bauen", info: "Symbole an die richtige Stelle ziehen", n: 8 },
  einheit: { titel: "Einheiten", info: "Einheitenkontrolle: unter jedes Symbol die SI-Einheit", n: 8 },
  zeichen: { titel: "Symbol-Blitz", info: "Endlos: Was bedeutet das Formelzeichen? Antworten mit A S D F, 3 Leben, Tempo und Serie geben Punkte", n: 0 },
  sys: { titel: "Systematik", info: "Die 8 Schritte der Impulsbilanz ordnen und anwenden", n: 3 },
  rot: { titel: "Translation ↔ Rotation", info: "Gegenstücke verbinden (v ↔ ω, F ↔ M …)", n: 5 },
};
const PH_MODI_THEMEN = ["formel", "einheit", "zeichen"], PH_MODI_FIX = ["sys", "rot"];
let phMoreOpen = false;   // "Weitere Optionen" bleibt offen, bis ausserhalb geklickt wird
let phOpt = { modus: "formel", stufe: "normal", blitzInv: false, themen: Object.keys(PH_THEMEN), open: {} };
try { phOpt = Object.assign(phOpt, JSON.parse(localStorage.getItem("phOpt") || "{}")); } catch (e) {}
const phSaveOpt = () => { try { localStorage.setItem("phOpt", JSON.stringify(phOpt)); } catch (e) {} };
const phBestKey = (pack, m) => pack.id + ":lab:" + m + (m === "formel" ? ":" + phOpt.stufe : m === "zeichen" ? (phOpt.blitzInv ? ":blitz-inv" : ":blitz") : "");
function phBest(pack, m) { const g = (state.progress._spiele = state.progress._spiele || {}); return g[phBestKey(pack, m)] || null; }

function renderFormelSection(pack) {
  const best = el("div", { class: "muted small" });
  const segs = el("div", { class: "ph-modgrps" });
  const segBtn = k => el("button", {
    class: "seg" + (k === phOpt.modus ? " active" : ""), title: PH_MODI[k].info, onclick: () => { phOpt.modus = k; phSaveOpt(); upd(); } }, PH_MODI[k].titel);
  const richtung = el("div", { class: "variant-switch ph-richtung" });
  function upd() {
    // Gruppe 1 hängt von der Themenauswahl (Weitere Optionen) ab, Gruppe 2 nicht
    segs.replaceChildren(
      el("div", { class: "ph-modgrp" }, el("div", { class: "ph-modgrp-t" }, "Nach Themenauswahl"),
        el("div", { class: "variant-switch" }, ...PH_MODI_THEMEN.map(segBtn))),
      el("div", { class: "ph-modgrp ph-modgrp-fix" }, el("div", { class: "ph-modgrp-t" }, "Immer gleich (ohne Themenauswahl)"),
        el("div", { class: "variant-switch" }, ...PH_MODI_FIX.map(segBtn))));
    const b = phBest(pack, phOpt.modus), M = PH_MODI[phOpt.modus];
    richtung.classList.toggle("hidden", phOpt.modus !== "zeichen");
    richtung.replaceChildren(...[[false, "Zeichen → Name"], [true, "Name → Zeichen (invertiert)"]].map(([v, l]) =>
      el("button", { class: "seg" + (!!phOpt.blitzInv === v ? " active" : ""), onclick: () => { phOpt.blitzInv = v; phSaveOpt(); upd(); } }, l)));
    best.textContent = M.info + " · " + (!b ? "noch nicht gespielt" : phOpt.modus === "zeichen" ? `Rekord ${b.punkte} Punkte (${b.correct} richtig, beste Serie ${b.serie})` : `Bestwert ${b.correct}/${b.n} in ${fmtMs(b.ms)}`);
  }
  upd();
  const stufen = el("div", { class: "variant-switch" }, ...[["leicht", "Leicht"], ["normal", "Normal"]].map(([k, l]) =>
    el("button", { class: "seg" + (phOpt.stufe === k ? " active" : ""), onclick: () => { phOpt.stufe = k; phSaveOpt(); render(); } }, l)));
  const chips = el("div", { class: "z-chips" }, ...Object.entries(PH_THEMEN).map(([k, l]) =>
    el("button", { class: "z-chip" + (phOpt.themen.includes(k) ? " on" : ""), style: "--c:var(--red)", onclick: () => {
      phOpt.themen = phOpt.themen.includes(k) ? phOpt.themen.filter(x => x !== k) : phOpt.themen.concat(k);
      if (!phOpt.themen.length) phOpt.themen = [k];
      phSaveOpt(); render(); } }, el("span", { class: "z-dot" }), l)));
  const body = el("div", { class: "utc-body" },
    el("div", { class: "muted small", style: "margin:0 0 8px" }, "Drag and Drop: Kacheln an den richtigen Ort ziehen (oder antippen und Feld wählen). Ein Punkt pro Aufgabe, wenn sie beim ersten Prüfen stimmt."),
    segs, richtung, el("div", { style: "margin:10px 0 4px" }, best),
    el("div", { class: "btn-row", style: "align-items:flex-start" },
      el("button", { class: "btn", onclick: () => phStart(pack, phOpt.modus) }, "Runde starten"),
      el("details", { class: "z-more", open: phMoreOpen, ontoggle: ev => { phMoreOpen = ev.target.open; } }, el("summary", { class: "btn secondary" }, "Weitere Optionen ▾"),
        el("div", { class: "z-menu", style: "white-space:normal;width:min(520px,80vw)" },
          el("div", { class: "small muted" }, "Schwierigkeit (Formeln bauen): Leicht = ein Teil der Symbole steht schon da, Normal = alle Symbole plus mehr Ablenker"),
          stufen,
          el("div", { class: "small muted", style: "margin-top:6px" }, "Themen (nur für Formeln bauen, Einheiten und Symbol-Blitz)"),
          chips))));
  const box = el("div", { class: "utc-box ph-lab" + (phOpt.open[pack.id] ? " open" : "") });
  const head = el("button", { class: "utc-head", onclick: () => {
    phOpt.open[pack.id] = !phOpt.open[pack.id]; box.classList.toggle("open", !!phOpt.open[pack.id]); phSaveOpt();
  } }, el("span", { class: "utc-chev" }, "▸"), el("span", {}, "Formel-Labor"),
    el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, "Mini-Game · Formeln, Einheiten, Symbol-Blitz, Systematik"));
  box.append(head, body);
  return box;
}

document.addEventListener("pointerdown", e => {
  document.querySelectorAll("details.z-more[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; });
});

function phMakeTasks(modus) {
  const M = PH_MODI[modus];
  if (modus === "sys") {
    const bsp = shuffle(PH_SYS_BSP)[0];
    return [{ k: "sys-ord" }, { k: "sys-desc" }, { k: "sys-bsp", bsp }];
  }
  if (modus === "rot") return Array.from({ length: M.n }, () => ({ k: "rot" }));
  const pool = PH_FORMELN.filter(F => phOpt.themen.includes(F.t));
  return shuffle(pool).slice(0, M.n).map(F => ({ k: modus, F }));
}

function phStart(pack, modus) {
  if (modus === "zeichen") return phBlitzStart(pack);
  const tasks = phMakeTasks(modus);
  state.zgame = { phys: true, pack, modus, tasks, idx: 0, correct: 0, t0: Date.now(), tries: 0, solved: false, done: false };
  render();
}

// Aufgabe aufbauen → { title, hint, board, check(), solution() }
function phBuild(task) {
  if (task.k === "formel" || task.k === "einheit") {
    const F = task.F, syms = phSymbols(F);
    if (task.k === "formel") {
      let blanks = new Set(syms.map((_, i) => i));
      if (phOpt.stufe === "leicht" && syms.length > 2) blanks = new Set(shuffle([...blanks]).slice(0, Math.ceil(syms.length / 2)));
      const { node, slots } = phRenderFormel(F, "sym", blanks);
      const used = new Set(syms);
      const same = shuffle(PH_FORMELN.filter(G => G.t === F.t && G !== F).flatMap(phSymbols).filter(s => !used.has(s)));
      const other = shuffle(Object.keys(PH_SYM).filter(s => !used.has(s)));
      const nDis = phOpt.stufe === "leicht" ? 2 : 3;
      const dis = [...new Set(same.concat(other))].slice(0, nDis);
      const tiles = slots.map(s => [s.dataset.exp, s.dataset.exp]).concat(dis.map(d => [d, d]));
      return { F, title: F.n, hint: "Setze die Symbole ein. Bei Produkten ist die Reihenfolge egal.", board: phBoard(node, tiles),
        check(board) {
          const groups = {};
          slots.forEach(s => (groups[s.dataset.grp] = groups[s.dataset.grp] || []).push(s));
          let all = true;
          Object.values(groups).forEach(gs => {
            const need = gs.map(s => s.dataset.exp);
            gs.forEach(s => {
              const v = s.querySelector(".dd-tile").dataset.v, i = need.indexOf(v);
              if (i >= 0) { need.splice(i, 1); s.classList.add("ok"); } else { s.classList.add("bad"); all = false; }
            });
          });
          return all;
        } };
    }
    const { node, slots } = phRenderFormel(F, "unit");
    const needDims = slots.map(s => phDim(s.dataset.exp));
    const units = ["kg", "m", "s", "N", "J", "W", "Pa", "m/s", "m/s²", "m²", "m³", "kg/m³", "m³/s", "kg/s", "1/s", "1/s²", "kg·m²", "kg·m/s", "N/m", "1", "m²/s²", "kg·m²/s"];
    const dis = shuffle(units.filter(u => !needDims.some(d => phDimEq(d, phDim(u))))).slice(0, 3);
    const tiles = slots.map(s => [s.dataset.exp, s.dataset.exp]).concat(dis.map(u => [u, u]));
    return { F, title: F.n + " · Einheiten", hint: "Klicke die SI-Einheiten der Reihe nach an (von links nach rechts) oder ziehe sie unter das Symbol. Dimensionslose Grössen haben die Einheit 1.", board: phBoard(node, tiles, true, true),
      check() {
        let all = true;
        slots.forEach(s => { const ok = phDimEq(phDim(s.querySelector(".dd-tile").dataset.v), phDim(s.dataset.exp)); s.classList.add(ok ? "ok" : "bad"); all = all && ok; });
        return all;
      } };
  }
  if (task.k.startsWith("sys")) {
    let rows, tiles, title, hint;
    if (task.k === "sys-ord") {
      title = "Systematik: Reihenfolge"; hint = "Bringe die 8 Schritte der Impulsbilanz in die richtige Reihenfolge.";
      rows = PH_SYS.map(([n], i) => [`Schritt ${i + 1}`, n]);
    } else if (task.k === "sys-desc") {
      title = "Systematik: Was gehört wozu?"; hint = "Ordne jedem Schritt die passende Beschreibung zu.";
      rows = PH_SYS.map(([n, d]) => [d, n]);
    } else {
      title = "Systematik am Beispiel: " + task.bsp.titel; hint = "Zu welchem Schritt gehört der konkrete Arbeitsschritt?";
      rows = task.bsp.s.map((s, i) => [s, PH_SYS[i][0]]);
    }
    tiles = rows.map(([, r]) => [r, r]);
    const slots = [];
    const content = el("div", { class: "dd-rows" }, ...rows.map(([l, r]) => { const s = phSlot(r, "wide"); slots.push(s);
      return el("div", { class: "dd-row" }, el("div", { class: "dd-left", html: phFmt(l) }), s); }));
    return { title, hint, board: phBoard(content, tiles), rows,
      check() { let all = true; slots.forEach(s => { const ok = s.querySelector(".dd-tile").dataset.v === s.dataset.exp; s.classList.add(ok ? "ok" : "bad"); all = all && ok; }); return all; } };
  }
  // Translation ↔ Rotation
  const pick = shuffle(PH_TR).slice(0, 5);
  const rest = PH_TR.filter(p => !pick.includes(p));
  const dis = shuffle(rest).slice(0, 2).map(p => p[1]);
  const slots = [];
  const content = el("div", { class: "dd-rows" }, ...pick.map(([l, r]) => { const s = phSlot(r, "wide"); slots.push(s);
    return el("div", { class: "dd-row" }, el("div", { class: "dd-left", html: phFmt(l) }), s); }));
  return { title: "Translation ↔ Rotation", hint: "Verbinde jede Grösse oder Formel der Translation mit ihrem Gegenstück in der Rotation.",
    board: phBoard(content, pick.map(p => [p[1], p[1]]).concat(dis.map(d => [d, d]))), rows: pick,
    check() { let all = true; slots.forEach(s => { const ok = s.querySelector(".dd-tile").dataset.v === s.dataset.exp; s.classList.add(ok ? "ok" : "bad"); all = all && ok; }); return all; } };
}

function phExplain(g, task, cur) {
  if (task.F) return el("div", {}, el("div", { class: "fx-solved" }, phRenderFormel(task.F, "show", null, true).node),
    el("p", { class: "small", html: phUnitCheckText(task.F) }));
  if (task.k === "rot") return el("p", {}, PH_LINK);
  if (task.k === "sys-bsp" || task.k === "sys-ord") return el("p", { class: "small" }, "Merkhilfe: erst Bild (1 Freischneiden, 2 Kräfte), dann Bilanz allgemein (3), dann Koordinaten (4 Bezugssystem, 5 Komponenten, 6 Bilanz pro Achse), dann Zusatzwissen (7) und rechnen (8).");
  return null;
}

function phSolve(cur) {
  // Lösung zeigen: richtige Kacheln in die Felder legen
  const b = cur.board;
  b.querySelectorAll(".dd-slot .dd-tile").forEach(t => b.querySelector(".dd-pool").append(t));
  b.querySelectorAll(".dd-slot").forEach(s => {
    const pool = [...b.querySelectorAll(".dd-pool .dd-tile")];
    const t = pool.find(t => t.dataset.v === s.dataset.exp) || pool.find(t => phDimEq(phDim(t.dataset.v), phDim(s.dataset.exp)));
    if (t) s.append(t);
    s.classList.add("filled", "ok");
  });
}

function renderPGame() {
  const g = state.zgame, task = g.tasks[g.idx];
  if (g.blitz) return g.done ? phBlitzResult() : phBlitzRender();
  if (g.done) return phResult();
  if (!g.cur || g.cur.task !== task) g.cur = Object.assign(phBuild(task), { task });
  const cur = g.cur;
  const fb = el("div");
  const checkBtn = el("button", { class: "btn" }, "Prüfen");
  const solveBtn = el("button", { class: "btn secondary" }, "Lösung zeigen");
  const nextBtn = el("button", { class: "btn hidden" }, g.idx === g.tasks.length - 1 ? "Auswertung" : "Weiter");
  function done(ok, shown) {
    g.solved = true; cur.board.classList.add("locked"); phSelect(null);
    if (ok && !g.tries) { g.correct++; const c = document.getElementById("ph-ok"); if (c) c.textContent = "✓ " + g.correct; }
    checkBtn.classList.add("hidden"); solveBtn.classList.add("hidden"); nextBtn.classList.remove("hidden");
    fb.replaceChildren(el("div", { class: "feedback" },
      el("h3", { class: ok && !g.tries ? "verdict-ok" : shown ? "verdict-bad" : "verdict-mid" }, ok && !g.tries ? "Richtig!" : shown ? "Lösung" : "Richtig (im " + (g.tries + 1) + ". Versuch)"),
      phExplain(g, task, cur), el("div", { class: "btn-row" }, nextBtn)));
    nextBtn.focus();
  }
  checkBtn.onclick = () => {
    if (!phAllFilled(cur.board)) return toast("Bitte zuerst alle Felder füllen.");
    if (cur.check(cur.board)) done(true);
    else { g.tries++; toast("Noch nicht ganz: rote Felder korrigieren und nochmals prüfen."); }
  };
  solveBtn.onclick = () => { phSolve(cur); g.tries++; done(false, true); };
  nextBtn.onclick = () => {
    g.idx++; g.tries = 0; g.solved = false; g.cur = null;
    if (g.idx >= g.tasks.length) { g.done = true; g.ms = Date.now() - g.t0; phSaveBest(g); }
    render();
  };
  cur.board._onChange = () => {};
  const timer = el("div", { class: "muted small" }, fmtMs(Date.now() - g.t0));
  nqnTick(timer, () => fmtMs(Date.now() - g.t0), 1000);
  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => { state.zgame = null; render(); }, title: "Abbrechen" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${(g.idx / g.tasks.length) * 100}%` })),
      el("div", { class: "muted small" }, `${g.idx + 1} / ${g.tasks.length}`), timer,
      el("div", { class: "muted small", id: "ph-ok" }, `✓ ${g.correct}`)),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card ph-q" }, el("div", { class: "q-meta" }, "Formel-Labor · " + PH_MODI[g.modus].titel), cur.title,
        el("div", { class: "ph-hint" }, cur.hint)),
      el("div", { class: "a-card" }, cur.board)),
    el("div", { class: "btn-row", style: "margin-left:90px" }, checkBtn, solveBtn),
    fb));
}

function phSaveBest(g) {
  const all = (state.progress._spiele = state.progress._spiele || {});
  const key = phBestKey(g.pack, g.modus), b = all[key];
  if (g.blitz) {
    g.rec = !b || g.punkte > b.punkte;
    if (g.rec) { all[key] = { punkte: g.punkte, correct: g.correct, serie: g.bestSerie, ms: g.ms, ts: Date.now() }; saveProgress(); }
    return;
  }
  g.rec = !b || g.correct > b.correct || (g.correct === b.correct && g.ms < b.ms);
  if (g.rec) { all[key] = { correct: g.correct, n: g.tasks.length, ms: g.ms, ts: Date.now() }; saveProgress(); }
}
function phResult() {
  const g = state.zgame;
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, "Formel-Labor · " + PH_MODI[g.modus].titel),
    el("div", { class: "ph-geschafft" }, "Geschafft in " + fmtMs(g.ms) + "!",
      el("span", {}, `${g.correct} von ${g.tasks.length} auf Anhieb richtig`)),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, `${g.correct}/${g.tasks.length}`), el("span", {}, "auf Anhieb richtig")),
      el("div", { class: "stat" }, el("b", {}, fmtMs(g.ms)), el("span", {}, "Zeit"))),
    g.rec ? el("p", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => phStart(g.pack, g.modus) }, "Nochmal"),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; render(); } }, "Zur Übersicht"))));
}

// Das Formel-Labor nutzt state.zgame (wird überall beim Tab-Wechsel zurückgesetzt)
const phOrigRenderZGame = renderZGame;
renderZGame = function () { return state.zgame && state.zgame.phys ? renderPGame() : phOrigRenderZGame(); };

/* ================= Probeprüfung mit zufälligen Aufgaben ================= */

function phStartZufall(pack) {
  const n = pack.pruefung_zufall;
  const all = blocksOf(pack).map((b, bi) => ({ b, bi }));
  const pick = shuffle(all).slice(0, n);
  startSession(pack, pick.flatMap(({ b, bi }) => b.fragen.map(q => ({ block: b, bi, q }))), `${typeof variantName === "function" ? variantName(pack, "probe") : "Probeprüfung"} (${n} Aufgaben)`);
}

/* ================= Symbol-Blitz (Endlos, Tasten A S D F) ================= */
// Ein Formelzeichen pro Frage, 4 Bedeutungen zur Wahl. 3 Leben. Punkte: 100 + Tempo-Bonus (bis 100),
// mal Serien-Faktor (+10 % pro richtige Antwort in Folge, max. x3). XP kommen über gameify (pro richtige Antwort + Abschluss).
const PH_BK = [["KeyA", "A"], ["KeyS", "S"], ["KeyD", "D"], ["KeyF", "F"]];
const PH_LEBEN = 3;
function phZeichenPool() {
  const seen = new Set(), syms = [];
  PH_FORMELN.filter(F => phOpt.themen.includes(F.t)).forEach(F => phSymbols(F).forEach(s => {
    const info = phSymInfo(F, s), name = phName(info[1]);
    if (/[²³]$/.test(s) || /^(cos|sin) /.test(s) || seen.has(s) || syms.some(x => x.name === name)) return;
    seen.add(s); syms.push({ s, u: info[0], name, t: F.t });
  }));
  return syms;
}
function phBlitzStart(pack) {
  const pool = phZeichenPool();
  state.session = null; state.fc = null; state.learn = null;
  state.zgame = { phys: true, blitz: true, inv: !!phOpt.blitzInv, pack, modus: "zeichen", pool, tasks: [], idx: 0, correct: 0, punkte: 0, serie: 0, bestSerie: 0,
    leben: PH_LEBEN, fehler: [], t0: Date.now(), done: false };
  phBlitzNext(state.zgame);
  if (document.activeElement) document.activeElement.blur();
  render();
}
function phBlitzNext(g) {
  // nicht dasselbe Zeichen wie in den letzten 4 Fragen; falsch beantwortete kommen öfter
  const recent = new Set(g.tasks.slice(-4).map(t => t.item.s));
  const cand = g.pool.filter(x => !recent.has(x.s));
  const w = cand.map(x => 1 + 2 * g.fehler.filter(f => f.item === x).length);
  let r = Math.random() * w.reduce((a, b) => a + b, 0), item = cand[cand.length - 1];
  for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) { item = cand[i]; break; } }
  // Ablenker: bevorzugt gleiches Thema, sonst beliebig
  const same = shuffle(g.pool.filter(x => x !== item && x.t === item.t)), other = shuffle(g.pool.filter(x => x !== item && x.t !== item.t));
  const opts = shuffle([item].concat(same.concat(other).slice(0, 3)));
  g.cur = { item, opts, t: Date.now() };
}
function phBlitzAnswer(i) {
  const g = state.zgame;
  if (!g || !g.blitz || g.done || g.over || !g.cur || !g.cur.opts[i]) return;
  const { item, opts, t } = g.cur, ok = opts[i] === item, dt = Date.now() - t;
  g.tasks.push({ item, ok });
  if (ok) {
    g.serie++; g.bestSerie = Math.max(g.bestSerie, g.serie);
    const tempo = Math.round(100 * Math.max(0, Math.min(1, (6000 - dt) / 4500)));
    const faktor = Math.min(3, 1 + 0.1 * (g.serie - 1));
    const p = Math.round((100 + tempo) * faktor);
    g.punkte += p; g.correct++;
    g.last = { ok: true, p, tempo, faktor };
  } else {
    g.serie = 0; g.leben--;
    g.fehler.push({ item, mine: opts[i] });
    g.last = { ok: false, item, mine: opts[i] };
  }
  g.flash = ok ? "ok" : "bad";
  g.idx++;
  if (g.leben <= 0) {
    // Spielende deutlich zeigen: Bildschirm rot, "Game Over" mit der richtigen Antwort, dann Auswertung
    g.over = true; g.ms = Date.now() - g.t0;
    render();
    setTimeout(() => { if (state.zgame !== g) return; g.done = true; phSaveBest(g); render(); }, 2200);
    return;
  }
  phBlitzNext(g);
  render();
}
function phBlitzRender() {
  const g = state.zgame, { item, opts } = g.cur;
  const card = el("div", { class: "p1-typ-card ph-blitz-card" + (g.flash ? " p1-flash-" + g.flash : "") },
    g.inv ? el("div", { class: "ph-blitz-name" }, item.name) : el("div", { class: "ph-blitz-sym", html: phFmt(item.s) }),
    g.inv ? null : el("div", { class: "ph-blitz-u", html: "Einheit: " + phU(item.u) }));
  g.flash = null;
  const L = g.last;
  const last = !L ? el("div", { class: "p1-last muted small" }, " ")
    : L.ok ? el("div", { class: "p1-last" }, el("span", { class: "verdict-ok" }, `+${L.p} `),
      el("span", { class: "muted small" }, `(100 + ${L.tempo} Tempo) × ${L.faktor.toFixed(1).replace(".", ",")} Serie`))
    : el("div", { class: "p1-last" }, el("span", { class: "verdict-bad" }, "✗ "), el("span", { html: phFmt(L.item.s) }), ` = ${L.item.name} [`, el("span", { html: phU(L.item.u) }), "] (du: ",
      g.inv ? el("span", { html: phFmt(L.mine.s) }) : L.mine.name, ")");
  const herzen = "❤".repeat(g.leben) + "♡".repeat(Math.max(0, PH_LEBEN - g.leben));
  const over = g.over ? el("div", { class: "ph-over" }, el("div", { class: "ph-over-box" },
    el("div", { class: "ph-over-t" }, "GAME OVER"),
    el("div", { class: "ph-over-herz" }, "♡ ♡ ♡"),
    el("div", { class: "ph-over-a" }, "Richtig wäre: ", el("span", { class: "fx-s", html: phFmt(L.item.s) }), " = " + L.item.name),
    el("div", { class: "ph-over-p" }, g.punkte + " Punkte"))) : null;
  main().replaceChildren(el("div", { class: "wrap p1-game" + (g.over ? " ph-shake" : "") }, over,
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => { state.zgame = null; render(); }, title: "Abbrechen" }, "✕"),
      el("div", { class: "ph-blitz-stat" }, el("b", {}, g.punkte), el("span", {}, "Punkte")),
      el("div", { class: "ph-blitz-stat" }, el("b", {}, "×" + Math.min(3, 1 + 0.1 * g.serie).toFixed(1).replace(".", ",")), el("span", {}, `Serie ${g.serie}`)),
      el("div", { class: "ph-blitz-stat" }, el("b", {}, g.correct), el("span", {}, "richtig")),
      el("div", { class: "ph-blitz-leben", title: "Leben" }, herzen)),
    el("div", { class: "muted small p1-frage" }, (g.inv ? "Welches Formelzeichen gehört zu dieser Grösse?" : "Was bedeutet das Formelzeichen?") + " Taste A, S, D oder F (oder anklicken)"),
    card, last,
    el("div", { class: "ph-blitz-keys" }, opts.map((o, i) => el("button", { class: "p1-key ph-blitz-key", onclick: ev => { ev.currentTarget.blur(); phBlitzAnswer(i); } },
      el("b", {}, PH_BK[i][1]), g.inv ? el("span", { class: "ph-blitz-optsym", html: phFmt(o.s) }) : el("span", {}, o.name))))));
}
function phBlitzResult() {
  const g = state.zgame;
  // jeder Fehler einzeln (auch wenn dasselbe Zeichen mehrmals verwechselt wurde), mit der eigenen Antwort
  const fehler = g.fehler;
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, "Formel-Labor · Symbol-Blitz" + (g.inv ? " (invertiert)" : "")),
    el("div", { class: "ph-geschafft" }, g.punkte + " Punkte", el("span", {}, `${g.correct} richtig · beste Serie ${g.bestSerie} · ${fmtMs(g.ms)}`)),
    g.rec ? el("p", { class: "verdict-ok" }, "Neuer Rekord!") : null,
    fehler.length ? el("div", { class: "an1-card" }, el("h2", {}, "Das hast du verwechselt"),
      el("div", { class: "ph-legende" }, ...fehler.map(({ item: x, mine }, i) => el("div", { class: "ph-leg-row ph-leg-err" },
        el("span", { class: "muted small" }, (i + 1) + "."),
        el("span", { class: "fx-s", html: phFmt(x.s) }), el("span", {}, x.name,
          el("span", { class: "muted small", html: " &nbsp;· du: " + (g.inv ? phFmt(mine.s) + " (" + phEsc(mine.name) + ")" : phEsc(mine.name) + " (" + phFmt(mine.s) + ")") })),
        el("span", { class: "ph-leg-u", html: phU(x.u) }))))) : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => phBlitzStart(g.pack) }, "Nochmal (Leertaste)"),
      el("button", { class: "btn secondary", onclick: () => { state.zgame = null; render(); } }, "Zur Übersicht"))));
}
document.addEventListener("keydown", e => {
  const g = state.zgame;
  if (!g || !g.blitz || state.session || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
  if (g.over && !g.done) { e.preventDefault(); return; }
  if (g.done) { if (e.code === "Space" && Date.now() - g.t0 - g.ms > 600) { e.preventDefault(); phBlitzStart(g.pack); } return; }
  const i = PH_BK.findIndex(([c]) => c === e.code);
  if (i >= 0) { e.preventDefault(); phBlitzAnswer(i); }
});
