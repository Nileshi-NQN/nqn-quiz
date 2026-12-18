/* NQN-Quiz – UTC-Trainer (Mini-Game)
 * Erzeugt Zeitzonen-Aufgaben im Format der AVBA-Prüfung (Sample Exam Frage 1,
 * Regli Week 01 Beispiele 1–7): Aufgabe auf Englisch, 5 Antworten a–e, genau eine richtig.
 * Aktiv, wenn ein Paket "spiele": ["utc"] enthält.
 */
"use strict";

// off = Normalzeit (Winter), dst = Sommerzeit-Offset (null = keine Sommerzeit), rule: EU | US
// folie: Zeitzone kommt in Reglis Folien vor (nur diese im Profi-Modus)
const UTC_CITIES = [
  { city: "Zurich", country: "Switzerland", iata: "ZRH", icao: "LSZH", lat: 47.46, lon: 8.55, off: 1, dst: 2, rule: "EU", zs: "MEZ", zd: "MESZ", folie: true },
  { city: "Berne-Belp", country: "Switzerland", iata: "BRN", icao: "LSZB", lat: 46.91, lon: 7.50, off: 1, dst: 2, rule: "EU", zs: "MEZ", zd: "MESZ", folie: true },
  { city: "Geneva", country: "Switzerland", iata: "GVA", icao: "LSGG", lat: 46.24, lon: 6.11, off: 1, dst: 2, rule: "EU", zs: "MEZ", zd: "MESZ", folie: true },
  { city: "Paris-Le Bourget", country: "France", iata: "LBG", icao: "LFPB", lat: 48.97, lon: 2.44, off: 1, dst: 2, rule: "EU", zs: "MEZ", zd: "MESZ", folie: true },
  { city: "Frankfurt", country: "Germany", iata: "FRA", icao: "EDDF", lat: 50.03, lon: 8.57, off: 1, dst: 2, rule: "EU", zs: "MEZ", zd: "MESZ", folie: true },
  { city: "London City", country: "UK", iata: "LCY", icao: "EGLC", lat: 51.51, lon: 0.06, off: 0, dst: 1, rule: "EU", zs: "GMT", zd: "BST", folie: true },
  { city: "London Heathrow", country: "UK", iata: "LHR", icao: "EGLL", lat: 51.47, lon: -0.45, off: 0, dst: 1, rule: "EU", zs: "GMT", zd: "BST", folie: true },
  { city: "Dakar", country: "Senegal", iata: "DSS", icao: "GOBD", lat: 14.67, lon: -17.07, off: 0, dst: null, zs: "GMT", folie: true },
  { city: "Dubai", country: "UAE", iata: "DXB", icao: "OMDB", lat: 25.25, lon: 55.36, off: 4, dst: null, zs: "GST", folie: true },
  { city: "New York", country: "USA", iata: "JFK", icao: "KJFK", lat: 40.64, lon: -73.78, off: -5, dst: -4, rule: "US", zs: "EST", zd: "EDT", folie: true },
  { city: "Chicago", country: "USA", iata: "ORD", icao: "KORD", lat: 41.98, lon: -87.90, off: -6, dst: -5, rule: "US", zs: "CST", zd: "CDT", folie: true },
  { city: "Denver", country: "USA", iata: "DEN", icao: "KDEN", lat: 39.86, lon: -104.67, off: -7, dst: -6, rule: "US", zs: "MST", zd: "MDT", folie: true },
  { city: "Los Angeles", country: "USA", iata: "LAX", icao: "KLAX", lat: 33.94, lon: -118.41, off: -8, dst: -7, rule: "US", zs: "PST", zd: "PDT", folie: true },
  { city: "Anchorage", country: "USA", iata: "ANC", icao: "PANC", lat: 61.17, lon: -150.00, off: -9, dst: -8, rule: "US", zs: "AKST", zd: "AKDT", folie: true },
  { city: "Tokyo-Narita", country: "Japan", iata: "NRT", icao: "RJAA", lat: 35.77, lon: 140.39, off: 9, dst: null, zs: "JST", folie: true },
  { city: "Bangkok", country: "Thailand", iata: "BKK", icao: "VTBS", lat: 13.69, lon: 100.75, off: 7, dst: null, zs: "ICT", folie: true },
  { city: "Singapore", country: "Singapore", iata: "SIN", icao: "WSSS", lat: 1.36, lon: 103.99, off: 8, dst: null, zs: "SGT" },
  { city: "Mumbai", country: "India", iata: "BOM", icao: "VABB", lat: 19.09, lon: 72.87, off: 5.5, dst: null, zs: "IST" },
  { city: "Sydney", country: "Australia", iata: "SYD", icao: "YSSY", lat: -33.95, lon: 151.18, off: 10, dst: null, zs: "AEST" },
  { city: "Honolulu", country: "USA", iata: "HNL", icao: "PHNL", lat: 21.32, lon: -157.92, off: -10, dst: null, zs: "HST" },
  { city: "São Paulo", country: "Brazil", iata: "GRU", icao: "SBGR", lat: -23.43, lon: -46.47, off: -3, dst: null, zs: "BRT" },
  { city: "Reykjavik", country: "Iceland", iata: "KEF", icao: "BIKF", lat: 63.99, lon: -22.62, off: 0, dst: null, zs: "GMT" },
];
// Sydney: Southern-Hemisphere-Sommerzeit wird bewusst ignoriert -> nur in Monaten Apr–Sep verwenden
const UTC_SOUTH_WINTER_ONLY = new Set(["SYD"]);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const UTC_LEVELS = {
  konferenz: { titel: "Videokonferenz", info: "Uhrzeit in einer anderen Stadt, Offsets angegeben (Regli Beispiele 1/2) · a–e", icon: "☎" },
  pruefung: { titel: "Prüfung", info: "Flug mit Datum, Offsets angegeben, genau wie Sample-Frage 1 · a–e", icon: "✈" },
  tippen: { titel: "Eintippen", info: "Wie Prüfung, aber Tag und Uhrzeit selbst eingeben", icon: "⌨" },
  profi: { titel: "Profi", info: "Keine Offsets: Zeitzone und Sommer/Winter selbst wissen · a–e", icon: "★" },
  meister: { titel: "Meister", info: "Eintippen ohne Offsets: alles selbst wissen und rechnen", icon: "♛" },
};
const UTC_ROUND = 10;

