/* Startbildschirm-Extras: Konfetti nach 10x Zwinkern, Info zum Erstellen von Fragenpaketen */

let blinkCount = 0;
function countBlink() {
  blinkCount++;
  if (blinkCount % 10 === 0) confetti();
}

function confetti() {
  const cv = el("canvas", { class: "confetti" });
  document.body.append(cv);
  const ctx = cv.getContext("2d");
  const W = cv.width = window.innerWidth, H = cv.height = window.innerHeight;
  const cols = ["#f78f3f", "#5179bd", "#ffffff", "#d1404f", "#f5c542"];
  const parts = Array.from({ length: 180 }, () => ({
    x: W / 2 + (Math.random() - .5) * 200, y: H * .45,
    vx: (Math.random() - .5) * 18, vy: -Math.random() * 18 - 6,
    w: 6 + Math.random() * 8, h: 4 + Math.random() * 6,
    r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.floor(Math.random() * cols.length)]
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    if (t - t0 < 3500) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}

const PACK_PROMPT = `Du erstellst ein Fragenpaket für meine Lern-App "NQN-Quiz". Grundlage sind NUR die angehängten Unterlagen (Skript, Folien, Probeprüfung). Keine Informationen aus dem Internet.

Fach: [NAME DES FACHS]
Kürzel für den Tab (max. 6 Zeichen): [z.B. PHYS]
Sprache der Fragen: [Deutsch / Englisch]
Prüfungsformat: [z.B. 90 Min., nur Multiple Choice a–e, genau 1 Antwort richtig]
Umfang: [z.B. 6 Themenblöcke à 8 Fragen]

Gib das Ergebnis als EINE JSON-Datei aus (Dateiname: kuerzel.json). Keine Kommentare im JSON. Struktur:

{
  "format": "nqn-quiz/1",
  "id": "eindeutige-id-ohne-leerzeichen",
  "fach": "Voller Name des Fachs",
  "kuerzel": "KURZ",
  "beschreibung": "1–2 Sätze zum Fach und zur Prüfung",
  "version": 1,
  "bloecke": [
    { "titel": "Thema des Blocks", "kapitel": "Kapitel im Skript",
      "fragen": [ ...Fragen... ] }
  ],
  "flashcards": [
    { "id": "fc-001", "kapitel": "Thema", "vorne": "Ganze, klare Frage?", "hinten": "Kurze Antwort (1–2 Sätze)", "quelle": "Skript S. 12" }
  ]
}

Fragetypen (jede Frage braucht eine eindeutige "id"):

Multiple Choice:
{ "id": "b1-q1", "typ": "mc", "frage": "...", "optionen": ["A", "B", "C", "D"], "richtig": [1], "erklaerung": "Warum B richtig ist", "quelle": "Skript S. 5" }
- "richtig" enthält die Indizes der richtigen Optionen (0 = erste).
- Ja/Nein-Fragen: "optionen": ["Ja", "Nein"], "fixe_reihenfolge": true. Wahr/Falsch genauso mit ["Wahr", "Falsch"].
- Optional "punkte": 2 für Fragen mit doppeltem Gewicht.

Freitext (Selbstbewertung):
{ "id": "b1-q2", "typ": "text", "frage": "...", "musterloesung": "Vollständige Musterantwort", "kernpunkte": ["Punkt 1", "Punkt 2", "Punkt 3"], "quelle": "..." }

Rechenaufgabe:
{ "id": "b1-q3", "typ": "zahl", "frage": "...", "loesung": 42.5, "einheit": "kt", "toleranz": 0.5, "erklaerung": "Rechenweg", "quelle": "..." }

Optional: Wenn ich dir eine echte Probeprüfung gebe, übernimm sie 1:1 zusätzlich im Feld "probepruefung" (gleicher Aufbau wie "bloecke").

Regeln:
- Fragen eindeutig formulieren, nur Stoff aus den Unterlagen.
- Flashcards: ganze Fragen auf der Vorderseite, kurze einfache Antworten. Breites Grundwissen, keine Detailtiefe.
- Prüfe am Schluss, dass das JSON gültig ist.`;

function showPackInfo() {
  const pre = el("textarea", { class: "info-prompt", readOnly: true });
  pre.value = PACK_PROMPT;
  const copyBtn = el("button", { class: "btn", onclick: async () => {
    try { await navigator.clipboard.writeText(PACK_PROMPT); }
    catch (e) { pre.select(); document.execCommand("copy"); }
    copyBtn.textContent = "Kopiert ✓"; setTimeout(() => copyBtn.textContent = "Prompt kopieren", 1800);
  } }, "Prompt kopieren");
  const overlay = el("div", { class: "fc-modal", onclick: e => { if (e.target === overlay) close(); } },
    el("div", { class: "fc-modal-box info-box" },
      el("h2", { style: "margin-top:0" }, "Wie erstelle ich ein Fragenpaket?"),
      el("p", {}, "Ein Fragenpaket ist eine ", el("b", {}, ".json"), "-Datei mit den Fragen und Flashcards für ein Fach. Die App liest sie offline, du brauchst keinen API-Schlüssel."),
      el("ol", {},
        el("li", {}, "Öffne einen neuen Chat auf claude.ai."),
        el("li", {}, "Lade die Unterlagen als PDF hoch (Skript, Folien, ev. Probeprüfung). Text-PDFs funktionieren am besten, keine Scans."),
        el("li", {}, "Kopiere den Prompt unten, füll die Klammern [ … ] aus und schick ihn ab."),
        el("li", {}, "Speichere die Antwort als Datei, z.B. ", el("b", {}, "phys.json"), ". Wenn Claude keine Datei anbietet: Text in den Editor kopieren und mit der Endung .json speichern."),
        el("li", {}, "In der App auf ", el("b", {}, "Fragenpaket importieren"), " oder das ", el("b", {}, "+"), " links klicken und die Datei wählen.")),
      el("h3", {}, "Geht das mit der Gratis-Version von Claude?"),
      el("p", {}, "Ja. Auch im Free-Plan kannst du PDFs hochladen und Claude die Datei schreiben lassen. Der Free-Plan hat aber ein kleines Nutzungslimit, das alle paar Stunden zurückgesetzt wird. Bei einem grossen Skript lieber kleiner anfangen (z.B. 3 Blöcke à 5 Fragen und 20 Flashcards) oder das Paket in mehreren Chats Block für Block erstellen lassen. Bricht die Antwort ab, schreib „weiter“."),
      el("h3", {}, "Prompt zum Kopieren"),
      pre,
      el("div", { class: "btn-row" }, copyBtn, el("button", { class: "btn secondary", onclick: () => close() }, "Schliessen"))));
  function close() { overlay.remove(); document.removeEventListener("keydown", kd, true); }
  function kd(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  document.addEventListener("keydown", kd, true);
  document.body.append(overlay);
}

function goHome() {
  tcLeave();   // offene Übung des Fach-Tabs merken
  state.session = null; state.learn = null; state.zgame = null; state.fc = null; state.fcm = null; state.activePack = null;
  render();
}
