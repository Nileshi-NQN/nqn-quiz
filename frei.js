/* NQN-Quiz – Freiheiten der Luft (AvLaw)
 * Aktiv per Paket-Feld "spiele": ["freiheiten"].
 * Mini-Game im Multiple-Choice-Stil mit Pfeilgrafiken (Heimatstaat, Staat B, Staat C).
 * Inhalt: Skript Aviation Law HS26, S. 80–81 (Verkehrsfreiheiten).
 */
"use strict";

const FREI = [
  null,
  { name: "Überflugsrecht", def: "Das Hoheitsgebiet eines anderen Vertragsstaates ohne Landung überfliegen.", bsp: "Zürich – London über Frankreich" },
  { name: "Technische Landung", def: "Im anderen Vertragsstaat zu nichtgewerblichen Zwecken landen, z.B. Tanken oder Reparatur (technische Rechte).", bsp: "Tankstopp in Shannon (Irland)" },
  { name: "Direktverkehr Heimat → Ausland", def: "Fluggäste, Fracht und Post vom Heimatstaat in einen anderen Vertragsstaat befördern.", bsp: "Zürich – Rom" },
  { name: "Direktverkehr Ausland → Heimat", def: "Fluggäste, Fracht und Post im anderen Vertragsstaat aufnehmen und in den Heimatstaat befördern.", bsp: "Rom – Zürich" },
  { name: "Unterwegsverkehr", def: "Fluggäste, Fracht und Post zwischen dem anderen Vertragsstaat und einem Drittstaat befördern, auf einem Flug ab/zum Heimatstaat.", bsp: "Zürich – São Paulo – Santiago de Chile" },
  { name: "Transitverkehr", def: "Verkehr aus einem anderen Staat über den Heimatstaat in einen Drittstaat (Kombination 3. und 4. Freiheit).", bsp: "Los Angeles – Zürich – Tel Aviv" },
  { name: "Exterritorialverkehr", def: "Verkehr zwischen zwei anderen Staaten, ohne dass der Flug den Heimatstaat berührt.", bsp: "Atlanta – Mexico" },
  { name: "Kabotage", def: "Verkehr innerhalb eines anderen Staates, im Rahmen eines Fluges, der im Heimatstaat beginnt oder endet.", bsp: "Zürich – New York – Los Angeles" },
  { name: "Stand-alone-Kabotage", def: "Verkehr innerhalb eines anderen Staates, ganz ohne Berührung des Heimatstaates.", bsp: "New York – Los Angeles" },
];
const FREI_NAH = { 1: [2, 3, 7], 2: [1, 3, 5], 3: [4, 5, 6], 4: [3, 6, 5], 5: [6, 7, 8], 6: [5, 7, 4], 7: [5, 6, 9], 8: [9, 5, 7], 9: [8, 7, 6] };
const FREI_QUELLE = "Skript Aviation Law HS 2026, S. 80–81 (Verkehrsfreiheiten)";
const FREI_MODI = {
  mix: { titel: "Gemischt", info: "Alle Aufgabentypen durcheinander" },
  bild: { titel: "Grafik → Freiheit", info: "Pfeilgrafik sehen, Freiheit nennen" },
  waehle: { titel: "Freiheit → Grafik", info: "Die passende Pfeilgrafik wählen" },
  beispiel: { titel: "Beispiele", info: "Konkrete Flüge einordnen" },
};

