/* NQN-Quiz – Glossar pro Fach
 * Paket-Feld "glossar": [{id, begriff, varianten?: [..], kurz?: "deutsche Kurzübersetzung", erklaerung, kapitel?}]
 * Nutzerdaten in fortschritt.json unter "_glossar": { packId: { stern: {id: true}, eigene: [{id, begriff, erklaerung, kurz}], edit: {id: {...}} } }
 * - Begriffe werden in Fragen, Erklärungen, Flashcards und im Glossar selbst automatisch unterstrichen (anklickbar → Popup).
 * - Andere Wörter markieren → "+ Glossar" → eigener Begriff.
 * - Glossar-Bereich ganz unten in der Fach-Übersicht: Suche, markierte zuoberst, A–Z.
 */
"use strict";

function glStore(pack) {
  const all = state.progress._glossar || (state.progress._glossar = {});
  const g = all[pack.id] || (all[pack.id] = {});
  g.stern = g.stern || {}; g.eigene = g.eigene || []; g.edit = g.edit || {};
  return g;
}
function glTerms(pack) {
  if (!pack) return [];
  const g = glStore(pack);
  const base = (pack.glossar || []).map(t => Object.assign({}, t, g.edit[t.id] || {}, { eigen: false }));
  return base.concat(g.eigene.map(t => Object.assign({}, t, { eigen: true })))
    .map(t => Object.assign(t, { pack, stern: !!g.stern[t.id] }));
}
function glHas(pack) { return glTerms(pack).length > 0 || !!(pack && (pack.bloecke || pack.flashcards)); }
const glCollator = new Intl.Collator("de", { sensitivity: "base" });

/* ---------------- Begriffe im Text finden ---------------- */

const glRegexCache = new Map();
function glRegex(pack) {
  const terms = glTerms(pack);
  const key = pack.id + "|" + terms.map(t => t.id + ":" + t.begriff + (t.varianten || []).join(",")).join(";");
  const c = glRegexCache.get(pack.id);
  if (c && c.key === key) return c;
  const forms = [];
  for (const t of terms) for (const f of [t.begriff, ...(t.varianten || [])]) if (f && f.trim().length >= 2) forms.push([f.trim(), t]);
  forms.sort((a, b) => b[0].length - a[0].length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const map = new Map(forms.map(([f, t]) => [f.toLowerCase(), { t, f, exact: /^[A-Z0-9ÄÖÜ]{2,6}$/.test(f) }]));
  const re = forms.length ? new RegExp("(?<![\\p{L}\\p{N}])(" + forms.map(([f]) => esc(f)).join("|") + ")(s|es|e|en|n)?(?![\\p{L}\\p{N}])", "giu") : null;
  const out = { key, re, map };
  glRegexCache.set(pack.id, out);
  return out;
}

function glPackNow() {
  if (state.session) return state.session.pack;
  if (state.fc) { const c = state.fc.queue[state.fc.idx]; return c ? c.pack : null; }
  return state.activePack;
}

// Text-Knoten in einem Element durchgehen und Begriffe einpacken
function glLinkify(root, pack) {
  if (!pack) return;
  const { re, map } = glRegex(pack);
  if (!re) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => n.parentElement.closest(".gl-term, button, input, textarea, .gl-nolink, .q-meta, pre, code") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const txt = n.nodeValue; re.lastIndex = 0;
    let m, last = 0; const frag = document.createDocumentFragment(); let hit = false;
    while ((m = re.exec(txt))) {
      const hitInfo = map.get(m[1].toLowerCase()); if (!hitInfo) continue;
      if (hitInfo.exact && (m[1] !== hitInfo.f || m[2])) continue;   // Abkürzungen nur in exakter Schreibweise
      const t = hitInfo.t;
      hit = true;
      frag.append(txt.slice(last, m.index));
      const sp = document.createElement("span");
      sp.className = "gl-term" + (t.stern ? " star" : ""); sp.textContent = m[0]; sp.dataset.gl = t.id;
      frag.append(sp); last = m.index + m[0].length;
    }
    if (!hit) continue;
    frag.append(txt.slice(last));
    n.replaceWith(frag);
  }
}

