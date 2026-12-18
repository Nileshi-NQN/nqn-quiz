/* NQN-Quiz – Flashcards
 * Karten: pack.flashcards [{id, kapitel, vorne, hinten, quelle?}] + eigene Karten (in fortschritt.json unter _karten).
 * Lernstand pro Karte in _srs ({box, right, wrong, due, seen, star, susp}), Einstellungen in _fcset,
 * Änderungen an mitgelieferten Karten in _kartenEdit.
 * Bewertung nur "Gewusst" / "Nicht gewusst". Karten, die oft falsch waren, kommen automatisch öfter
 * (kürzere Abstände + in der Sitzung gleich nochmals).
 */
"use strict";

const DAY = 86400000;
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY);
const P = () => state.progress;
function fcStore(k, def) { if (!P()[k]) P()[k] = def; return P()[k]; }
function fcSet() {
  const S = fcStore("_fcset", {});
  if (S.umgekehrt === undefined) S.umgekehrt = false;
  if (!S.reihenfolge) S.reihenfolge = S.isoliert ? "kapitel" : "gemischt";
  return S;
}

let fcOpen = {};
try { fcOpen = JSON.parse(localStorage.getItem("fcOpen") || "{}"); } catch (e) {}
const fcKapFilter = {};   // packId -> Set der AUSGEBLENDETEN Kapitel (leer = alle aktiv; neue Kapitel sind automatisch aktiv)
// "Alle" / "Keine" in der obersten Zeile, darunter die Themen
function fcChipRow(items, off) {
  return el("div", { class: "chip-block" },
    el("div", { class: "z-chips" },
      el("button", { class: "z-chip z-allnone", onclick: () => { off.clear(); render(); } }, "Alle"),
      el("button", { class: "z-chip z-allnone", onclick: () => { items.forEach(([k]) => off.add(k)); render(); } }, "Keine")),
    el("div", { class: "z-chips" },
      items.map(([k, t]) => el("button", { class: "z-chip" + (!off.has(k) ? " on" : ""), style: "--c:var(--red)",
        onclick: () => { off.has(k) ? off.delete(k) : off.add(k); render(); } }, t))));
}

/* ---------------- Karten sammeln ---------------- */

function fcCards(pack) {
  const edits = fcStore("_kartenEdit", {});
  const own = (fcStore("_karten", {})[pack.id] || []);
  const base = (pack.flashcards || []).map(c => Object.assign({}, c, edits[pack.id + "|" + c.id] || {}, { pack, eigen: false }));
  return base.concat(own.map(c => Object.assign({}, c, { pack, eigen: true })));
}
function fcKey(c, rev) { return c.pack.id + "|" + c.id + (rev ? "|r" : ""); }
// Lernstand lesen; alte Einträge (SM-2: reps/lapses) werden übernommen
function fcNorm(s) {
  if (!s) return null;
  if (s.box === undefined) {
    s.box = s.reps ? Math.min(5, s.reps) : 0; s.wrong = s.lapses || 0; s.right = s.reps || 0; s.seen = !!s.reps;
    delete s.reps; delete s.lapses; delete s.ease; delete s.ivl;
  }
  return s;
}
function fcSrs(c, rev) { return fcNorm(fcStore("_srs", {})[fcKey(c, rev)] || null); }
function fcSrsMake(c, rev) {
  const srs = fcStore("_srs", {}), k = fcKey(c, rev);
  return fcNorm(srs[k]) || (srs[k] = { box: 0, right: 0, wrong: 0, due: today(), seen: false });
}
function fcKapitel(pack) { const s = []; for (const c of fcCards(pack)) if (c.kapitel && !s.includes(c.kapitel)) s.push(c.kapitel); return s; }

function fcStats(cards, rev) {
  const t = today(); let due = 0, neu = 0, susp = 0, star = 0;
  for (const c of cards) {
    const s = fcSrs(c, rev);
    if (s && s.susp) { susp++; continue; }
    if (s && s.star) star++;
    if (!s || !s.seen) neu++; else if (s.due <= t) due++;
  }
  return { due, neu, susp, star, total: cards.length };
}

/* ---------------- Reihenfolge: verwandte Themen hintereinander ---------------- */

