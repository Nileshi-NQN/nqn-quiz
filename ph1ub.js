/* NQN-Quiz – Physik 1: Übungsaufgaben aus dem Eduwiki (XXP2.PHY Übungsaufgaben HS)
 * Nutzt die Analysis-1-Ansichten (an1.js) für ein Unterpaket pack.ph_uebungen:
 * Wochen mit Stern, Themen mit Status (manuell überschreibbar), Markieren beim Lösen, Gezielte Übungen.
 * Der bisherige Physik-1-Inhalt (KI-Übungsprüfung, Formel-Labor) bleibt als eigener Tab.
 */
"use strict";

let ph1View = "wochen";

function ph1Sub(pack) {
  if (!pack.ph_uebungen) return null;
  if (!pack._ub) {
    pack._ub = Object.assign({}, pack.ph_uebungen, {
      id: pack.id, fach: pack.fach, an1: true, an1_ohne_note: true, an1_nur_gezielt: true, _parent: pack,
      an1_text_pruefungen: "Alle Übungsaufgaben aus dem Eduwiki, nach Semesterwoche. Mit ☆ markierte Wochen stehen zuoberst. " +
        "Starten = alle Aufgaben der Woche, einzelne Aufgaben über den Pfeil öffnen. Lösungen von Claude gerechnet (nicht offiziell, g = 9.81 m/s², Toleranz meist 2 %). " +
        "Die offiziellen Musterlösungen liegen im OneNote des Kurses.",
      an1_text_gezielt: "Zieht ganze Übungsaufgaben zu deinen schwächsten Themen. Bevorzugt Aufgaben, die du noch nicht kannst oder als schwierig markiert hast.",
    });
  }
  return pack._ub;
}

const ph1OrigRenderOverview = renderOverview;
renderOverview = function (pack) {
  if (pack && pack._parent) { state.activePack = pack._parent; pack = pack._parent; }
  const sub = pack && ph1Sub(pack);
  if (!sub) return ph1OrigRenderOverview(pack);
  ph1View = tabOf("ph1:" + pack.id, "wochen");
  const tabs = el("div", { class: "variant-switch an1-tabs" },
    [["wochen", "Übungsaufgaben"], ["themen", "Nach Thema"], ["gezielt", "Gezielte Übungen"], ["ki", "KI-Übungsprüfung & Formel-Labor"]].map(([k, l]) =>
      el("button", { class: "seg" + (ph1View === k ? " active" : ""), onclick: () => { ph1View = k; setTab("ph1:" + pack.id, k); render(); } }, l)));
  if (ph1View === "ki") {
    ph1OrigRenderOverview(pack);
    const wrap = main().querySelector(".wrap");
    if (wrap) wrap.insertBefore(tabs, wrap.children[1] || null);
    return;
  }
  const p = prog(pack.id);
  const qs = sub.probepruefung.flatMap(b => b.fragen);
  const done = qs.filter(q => p[q.id]).length, good = qs.filter(q => gekonnt(p[q.id])).length;
  const view = ph1View === "themen" ? an1ThemenView(sub) : ph1View === "gezielt" ? an1TrainingView(sub) : an1PruefungenView(sub);
  main().replaceChildren(el("div", { class: "wrap an1" },
    el("h1", {}, pack.fach),
    tabs,
    el("div", { class: "stats" },
      el("div", { class: "stat" }, el("b", {}, sub.probepruefung.length), el("span", {}, "Aufgaben")),
      el("div", { class: "stat" }, el("b", {}, done + "/" + qs.length), el("span", {}, "Teilaufgaben bearbeitet")),
      el("div", { class: "stat" }, el("b", {}, done ? pct(good / done) : "–"), el("span", {}, "gekonnt")),
      el("div", { class: "stat" }, el("b", {}, qs.filter(q => an1Mark(q.id) === "schwer").length), el("span", {}, "markiert schwierig"))),
    wdhBox(pack),
    view,
    el("p", { class: "muted small" }, "Quelle: ", el("a", { href: sub.quelle, target: "_blank", rel: "noopener" }, "Eduwiki XXP2.PHY Übungsaufgaben HS"))));
};

// Nach einer Session zeigt "Zur Übersicht" wieder das ganze Fach Physik 1 (nicht das Unterpaket)
const ph1OrigRender = render;
render = function () {
  if (state.activePack && state.activePack._parent) state.activePack = state.activePack._parent;
  ph1OrigRender();
};