// Konkrete Beispiele (inkl. der Skript-Beispiele)
const FREI_BSP = {
  1: ["SWISS fliegt von Zürich nach London und überfliegt dabei Frankreich, ohne dort zu landen. Welche Freiheit braucht SWISS von Frankreich?",
      "Lufthansa fliegt von Frankfurt nach Rom und überquert die Schweiz ohne Zwischenlandung. Welche Freiheit gewährt die Schweiz?",
      "Air India fliegt Delhi – London und überfliegt mehrere Staaten, ohne zu landen. Um welche Freiheit geht es gegenüber diesen Staaten?"],
  2: ["Ein Frachtflug von Cargolux (Luxemburg) nach Chicago landet in Island nur zum Tanken. Es wird nichts ein- oder ausgeladen.",
      "Ein SWISS-Flug Zürich – Singapur muss wegen eines technischen Problems in Istanbul zwischenlanden. Niemand steigt ein oder aus.",
      "Ein Flug von Moskau nach Havanna landet in Shannon (Irland) nur zum Auftanken."],
  3: ["SWISS fliegt Passagiere von Zürich nach Rom.",
      "Lufthansa fliegt Passagiere von Frankfurt nach Zürich.",
      "Edelweiss fliegt Feriengäste von Zürich nach Palma de Mallorca."],
  4: ["SWISS fliegt Passagiere von Rom nach Zürich.",
      "Lufthansa bringt Passagiere von Zürich nach Frankfurt.",
      "Edelweiss holt Feriengäste in Palma de Mallorca ab und fliegt sie nach Zürich."],
  5: ["SWISS fliegt Zürich – São Paulo – Santiago de Chile und befördert auch Passagiere von São Paulo nach Santiago.",
      "Singapore Airlines fliegt Singapur – Frankfurt – New York und verkauft auch Tickets Frankfurt – New York.",
      "Emirates fliegt Dubai – Mailand – New York und nimmt in Mailand Passagiere nach New York auf."],
  6: ["SWISS bringt Passagiere von Los Angeles via Zürich nach Tel Aviv.",
      "Emirates fliegt Passagiere von London via Dubai nach Bangkok.",
      "Turkish Airlines befördert Passagiere von Zürich über Istanbul nach Tokio."],
  7: ["Eine Schweizer Airline fliegt Passagiere von Atlanta nach Mexiko-Stadt, ohne dass der Flug in der Schweiz beginnt oder endet.",
      "Ryanair (Irland) fliegt Passagiere von Mailand nach Barcelona, ohne Bezug zu Irland.",
      "Eine Schweizer Charter-Airline fliegt Passagiere von Berlin nach Teneriffa."],
  8: ["SWISS fliegt Zürich – New York – Los Angeles und nimmt in New York auch Passagiere nach Los Angeles auf.",
      "Lufthansa fliegt Frankfurt – Zürich – Genf und verkauft auch Tickets Zürich – Genf.",
      "Edelweiss fliegt Zürich – Rom – Palermo und befördert auch Passagiere von Rom nach Palermo."],
  9: ["SWISS fliegt Passagiere von New York nach Los Angeles, ohne Verbindung zur Schweiz.",
      "Lufthansa bietet einen eigenständigen Inlandflug Zürich – Genf an.",
      "Eine Schweizer Airline fliegt innerhalb Italiens von Mailand nach Neapel."],
};

/* ---------------- Pfeilgrafiken ---------------- */