const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];

function ordinal(d) {
  const s = (d % 100 >= 11 && d % 100 <= 13) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[d % 10] || "th");
  return d + s;
}
function pad(n) { return String(n).padStart(2, "0"); }
// Rechnen in Minuten seit 1.1. 00:00 (Jahr 2027, kein Schaltjahr)
const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function toMin(m, d, h, mi) { let days = d - 1; for (let i = 0; i < m; i++) days += DAYS_IN[i]; return days * 1440 + h * 60 + mi; }
function fromMin(t) {
  const Y = 365 * 1440; t = ((t % Y) + Y) % Y;
  let days = Math.floor(t / 1440), m = 0;
  while (days >= DAYS_IN[m]) { days -= DAYS_IN[m]; m++; }
  const r = t % 1440;
  return { m, d: days + 1, h: Math.floor(r / 60), mi: r % 60 };
}
function fmtDate(x) { return `${MONTHS[x.m]} ${ordinal(x.d)}`; }
function fmtTime(x) { return `${pad(x.h)}:${pad(x.mi)}`; }
function fmtDT(x) { return `${fmtDate(x)}, ${fmtTime(x)} LT`; }
function fmtOff(o) {
  if (o === 0) return "UTC";
  const sign = o < 0 ? "−" : "+", a = Math.abs(o), h = Math.floor(a), m = Math.round((a - h) * 60);
  return `UTC ${sign} ${h}${m ? ":" + pad(m) : ""} h`;
}
function fmtOffDe(o) { return fmtOff(o).replace(/ /g, "").replace("UTC", "UTC").replace(/([+−])/, " $1 "); }
function fmtDur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} minutes`;
  return `${h} hour${h === 1 ? "" : "s"}${m ? ` and ${m} minutes` : ""}`;
}

// Sommerzeit-Monate ohne Grenzfälle (Umstellungs-Wochen werden nie gewürfelt)
const SUMMER_MONTHS = [4, 5, 6, 7, 8];       // Mai–Sep: EU + US Sommerzeit
const WINTER_MONTHS = [0, 1, 11];             // Dez–Feb: Normalzeit
function offsetAt(c, isSummer) { return isSummer && c.dst !== null ? c.dst : c.off; }
function zoneName(c, isSummer) { return isSummer && c.dst !== null ? c.zd : c.zs; }

function haversineKm(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function direction(a, b) {
  let d = b.lon - a.lon;
  if (d > 180) d -= 360; if (d <= -180) d += 360;
  return d > 0 ? "eastbound" : "westbound";
}

function pickPair(level) {
  const pool = (level === "profi" || level === "meister") ? UTC_CITIES.filter(c => c.folie) : UTC_CITIES;
  for (;;) {
    const a = pick(pool), b = pick(pool);
    if (a === b || a.off === b.off && a.dst === b.dst) continue;   // gleiche Zone ist langweilig
    if (a.country === b.country && a.country !== "USA") continue;
    return [a, b];
  }
}

function pickDate(cities, level) {
  const southWinter = cities.some(c => UTC_SOUTH_WINTER_ONLY.has(c.iata));
  const summer = southWinter ? true : (level === "pruefung" ? Math.random() < 0.6 : Math.random() < 0.5);
  const m = pick(summer ? SUMMER_MONTHS : WINTER_MONTHS);
  const d = 1 + rnd(DAYS_IN[m] - 1);   // nie der letzte Tag im Jahr -> keine Jahresgrenze im Text
  return { m: m === 11 && d > 28 ? 11 : m, d: m === 11 ? Math.min(d, 28) : d, summer };
}

// Baut 4 eindeutige Distraktoren aus typischen Denkfehlern
function buildOptions(correct, candidates, fmt) {
  const key = x => fmt(x);
  const seen = new Set([key(correct)]), out = [];
  for (const c of candidates) {
    const k = key(c);
    if (!seen.has(k)) { seen.add(k); out.push(c); }
    if (out.length === 4) break;
  }
  return out;
}

function shuffled(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function makeMC(id, frage, correctTxt, wrongTxts, erklaerung, level) {
  const opts = shuffled([correctTxt, ...wrongTxts]);
  return {
    id, typ: "mc", frage, optionen: opts, richtig: [opts.indexOf(correctTxt)], fixe_reihenfolge: true,
    erklaerung, quelle: "AVBA Week 01, Regli: Zeitzonen, Beispiele 1–7 (Umrechnung via UTC inkl. Datum)",
    stufe: null, _utcLevel: level,
  };
}

function isTyped(level) { return level === "tippen" || level === "meister"; }

// Eintipp-Aufgabe: Datum wählen + Uhrzeit HH:MM tippen (Typ "zeit", in app.js behandelt)
function makeZeit(id, frage, tage, tag, zeit, erklaerung, level) {
  return { id, typ: "zeit", frage, tage, loesung_tag: tag, loesung_zeit: zeit, erklaerung,
    quelle: "AVBA Week 01, Regli: Zeitzonen, Beispiele 1–7 (Umrechnung via UTC inkl. Datum)", _utcLevel: level };
}

// "6:30", "0630", "06.30", "6h30" -> "06:30"; ungültig -> null
function parseClock(str) {
  const m = String(str).trim().match(/^(\d{1,2})\s*[:.h ]?\s*(\d{2})$/i);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return pad(h) + ":" + pad(mi);
}

function genFlight(level, n) {
  const [a, b] = pickPair(level);
  const dt = pickDate([a, b], level);
  const oa = offsetAt(a, dt.summer), ob = offsetAt(b, dt.summer);
  const km = haversineKm(a, b);
  const dur = Math.max(45, Math.round((km / 820 * 60 + 30 + rnd(40) - 20) / 5) * 5);
  const depH = rnd(24), depM = rnd(12) * 5;
  const dep = toMin(dt.m, dt.d, depH, depM);
  const utcDep = dep - oa * 60;
  const utcArr = utcDep + dur;
  const arr = utcArr + ob * 60;
  const C = fromMin(arr);

  // Distraktoren aus typischen Denkfehlern, jeweils mit Erklärung (wird bei falscher Wahl angezeigt)
  const W = [
    [arr - 2 * (ob - oa) * 60, "Beide Offsets mit falschem Vorzeichen gerechnet. Merke: UTC = LT − Offset, danach LT = UTC + Offset."],
    [arr + 1440, "Uhrzeit stimmt, aber das Datum ist einen Tag zu spät. Den Datumswechsel bei jedem Schritt mitführen."],
    [arr - 1440, "Uhrzeit stimmt, aber das Datum ist einen Tag zu früh. Den Datumswechsel bei jedem Schritt mitführen."],
    [dep + dur, "Zeitzonen ignoriert: nur die Flugdauer zur Abflugzeit addiert. Immer zuerst in UTC umrechnen."],
    [utcArr, "In UTC stehen geblieben: Die Ankunft ist noch nicht in die Lokalzeit am Zielort umgerechnet."],
    [utcDep + ob * 60 - dur, "Flugdauer abgezogen statt addiert."],
    [arr - 2 * ob * 60, `Offset am Zielort falsch herum angewendet. ${b.city} ist ${fmtOffDe(ob)}, also Ankunft LT = Ankunft UTC ${ob < 0 ? "−" : "+"} ${Math.abs(ob)} h.`],
    [arr + 2 * oa * 60, `Offset am Abflugort falsch herum angewendet. ${a.city} ist ${fmtOffDe(oa)}, also Abflug UTC = Abflug LT ${oa < 0 ? "+" : "−"} ${Math.abs(oa)} h.`],
    [arr + 60, "Eine Stunde zu spät. Typisch: Sommer- und Winterzeit verwechselt oder beim Offset verrechnet."],
    [arr - 60, "Eine Stunde zu früh. Typisch: Sommer- und Winterzeit verwechselt oder beim Offset verrechnet."],
    [arr + 1440 + 60, "Datum und Uhrzeit falsch: einen Tag und eine Stunde daneben."],
    [arr - 1440 - 60, "Datum und Uhrzeit falsch: einen Tag und eine Stunde daneben."],
    [arr + 120, "Zwei Stunden zu spät, meist ist ein Offset falsch verrechnet."],
    [arr - 120, "Zwei Stunden zu früh, meist ist ein Offset falsch verrechnet."],
  ];
  const cand = W.map(([t]) => fromMin(t));
  // Datumsfehler-Variante bevorzugt aufnehmen (wie im Sample)
  const wrong = buildOptions(C, [cand[0], pick([cand[1], cand[2]]), ...shuffled(cand.slice(3))], fmtDT);

  const dateTxt = `${MONTHS[dt.m]} ${ordinal(dt.d)}`;
  const season = dt.summer ? "summer" : "winter";
  let frage = `On **${dateTxt}**, you depart from **${a.city}**, ${a.country} (${a.iata}), at **${pad(depH)}:${pad(depM)} LT**. ` +
    `You fly ${direction(a, b)} to **${b.city}**, ${b.country} (${b.iata}), with a flight duration of **${fmtDur(dur)}**. ` +
    `Determine the **date and local time** of your arrival in ${b.city}.`;
  if (level === "pruefung" || level === "tippen") frage += `\nNote: ${a.city} local time is **${fmtOff(oa)}**; ${b.city} local time is **${fmtOff(ob)}**.`;
  else frage += `\nNote: Use the time zones valid on that date (**${season}** in the northern hemisphere).`;

  const U1 = fromMin(utcDep), U2 = fromMin(utcArr);
  const erkl = `Umrechnung via UTC (inkl. Datum):\n` +
    `1. Abflug LT ${a.city}: ${fmtDate(fromMin(dep))}, ${fmtTime(fromMin(dep))} (${zoneName(a, dt.summer)} = ${fmtOffDe(oa)})\n` +
    `2. Abflug UTC: ${fmtDate(U1)}, ${fmtTime(U1)} Z\n` +
    `3. + Flugdauer ${Math.floor(dur / 60)}:${pad(dur % 60)} = Ankunft UTC: ${fmtDate(U2)}, ${fmtTime(U2)} Z\n` +
    `4. Ankunft LT ${b.city} (${zoneName(b, dt.summer)} = ${fmtOffDe(ob)}): ${fmtDate(C)}, ${fmtTime(C)}`;
  let q;
  if (isTyped(level)) {
    const D0 = toMin(dt.m, dt.d, 0, 0);
    const days = [-1, 0, 1, 2].map(k => fmtDate(fromMin(D0 + k * 1440)));
    q = makeZeit(`utc-f-${n}-${Date.now()}`, frage, days, fmtDate(C), fmtTime(C), erkl, level);
  } else q = makeMC(`utc-f-${n}-${Date.now()}`, frage, fmtDT(C), wrong.map(fmtDT), erkl, level);
  return utcWhy(q, W, fmtDT, "dt", () => genFlight(level, n + 100));
}

// Fehlertyp-Erklärungen und Zwillingsaufgabe an eine generierte Aufgabe hängen
function utcWhy(q, W, fmt, keyKind, twin) {
  q._why = {};
  for (const [t, txt] of W) { const k = fmt(fromMin(t)); if (!(k in q._why)) q._why[k] = txt; }
  q._whyKey = keyKind;
  q._twin = () => { for (let i = 0; i < 30; i++) { const t = twin(); if (t.typ !== "mc" || t.optionen.length === 5) return t; } return null; };
  return q;
}
// Welcher typische Fehler steckt hinter der gewählten / eingetippten Antwort?
function utcDiagnose(q, c) {
  if (typeof q._diag === "function") return q._diag(c);
  if (!q._why) return null;
  let key;
  if (q.typ === "mc") { if (!c.selected || !c.selected.size) return null; key = q.optionen[[...c.selected][0]]; }
  else if (q.typ === "zeit") {
    if (!c.input || c.input.value === q.loesung_zeit) return null;   // nur Tag falsch: sagt app.js schon
    key = q._whyKey === "konf" ? `${c.input.value} LT (${c.day})` : `${c.day}, ${c.input.value} LT`;
  }
  return (key && q._why[key]) || null;
}

// Nach einer falschen Antwort in einem Trainer (UTC, Freiheiten): Fehlertyp nennen und
// zwei Aufgaben später eine Zwillingsaufgabe (gleiche Art, neue Zahlen) einschieben.
const utcOrigFinish = finish;
finish = function (score, fbExtra, appendOnly) {
  const s = state.session, c = s && s.current, q = c && c.q;
  if (s && s.game && q && !appendOnly && score < 0.99 && Array.isArray(fbExtra)) {
    const why = utcDiagnose(q, c);
    if (why) fbExtra.unshift(el("div", { class: "why-box" }, el("b", {}, "Dein Fehler: "), why));
    const t = !q._zw && typeof q._twin === "function" ? q._twin() : null;
    if (t) {
      t._zw = true;
      s.items.splice(Math.min(s.items.length, s.idx + 3), 0, { block: s.items[s.idx].block, bi: s.items[s.idx].bi, q: t });
      fbExtra.push(el("p", { class: "muted small zw-hint" }, "Gleich kommt eine Zwillingsaufgabe: gleiche Art, neue Zahlen. Wende den Lösungsweg dort an."));
    }
  }
  return utcOrigFinish.apply(this, arguments);
};
const utcOrigRenderQuestion = renderQuestion;
renderQuestion = function () {
  utcOrigRenderQuestion();
  const s = state.session, q = s && s.current && s.current.q;
  if (q && q._zw) { const m = document.querySelector(".q-card .q-meta"); if (m) m.append(el("span", { class: "zw-tag" }, "Zwillingsaufgabe")); }
};

function genConference(level, n) {
  const [a, b] = pickPair(level);
  const dt = pickDate([a, b], level);
  const oa = offsetAt(a, dt.summer), ob = offsetAt(b, dt.summer);
  const h = 6 + rnd(17), mi = rnd(12) * 5;
  const t = toMin(dt.m, dt.d, h, mi), utc = t - oa * 60, res = utc + ob * 60;
  const R = fromMin(res), T = fromMin(t);
  const fmt = x => `${fmtTime(x)} LT` + (x.d !== T.d ? (toMinDay(x) > toMinDay(T) ? " (next day)" : " (previous day)") : " (same day)");
  function toMinDay(x) { return toMin(x.m, x.d, 0, 0); }
  const W = [
    [res - 2 * (ob - oa) * 60, "Zeitverschiebung in die falsche Richtung gerechnet. Zuerst LT → UTC (Offset abziehen), dann UTC → LT (Offset addieren)."],
    [utc, `In UTC stehen geblieben: noch nicht in die Lokalzeit von ${b.city} umgerechnet.`],
    [res + 60, "Eine Stunde zu spät. Typisch: Sommer- und Winterzeit verwechselt oder beim Offset verrechnet."],
    [res - 60, "Eine Stunde zu früh. Typisch: Sommer- und Winterzeit verwechselt oder beim Offset verrechnet."],
    [res + 1440, "Uhrzeit stimmt, aber der Tag nicht. Über 24:00 ist es der nächste Tag, unter 00:00 der Vortag."],
    [res - 1440, "Uhrzeit stimmt, aber der Tag nicht. Über 24:00 ist es der nächste Tag, unter 00:00 der Vortag."],
    [t + (oa - ob) * 60 + 120, "Zeitverschiebung in die falsche Richtung gerechnet und dazu um zwei Stunden verrechnet."],
    [res + 120, "Zwei Stunden zu spät, meist ist ein Offset falsch verrechnet."],
    [res - 120, "Zwei Stunden zu früh, meist ist ein Offset falsch verrechnet."],
  ];
  const cand = W.map(([x]) => fromMin(x));
  const wrong = buildOptions(R, shuffled(cand), fmt);
  const seasonTxt = dt.summer ? "summer time" : "winter time";
  let frage = `A video conference is scheduled for **${fmtTime(T)} LT** in **${a.city}**, ${a.country} on **${MONTHS[dt.m]} ${ordinal(dt.d)}**. ` +
    `At what **local time** does the conference start for your partner in **${b.city}**, ${b.country}?`;
  if (level === "profi" || level === "meister") frage += `\nNote: Use the time zones valid on that date (**${seasonTxt}** in the northern hemisphere).`;
  else frage += `\nNote: ${a.city} local time is **${fmtOff(oa)}**; ${b.city} local time is **${fmtOff(ob)}**.`;
  const U = fromMin(utc);
  const erkl = `Umrechnung via UTC:\n1. LT ${a.city}: ${fmtTime(T)} (${zoneName(a, dt.summer)} = ${fmtOffDe(oa)})\n` +
    `2. UTC: ${fmtTime(U)} Z${U.d !== T.d ? " (anderer Tag)" : ""}\n3. LT ${b.city}: ${fmtTime(R)} (${zoneName(b, dt.summer)} = ${fmtOffDe(ob)})`;
  let q;
  if (isTyped(level)) {
    const dayTxt = R.d === T.d ? "same day" : (toMinDay(R) > toMinDay(T) ? "next day" : "previous day");
    q = makeZeit(`utc-k-${n}-${Date.now()}`, frage, ["previous day", "same day", "next day"], dayTxt, fmtTime(R), erkl, level);
  } else q = makeMC(`utc-k-${n}-${Date.now()}`, frage, fmt(R), wrong.map(fmt), erkl, level);
  return utcWhy(q, W, fmt, "konf", () => genConference(level, n + 100));
}

function utcGenerate(level, count) {
  const items = [];
  for (let i = 0; i < count; i++) {
    const q = level === "konferenz" ? genConference(level, i)
      : (level === "profi" || level === "meister" || level === "tippen") ? (Math.random() < 0.7 ? genFlight(level, i) : genConference(level, i))
      : genFlight(level, i);
    if (q.typ === "mc" && q.optionen.length !== 5) { i--; continue; }
    items.push({ block: { titel: "UTC-Trainer · " + UTC_LEVELS[level].titel }, bi: 0, q });
  }
  return items;
}

/* ---------------- Spiel-Rahmen ---------------- */

function utcBest(pack, level) {
  const g = (state.progress._spiele = state.progress._spiele || {});
  return g[pack.id + ":utc:" + level] || null;
}
function utcSaveBest(pack, level, correct, ms) {
  const g = (state.progress._spiele = state.progress._spiele || {});
  const k = pack.id + ":utc:" + level, old = g[k];
  const better = !old || correct > old.correct || (correct === old.correct && ms < old.ms);
  if (better) { g[k] = { correct, ms, ts: Date.now() }; saveProgress(); }
  return better;
}
function fmtMs(ms) { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }

function startUtcGame(pack, level) {
  startSession(pack, utcGenerate(level, UTC_ROUND), "UTC-Trainer · " + UTC_LEVELS[level].titel,
    { kind: "utc", level, t0: Date.now(), streak: 0, maxStreak: 0 });
}

const utcSlider = {};
let utcOpen = {};       // auf-/zugeklappt pro Paket, wird gemerkt
try { utcOpen = JSON.parse(localStorage.getItem("utcOpen") || "{}"); } catch (e) {}   // gewählte Stufe pro Paket (bleibt während der Sitzung erhalten)

function renderUtcSection(pack) {
  const keys = Object.keys(UTC_LEVELS);
  let idx = utcSlider[pack.id] !== undefined ? utcSlider[pack.id] : 1;
  const icon = el("div", { class: "block-num" });
  const title = el("div", { class: "utc-lv-title" });
  const info = el("div", { class: "muted small" });
  const best = el("div", { class: "muted small" });
  const slider = el("input", { type: "range", min: 0, max: keys.length - 1, step: 1, value: idx, class: "utc-slider" });
  function upd() {
    idx = +slider.value; utcSlider[pack.id] = idx;
    const L = UTC_LEVELS[keys[idx]], b = utcBest(pack, keys[idx]);
    icon.textContent = L.icon; title.textContent = L.titel; info.textContent = `Stufe ${idx + 1} von ${keys.length} · ${L.info}`;
    best.textContent = b ? `Bestwert ${b.correct}/${UTC_ROUND} in ${fmtMs(b.ms)}` : "Bestwert: noch nicht gespielt";
    slider.style.setProperty("--fill", (idx / (keys.length - 1) * 100) + "%");
  }
  slider.addEventListener("input", upd);
  upd();
  const body = el("div", { class: "utc-body" },
    el("div", { class: "muted small", style: "margin:0 0 12px" }, `Runden à ${UTC_ROUND} Aufgaben. Zeit läuft mit, Streak zählt richtige Antworten am Stück.`),
    el("div", { class: "block-item utc-learn", onclick: () => startUtcLearn(pack) },
      el("div", { class: "block-num" }, "?"),
      el("div", { class: "block-title" }, "Erklärungsmodus",
        el("div", { class: "muted small" }, `Reglis Beispiele und Sample-Frage 1 Schritt für Schritt durchrechnen (${UTC_EXAMPLES.length - 1} Beispiele)`)),
      el("div", { class: "block-score small muted" }, "Starten →")),
    el("div", { class: "utc-panel" },
      el("div", { class: "small muted" }, "Schwierigkeit"),
      slider,
      el("div", { class: "utc-ends small muted" }, el("span", {}, "leichter"), el("span", {}, "schwerer")),
      el("div", { class: "utc-lv-center" }, icon, title, info, best,
        el("button", { class: "btn", style: "margin-top:12px", onclick: () => startUtcGame(pack, keys[idx]) }, "Runde starten"))));
  const box = el("div", { class: "utc-box" + (utcOpen[pack.id] ? " open" : "") });
  const head = el("button", { class: "utc-head", onclick: () => {
    utcOpen[pack.id] = !utcOpen[pack.id]; box.classList.toggle("open", !!utcOpen[pack.id]);
    try { localStorage.setItem("utcOpen", JSON.stringify(utcOpen)); } catch (e) {}
  } }, el("span", { class: "utc-chev" }, "▸"), el("span", {}, "UTC-Trainer"),
    el("span", { class: "muted small", style: "margin-left:auto;font-weight:500" }, "Mini-Game · Erklärungsmodus"));
  box.append(head, body);
  return box;
}

/* ---------------- Erklärungsmodus ---------------- */

// Reglis Beispiele (AVBA Week 01, Folien 137–152) + Sample Exam Frage 1, Schritt für Schritt
const UTC_EXAMPLES = [
  { titel: "Das Rezept", aufgabe: "Zeitzonen-Aufgaben löst du immer gleich: **Umrechnung via UTC (inkl. Datum)**.",
    schritte: [
      ["Grundformel", "**LT = UTC + Offset**  →  umgekehrt: **UTC = LT − Offset**.\nBeispiel: Zürich im Sommer ist UTC + 2 h. Also ist 15:45 LT in Zürich = 13:45 UTC."],
      ["Vorzeichen", "Westlich von Greenwich ist der Offset negativ (New York UTC − 4 h). Minus minus gibt plus: 08:00 LT New York = 08:00 − (−4 h) = **12:00 UTC**."],
      ["Sommer / Winter", "CH/EU: letzter Sonntag im März bis letzter Sonntag im Oktober Sommerzeit.\nWinter MEZ = UTC + 1 h, Sommer MESZ = UTC + 2 h. UK: GMT = UTC, BST = UTC + 1 h.\nOhne Sommerzeit: JST + 9 h, ICT + 7 h, GST + 4 h, Senegal = UTC."],
      ["Flüge", "1. Abflug LT → UTC\n2. UTC + Flugdauer = Ankunft UTC\n3. Ankunft UTC → Ankunft LT\n**Datum immer mitführen!** Über 24:00 → nächster Tag, unter 00:00 → Vortag."],
    ], loesung: "Das ist alles. Jetzt die Beispiele →" },
  { titel: "Beispiel 1 · Videokonferenz", aufgabe: "Videokonferenz um **15:45** Sommerzeit in **Zürich** (MESZ, UTC + 2 h) mit **Dakar** (UTC, no DST) und **Dubai** (GST, UTC + 4 h).",
    schritte: [
      ["LT Zürich → UTC", "15:45 − 2 h = **13:45 Z**"],
      ["UTC → Dakar", "Dakar = UTC, also **13:45 LT**"],
      ["UTC → Dubai", "13:45 + 4 h = **17:45 LT**"],
    ], loesung: "Dakar 13:45 LT, Dubai 17:45 LT" },
  { titel: "Beispiel 2 · Videokonferenz", aufgabe: "Videokonferenz um **17:20** Sommerzeit in **Zürich** (UTC + 2 h) mit **New York** (EDT, UTC − 4 h), **Anchorage** (AKDT, UTC − 8 h) und **Tokyo** (JST, UTC + 9 h).",
    schritte: [
      ["LT Zürich → UTC", "17:20 − 2 h = **15:20 Z**"],
      ["UTC → New York", "15:20 − 4 h = **11:20 LT**"],
      ["UTC → Anchorage", "15:20 − 8 h = **07:20 LT**"],
      ["UTC → Tokyo", "15:20 + 9 h = 24:20 → über Mitternacht: **00:20 LT am nächsten Tag**"],
    ], loesung: "New York 11:20, Anchorage 07:20, Tokyo 00:20 (+1 Tag)" },
  { titel: "Beispiel 3 · Flug westwärts", aufgabe: "Abflug **Bern-Belp (BRN)** am **18.09. um 17:25 LT** (MESZ, UTC + 2 h). Flug westwärts nach **London City (LCY)** (BST, UTC + 1 h), Flugdauer **1:35**. Ankunft in LT?",
    schritte: [
      ["Abflug LT → UTC", "17:25 − 2 h = **15:25 Z**, 18.09."],
      ["+ Flugdauer", "15:25 + 1:35 = **17:00 Z**, 18.09."],
      ["UTC → LT London", "17:00 + 1 h = **18:00 LT**, 18.09."],
    ], loesung: "18.09., 18:00 LT. Der Flug dauert 1:35, auf der Uhr sind es aber nur 35 Minuten, weil du eine Stunde \"zurückfliegst\"." },
  { titel: "Beispiel 4 · Flug ostwärts", aufgabe: "Abflug **Zürich (ZRH)** am **18.09. um 15:00 LT** (UTC + 2 h). Flug ostwärts nach **Dubai (DXB)** (GST, UTC + 4 h), Flugdauer **6:45**. Ankunft in LT?",
    schritte: [
      ["Abflug LT → UTC", "15:00 − 2 h = **13:00 Z**, 18.09."],
      ["+ Flugdauer", "13:00 + 6:45 = **19:45 Z**, 18.09."],
      ["UTC → LT Dubai", "19:45 + 4 h = **23:45 LT**, 18.09."],
    ], loesung: "18.09., 23:45 LT. Ostwärts verlierst du Zeit: 6:45 Flug, aber 8:45 auf der Uhr." },
  { titel: "Beispiel 5 · Concorde", aufgabe: "Abflug **Paris-Le Bourget (LBG)** am **18.09.2003 um 12:00 LT** (UTC + 2 h). Überschallflug westwärts nach **New York JFK** (EDT, UTC − 4 h), Flugdauer **6:00**. Ankunft in LT?",
    schritte: [
      ["Abflug LT → UTC", "12:00 − 2 h = **10:00 Z**"],
      ["+ Flugdauer", "10:00 + 6:00 = **16:00 Z**"],
      ["UTC → LT New York", "16:00 + (−4 h) = **12:00 LT**"],
    ], loesung: "18.09., 12:00 LT. Du landest zur gleichen Uhrzeit, zu der du gestartet bist: 6 h Flug = 6 h Zeitverschiebung." },
  { titel: "Beispiel 6 · Mit Datumswechsel", aufgabe: "Abflug **Anchorage (ANC)** am **18.09. um 21:35 LT** (AKDT, UTC − 8 h). Flug westwärts nach **Bangkok (BKK)** (ICT, UTC + 7 h), Flugdauer **11:55**. Ankunft in LT und Datum?",
    schritte: [
      ["Abflug LT → UTC", "21:35 − (−8 h) = 21:35 + 8 h = 29:35 → **05:35 Z am 19.09.**"],
      ["+ Flugdauer", "05:35 + 11:55 = **17:30 Z**, 19.09."],
      ["UTC → LT Bangkok", "17:30 + 7 h = 24:30 → **00:30 LT am 20.09.**"],
    ], loesung: "20.09., 00:30 LT. Zwei Datumswechsel: einmal beim Umrechnen in UTC, einmal in Bangkok." },
  { titel: "Beispiel 7 · Über die Datumsgrenze", aufgabe: "Abflug **Tokyo-Narita (NRT)** am **24.12. um 02:00 LT** (Winter, JST, UTC + 9 h). Flug über den Pazifik nach **Los Angeles (LAX)** (PST, UTC − 8 h), Flugdauer **10:00**. Ankunft in LT und Datum?",
    schritte: [
      ["Abflug LT → UTC", "02:00 − 9 h = −7:00 → unter Mitternacht: **17:00 Z am 23.12.**"],
      ["+ Flugdauer", "17:00 + 10:00 = 27:00 → **03:00 Z am 24.12.**"],
      ["UTC → LT Los Angeles", "03:00 − 8 h = −5:00 → **19:00 LT am 23.12.**"],
    ], loesung: "23.12., 19:00 LT. Du landest am Vortag, weil du ostwärts über die Datumsgrenze (IDL) fliegst." },
  { titel: "Sample Exam · Frage 1 (2 Punkte)", aufgabe: "On **December 22nd**, you depart from **Anchorage** (ANC) at **20:35 LT**. You fly westbound to **Bangkok** (BKK), flight duration **11 hours and 55 minutes**. Determine the date and local time of your arrival in Bangkok.\nNote: Anchorage local time is **UTC − 9 h**; Bangkok local time is **UTC + 7 h**.",
    schritte: [
      ["Abflug LT → UTC", "20:35 + 9 h = 29:35 → **05:35 Z am 23.12.**"],
      ["+ Flugdauer", "05:35 + 11:55 = **17:30 Z**, 23.12."],
      ["UTC → LT Bangkok", "17:30 + 7 h = 24:30 → **00:30 LT am 24.12.**"],
      ["Antwort wählen", "a) December 24th, 00:30 LT ✔\nTypische Fallen: b) Datum vergessen (December 23rd), e) Bangkok-Offset falsch herum."],
    ], loesung: "a) December 24th, 00:30 LT" },
];

function startUtcLearn(pack) {
  state.session = null;
  state.learn = { pack, ex: 0, step: 0 };
  renderUtcLearn();
}

function renderUtcLearn() {
  const L = state.learn, E = UTC_EXAMPLES[L.ex];
  const done = L.step >= E.schritte.length;
  const steps = E.schritte.slice(0, L.step).map(([t, txt], i) =>
    el("div", { class: "utc-step" }, el("div", { class: "block-num" }, i + 1),
      el("div", {}, el("div", { class: "utc-step-t" }, t), el("div", { class: "utc-step-x" }, richText(txt)))));
  const isLastEx = L.ex === UTC_EXAMPLES.length - 1;
  const next = done
    ? (isLastEx ? el("button", { class: "btn", onclick: () => startUtcGame(L.pack, "pruefung") }, "Jetzt selbst üben (Stufe Prüfung)")
                : el("button", { class: "btn", onclick: () => { L.ex++; L.step = 0; renderUtcLearn(); } }, "Nächstes Beispiel →"))
    : el("button", { class: "btn", onclick: () => { L.step++; renderUtcLearn(); } }, L.step === 0 ? "Ersten Schritt zeigen" : "Nächster Schritt");
  const back = el("button", { class: "btn secondary", disabled: L.ex === 0 && L.step === 0, onclick: () => {
    if (L.step > 0) L.step--; else { L.ex--; L.step = UTC_EXAMPLES[L.ex].schritte.length; } renderUtcLearn(); } }, "← Zurück");
  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: endUtcLearn, title: "Schliessen" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${(L.ex / (UTC_EXAMPLES.length - 1)) * 100}%` })),
      el("div", { class: "muted small" }, L.ex === 0 ? "Einführung" : `Beispiel ${L.ex} / ${UTC_EXAMPLES.length - 1}`)),
    el("div", { class: "card-stack" },
      el("div", { class: "q-card rich" }, el("div", { class: "q-meta" }, "Erklärungsmodus · " + E.titel), richText(E.aufgabe)),
      el("div", { class: "a-card" },
        steps.length ? steps : el("div", { class: "muted", style: "color:#555" }, "Überleg zuerst selbst, dann Schritt für Schritt aufdecken."),
        done ? el("div", { class: "utc-sol" }, L.ex ? el("b", {}, "Ergebnis: ") : null, E.loesung) : null)),
    el("div", { class: "btn-row", style: "margin-left:90px" }, back, next),
    el("div", { class: "kbd-hint" }, "Leertaste oder → weiter · ← zurück")));
  next.focus();
}