const GL_SCOPES = ".q-card, .feedback, .fc-face, .gl-def, .option";
function glScan() {
  const pack = glPackNow();
  if (!pack || !(pack.glossar || glStore(pack).eigene.length)) return;
  document.querySelectorAll("#main " + GL_SCOPES.split(", ").join(", #main ")).forEach(e => {
    if (e.dataset.glDone) return;
    e.dataset.glDone = "1";
    if (e.classList.contains("fc-face") && state.fc && (state.fc.queue[state.fc.idx] || {}).glossar) return;   // Glossar-Karte selbst nicht verlinken
    glLinkify(e, pack);
  });
}
new MutationObserver(() => { clearTimeout(glScan._t); glScan._t = setTimeout(glScan, 0); })
  .observe(document.getElementById("main"), { childList: true, subtree: true });

/* ---------------- Popup an einem Wort ---------------- */

let glPop = null;
function glClosePop() { if (glPop) { glPop.remove(); glPop = null; } }
function glFind(pack, id) { return glTerms(pack).find(t => t.id === id); }

function glShowPop(anchor, pack, t) {
  glClosePop();
  const g = glStore(pack);
  const starBtn = el("button", { class: "gl-star" + (t.stern ? " on" : ""), title: "Markieren: kommt im Glossar zuoberst",
    onclick: e => { e.stopPropagation(); glToggleStar(pack, t.id); const nt = glFind(pack, t.id); glShowPop(anchor, pack, nt); } }, t.stern ? "★" : "☆");
  const def = el("div", { class: "gl-def" }, richText(t.erklaerung));
  glPop = el("div", { class: "gl-pop", onclick: e => {
      const s = e.target.closest(".gl-term"); if (s) { e.stopPropagation(); const nt = glFind(pack, s.dataset.gl); if (nt) glShowPop(s, pack, nt); }
    } },
    el("div", { class: "gl-pop-head" }, el("b", {}, t.begriff), starBtn),
    t.kurz ? el("div", { class: "gl-kurz" }, t.kurz) : null,
    def,
    el("div", { class: "gl-pop-foot" },
      t.kapitel ? el("span", {}, t.kapitel) : el("span", {}, t.eigen ? "eigener Begriff" : ""),
      el("button", { class: "btn ghost small", onclick: e => { e.stopPropagation(); glClosePop(); glEdit(pack, t); } }, "✎")));
  glPop.style.left = "0px"; glPop.style.top = "0px"; glPop.style.visibility = "hidden";
  document.body.append(glPop);
  glLinkify(def, pack);
  def.querySelectorAll(".gl-term").forEach(s => { if (s.dataset.gl === t.id) s.replaceWith(document.createTextNode(s.textContent)); });
  // Position: unter dem Wort, Pfeil zeigt auf das Wort
  const r = anchor.getBoundingClientRect(), pw = glPop.offsetWidth, ph = glPop.offsetHeight;
  let left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
  let top = r.bottom + 12, below = true;
  if (top + ph > window.innerHeight - 8 && r.top - ph - 12 > 8) { top = r.top - ph - 12; below = false; }
  glPop.style.left = left + "px"; glPop.style.top = top + "px";
  glPop.classList.add(below ? "below" : "above");
  glPop.style.setProperty("--ax", (r.left + r.width / 2 - left) + "px");
  glPop.style.visibility = "";
}

function glToggleStar(pack, id) {
  const g = glStore(pack);
  if (g.stern[id]) delete g.stern[id]; else g.stern[id] = true;
  glRegexCache.delete(pack.id);
  saveProgress();
  document.querySelectorAll(`.gl-term[data-gl="${CSS.escape(id)}"]`).forEach(s => s.classList.toggle("star", !!g.stern[id]));
  if (document.getElementById("gl-list")) glRenderList(pack);
}

/* ---------------- Wort markieren → eigener Begriff ---------------- */