let freiSvgN = 0;
function freiSvg(n) {
  const id = "fa" + (++freiSvgN);
  const DARK = "#1d2230", GREY = "#8c8c8c";
  const Y = 64, L = 62, M = 190, R = 318, BW = 84, BH = 58;
  let s = "";
  const land = (cx, label, home, faded) =>
    s += `<g opacity="${faded ? .45 : 1}"><rect x="${cx - BW / 2}" y="${Y - BH / 2}" width="${BW}" height="${BH}" rx="12" fill="${home ? "#fbdcc4" : "#e9e9e9"}" stroke="${home ? "#f08a3c" : "#9a9a9a"}" stroke-width="2"/>` +
      `<text x="${cx}" y="${Y + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#333">${label}</text></g>`;
  const arrow = (x1, x2, kind, h = 0, y = Y) => {
    const st = kind === "recht" ? `stroke="${DARK}" stroke-width="4"` : kind === "leer" ? `stroke="${GREY}" stroke-width="2.5" stroke-dasharray="7 5"` : `stroke="${GREY}" stroke-width="2.5"`;
    const mk = kind === "recht" ? id + "d" : id + "g";
    s += `<path d="M${x1} ${y} Q${(x1 + x2) / 2} ${y - h} ${x2} ${y}" fill="none" ${st} marker-end="url(#${mk})"/>`;
  };
  const e = 3; // Abstand zum Rand
  const rOf = cx => cx + BW / 2 + e, lOf = cx => cx - BW / 2 - e;
  switch (n) {
    case 1: land(L, "Heimat", true); land(M, "Staat B"); land(R, "Staat C");
      arrow(L, R, "recht", 52, Y - BH / 2 - 2); break;
    case 2: land(L, "Heimat", true); land(M, "Staat B"); land(R, "Staat C");
      arrow(rOf(L), lOf(M), "leer", 14); arrow(rOf(M), lOf(R), "leer", 14);
      s += `<text x="${M}" y="${Y - BH / 2 - 8}" text-anchor="middle" font-size="18">⛽</text>`; break;
    case 3: land(L, "Heimat", true); land(R, "Staat B");
      arrow(rOf(L), lOf(R), "recht", 26); break;
    case 4: land(L, "Heimat", true); land(R, "Staat B");
      arrow(lOf(R), rOf(L), "recht", 26); break;
    case 5: land(L, "Heimat", true); land(M, "Staat B"); land(R, "Staat C");
      arrow(rOf(L), lOf(M), "eigen", 12); arrow(rOf(M), lOf(R), "recht", 12); break;
    case 6: land(L, "Staat B"); land(M, "Heimat", true); land(R, "Staat C");
      arrow(rOf(L), lOf(M), "recht", 12); arrow(rOf(M), lOf(R), "recht", 12); break;
    case 7: land(L, "Heimat", true, true); land(M, "Staat B"); land(R, "Staat C");
      arrow(rOf(M), lOf(R), "recht", 12); break;
    case 8: case 9: {
      land(L, "Heimat", true, n === 9);
      const x0 = M - BW / 2, x1 = R + BW / 2;
      s += `<rect x="${x0}" y="${Y - BH / 2 - 6}" width="${x1 - x0}" height="${BH + 12}" rx="14" fill="#e9e9e9" stroke="#9a9a9a" stroke-width="2"/>` +
        `<text x="${x0 + 10}" y="${Y - BH / 2 + 10}" font-size="12" font-weight="700" fill="#333">Staat B</text>`;
      const c1 = M - 8, c2 = R + 8;
      s += `<circle cx="${c1}" cy="${Y + 8}" r="6" fill="#555"/><circle cx="${c2}" cy="${Y + 8}" r="6" fill="#555"/>`;
      if (n === 8) arrow(rOf(L), c1 - 9, "eigen", 26, Y + 8);
      arrow(c1 + 9, c2 - 9, "recht", 26, Y + 8); break;
    }
  }
  const lg = 136;
  const legend = `<g font-size="10.5" fill="#555">` +
    `<line x1="14" y1="${lg}" x2="40" y2="${lg}" stroke="${DARK}" stroke-width="4"/><text x="46" y="${lg + 4}">Verkehrsrecht</text>` +
    `<line x1="140" y1="${lg}" x2="166" y2="${lg}" stroke="${GREY}" stroke-width="2.5"/><text x="172" y="${lg + 4}">übriger Flug</text>` +
    `<line x1="256" y1="${lg}" x2="282" y2="${lg}" stroke="${GREY}" stroke-width="2.5" stroke-dasharray="6 4"/><text x="288" y="${lg + 4}">ohne Passagiere</text></g>`;
  const defs = `<defs><marker id="${id}d" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${DARK}"/></marker>` +
    `<marker id="${id}g" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${GREY}"/></marker></defs>`;
  return `<svg class="frei-svg" viewBox="0 0 380 148" xmlns="http://www.w3.org/2000/svg" role="img">${defs}${s}${legend}</svg>`;
}

/* ---------------- Aufgaben ---------------- */