const STOP = new Set("der die das und oder ein eine einer eines einem den dem des ist sind wird werden wurde mit von für fur auf aus bei nach über unter durch zum zur als auch nicht nur wie was wer wann welche welcher welches the and for with from that this which what when who are was were into have has über heute sowie bzw dass".split(" "));
function fcTokens(c) {
  const txt = (c.kapitel + " " + c.vorne + " " + c.hinten).toLowerCase().replace(/[*_()"'„“.,;:!?/\\[\]–-]/g, " ");
  const s = new Set();
  for (const w of txt.split(/\s+/)) if (w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)) s.add(w.length > 7 ? w.slice(0, 7) : w);
  for (const y of txt.match(/\b1[89]\d\d\b|\b20\d\d\b/g) || []) s.add(y);
  return s;
}
function fcSim(a, b) { let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.max(1, Math.min(a.size, b.size)); }
// Greedy-Kette: nach jeder Karte die ähnlichste noch nicht verwendete, sonst Zufall
function fcChain(cards) {
  const left = shuffle(cards.slice()), tok = new Map(left.map(c => [c, fcTokens(c)])), out = [];
  let cur = left.shift(); if (!cur) return out; out.push(cur);
  while (left.length) {
    let best = -1, bi = 0;
    for (let i = 0; i < left.length; i++) {
      const s = fcSim(tok.get(cur), tok.get(left[i]));
      if (s > best) { best = s; bi = i; }
    }
    cur = best >= 0.25 ? left.splice(bi, 1)[0] : left.shift();
    out.push(cur);
  }
  return out;
}
function fcOrder(cards) {
  const R = fcSet().reihenfolge;
  if (R === "zufall") return shuffle(cards.slice());
  if (R === "kapitel") {
    const kOrder = [...new Set(cards.map(c => c.pack.id + "|" + (c.kapitel || "")))];
    return kOrder.flatMap(k => cards.filter(c => c.pack.id + "|" + (c.kapitel || "") === k));
  }
  return fcChain(cards);
}

/* ---------------- Planung: Boxen, Fehlerkarten öfter ---------------- */

const FC_IVL = [0, 1, 2, 4, 8, 16, 32];   // Tage je Box
function fcNextIvl(s, packId) {
  const fehlerQuote = s.wrong / (s.wrong + s.right + 1);           // 0 … <1
  const d = Math.max(1, Math.round(FC_IVL[s.box] * (1 - 0.6 * fehlerQuote)));
  return packId && typeof wdhKappen === "function" ? wdhKappen(d, packId, today()) : d;   // vor der Prüfung kürzer
}

/* ---------------- Übersicht-Bereich ---------------- */

function renderFcSection(pack) {
  const S = fcSet(), all = fcCards(pack);
  const advKey = "adv:" + pack.id, adv = !!fcOpen[advKey];
  const off = fcKapFilter[pack.id] || (fcKapFilter[pack.id] = new Set());
  const cards = all.filter(c => !off.has(c.kapitel));
  const toggleAdv = () => { fcOpen[advKey] = !adv; try { localStorage.setItem("fcOpen", JSON.stringify(fcOpen)); } catch (e) {} render(); };
  const sec = el("div", { class: "fc-sec" },
    el("h2", { style: "margin-top:0" }, "Flashcards"),
    all.length
      ? el("div", { class: "btn-row", style: "margin-top:0;align-items:center" },
          el("button", { class: "btn fc-learn", onclick: () => fcStart(cards, "lernen", pack.fach) }, "Lernen"),
          typeof glCards === "function" && glCards(pack).length ? el("button", { class: "btn fc-learn fc-gl", title: "Alle Glossar-Begriffe als Karten, markierte zuerst", onclick: () => glStartCards(pack) }, "Glossar") : null,
          el("button", { class: "btn ghost fc-adv-toggle", onclick: toggleAdv }, (adv ? "▾" : "▸") + " Erweiterte Optionen"))
      : el("div", { class: "btn-row", style: "margin-top:0" },
          el("span", { class: "muted" }, "Noch keine Karten."),
          el("button", { class: "btn ghost", onclick: () => fcManage(pack) }, "+ Karten hinzufügen")));
  if (adv && all.length) {
    const st = fcStats(cards, S.umgekehrt), kaps = fcKapitel(pack);
    sec.append(el("div", { class: "fc-adv" },
      el("div", { class: "small muted", style: "margin-bottom:10px" },
        `${cards.length} von ${all.length} Karten gewählt · heute fällig ${st.due} · noch nie gesehen ${st.neu}`),
      kaps.length > 1 ? el("div", {}, el("div", { class: "small muted", style: "margin-bottom:6px" }, "Kapitel"), fcChipRow(kaps.map(k => [k, k]), off)) : null,
      fcControls(),
      el("div", { class: "btn-row" },
        el("button", { class: "btn secondary", disabled: !cards.length, onclick: () => fcStart(cards, "alle", pack.fach) }, `Alle Karten durchgehen (${cards.length - st.susp})`),
        el("button", { class: "btn secondary", disabled: !st.star, onclick: () => fcStart(cards, "markiert", pack.fach) }, `★ Markierte (${st.star})`),
        el("button", { class: "btn ghost", onclick: () => fcManage(pack) }, "Karten verwalten / hinzufügen"))));
  }
  return sec;
}

function fcControls() {
  const S = fcSet();
  const set = (k, v) => { S[k] = v; saveProgress(); render(); };
  const opt = (v, label, title) => el("button", { class: "z-chip" + (S.reihenfolge === v ? " on" : ""), style: "--c:#fff", title,
    onclick: () => set("reihenfolge", v) }, el("span", { class: "z-dot" }), label);
  return el("div", {},
    el("div", { class: "small muted", style: "margin:12px 0 6px" }, "Reihenfolge"),
    el("div", { class: "z-chips" },
      opt("gemischt", "Gemischt (verwandte Themen nacheinander)", "Standard für die Prüfungsvorbereitung"),
      opt("kapitel", "Nach Kapitel", "Ein Kapitel nach dem anderen"),
      opt("zufall", "Zufällig", "Komplett zufällige Reihenfolge")),
    el("div", { class: "small muted", style: "margin:12px 0 6px" }, "Richtung"),
    el("div", { class: "z-chips" },
      el("button", { class: "z-chip" + (S.umgekehrt ? " on" : ""), style: "--c:#fff", title: "Rückseite zuerst zeigen",
        onclick: () => set("umgekehrt", !S.umgekehrt) }, el("span", { class: "z-dot" }), "Umgekehrt (Antwort → Frage)")));
}

/* ---------------- Lernsitzung ---------------- */

function fcStart(cards, mode, label) {
  const S = fcSet(), rev = S.umgekehrt, t = today();
  let pick = cards.filter(c => { const s = fcSrs(c, rev); return !(s && s.susp); });
  if (mode === "lernen") {
    const due = pick.filter(c => { const s = fcSrs(c, rev); return s && s.seen && s.due <= t; });
    const neu = pick.filter(c => { const s = fcSrs(c, rev); return !s || !s.seen; });
    // fällige zuerst, dabei die oft falschen vorne; danach neue
    const hard = c => { const s = fcSrs(c, rev); return s.wrong / (s.wrong + s.right + 1); };
    pick = fcOrder(due).sort((a, b) => (hard(b) >= 0.34) - (hard(a) >= 0.34)).concat(fcOrder(neu));
    if (!pick.length) return toast("Für heute alles gelernt. Unter \"Erweiterte Optionen\" kannst du alle Karten durchgehen.", 5000);
  } else if (mode === "glossar") {
    const st = pick.filter(c => c.stern), rest = pick.filter(c => !c.stern);
    pick = shuffle(st).concat(fcOrder(rest));
  } else {
    if (mode === "markiert") pick = pick.filter(c => { const s = fcSrs(c, rev); return s && s.star; });
    if (!pick.length) return toast("Keine Karten für diese Auswahl.");
    pick = fcOrder(pick);
  }
  state.session = null; state.learn = null; state.zgame = null; state.fcm = null;
  state.fc = { queue: pick, idx: 0, flipped: false, seen: false, mode, label, rev, hist: [], done: 0, counts: { ok: 0, bad: 0 }, t0: Date.now(), back: state.activePack };
  renderFc();
}

function fcRate(ok) {
  const F = state.fc, c = F.queue[F.idx];
  if (!F.seen) return;
  const srs = fcStore("_srs", {}), key = fcKey(c, F.rev), old = srs[key] ? JSON.parse(JSON.stringify(fcNorm(srs[key]))) : null;
  const h = { idx: F.idx, key, old, ok };
  F.hist.push(h);
  const s = fcSrsMake(c, F.rev);
  s.seen = true; s.last = Date.now();
  if (ok) { s.right++; s.box = Math.min(FC_IVL.length - 1, s.box + 1); s.due = today() + fcNextIvl(s, c.pack && c.pack.id); }
  else {
    s.wrong++; s.box = 0; s.due = today();
    const at = Math.min(F.queue.length, F.idx + (s.wrong >= 3 ? 3 : 5));   // gleich nochmals zeigen, oft falsche früher
    F.queue.splice(at, 0, c); h.insAt = at;
  }
  F.counts[ok ? "ok" : "bad"]++; F.done++;
  saveProgress();
  F.idx++; F.flipped = false; F.seen = false;
  renderFc();
}

function fcUndo() {
  const F = state.fc, h = F && F.hist.pop();
  if (!h) return toast("Nichts zum Rückgängigmachen.");
  const srs = fcStore("_srs", {});
  if (h.old) srs[h.key] = h.old; else delete srs[h.key];
  if (h.insAt !== undefined) F.queue.splice(h.insAt, 1);   // eingefügte Wiederholung entfernen
  F.idx = h.idx; F.flipped = true; F.seen = true; F.counts[h.ok ? "ok" : "bad"]--; F.done--;
  saveProgress(); renderFc();
}

function fcToggle(flag) {
  const F = state.fc, c = F.queue[F.idx], s = fcSrsMake(c, F.rev);
  s[flag] = !s[flag]; saveProgress();
  if (flag === "susp" && s.susp) { toast("Karte gesperrt. Unter \"Karten verwalten\" wieder freigeben."); F.queue.splice(F.idx, 1); F.flipped = false; F.seen = false; }
  renderFc();
}

function renderFc() {
  const F = state.fc;
  renderSidebar();
  if (F.idx >= F.queue.length) return renderFcEnd();
  const c = F.queue[F.idx], s = fcSrs(c, F.rev);
  const front = F.rev ? c.hinten : c.vorne, back = F.rev ? c.vorne : c.hinten;
  const meta = [c.kapitel, !s || !s.seen ? "neu" : s.wrong >= 2 ? "schwierig" : null, c.eigen ? "eigene Karte" : null].filter(Boolean).join("  ·  ");
  const left = F.queue.length - F.idx;
  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" },
      el("button", { class: "btn ghost", onclick: () => { F.idx = F.queue.length; renderFc(); }, title: "Beenden" }, "✕"),
      el("div", { class: "bar" }, el("div", { style: `width:${F.done / (F.done + left) * 100}%` })),
      el("div", { class: "muted small" }, `${F.label} · noch ${left}`)),
    el("div", { class: "fc-tools" },
      el("button", { class: "btn ghost small" + (s && s.star ? " on" : ""), title: "Markieren (S)", onclick: () => fcToggle("star") }, s && s.star ? "★ markiert" : "☆ markieren"),
      el("button", { class: "btn ghost small", title: "Bearbeiten (E)", onclick: () => c.glossar ? glEdit(c.pack, glFind(c.pack, c.id.slice(3))) : fcEdit(c, () => renderFc()) }, "✎ bearbeiten"),
      el("button", { class: "btn ghost small", title: "Nicht mehr zeigen", onclick: () => fcToggle("susp") }, "⊘ sperren"),
      el("button", { class: "btn ghost small", title: "Rückgängig (Z)", disabled: !F.hist.length, onclick: fcUndo }, "↶ rückgängig")),
    el("div", { class: "fc-flip" + (F.flipped ? " flipped" : ""), id: "fc-flip", onclick: fcFlip, title: "Klicken zum Umdrehen" },
      el("div", { class: "fc-inner" },
        el("div", { class: "fc-face fc-face-front rich" }, el("div", { class: "q-meta" }, meta), richText(front)),
        el("div", { class: "fc-face fc-face-back" },
          el("div", { class: "q-meta" }, meta), el("div", { class: "fc-answer" }, richText(back)),
          c.quelle && !c.glossar ? el("div", { class: "source", style: "color:#555" }, "Quelle: " + c.quelle) : null))),
    el("div", { id: "fc-bottom" }, fcBottom())));
}

