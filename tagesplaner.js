/* Tagesplaner: Web-Version von Nils' NQN-Calender (easy_calendar.py), im Orange/Blau-Schema.
 * + auf den Tag ziehen = neuer Termin (1 h, passt sich in Lücken ein), + anklicken = nächste freie Zeit,
 * Termin ziehen = verschieben, Ober-/Unterkante = Länge (min. 30 Min.), auf Abfalleimer = löschen,
 * Doppelklick = Name/Farbe ändern, Entf = ausgewählten Termin löschen. Termine im localStorage. */
"use strict";

const TP_KEY = "nqnTermine";
const TP_HOUR = 110, TP_PAD = 30, TP_SNAP = 15, TP_MIN = 30, TP_DEF = 60, TP_EDGE = 9, TP_DAY = 1440;
const TP_COLORS = ["#3c58d2", "#f08a3c", "#2e6b2c", "#851c2f", "#4a6fb0", "#c8692a", "#7c4bc4", "#2aa3a3"];
const TP_WD = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

let tpEvents = [];
try { tpEvents = JSON.parse(localStorage.getItem(TP_KEY)) || []; } catch (e) {}
const tpSave = () => localStorage.setItem(TP_KEY, JSON.stringify(tpEvents));
let tpDay = new Date(), tpSel = null, tpScrolled = false;
const tpIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const tpSnap = m => Math.round(m / TP_SNAP) * TP_SNAP;
const tpY = m => TP_PAD + m / 60 * TP_HOUR;
const tpM = y => (y - TP_PAD) / TP_HOUR * 60;
const tpHm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const tpDayEvents = () => tpEvents.filter(e => e.date === tpIso(tpDay)).sort((a, b) => a.start - b.start || a.end - b.end);
const tpIntervals = ex => tpDayEvents().filter(e => e.id !== ex).map(e => [e.start, e.end]);

function tpGaps(iv) {
  const g = []; let cur = 0;
  for (const [s, e] of iv.slice().sort((a, b) => a[0] - b[0])) { if (s > cur) g.push([cur, s]); cur = Math.max(cur, e); }
  if (cur < TP_DAY) g.push([cur, TP_DAY]);
  return g;
}
// Platz suchen: Lücke unter dem Mauszeiger, an Nachbarn andocken, bei Bedarf kürzer (min. 30 Min.)
function tpFit(want, dur, iv) {
  const gaps = tpGaps(iv).filter(g => g[1] - g[0] >= TP_MIN);
  if (!gaps.length) return null;
  const c = want + dur / 2;
  const dist = g => g[0] <= c && c <= g[1] ? 0 : Math.min(Math.abs(c - g[0]), Math.abs(c - g[1]));
  const [a, b] = gaps.reduce((x, y) => dist(y) < dist(x) ? y : x);
  const d = Math.min(dur, b - a);
  let s = Math.max(a, Math.min(tpSnap(want), b - d));
  if (s - a < TP_SNAP) s = a;
  let e = s + d;
  if (b - e > 0 && b - e < TP_SNAP) e = b;
  return [s, e];
}

function openTp() {
  tcLeave();
  state.session = null; state.learn = null; state.zgame = null; state.fc = null; state.fcm = null; state.activePack = null;
  state.kal = null; state.tp = true; tpScrolled = false; render();
}
const _tpRender = render;
render = function () {
  if (state.activePack || state.session || state.kal) state.tp = null;
  document.getElementById("tp-btn")?.classList.toggle("active", !!state.tp);
  if (state.tp) { renderSidebar(); document.getElementById("kal-btn")?.classList.remove("active"); return renderTp(); }
  _tpRender();
};
const _tpGoHome = goHome;
goHome = function () { state.tp = null; _tpGoHome(); };

