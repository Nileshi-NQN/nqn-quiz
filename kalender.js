/* NQN Calendar (Web): automatischer Lernplan bis zu den Prüfungen + Benachrichtigungen.
 * Außerdem: Feedback-Knopf (speichert in Supabase-Tabelle "feedback"). */
"use strict";

/* ---------------- Einstellungen ---------------- */
const KAL_KEY = "nqnKal";
const KAL_DEFAULT_EXAMS = [
  { fach: "Aviation Basics", datum: "2027-01-18", pack: "avba-hs2026", kat: "fach" },
  { fach: "Analysis 1", datum: "2027-01-20", pack: "analysis1-hs2026", kat: "tech" },
  { fach: "Aviation Law", datum: "2027-01-22", pack: "aviation-law-hs2026", kat: "fach" },
  { fach: "ICAM", datum: "2027-01-23", pack: "icam-hs2026", kat: "kontext" },
  { fach: "Lineare Algebra 1", datum: "2027-01-26", pack: "linalg1-hs2026", kat: "tech" },
  { fach: "Physik 1", datum: "2027-01-27", pack: "physik1-hs2026", kat: "tech" },
  { fach: "Informatik", datum: "2027-01-28", pack: "prog1-hs2026", kat: "fach" },
];
/* Modul-Kategorien (wie in der ZHAW-Modulübersicht) */
const KAL_KAT = {
  tech: { name: "Mathematisch-Naturwissenschaftlich", kurz: "Technisch" },
  fach: { name: "Fachmodule", kurz: "Fachmodul" },
  kontext: { name: "Kontextmodule", kurz: "Kontextmodul" },
};
function kalKat(e) {
  if (e.kat && KAL_KAT[e.kat]) return e.kat;
  const def = KAL_DEFAULT_EXAMS.find(d => d.fach === e.fach);
  if (def) return def.kat;
  return /analysis|algebra|physik|mathe|statistik|chemie/i.test(e.fach) ? "tech"
    : /icam|intercultural|kommunikation|englisch|kontext/i.test(e.fach) ? "kontext" : "fach";
}
function kalLoad() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem(KAL_KEY)); } catch (e) {}
  return Object.assign({
    setup: false, start: "09:00", stunden: 4, block: 60, pause: 15, tage: [1, 2, 3, 4, 5, 6],
    auto: true, plan: null,
    notif: { an: false, block: true, morgen: true, tag: false },
    pruefungen: KAL_DEFAULT_EXAMS.map(e => ({ ...e })),
  }, k || {});
}
let kal = kalLoad();
/* Ältere Einstellungen: neue Fragenpakete (Physik 1, Prog 1) und Kategorien nachtragen */
(function kalMigrate() {
  let ch = false;
  for (const e of kal.pruefungen) {
    const def = KAL_DEFAULT_EXAMS.find(d => d.fach === e.fach);
    if (def && !e.pack && def.pack) { e.pack = def.pack; ch = true; }
    if (!e.kat) { e.kat = kalKat(e); ch = true; }
  }
  if (kal.fokus == null) { kal.fokus = 30; ch = true; }
  if (!kal.mittag) { kal.mittag = { an: true, von: "12:00", bis: "13:00" }; ch = true; }
  if (ch) kalSave();
})();
function kalSave() { localStorage.setItem(KAL_KEY, JSON.stringify(kal)); }