function fcBottom() {
  const F = state.fc;
  return [
    F.seen
      ? el("div", { class: "btn-row fc-rates" },
          el("button", { class: "btn fc-r fc-bad", onclick: () => fcRate(false) }, "✗ Nicht gewusst"),
          el("button", { class: "btn fc-r fc-ok", onclick: () => fcRate(true) }, "✓ Gewusst"))
      : el("div", { class: "btn-row fc-rates" }, el("button", { class: "btn", onclick: fcFlip }, "Umdrehen")),
    el("div", { class: "kbd-hint" }, F.seen
      ? "Karte anklicken / Leertaste: umdrehen · 1 oder ← Nicht gewusst · 2 oder → Gewusst · Z rückgängig · S markieren · E bearbeiten"
      : "Karte anklicken / Leertaste / Enter: umdrehen")];
}

function fcFlip() {
  const F = state.fc; if (!F) return;
  F.flipped = !F.flipped; if (F.flipped) F.seen = true;
  const card = document.getElementById("fc-flip");
  if (card) card.classList.toggle("flipped", F.flipped);
  const b = document.getElementById("fc-bottom");
  if (b) b.replaceChildren(...fcBottom());
}

function renderFcEnd() {
  const F = state.fc, back = F.back;
  const min = Math.max(1, Math.round((Date.now() - F.t0) / 60000));
  main().replaceChildren(el("div", { class: "wrap" },
    el("h1", {}, "Flashcards – fertig"),
    el("div", { class: "big-score" }, F.done),
    el("div", { class: "muted" }, `Karten in etwa ${min} Min.`),
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", { class: "verdict-ok" }, F.counts.ok), el("span", {}, "Gewusst")),
      el("div", { class: "stat" }, el("b", { class: "verdict-bad" }, F.counts.bad), el("span", {}, "Nicht gewusst"))),
    F.counts.bad ? el("p", { class: "muted" }, "Karten, die du nicht wusstest, kommen automatisch bald wieder.") : null,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => { state.fc = null; state.activePack = back; render(); } }, "Zur Übersicht"))));
}