function renderTp() {
  tpDay = new Date();
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const isToday = tpIso(tpDay) === tpIso(now);
  const H = tpY(TP_DAY) + TP_PAD;
  const scroller = el("div", { class: "tp-scroll" });
  const col = el("div", { class: "tp-col", style: `height:${H}px` });
  for (let m = 0; m <= TP_DAY; m += 15) {
    const hour = m % 60 === 0;
    col.append(el("div", { class: "tp-tick" + (hour ? " h" : ""), style: `top:${tpY(m)}px` }));
    if (hour && m < TP_DAY) col.append(el("div", { class: "tp-hl", style: `top:${tpY(m)}px` }, tpHm(m)));
  }
  const area = el("div", { class: "tp-area", style: `height:${H}px` });
  for (let m = 0; m <= TP_DAY; m += 60) area.append(el("div", { class: "tp-line", style: `top:${tpY(m)}px` }));
  const arrow = isToday ? el("div", { class: "tp-arrow", style: `top:${tpY(nowM) - 30}px`,
    html: `<svg viewBox="0 0 70 60" width="70" height="60"><path d="M8 8 L62 30 L8 52 Z" fill="currentColor" stroke="currentColor" stroke-width="14" stroke-linejoin="round"/></svg>` }) : null;

  // Termine (überlappende nebeneinander)
  const evs = tpDayEvents(), lanes = [];
  let group = [], gEnd = -1;
  const flush = () => { const ends = []; for (const e of group) { let i = ends.findIndex(x => x <= e.start); if (i < 0) { i = ends.length; ends.push(0); } ends[i] = e.end; lanes.push([e, i, 0]); } lanes.slice(-group.length).forEach(l => l[2] = ends.length); };
  for (const e of evs) { if (group.length && e.start >= gEnd) { flush(); group = []; gEnd = -1; } group.push(e); gEnd = Math.max(gEnd, e.end); }
  if (group.length) flush();
  for (const [e, i, n] of lanes) area.append(tpBubble(e, i, n));

  scroller.append(el("div", { class: "tp-day", style: `height:${H}px` }, arrow, col, area));
  const plus = el("div", { class: "tp-tile tp-plus", title: "Klicken: nächste freie Zeit · Ziehen: auf den Tag legen",
    html: `<svg viewBox="0 0 24 24" width="58" height="58" stroke="currentColor" stroke-width="4.2" stroke-linecap="butt"><path d="M12 2v20M2 12h20"/></svg>` });
  const trash = el("div", { class: "tp-tile tp-trash", title: "Termin hierher ziehen = löschen",
    html: `<svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>` });
  const clock = el("div", { class: "tp-clock" }, tpHm(nowM));
  const head = el("div", { class: "tp-head" },
    el("div", { class: "tp-date" }, `${TP_WD[tpDay.getDay()]}, ${tpDay.toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric" })}`));
  main().replaceChildren(el("div", { class: "tp" }, head, el("div", { class: "tp-body" },
    el("div", { class: "tp-wrap" }, scroller, el("div", { class: "tp-cap top" }), el("div", { class: "tp-cap bot" })),
    el("div", { class: "tp-side" }, clock, el("div", { style: "flex:1" }), plus, trash))));

  if (!tpScrolled) { tpScrolled = true; renderTp.pos = Math.max(0, tpY(isToday ? nowM : 8 * 60) - 140); }
  scroller.scrollTop = renderTp.pos || 0;
  scroller.addEventListener("scroll", () => { renderTp.pos = scroller.scrollTop; });
  tpWire(scroller, area, plus, trash);
  clearInterval(renderTp._t);
  renderTp._t = setInterval(() => {
    if (!document.body.contains(clock)) return clearInterval(renderTp._t);
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
    if (tpIso(n) !== tpIso(tpDay)) { tpSel = null; tpScrolled = false; return render(); }   // nach Mitternacht: neuer Tag
    clock.textContent = tpHm(m);
    if (arrow) arrow.style.top = tpY(m) - 30 + "px";
  }, 15000);
}

function tpBubble(e, lane, n, ghost) {
  const h = tpY(e.end) - tpY(e.start) - 6;
  const b = el("div", { class: "tp-ev" + (e.id === tpSel ? " sel" : "") + (ghost ? " ghost" : ""), "data-id": e.id || "",
    style: `top:${tpY(e.start) + 3}px;height:${h}px;left:calc(${lane / n * 100}% + 6px);width:calc(${100 / n}% - 12px);background:${e.color};border-radius:${Math.min(36, h / 2)}px;font-size:${h > 80 ? 28 : h > 45 ? 20 : 14}px` },
    el("span", {}, e.title || ""));
  return b;
}