function endUtcLearn() {
  const p = state.learn && state.learn.pack;
  state.learn = null;
  if (p) state.activePack = p;
  render();
}

document.addEventListener("keydown", e => {
  if (!state.learn || state.session) return;
  if (!document.getElementById("main").querySelector(".utc-step, .q-card")) return;
  const btns = document.querySelectorAll("#main .btn-row .btn");
  const onBtn = document.activeElement && document.activeElement.tagName === "BUTTON";
  if (e.key === "ArrowRight" || (e.key === " " && !onBtn)) { e.preventDefault(); btns[1] && btns[1].click(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); btns[0] && !btns[0].disabled && btns[0].click(); }
  else if (e.key === "Escape") endUtcLearn();
});

// Live-Anzeige (Zeit + Streak) in der Frage-Kopfzeile
function utcHud() {
  const g = state.session && state.session.game;
  if (!g) return null;
  const hud = el("div", { class: "game-hud small" });
  const upd = () => { if (!hud.isConnected && hud._started) { if (!nqnAlive(hud)) clearInterval(hud._iv); return; } hud._started = true;
    hud.textContent = `⏱ ${fmtMs(Date.now() - g.t0)}   ·   🔥 ${g.streak}`; };
  upd(); hud._iv = setInterval(upd, 500);
  return hud;
}