/* ---------------- Bearbeiten / Verwalten ---------------- */

function fcEdit(c, done, newForPack) {
  const pack = newForPack || c.pack;
  const kaps = fcKapitel(pack);
  const kap = el("input", { type: "text", value: c ? c.kapitel || "" : (kaps[0] || ""), list: "fc-kaps", placeholder: "Kapitel / Thema" });
  const dl = el("datalist", { id: "fc-kaps" }, kaps.map(k => el("option", { value: k })));
  const v = el("textarea", { placeholder: "Vorderseite (Frage). **fett** möglich", style: "min-height:80px" }); v.value = c ? c.vorne : "";
  const h = el("textarea", { placeholder: "Rückseite (Antwort)", style: "min-height:110px" }); h.value = c ? c.hinten : "";
  const overlay = el("div", { class: "fc-modal" }, el("div", { class: "fc-modal-box" },
    el("h2", { style: "margin-top:0" }, c ? "Karte bearbeiten" : `Neue Karte · ${pack.fach}`),
    el("div", { class: "small muted" }, "Kapitel / Thema"), kap, dl,
    el("div", { class: "small muted", style: "margin-top:10px" }, "Vorderseite"), v,
    el("div", { class: "small muted", style: "margin-top:10px" }, "Rückseite"), h,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: () => save(false) }, "Speichern"),
      !c ? el("button", { class: "btn secondary", onclick: () => save(true) }, "Speichern + nächste") : null,
      c && !c.eigen ? el("button", { class: "btn ghost small", onclick: () => { delete fcStore("_kartenEdit", {})[pack.id + "|" + c.id]; saveProgress(); close(); } }, "Original wiederherstellen") : null,
      el("button", { class: "btn ghost", onclick: close }, "Abbrechen")),
    el("div", { class: "kbd-hint" }, "Strg+Enter speichern · Esc abbrechen")));
  function close() { overlay.remove(); document.removeEventListener("keydown", kd, true); done && done(); }
  function save(again) {
    const d = { kapitel: kap.value.trim() || "Eigene Karten", vorne: v.value.trim(), hinten: h.value.trim() };
    if (!d.vorne || !d.hinten) return toast("Vorder- und Rückseite ausfüllen.");
    if (c && c.eigen) { const arr = fcStore("_karten", {})[pack.id]; Object.assign(arr.find(x => x.id === c.id), d); Object.assign(c, d); }
    else if (c) { fcStore("_kartenEdit", {})[pack.id + "|" + c.id] = d; Object.assign(c, d); }
    else { const k = fcStore("_karten", {}); (k[pack.id] = k[pack.id] || []).push(Object.assign({ id: "u" + Date.now().toString(36) }, d)); }
    saveProgress(); toast("Gespeichert.");
    if (again) { v.value = ""; h.value = ""; v.focus(); } else close();
  }
  function kd(e) {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); save(false); }
    else e.stopPropagation();       // Tastenkürzel der Lernansicht nicht auslösen
  }
  document.addEventListener("keydown", kd, true);
  document.body.append(overlay);
  (c ? h : v).focus();
}