function tpWire(scroller, area, plus, trash) {
  const minAt = ev => tpM(ev.clientY - area.getBoundingClientRect().top);
  const overTrash = ev => { const r = trash.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
  const overArea = ev => { const r = scroller.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
  let drag = null, ghost = null;
  const autoscroll = ev => { const r = scroller.getBoundingClientRect(); if (ev.clientY < r.top + 40) scroller.scrollTop -= 18; else if (ev.clientY > r.bottom - 40) scroller.scrollTop += 18; };
  const showGhost = g => { ghost?.remove(); ghost = g ? tpBubble(g, 0, 1, true) : null; if (ghost) area.append(ghost); };

  // + : Klick = nächste freie Zeit, Ziehen = an Position ablegen
  plus.addEventListener("pointerdown", ev => { ev.preventDefault(); drag = { kind: "plus", x: ev.clientX, y: ev.clientY, moved: false }; plus.setPointerCapture(ev.pointerId); });
  plus.addEventListener("pointermove", ev => {
    if (!drag || drag.kind !== "plus") return;
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 5) drag.moved = true;
    if (!drag.moved) return;
    autoscroll(ev);
    const f = overArea(ev) ? tpFit(minAt(ev) - TP_DEF / 2, TP_DEF, tpIntervals()) : null;
    drag.slot = f; showGhost(f && { start: f[0], end: f[1], color: TP_COLORS[0], title: "" });
  });
  plus.addEventListener("pointerup", () => {
    if (!drag || drag.kind !== "plus") return;
    const d = drag; drag = null; showGhost(null);
    let slot = d.slot;
    if (!d.moved) {
      const n = new Date(), want = tpIso(tpDay) === tpIso(n) ? Math.ceil((n.getHours() * 60 + n.getMinutes()) / TP_SNAP) * TP_SNAP : 8 * 60;
      const g = tpGaps(tpIntervals()).find(g => g[1] - Math.max(g[0], want) >= TP_MIN);
      slot = g && tpFit(Math.max(g[0], want), TP_DEF, tpIntervals());
    }
    if (!slot) { if (!d.moved) toast("Kein freier Platz mehr an diesem Tag."); return; }
    const used = new Set(tpDayEvents().map(e => e.color));
    tpDialog(null, TP_COLORS.find(c => !used.has(c)) || TP_COLORS[0], res => {
      const e = { id: Math.random().toString(36).slice(2), date: tpIso(tpDay), start: slot[0], end: slot[1], ...res };
      tpEvents.push(e); tpSel = e.id; tpSave(); render();
    });
  });

  // Termine: verschieben / Länge ändern / löschen
  area.addEventListener("pointermove", ev => {
    if (drag) return;
    const b = ev.target.closest(".tp-ev"); if (!b) { area.style.cursor = ""; return; }
    const r = b.getBoundingClientRect();
    area.style.cursor = ev.clientY - r.top < TP_EDGE || r.bottom - ev.clientY < TP_EDGE ? "ns-resize" : "grab";
  });
  area.addEventListener("pointerdown", ev => {
    const b = ev.target.closest(".tp-ev"); if (!b || ev.button) return;
    const e = tpEvents.find(x => x.id === b.dataset.id); if (!e) return;
    const r = b.getBoundingClientRect();
    const mode = ev.clientY - r.top < TP_EDGE ? "top" : r.bottom - ev.clientY < TP_EDGE ? "bottom" : "move";
    tpSel = e.id; area.querySelectorAll(".tp-ev.sel").forEach(x => x.classList.remove("sel")); b.classList.add("sel");
    drag = { kind: "ev", e, b, mode, off: minAt(ev) - e.start, y: ev.clientY, moved: false };
    area.setPointerCapture(ev.pointerId); ev.preventDefault();
  });
  area.addEventListener("pointermove", ev => {
    if (!drag || drag.kind !== "ev") return;
    if (Math.abs(ev.clientY - drag.y) > 4 || overTrash(ev)) drag.moved = true;
    if (!drag.moved) return;
    autoscroll(ev);
    const e = drag.e, iv = tpIntervals(e.id), m = minAt(ev);
    trash.classList.toggle("hot", drag.mode === "move" && overTrash(ev));
    let s = e.start, en = e.end;
    if (drag.mode === "move") { const f = tpFit(m - drag.off, e.end - e.start, iv); if (f) [s, en] = f; }
    else {
      const gap = tpGaps(iv).find(g => g[0] <= e.start && e.end <= g[1]) || [0, TP_DAY];
      if (drag.mode === "top") s = Math.max(gap[0], Math.min(tpSnap(m), e.end - TP_MIN));
      else en = Math.min(gap[1], Math.max(tpSnap(m), e.start + TP_MIN));
    }
    drag.slot = [s, en];
    const h = tpY(en) - tpY(s) - 6;
    Object.assign(drag.b.style, { top: tpY(s) + 3 + "px", height: h + "px", left: "6px", width: "calc(100% - 12px)", zIndex: 5,
      opacity: trash.classList.contains("hot") ? .4 : 1 });
  });
  area.addEventListener("pointerup", ev => {
    if (!drag || drag.kind !== "ev") return;
    const d = drag; drag = null; trash.classList.remove("hot");
    if (!d.moved) return;
    if (d.mode === "move" && overTrash(ev)) { tpEvents = tpEvents.filter(x => x.id !== d.e.id); tpSel = null; }
    else if (d.slot) [d.e.start, d.e.end] = d.slot;
    tpSave(); render();
  });
  area.addEventListener("dblclick", ev => {
    const b = ev.target.closest(".tp-ev"); const e = b && tpEvents.find(x => x.id === b.dataset.id); if (!e) return;
    tpDialog(e, e.color, res => { if (res === "del") tpEvents = tpEvents.filter(x => x !== e); else Object.assign(e, res); tpSave(); render(); });
  });
}

function tpDialog(e, color, done) {
  const name = el("input", { type: "text", placeholder: "Name des Termins" }); name.value = e ? e.title : "";
  let col = color;
  const sw = el("div", { class: "tp-sw" }, ...TP_COLORS.map(c => el("button", { class: "tp-swatch" + (c === col ? " on" : ""), style: `background:${c}`,
    onclick: ev => { col = c; sw.querySelectorAll(".tp-swatch").forEach(x => x.classList.remove("on")); ev.currentTarget.classList.add("on"); } })));
  const ok = () => { close(); done({ title: name.value.trim() || "Termin", color: col }); };
  name.addEventListener("keydown", ev => { if (ev.key === "Enter") ok(); });
  const overlay = el("div", { class: "fc-modal", onclick: ev => { if (ev.target === overlay) close(); } },
    el("div", { class: "fc-modal-box", style: "width:min(440px,92vw)" },
      el("h2", { style: "margin-top:0" }, e ? "Termin bearbeiten" : "Neuer Termin"), name, sw,
      el("div", { class: "btn-row" }, el("button", { class: "btn", onclick: ok }, "OK"),
        e ? el("button", { class: "btn secondary", onclick: () => { close(); done("del"); } }, "Löschen") : null,
        el("button", { class: "btn secondary", onclick: () => close() }, "Abbrechen"))));
  function close() { overlay.remove(); }
  document.body.append(overlay); name.focus();
}

document.addEventListener("keydown", ev => {
  if (!state.tp || !tpSel || ev.key !== "Delete" || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  tpEvents = tpEvents.filter(x => x.id !== tpSel); tpSel = null; tpSave(); render();
});

/* ---------------- Augen-Pause (wie im NQN-Calender): XX:00, XX:20, XX:40 für 60 s ---------------- */
function tpEyePopup() {
  if (document.querySelector(".tp-eye")) return;
  const pop = el("div", { class: "tp-eye", title: "Augen-Pause: 20 Sekunden in die Ferne schauen. Klicken zum Schliessen.",
    html: `<svg viewBox="0 0 300 200" width="100%" height="100%"><path d="M22 100 Q150 -10 278 100 Q150 210 22 100 Z" fill="#fff"/><circle cx="150" cy="100" r="46" fill="#000"/></svg>` });
  const hide = () => { pop.classList.remove("in"); setTimeout(() => pop.remove(), 400); };
  pop.addEventListener("click", hide);
  document.body.append(pop);
  requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add("in")));
  setTimeout(hide, 60000);
  if (document.hidden && "Notification" in window && Notification.permission === "granted")
    kalNotify("Augen-Pause 👀", "20 Sekunden in die Ferne schauen.", "eye");
}
setInterval(() => {
  if (!kal.augen || !window.nqnUser) return;
  const n = new Date(), key = n.getHours() + ":" + n.getMinutes();
  if (n.getMinutes() % 20 === 0 && tpEyePopup._k !== key) { tpEyePopup._k = key; tpEyePopup(); }
}, 5000);