let glAddBtn = null;
function glHideAdd() { if (glAddBtn) { glAddBtn.remove(); glAddBtn = null; } }
document.addEventListener("mouseup", e => {
  if (e.target.closest(".gl-pop, .gl-add, .fc-modal")) return;
  setTimeout(() => {
    glHideAdd();
    const sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
    const txt = sel.toString().trim().replace(/\s+/g, " ");
    if (txt.length < 2 || txt.length > 50) return;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    if (!node || !node.closest("#main") || !node.closest(GL_SCOPES)) return;
    const pack = glPackNow(); if (!pack) return;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    glAddBtn = el("button", { class: "gl-add", onmousedown: ev => ev.preventDefault(), onclick: ev => {
      ev.stopPropagation(); glHideAdd(); sel.removeAllRanges(); glEdit(pack, null, txt); } }, `+ „${txt.length > 24 ? txt.slice(0, 24) + "…" : txt}“ ins Glossar`);
    document.body.append(glAddBtn);
    glAddBtn.style.left = Math.min(window.innerWidth - glAddBtn.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - glAddBtn.offsetWidth / 2)) + "px";
    glAddBtn.style.top = Math.max(8, r.top - glAddBtn.offsetHeight - 8) + "px";
  }, 0);
});

document.addEventListener("click", e => {
  const s = e.target.closest(".gl-term");
  if (s && !e.target.closest(".gl-pop")) {
    e.stopPropagation(); e.preventDefault();
    const pack = glPackNow(), t = pack && glFind(pack, s.dataset.gl);
    if (t) glShowPop(s, pack, t);
    return;
  }
  if (!e.target.closest(".gl-pop")) glClosePop();
}, true);
document.addEventListener("keydown", e => { if (e.key === "Escape" && glPop) { e.stopPropagation(); glClosePop(); } }, true);
document.getElementById("main").addEventListener("scroll", () => { glClosePop(); glHideAdd(); });
window.addEventListener("resize", () => { glClosePop(); glHideAdd(); });

/* ---------------- Begriff bearbeiten / hinzufügen ---------------- */

function glEdit(pack, t, preset) {
  const g = glStore(pack);
  const b = el("input", { type: "text", placeholder: "Begriff" }); b.value = t ? t.begriff : (preset || "");
  const k = el("input", { type: "text", placeholder: "Kurz / Übersetzung (optional)" }); k.value = t ? (t.kurz || "") : "";
  const d = el("textarea", { placeholder: "Erklärung. **fett** möglich", style: "min-height:110px" }); d.value = t ? t.erklaerung : "";
  const overlay = el("div", { class: "fc-modal" }, el("div", { class: "fc-modal-box" },
    el("h2", { style: "margin-top:0" }, t ? "Begriff bearbeiten" : `Neuer Begriff · ${pack.fach}`),
    el("div", { class: "small muted" }, "Begriff"), b,
    el("div", { class: "small muted", style: "margin-top:10px" }, "Kurz / Übersetzung"), k,
    el("div", { class: "small muted", style: "margin-top:10px" }, "Erklärung"), d,
    el("div", { class: "btn-row" },
      el("button", { class: "btn", onclick: save }, "Speichern"),
      t && !t.eigen && g.edit[t.id] ? el("button", { class: "btn ghost small", onclick: () => { delete g.edit[t.id]; done(); } }, "Original wiederherstellen") : null,
      t && t.eigen ? el("button", { class: "btn ghost small", onclick: () => {
        if (!confirmInline("Begriff löschen?")) return;
        g.eigene = g.eigene.filter(x => x.id !== t.id); delete g.stern[t.id]; done(); } }, "🗑 Löschen") : null,
      el("button", { class: "btn ghost", onclick: close }, "Abbrechen"))));
  function close() { overlay.remove(); document.removeEventListener("keydown", kd, true); }
  function done() { glRegexCache.delete(pack.id); saveProgress(); close(); toast("Gespeichert."); render(); }
  function save() {
    const v = { begriff: b.value.trim(), kurz: k.value.trim(), erklaerung: d.value.trim() };
    if (!v.begriff || !v.erklaerung) return toast("Begriff und Erklärung ausfüllen.");
    if (t && t.eigen) Object.assign(g.eigene.find(x => x.id === t.id), v);
    else if (t) g.edit[t.id] = v;
    else { const id = "u" + Date.now().toString(36); g.eigene.push(Object.assign({ id }, v)); g.stern[id] = true; }
    done();
  }
  function kd(e) {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); save(); }
    else e.stopPropagation();
  }
  document.addEventListener("keydown", kd, true);
  document.body.append(overlay);
  (t ? d : (preset ? d : b)).focus();
}

/* ---------------- Glossar-Bereich in der Fach-Übersicht ---------------- */