/* ---------------- Datum-Helfer ---------------- */
const k_pad2 = n => String(n).padStart(2, "0");
const k_isoDay = d => `${d.getFullYear()}-${k_pad2(d.getMonth() + 1)}-${k_pad2(d.getDate())}`;
const k_parseDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const k_addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const k_daysBetween = (a, b) => Math.round((k_parseDay(k_isoDay(b)) - k_parseDay(k_isoDay(a))) / 864e5);
const k_WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const k_fmtDay = d => `${k_WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
const k_toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const k_fromMin = m => `${k_pad2(Math.floor(m / 60) % 24)}:${k_pad2(m % 60)}`;

/* ---------------- Leistung bei Prüfungsfragen ---------------- */
// Anteil "gekonnt" über alle Prüfungsfragen (KI-Blöcke + Probeprüfung), unbearbeitete zählen als 0.
// Kumulativ: zählt das beste Ergebnis pro Frage seit dem letzten Zurücksetzen im Kalender
// (eine später falsch beantwortete Frage senkt den Balken nicht mehr).
function kalScore(exam) {
  const pack = exam.pack && state.packs.find(p => p.id === exam.pack);
  if (!pack) return null;
  const p = state.progress[pack.id] || {};
  const rs = (state.progress._kalReset || {})[pack.id] || 0;
  let n = 0, sum = 0;
  for (const b of [...(pack.bloecke || []), ...(pack.probepruefung || [])])
    for (const q of b.fragen || []) {
      n++; const r = p[q.id];
      if (r && (r.ts || 0) > rs) sum += Math.max(0, Math.min(1, r.best ?? r.last ?? 0));
    }
  return n ? sum / n : null;
}
function kalResetScore(exam) {
  const all = state.progress._kalReset || (state.progress._kalReset = {});
  all[exam.pack] = Date.now();
  saveProgress(); render();
}

/* ---------------- Planer ---------------- */
function kalSlots() {
  const n = Math.max(1, Math.round(kal.stunden * 60 / kal.block));
  const m = kal.mittag || {};
  const mv = m.an ? k_toMin(m.von || "12:00") : -1, mb = m.an ? k_toMin(m.bis || "13:00") : -1;
  const out = [];
  let t = k_toMin(kal.start);
  while (out.length < n && t < 24 * 60) {
    if (mb > mv && t < mb && t + kal.block > mv) { t = mb; continue; }   // Block würde in die Mittagspause fallen -> danach
    out.push(k_fromMin(t)); t += kal.block + kal.pause;
  }
  return out;
}
function kalBuildPlan() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exams = kal.pruefungen.filter(e => e.datum && k_parseDay(e.datum) > today)
    .map(e => ({ ...e, score: kalScore(e) }));
  const plan = {};
  if (!exams.length) return plan;
  const last = Math.max(...exams.map(e => k_daysBetween(today, k_parseDay(e.datum))));
  const credit = {};
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  for (let i = 0; i < last; i++) {
    const day = k_addDays(today, i);
    if (!kal.tage.includes(day.getDay())) continue;
    const active = exams.filter(e => k_parseDay(e.datum) > day);
    if (!active.length) continue;
    const blocks = [];
    for (const time of kalSlots()) {
      if (i === 0 && k_toMin(time) + kal.block <= nowMin) continue;   // heute schon vorbei
      // Gewicht: Nähe der Prüfung x Lernbedarf (wenig gekonnt = mehr Zeit)
      let total = 0;
      for (const e of active) {
        const d = k_daysBetween(day, k_parseDay(e.datum));
        const need = e.score === null ? 0.6 : 0.25 + (1 - e.score);
        e.w = need * (d <= 1 ? 6 : d <= 3 ? 2.5 : 1 / Math.sqrt(d / 3)) * kalFokusFaktor(e, d);
        credit[e.fach] = (credit[e.fach] || 0) + e.w; total += e.w;
      }
      const pick = active.reduce((a, b) => credit[b.fach] > credit[a.fach] ? b : a);
      credit[pick.fach] -= total;
      blocks.push({ zeit: time, fach: pick.fach, pack: pick.pack || "" });
    }
    if (blocks.length) plan[k_isoDay(day)] = blocks;
  }
  return plan;
}
/* Lernfokus-Slider: 0 = technische Fächer stark am Anfang, 100 = Fachmodule stark am Anfang.
 * Wirkt nur in der frühen Phase (mehr als ~5 Tage vor der jeweiligen Prüfung, voll ab ~3 Wochen);
 * kurz vor der Prüfung zählt nur noch Prüfungsnähe + Lernbedarf, dort werden die Fachmodule vertieft. */
function kalFokusFaktor(e, d) {
  const bias = (50 - (kal.fokus ?? 30)) / 50;            // +1 = technisch, -1 = Fachmodule
  const frueh = Math.max(0, Math.min(1, (d - 5) / 16));   // 0 kurz vor Prüfung, 1 weit weg
  const s = (kalKat(e) === "tech" ? 1 : -1) * bias * frueh;
  return s >= 0 ? 1 + 2.5 * s : Math.max(0.2, 1 + 0.8 * s);
}
function kalFokusSlider() {
  const lab = v => v < 15 ? "stark technisch" : v < 40 ? "eher technisch" : v <= 60 ? "ausgeglichen" : v <= 85 ? "eher Fachmodule" : "stark Fachmodule";
  const info = el("span", { class: "muted small" }, lab(kal.fokus));
  const inp = el("input", { type: "range", min: 0, max: 100, step: 5, value: kal.fokus,
    oninput: ev => { info.textContent = lab(+ev.target.value); },
    onchange: ev => { kal.fokus = +ev.target.value; if (!kal.auto) kal.plan = kalBuildPlan(); kalSave(); render(); } });
  return el("div", { class: "kal-fokus" },
    el("div", { class: "kal-fokus-head" }, el("b", {}, "Lernfokus zu Beginn der Lernphase"), info),
    el("div", { class: "kal-fokus-row" },
      el("span", { class: "kal-kat-txt tech" }, "Technisch"), inp, el("span", { class: "kal-kat-txt fach" }, "Fachmodule")),
    el("p", { class: "muted small" }, "Am Anfang wird die gewählte Seite stärker eingeplant. Je näher eine Prüfung rückt, desto mehr zählt nur noch sie selbst, damit die Fachmodule kurz vorher vertieft werden."));
}
function kalLegend() {
  return el("div", { class: "kal-legend" }, ...Object.entries(KAL_KAT).map(([k, v]) =>
    el("span", {}, el("i", { class: "kal-dot " + k }), v.name)));
}
function kalPlan() {
  if (kal.auto || !kal.plan) { const p = kalBuildPlan(); if (!kal.auto) { kal.plan = p; kalSave(); } return p; }
  return kal.plan;
}

/* ---------------- Ansicht ---------------- */
function openKal() {
  state.session = null; state.learn = null; state.zgame = null; state.fc = null; state.fcm = null; state.activePack = null;
  state.kal = "plan"; render();
  setTimeout(kalFirstRun, 300);   // Lernzeiten-Abfrage erst beim ersten Öffnen des Kalenders
}
const _kalRender = render;
render = function () {
  if (state.activePack || state.session) state.kal = null;
  if (state.kal) { renderSidebar(); document.getElementById("kal-btn")?.classList.add("active"); return renderKal(); }
  document.getElementById("kal-btn")?.classList.remove("active");
  _kalRender();
};
const _kalGoHome = goHome;
goHome = function () { state.kal = null; _kalGoHome(); };

function renderKal() {
  const tabs = el("div", { class: "kal-tabs" },
    el("button", { class: "btn" + (state.kal === "plan" ? "" : " secondary"), onclick: () => { state.kal = "plan"; render(); } }, "Lernplan"),
    el("button", { class: "btn" + (state.kal === "set" ? "" : " secondary"), onclick: () => { state.kal = "set"; render(); } }, "Einstellungen"));
  main().replaceChildren(el("div", { class: "wrap kal" }, el("h1", {}, "NQN Calendar"), tabs,
    state.kal === "set" ? kalSettingsView() : kalPlanView()));
}

function kalPlanView() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exams = kal.pruefungen.filter(e => e.datum).sort((a, b) => a.datum.localeCompare(b.datum));
  const examList = el("div", { class: "kal-exams" }, ...exams.map(e => {
    const d = k_daysBetween(today, k_parseDay(e.datum)), sc = kalScore(e);
    return el("div", { class: "kal-exam kat-" + kalKat(e) + (d < 0 ? " past" : "") },
      el("b", {}, e.fach),
      el("span", { class: "muted" }, `${k_fmtDay(k_parseDay(e.datum))} · ${d < 0 ? "vorbei" : d === 0 ? "heute" : "in " + d + " Tagen"}`),
      el("div", { class: "kal-bar", title: sc === null ? "kein Fragenpaket" : "Prüfungsfragen gekonnt: " + pct(sc) },
        el("i", { style: `width:${sc === null ? 0 : Math.round(sc * 100)}%` })),
      el("div", { class: "kal-exam-foot" },
        el("span", { class: "muted small" }, sc === null ? "freier Lernblock" : pct(sc) + " gekonnt"),
        sc ? el("button", { class: "kal-reset", title: "Fortschrittsbalken für " + e.fach + " auf 0 setzen (die Statistik im Fach bleibt)",
          onclick: ev => { const b = ev.currentTarget; if (b.dataset.sure) return kalResetScore(e);
            b.dataset.sure = 1; b.textContent = "Sicher?"; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = "Zurücksetzen"; } }, 4000); } }, "Zurücksetzen") : null));
  }));
  const plan = kalPlan();
  const days = Object.keys(plan).sort().slice(0, 14);
  const dayList = days.length ? days.map(k => el("div", { class: "kal-day" },
    el("div", { class: "kal-date" }, k === k_isoDay(today) ? "Heute" : k_fmtDay(k_parseDay(k))),
    el("div", { class: "kal-blocks" }, ...plan[k].map(b => {
      const pack = b.pack && state.packs.find(p => p.id === b.pack);
      const ex = kal.pruefungen.find(e => e.fach === b.fach) || { fach: b.fach };
      return el("button", { class: "kal-block kat-" + kalKat(ex) + (pack ? "" : " frei"), disabled: !pack,
        title: pack ? "Fach öffnen" : "Freier Lernblock (kein Fragenpaket)",
        onclick: () => { if (pack) { state.kal = null; state.activePack = pack; render(); } } },
        el("span", { class: "kal-time" }, `${b.zeit}–${k_fromMin(k_toMin(b.zeit) + kal.block)}`), b.fach);
    }))))
    : [el("p", { class: "muted" }, "Keine anstehenden Lernblöcke. Prüfe die Prüfungsdaten und Lerntage in den Einstellungen.")];
  return el("div", {},
    el("h2", {}, "Prüfungen"), kalLegend(), examList,
    el("p", { class: "muted small" }, "Der Balken zählt dauerhaft, was du bei den Prüfungsfragen (KI-Fragen + Probeprüfung) schon einmal gekonnt hast, und wird nicht täglich zurückgesetzt."),
    kalFokusSlider(),
    el("h2", {}, "Lernplan ", el("span", { class: "muted small" }, kal.auto ? "(passt sich automatisch an deine Leistung an)" : "(fixiert – Auto-Planung aus)")),
    ...dayList);
}

function kalSettingsView() {
  const upd = fn => ev => { fn(ev.target); kalSave(); };
  const row = (label, input) => el("label", { class: "kal-row" }, el("span", {}, label), input);
  const tage = el("div", { class: "kal-wd" }, ...[1, 2, 3, 4, 5, 6, 0].map(d => el("label", {},
    el("input", { type: "checkbox", checked: kal.tage.includes(d), onchange: upd(t => {
      kal.tage = t.checked ? [...new Set([...kal.tage, d])] : kal.tage.filter(x => x !== d); }) }), k_WD[d])));
  const toggle = (label, get, set) => el("label", { class: "kal-row kal-toggle" },
    el("input", { type: "checkbox", checked: get(), onchange: async ev => { await set(ev.target.checked); kalSave(); render(); } }), el("span", {}, label));

  const packOpts = sel => [el("option", { value: "" }, "– kein Paket (freier Lernblock) –"),
    ...state.packs.filter(p => p.bloecke || p.probepruefung).map(p => el("option", { value: p.id, selected: p.id === sel }, p.fach))];
  const exams = el("details", { class: "kal-details", open: true }, el("summary", {}, `Prüfungsdaten (${kal.pruefungen.length})`),
    ...kal.pruefungen.map((e, i) => el("div", { class: "kal-exrow" },
      el("input", { type: "text", value: e.fach, placeholder: "Fach", onchange: upd(t => e.fach = t.value.trim()) }),
      el("input", { type: "date", value: e.datum, onchange: upd(t => e.datum = t.value) }),
      el("select", { onchange: upd(t => e.pack = t.value) }, ...packOpts(e.pack)),
      el("select", { title: "Kategorie (Farbe + Lernfokus)", onchange: ev => { e.kat = ev.target.value; kalSave(); render(); } },
        ...Object.entries(KAL_KAT).map(([k, v]) => el("option", { value: k, selected: kalKat(e) === k }, v.kurz))),
      el("button", { class: "btn secondary", title: "Löschen", onclick: () => { kal.pruefungen.splice(i, 1); kalSave(); render(); } }, "✕"))),
    el("button", { class: "btn secondary", onclick: () => { kal.pruefungen.push({ fach: "Neues Fach", datum: k_isoDay(k_addDays(new Date(), 30)), pack: "", kat: "fach" }); kalSave(); render(); } }, "+ Prüfung hinzufügen"),
    el("button", { class: "btn secondary", style: "margin-left:8px", onclick: () => { kal.pruefungen = KAL_DEFAULT_EXAMS.map(e => ({ ...e })); kalSave(); render(); } }, "Standarddaten wiederherstellen"));

  return el("div", { class: "kal-set" },
    el("h2", {}, "Lernzeiten"),
    row("Start pro Tag", el("input", { type: "time", value: kal.start, onchange: upd(t => kal.start = t.value || "09:00") })),
    row("Lernstunden pro Tag", el("input", { type: "number", min: 1, max: 14, step: 0.5, value: kal.stunden, onchange: upd(t => kal.stunden = Math.max(0.5, +t.value || 4)) })),
    row("Blocklänge (Min.)", el("input", { type: "number", min: 20, max: 180, step: 5, value: kal.block, onchange: upd(t => kal.block = Math.max(20, +t.value || 60)) })),
    row("Pause dazwischen (Min.)", el("input", { type: "number", min: 0, max: 60, step: 5, value: kal.pause, onchange: upd(t => kal.pause = Math.max(0, +t.value || 0)) })),
    row("Mittagspause", el("span", { class: "kal-mittag" },
      el("input", { type: "checkbox", checked: kal.mittag.an, onchange: ev => { kal.mittag.an = ev.target.checked; kalSave(); render(); } }),
      el("input", { type: "time", value: kal.mittag.von, disabled: !kal.mittag.an, onchange: upd(t => kal.mittag.von = t.value || "12:00") }),
      el("span", { class: "muted" }, "bis"),
      el("input", { type: "time", value: kal.mittag.bis, disabled: !kal.mittag.an, onchange: upd(t => kal.mittag.bis = t.value || "13:00") }))),
    row("Lerntage", tage),
    el("h2", {}, "Planung"),
    kalFokusSlider(),
    toggle("Auto-Planung (Plan passt sich laufend an Prüfungsdaten und Leistung an)", () => kal.auto, v => { kal.auto = v; kal.plan = v ? null : kalBuildPlan(); }),
    el("h2", {}, "Prüfungen"), exams,
    el("h2", {}, "Benachrichtigungen"),
    el("p", { class: "muted small" }, "Erscheinen als System-Benachrichtigung über allen Fenstern, solange die Seite bzw. die installierte App geöffnet ist."),
    toggle("Benachrichtigungen aktiv", () => kal.notif.an, async v => { kal.notif.an = v && await kalAskPermission(); }),
    toggle("Beim Start eines Lernblocks", () => kal.notif.block, v => { kal.notif.block = v; }),
    toggle("Am Vortag einer Prüfung", () => kal.notif.morgen, v => { kal.notif.morgen = v; }),
    toggle("Tagesübersicht zum Lernstart", () => kal.notif.tag, v => { kal.notif.tag = v; }),
    toggle("Augen-Pause um XX:00, XX:20 und XX:40 (60 Sekunden, Klick schliesst)", () => !!kal.augen, v => { kal.augen = v; }),
    el("button", { class: "btn secondary", onclick: () => kalNotify("NQN Calendar", "So sieht eine Benachrichtigung aus.", "test") }, "Test-Benachrichtigung"));
}

/* ---------------- Erststart-Popup ---------------- */
function kalFirstRun() {
  if (kal.setup || document.querySelector(".kal-pop")) return;
  const start = el("input", { type: "time", value: kal.start });
  const std = el("input", { type: "number", min: 1, max: 14, step: 0.5, value: kal.stunden });
  const pop = el("div", { class: "kal-pop" },
    el("b", {}, "📅 Lernplan einrichten"),
    el("p", { class: "muted small" }, "Wann und wie lange willst du pro Tag lernen? Änderbar in Kalender → Einstellungen."),
    el("label", { class: "kal-row" }, el("span", {}, "Start"), start),
    el("label", { class: "kal-row" }, el("span", {}, "Stunden/Tag"), std),
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => { kal.start = start.value || "09:00"; kal.stunden = Math.max(0.5, +std.value || 4); kal.setup = true; kalSave(); pop.remove(); openKal(); } }, "Speichern"),
      el("button", { class: "btn secondary", onclick: () => { kal.setup = true; kalSave(); pop.remove(); } }, "Später")));
  document.body.append(pop);
}

/* ---------------- Benachrichtigungen ---------------- */
async function kalAskPermission() {
  if (!("Notification" in window)) { toast("Dieser Browser unterstützt keine Benachrichtigungen."); return false; }
  if (Notification.permission === "granted") return true;
  const r = await Notification.requestPermission();
  if (r !== "granted") toast("Benachrichtigungen wurden im Browser blockiert.");
  return r === "granted";
}
async function kalNotify(title, body, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted") { toast(title + ": " + body); return; }
  const opts = { body, tag, icon: "icons/icon-192.png", badge: "icons/icon-192.png", requireInteraction: true };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) return reg.showNotification(title, opts); } catch (e) {}
  new Notification(title, opts);
}
function kalTick() {
  if (!kal.notif.an || !window.nqnUser) return;
  const now = new Date(), today = k_isoDay(now), m = now.getHours() * 60 + now.getMinutes();
  let sent = {}; try { sent = JSON.parse(localStorage.getItem("nqnKalSent")) || {}; } catch (e) {}
  const once = (key, fn) => { if (!sent[key]) { sent[key] = 1; fn(); } };
  const blocks = kalPlan()[today] || [];
  if (kal.notif.block) for (const b of blocks) {
    const s = k_toMin(b.zeit);
    if (m >= s && m < s + 5) once(today + b.zeit, () => kalNotify("Lernblock startet: " + b.fach, `${b.zeit}–${k_fromMin(s + kal.block)}`, "block"));
  }
  if (kal.notif.tag && blocks.length && m >= k_toMin(blocks[0].zeit) - 10)
    once(today + "tag", () => kalNotify("Heute im Lernplan", blocks.map(b => `${b.zeit} ${b.fach}`).join("\n"), "tag"));
  if (kal.notif.morgen && m >= k_toMin(kal.start)) {
    const tmr = k_isoDay(k_addDays(now, 1));
    for (const e of kal.pruefungen) if (e.datum === tmr)
      once(today + "ex" + e.fach, () => kalNotify("Morgen Prüfung: " + e.fach, "Viel Erfolg! 🍀", "exam"));
  }
  for (const k of Object.keys(sent)) if (k.slice(0, 10) < today) delete sent[k];
  localStorage.setItem("nqnKalSent", JSON.stringify(sent));
}

window.addEventListener("pywebviewready", () => {
  setInterval(kalTick, 30000); setTimeout(kalTick, 3000);
});

/* ---------------- Feedback ---------------- */
function openFeedback() {
  const s = state.session, q = s && s.current && s.current.q;
  const kontext = [
    state.activePack ? "Fach: " + state.activePack.fach : state.kal ? "Tab: Kalender" : "Tab: Startseite",
    q ? `Frage ${q.id}: ${String(q.frage || q.vorne || "").slice(0, 300)}` : "",
  ].filter(Boolean).join(" | ");
  const ta = el("textarea", { rows: 6, placeholder: "Was sollte besser werden? Fehler in einer Frage, Idee, Wunsch …" });
  const msg = el("p", { class: "muted small" });
  const send = el("button", { class: "btn", onclick: async () => {
    const text = ta.value.trim(); if (!text) return ta.focus();
    send.disabled = true; msg.textContent = "Sende …";
    const { error } = await window.nqnSb.from("feedback").insert({ email: window.nqnUser?.email || "", kontext, text });
    if (error) { msg.textContent = "Fehler: " + error.message; send.disabled = false; return; }
    close(); toast("Danke für dein Feedback! 🙌");
  } }, "Senden");
  const overlay = el("div", { class: "fc-modal", onclick: e => { if (e.target === overlay) close(); } },
    el("div", { class: "fc-modal-box" },
      el("h2", { style: "margin-top:0" }, "💬 Feedback"),
      el("p", { class: "muted small" }, "Wird mitgeschickt: " + kontext + " · " + (window.nqnUser?.email || "")),
      ta, msg, el("div", { class: "btn-row" }, send, el("button", { class: "btn secondary", onclick: () => close() }, "Abbrechen"))));
  function close() { overlay.remove(); }
  document.body.append(overlay); ta.focus();
}

/* ---------------- Begrüssung ---------------- */
function nqnGreeting() {
  const h = new Date().getHours();
  const g = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Guten Tag" : h < 22 ? "Guten Abend" : "Gute Nacht";
  const vn = window.nqnUser && window.nqnUser.user_metadata && window.nqnUser.user_metadata.vorname;
  if (vn) return `${g}, ${vn}!`;
  const mail = (window.nqnUser && window.nqnUser.email) || "";
  const raw = mail.split("@")[0].split(/[._\-+]/)[0].replace(/\d+/g, "");
  return raw ? `${g}, ${raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()}!` : g + "!";
}
window.nqnGreeting = nqnGreeting;