function fcManage(pack) {
  state.session = null; state.fc = null;
  state.fcm = { pack, q: "" };
  renderFcManage();
}

function renderFcManage() {
  const M = state.fcm, pack = M.pack, q = M.q.toLowerCase();
  renderSidebar();
  const cards = fcCards(pack).filter(c => !q || (c.vorne + " " + c.hinten + " " + c.kapitel).toLowerCase().includes(q));
  const byKap = new Map();
  for (const c of cards) { const k = c.kapitel || "Ohne Kapitel"; if (!byKap.has(k)) byKap.set(k, []); byKap.get(k).push(c); }
  const search = el("input", { type: "text", placeholder: "Suchen …", value: M.q, class: "fc-search", style: "font-size:17px;width:320px",
    oninput: () => { M.q = search.value; clearTimeout(M.t); M.t = setTimeout(() => { renderFcManage(); const s = document.querySelector("#main input"); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 200); } });
  main().replaceChildren(el("div", { class: "wrap" },
    el("div", { class: "quiz-top" }, el("button", { class: "btn ghost", onclick: () => { state.fcm = null; render(); } }, "✕"),
      el("h1", { style: "margin:0" }, `Karten verwalten · ${pack.fach}`)),
    el("div", { class: "btn-row", style: "align-items:center" },
      el("button", { class: "btn", onclick: () => fcEdit(null, () => renderFcManage(), pack) }, "+ Neue Karte"), search,
      el("span", { class: "muted small" }, `${cards.length} Karten`)),
    [...byKap.entries()].map(([k, arr]) => el("div", {},
      el("h2", {}, k),
      el("div", { class: "block-list" }, arr.map(c => {
        const s = fcSrs(c, false);
        return el("div", { class: "block-item fc-li" + (s && s.susp ? " susp" : ""), style: "cursor:default" },
          el("div", { class: "block-title" }, richText(c.vorne), el("div", { class: "muted small", style: "white-space:pre-wrap" }, richText(c.hinten))),
          el("div", { class: "fc-li-act" },
            c.eigen ? el("span", { class: "small muted" }, "eigene") : null,
            s && s.seen ? el("span", { class: "small muted" }, `${s.right}✓ ${s.wrong}✗ · fällig in ${Math.max(0, s.due - today())} T.`) : el("span", { class: "small muted" }, "neu"),
            el("button", { class: "btn ghost small", onclick: () => fcEdit(c, () => renderFcManage()) }, "✎"),
            el("button", { class: "btn ghost small", title: s && s.susp ? "Freigeben" : "Sperren", onclick: () => {
              const x = fcSrsMake(c, false);
              x.susp = !x.susp; saveProgress(); renderFcManage(); } }, s && s.susp ? "freigeben" : "⊘"),
            c.eigen ? el("button", { class: "btn ghost small", title: "Löschen", onclick: () => {
              if (!confirmInline("Karte löschen?")) return;
              const k = fcStore("_karten", {}); k[pack.id] = k[pack.id].filter(x => x.id !== c.id); saveProgress(); renderFcManage(); } }, "🗑") : null));
      })))),
    !cards.length ? el("div", { class: "muted" }, "Noch keine Karten. Mit \"+ Neue Karte\" anfangen.") : null));
}

/* ---------------- Tastatur ---------------- */

document.addEventListener("keydown", e => {
  const F = state.fc;
  if (!F || state.session || F.idx >= F.queue.length || document.querySelector(".fc-modal")) return;
  if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === " " || (!F.seen && e.key === "Enter")) { e.preventDefault(); fcFlip(); }
  else if (F.seen && (e.key === "1" || e.key === "ArrowLeft")) { e.preventDefault(); fcRate(false); }
  else if (F.seen && (e.key === "2" || e.key === "ArrowRight")) { e.preventDefault(); fcRate(true); }
  else if (/^z$/i.test(e.key) || e.key === "Backspace") { e.preventDefault(); fcUndo(); }
  else if (/^s$/i.test(e.key)) fcToggle("star");
  else if (/^e$/i.test(e.key)) { const c = F.queue[F.idx]; c.glossar ? glEdit(c.pack, glFind(c.pack, c.id.slice(3))) : fcEdit(c, () => renderFc()); }
  else if (e.key === "Escape") { F.idx = F.queue.length; renderFc(); }
});