const glQuery = {};
function renderGlossarSection(pack) {
  const terms = glTerms(pack);
  const search = el("input", { type: "text", class: "gl-search", placeholder: "Begriff suchen …", value: glQuery[pack.id] || "",
    oninput: () => { glQuery[pack.id] = search.value; glRenderList(pack); } });
  const sec = el("div", { class: "gl-sec", id: "glossar" },
    el("div", { class: "gl-sec-head" },
      el("h2", {}, "Glossar"),
      el("span", { class: "gl-count" }, `${terms.length} Begriffe · ${terms.filter(t => t.stern).length} ★`),
      el("button", { class: "btn secondary small", style: "margin-left:auto", onclick: () => glEdit(pack, null) }, "+ Begriff")),
    el("div", { class: "small muted", style: "margin:-4px 0 12px" }, "Tipp: In Fragen sind Glossar-Begriffe gepunktet unterstrichen. Anklicken zeigt die Erklärung. Andere Wörter markieren, um sie aufzunehmen."),
    search,
    el("div", { id: "gl-list" }));
  setTimeout(() => glRenderList(pack), 0);
  return sec;
}

function glRenderList(pack) {
  const host = document.getElementById("gl-list"); if (!host) return;
  const q = (glQuery[pack.id] || "").toLowerCase().trim();
  const terms = glTerms(pack).filter(t => !q || (t.begriff + " " + (t.kurz || "") + " " + t.erklaerung + " " + (t.varianten || []).join(" ")).toLowerCase().includes(q))
    .sort((a, b) => glCollator.compare(a.begriff, b.begriff));
  const star = terms.filter(t => t.stern), rest = terms.filter(t => !t.stern);
  const item = t => el("div", { class: "gl-item" + (t.stern ? " star" : "") },
    el("button", { class: "gl-star" + (t.stern ? " on" : ""), title: t.stern ? "Markierung entfernen" : "Markieren", onclick: () => glToggleStar(pack, t.id) }, t.stern ? "★" : "☆"),
    el("div", { class: "gl-item-main" },
      el("div", { class: "gl-item-head" }, el("span", { class: "gl-word gl-nolink" }, t.begriff),
        t.kurz ? el("span", { class: "gl-kurz gl-nolink" }, t.kurz) : null,
        t.eigen ? el("span", { class: "gl-tag" }, "eigen") : null),
      el("div", { class: "gl-def" }, richText(t.erklaerung))),
    el("button", { class: "btn ghost small", title: "Bearbeiten", onclick: () => glEdit(pack, t) }, "✎"));
  const groups = [];
  if (star.length) groups.push(el("div", { class: "gl-group gl-group-star" }, el("div", { class: "gl-letter" }, "★ Markiert"), star.map(item)));
  let cur = null, box = null;
  for (const t of rest) {
    const L = t.begriff.charAt(0).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (L !== cur) { cur = L; box = el("div", { class: "gl-group" }, el("div", { class: "gl-letter" }, L)); groups.push(box); }
    box.append(item(t));
  }
  host.replaceChildren(...(groups.length ? groups : [el("div", { class: "muted", style: "padding:12px" }, q ? "Nichts gefunden." : "Noch keine Begriffe.")]));
  // Begriffe in den Erklärungen verlinken (ohne Selbstverweis)
  host.querySelectorAll(".gl-item").forEach((it, i) => {
    const t = (star.concat(rest))[i], def = it.querySelector(".gl-def");
    def.dataset.glDone = "1"; glLinkify(def, pack);
    def.querySelectorAll(".gl-term").forEach(s => { if (s.dataset.gl === t.id) s.replaceWith(document.createTextNode(s.textContent)); });
  });
}

/* ---------------- Flashcards aus dem Glossar ---------------- */

function glCards(pack, nurStern) {
  return glTerms(pack).filter(t => !nurStern || t.stern).map(t => ({
    id: "gl-" + t.id, kapitel: "Glossar", vorne: "**" + t.begriff + "**",
    hinten: "**" + t.begriff + "**" + (t.kurz ? "\n" + t.kurz : "") + "\n" + t.erklaerung, quelle: t.eigen ? "eigener Begriff" : "Glossar", pack, eigen: false, glossar: true, stern: t.stern,
  }));
}
function glStartCards(pack) {
  const cards = glCards(pack, false);
  if (!cards.length) return toast("Noch keine Glossar-Begriffe.");
  fcStart(cards, "glossar", pack.fach + " · Glossar");
}