const freiLabel = n => `${n}. Freiheit – ${FREI[n].name}`;
function freiDistr(n) {
  const near = shuffled(FREI_NAH[n]).slice(0, 2);
  const rest = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => x !== n && !near.includes(x)));
  return near.concat(rest[0]);
}
// Häufige Verwechslungen: worin sich die beiden Freiheiten unterscheiden
const FREI_DIFF = {
  "1-2": "Bei der 1. Freiheit wird nur überflogen. Bei der 2. landet das Flugzeug, aber nur technisch (Tanken, Reparatur), ohne Passagiere aufzunehmen oder abzusetzen.",
  "1-3": "Bei der 1. wird nur überflogen, ohne Landung. Die 3. befördert zahlende Passagiere, Fracht und Post vom Heimatstaat ins Ausland.",
  "1-7": "Bei der 1. wird ein fremdes Land nur überflogen, ohne Landung. Bei der 7. werden Passagiere zwischen zwei fremden Staaten befördert, ohne dass der Flug den Heimatstaat berührt.",
  "2-3": "Die 2. ist nur eine technische Landung ohne Verkehr. Die 3. befördert zahlende Passagiere, Fracht und Post vom Heimatstaat ins Ausland.",
  "2-5": "Die 2. ist nur eine technische Landung ohne Verkehr. Bei der 5. werden im fremden Staat Passagiere aufgenommen oder abgesetzt und in einen Drittstaat weiterbefördert.",
  "3-4": "Es kommt auf die Richtung an: Die 3. geht vom Heimatstaat ins Ausland, die 4. vom Ausland in den Heimatstaat.",
  "3-5": "Die 3. verbindet nur Heimatstaat und ein Ausland. Die 5. braucht einen Drittstaat: Verkehr zwischen Ausland und Drittstaat auf einem Flug, der im Heimatstaat beginnt oder endet.",
  "4-5": "Die 4. verbindet nur Ausland und Heimatstaat. Die 5. braucht einen Drittstaat: Verkehr zwischen Ausland und Drittstaat auf einem Flug, der im Heimatstaat beginnt oder endet.",
  "3-6": "Die 6. ist die Kombination aus 4. und 3.: Ausland → Heimatstaat → Drittstaat, der Heimatstaat liegt in der Mitte. Die 3. allein ist nur Heimatstaat → Ausland.",
  "4-6": "Die 6. ist die Kombination aus 4. und 3.: Ausland → Heimatstaat → Drittstaat, der Heimatstaat liegt in der Mitte. Die 4. allein ist nur Ausland → Heimatstaat.",
  "5-6": "Wo liegt der Heimatstaat? Bei der 5. am Anfang oder Ende der Route, der Verkehr läuft danach zwischen zwei fremden Staaten weiter (Zürich – São Paulo – Santiago). Bei der 6. liegt er in der Mitte (Los Angeles – Zürich – Tel Aviv).",
  "5-7": "Bei der 5. beginnt oder endet der Flug im Heimatstaat. Bei der 7. berührt der Flug den Heimatstaat gar nicht (Atlanta – Mexico mit einer Schweizer Airline).",
  "6-7": "Bei der 6. führt die Route über den Heimatstaat. Bei der 7. berührt der Flug den Heimatstaat gar nicht.",
  "5-8": "Die 5. befördert zwischen zwei verschiedenen fremden Staaten. Die 8. (Kabotage) befördert innerhalb eines einzigen fremden Staates.",
  "7-8": "Die 7. verbindet zwei verschiedene fremde Staaten. Die 8. bleibt innerhalb eines fremden Staates und ist Teil eines Fluges ab oder zum Heimatstaat.",
  "7-9": "Die 7. verbindet zwei verschiedene fremde Staaten. Die 9. bleibt innerhalb eines einzigen fremden Staates.",
  "6-9": "Bei der 6. führt die Route über den Heimatstaat in einen Drittstaat. Die 9. ist reiner Inlandverkehr in einem fremden Staat, ganz ohne Heimatstaat.",
  "8-9": "Beides ist Verkehr innerhalb eines fremden Staates. Die 8. gehört zu einem Flug ab oder zum Heimatstaat (Zürich – New York – Los Angeles), die 9. findet ganz ohne Heimatstaat statt (New York – Los Angeles).",
};
function freiDiff(mine, n) {
  const k = Math.min(mine, n) + "-" + Math.max(mine, n);
  return `Du hast die ${mine}. Freiheit (${FREI[mine].name}) gewählt. ` + (FREI_DIFF[k] || `Die ${mine}. Freiheit heisst: ${FREI[mine].def}`);
}
function freiErkl(n) { return `${n}. Freiheit (${FREI[n].name}): ${FREI[n].def} Beispiel aus dem Skript: ${FREI[n].bsp}.`; }
function freiQ(id, frage, n, extra = {}) {
  const nums = shuffled([n, ...freiDistr(n)]);
  return Object.assign({
    id, typ: "mc", frage, optionen: nums.map(freiLabel), richtig: [nums.indexOf(n)], fixe_reihenfolge: true,
    erklaerung: freiErkl(n), quelle: FREI_QUELLE, stufe: null, _nums: nums,
  }, extra);
}
function freiGen(mode, n, i) {
  const q = freiGen1(mode, n, i);
  // falsche Wahl: Unterschied zur gewählten Freiheit erklären; danach eine Zwillingsaufgabe zur gleichen Freiheit
  q._diag = c => { const oi = c.selected && [...c.selected][0]; const m = q._nums && oi !== undefined ? q._nums[oi] : null; return m && m !== n ? freiDiff(m, n) : null; };
  q._twin = () => freiGen(mode, n, "z" + Date.now());
  return q;
}
function freiGen1(mode, n, i) {
  const typ = mode === "mix" ? pick(["bild", "waehle", "beispiel", "beispiel", "name"]) : mode;
  if (typ === "bild") return freiQ("fr" + i, "Welche Freiheit zeigt die Grafik?", n, { svg: freiSvg(n) });
  if (typ === "waehle") { const q = freiQ("fr" + i, `Welche Grafik zeigt die **${n}. Freiheit**?`, n); q.optSvg = q._nums.map(freiSvg); return q; }
  if (typ === "name") {
    const nums = shuffled([n, ...freiDistr(n)]);
    return { id: "fr" + i, typ: "mc", frage: `Welche Freiheit ist der/die **${FREI[n].name}**?`, optionen: nums.map(x => x + ". Freiheit"),
      richtig: [nums.indexOf(n)], fixe_reihenfolge: true, erklaerung: freiErkl(n), quelle: FREI_QUELLE, stufe: null, _nums: nums };
  }
  return freiQ("fr" + i, pick(FREI_BSP[n]) + (FREI_BSP[n][0].endsWith("?") ? "" : " Um welche Freiheit geht es?"), n);
}
function freiGenerate(mode, count) {
  const ns = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9]).concat(shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])).slice(0, count);
  return ns.map((n, i) => ({ block: { titel: "Freiheiten der Luft" }, bi: 0, q: freiGen(mode, n, i) }));
}
function startFreiGame(pack, mode) {
  startSession(pack, freiGenerate(mode, UTC_ROUND), "Freiheiten-Trainer · " + FREI_MODI[mode].titel,
    { kind: "frei", level: "frei-" + mode, mode, t0: Date.now(), streak: 0, maxStreak: 0 });
}