function utcOnAnswer(score) {
  const g = state.session && state.session.game;
  if (!g) return;
  g.streak = score >= 0.99 ? g.streak + 1 : 0;
  g.maxStreak = Math.max(g.maxStreak, g.streak);
}

function utcResultExtra(s) {
  const g = s.game;
  if (!g) return null;
  const ms = (g.tEnd || Date.now()) - g.t0;
  const base = s.results.filter(r => !r.item.q._zw), zw = s.results.filter(r => r.item.q._zw);   // Zwillinge zählen nicht für den Bestwert
  const correct = base.filter(r => r.score >= 0.99).length;
  const full = base.length === UTC_ROUND;
  const prev = utcBest(s.pack, g.level);
  const rec = full ? utcSaveBest(s.pack, g.level, correct, ms) : false;
  return el("div", {},
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, fmtMs(ms)), el("span", {}, "Zeit")),
      el("div", { class: "stat" }, el("b", {}, Math.round(ms / 1000 / Math.max(1, s.results.length)) + " s"), el("span", {}, "pro Aufgabe")),
      el("div", { class: "stat" }, el("b", {}, g.maxStreak), el("span", {}, "beste Serie")),
      el("div", { class: "stat" }, el("b", {}, prev ? `${prev.correct}/${UTC_ROUND}` : "–"), el("span", {}, prev ? "Bestwert vorher (" + fmtMs(prev.ms) + ")" : "Bestwert vorher")),
      zw.length ? el("div", { class: "stat" }, el("b", {}, `${zw.filter(r => r.score >= 0.99).length}/${zw.length}`), el("span", {}, "Zwillinge richtig")) : null),
    rec ? el("h3", { class: "verdict-ok" }, "Neuer Bestwert!") : null,
    !full ? el("div", { class: "muted small" }, "Runde abgebrochen, zählt nicht für den Bestwert.") : null,
    el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: () => g.kind === "frei" ? startFreiGame(s.pack, g.mode) : startUtcGame(s.pack, g.level) }, "Neue Runde")));
}