/* ---------------- Bereich in der Fach-Übersicht ---------------- */

let freiOpen = {}, freiModus = "mix", freiUebersicht = false;
try { freiOpen = JSON.parse(localStorage.getItem("freiOpen") || "{}"); } catch (e) {}

function renderFreiSection(pack) {
  const best = el("div", { class: "muted small" });
  const segs = el("div", { class: "variant-switch", style: "margin-top:6px" });
  function upd() {
    segs.replaceChildren(...Object.entries(FREI_MODI).map(([k, m]) => el("button", {
      class: "seg" + (k === freiModus ? " active" : ""), title: m.info, onclick: () => { freiModus = k; upd(); } }, m.titel)));
    const b = utcBest(pack, "frei-" + freiModus);
    best.textContent = FREI_MODI[freiModus].info + " · " + (b ? `Bestwert ${b.correct}/${UTC_ROUND} in ${fmtMs(b.ms)}` : "noch nicht gespielt");
  }
  upd();
  const grid = el("div", { class: "frei-grid" + (freiUebersicht ? "" : " hidden") },
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => el("div", { class: "frei-card" },
      el("div", { class: "frei-card-t" }, el("b", { style: "white-space:nowrap" }, `${n}. Freiheit`), el("span", {}, FREI[n].name)),
      el("div", { class: "frei-card-svg", html: freiSvg(n) }),
      el("div", { class: "small" }, FREI[n].def),
      el("div", { class: "small muted" }, "Bsp.: " + FREI[n].bsp))));
  const togBtn = el("button", { class: "btn secondary small", onclick: () => {
    freiUebersicht = !freiUebersicht; grid.classList.toggle("hidden", !freiUebersicht);
    togBtn.textContent = freiUebersicht ? "Übersicht ausblenden" : "Übersicht aller 9 Freiheiten"; } },
    freiUebersicht ? "Übersicht ausblenden" : "Übersicht aller 9 Freiheiten");
  const body = el("div", { class: "utc-body" },
    el("div", { class: "muted small", style: "margin:0 0 8px" }, `Runden à ${UTC_ROUND} Aufgaben, Multiple Choice mit Pfeilgrafiken. Zeit läuft mit, Streak zählt richtige Antworten am Stück.`),
    segs, el("div", { style: "margin:10px 0 4px" }, best),
    el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => startFreiGame(pack, freiModus) }, "Runde starten"), togBtn),
    grid);
  const box = el("div", { class: "utc-box" + (freiOpen[pack.id] ? " open" : "") });
  const head = el("button", { class: "utc-head", onclick: () => {
    freiOpen[pack.id] = !freiOpen[pack.id]; box.classList.toggle("open", !!freiOpen[pack.id]);
    try { localStorage.setItem("freiOpen", JSON.stringify(freiOpen)); } catch (e) {}
  } }, el("span", { class: "utc-chev" }, "▸"), el("span", {}, "Freiheiten der Luft"),
    el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, "Mini-Game · Übersicht mit Pfeilgrafiken"));
  box.append(head, body);
  return box;
}
