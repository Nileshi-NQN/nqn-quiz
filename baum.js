/* NQN-Quiz – Aviatikbaum als Organigramm
 * Aktiv, wenn ein Paket "baum": {t, de?, doz?, firmen?, k?:[...]} enthält (plus "dozierende").
 * Boxen und Linien, zoom- und verschiebbar; Kästchen anklicken klappt den Ast auf/zu.
 */
"use strict";

const BM_COLORS = ["#5b8def", "#2bb3a3", "#e0a030", "#b07be0", "#e06b6b", "#8bc34a", "#f06292"];
const bmView = {};                 // pro Paket: {s, x, y}
const bmClosed = new Set();        // zugeklappte Knoten-IDs
let bmFirmen = true, bmDozOn = false, bmHl = null;

function isBaumPack(pack) { return !!pack.baum && !(pack.bloecke && pack.bloecke.length) && !hasProbe(pack); }

function bmDozMap(pack) { const m = {}; (pack.dozierende || []).forEach(d => m[d.id] = d); return m; }
function bmShort(name) { const p = name.split(" "); return p.length > 1 && !name.includes("(") && !name.includes("-") ? p[0][0] + ". " + p.slice(1).join(" ") : name; }

function renderBaumOverview(pack) {
  const dm = bmDozMap(pack);
  const v = bmView[pack.id] || (bmView[pack.id] = { s: 0, x: 20, y: 20 });
  const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  lines.setAttribute("class", "bm-lines");
  const world = el("div", { class: "bm-world" }, lines);
  const view = el("div", { class: "bm-view" }, world);
  const info = el("div", { class: "bm-info small" });

  // ----- Knoten bauen -----
  function box(n, depth, color) {
    const kids = n.k || [];
    const hasKids = kids.length || (bmFirmen && n.firmen && n.firmen.length);
    const closed = bmClosed.has(n.id);
    const doz = bmDozOn ? (n.doz || []).filter(d => dm[d]) : [];
    const b = el("div", {
      class: "bm-box d" + Math.min(depth, 3) + (hasKids ? " has-kids" : "") + (closed ? " closed" : "") +
        (bmHl ? ((n.doz || []).includes(bmHl) ? " hl" : " dim") : ""),
      "data-id": n.id, style: `--c:${color}`,
    },
      el("div", { class: "bm-t" }, n.t, hasKids ? el("span", { class: "bm-tog" }, closed ? "+" : "−") : null),
      n.de ? el("div", { class: "bm-de" }, n.de) : null,
      doz.length ? el("div", { class: "bm-dozrow" }, doz.map(d => el("span", {
        class: "bm-doz" + (bmHl === d ? " on" : ""), title: dm[d].name + ": " + dm[d].info,
        onclick: e => { e.stopPropagation(); bmHl = bmHl === d ? null : d; renderBaumOverview(pack); },
      }, "👤 " + bmShort(dm[d].name)))) : null);
    b._node = n;
    return b;
  }
  function vnode(n, depth, color) {
    const b = box(n, depth, color);
    const wrap = el("div", { class: "bm-node" }, b);
    if (!bmClosed.has(n.id)) {
      const kids = (n.k || []).map(c => vnode(c, depth + 1, color));
      if (bmFirmen && n.firmen && n.firmen.length)
        kids.push(el("div", { class: "bm-node" }, el("div", { class: "bm-firmen" + (bmHl ? " dim" : ""), style: `--c:${color}` },
          n.firmen.map(f => el("span", { class: "bm-chip" }, f)))));
      if (kids.length) wrap.append(el("div", { class: "bm-kids" }, kids));
    }
    return wrap;
  }
  const root = pack.baum;
  const rootBox = box(root, 0, "#f08a3c");
  const cols = bmClosed.has(root.id) ? [] : (root.k || []).map((c, i) => {
    const color = BM_COLORS[i % BM_COLORS.length];
    const col = el("div", { class: "bm-col" }, vnode(c, 1, color));
    return col;
  });
  const tree = el("div", { class: "bm-tree" }, rootBox, cols.length ? el("div", { class: "bm-row" }, cols) : null);
  world.append(tree);

  // ----- Linien -----
  function drawLines() {
    const s = v.s || 1, wr = world.getBoundingClientRect();
    const R = e => { const r = e.getBoundingClientRect(); return { l: (r.left - wr.left) / s, t: (r.top - wr.top) / s, r: (r.right - wr.left) / s, b: (r.bottom - wr.top) / s }; };
    const W = tree.offsetWidth + 40, H = tree.offsetHeight + 40;
    lines.setAttribute("width", W); lines.setAttribute("height", H);
    let svg = "";
    const path = (d, c, w = 2) => { svg += `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`; };
    // Wurzel -> Hauptäste (Sammelschiene)
    const l1 = cols.map(c => c.querySelector(".bm-box"));
    if (l1.length) {
      const rb = R(rootBox), tops = l1.map(R);
      const cx = (rb.l + rb.r) / 2, busY = rb.b + (tops[0].t - rb.b) / 2;
      path(`M${cx} ${rb.b} V${busY}`, "#cfcfcf", 2.5);
      path(`M${(tops[0].l + tops[0].r) / 2} ${busY} H${(tops[tops.length - 1].l + tops[tops.length - 1].r) / 2}`, "#cfcfcf", 2.5);
      tops.forEach((t, i) => path(`M${(t.l + t.r) / 2} ${busY} V${t.t}`, BM_COLORS[i % BM_COLORS.length], 2.5));
    }
    // senkrechte Äste
    world.querySelectorAll(".bm-node").forEach(nd => {
      const pb = nd.firstElementChild, kids = nd.querySelector(":scope > .bm-kids");
      if (!kids) return;
      const c = getComputedStyle(pb).getPropertyValue("--c").trim() || "#888";
      const p = R(pb), x0 = p.l + 16;
      const ch = [...kids.children].map(k => R(k.firstElementChild));
      const last = ch[ch.length - 1];
      path(`M${x0} ${p.b} V${(last.t + last.b) / 2}`, c, 1.6);
      ch.forEach(k => path(`M${x0} ${(k.t + k.b) / 2} H${k.l}`, c, 1.6));
    });
    lines.innerHTML = svg;
  }

  // ----- Zoom / Verschieben -----
  function apply() { world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.s})`; zl.textContent = Math.round(v.s * 100) + "%"; }
  function zoomAt(f, cx, cy) {
    const ns = Math.min(2.5, Math.max(0.2, v.s * f));
    v.x = cx - (cx - v.x) * ns / v.s; v.y = cy - (cy - v.y) * ns / v.s; v.s = ns; apply();
  }
  function fit() {
    const tw = tree.offsetWidth, vw = view.clientWidth;
    v.s = Math.max(0.35, Math.min(1, (vw - 40) / tw)); v.x = Math.max(20, (vw - tw * v.s) / 2); v.y = 20; apply();
  }
  const zc = () => [view.clientWidth / 2, view.clientHeight / 2];
  const zl = el("span", { class: "bm-zl small" });
  view.addEventListener("wheel", e => {
    e.preventDefault();
    const r = view.getBoundingClientRect();
    if (e.ctrlKey) zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    else if (e.shiftKey) { v.x -= e.deltaY || e.deltaX; apply(); }
    else { v.x -= e.deltaX; v.y -= e.deltaY; apply(); }
  }, { passive: false });
  let drag = null;
  view.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest(".bm-doz, .bm-tools")) return;
    drag = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false, target: e.target };
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; view.classList.add("grabbing"); }
    if (drag.moved) { v.x = drag.vx + dx; v.y = drag.vy + dy; apply(); }
  });
  view.addEventListener("pointerup", e => {
    if (!drag) return;
    const d = drag; drag = null; view.classList.remove("grabbing");
    if (d.moved) return;
    const b = d.target.closest && d.target.closest(".bm-box.has-kids");
    if (b) { bmClosed.has(b.dataset.id) ? bmClosed.delete(b.dataset.id) : bmClosed.add(b.dataset.id); renderBaumOverview(pack); }
  });

  const all = []; (function walk(n) { all.push(n); (n.k || []).forEach(walk); })(root);
  const tools = el("div", { class: "bm-tools" },
    el("button", { class: "btn secondary small", title: "Verkleinern (−)", onclick: () => zoomAt(1 / 1.2, ...zc()) }, "−"),
    zl,
    el("button", { class: "btn secondary small", title: "Vergrössern (+)", onclick: () => zoomAt(1.2, ...zc()) }, "+"),
    el("button", { class: "btn secondary small", title: "Ganze Breite zeigen (0)", onclick: fit }, "Einpassen"),
    el("span", { class: "bm-sep" }),
    el("button", { class: "btn secondary small", onclick: () => { bmClosed.clear(); renderBaumOverview(pack); } }, "Alle auf"),
    el("button", { class: "btn secondary small", onclick: () => { all.forEach(n => { if (n !== root && n.k && n.k.length) bmClosed.add(n.id); }); renderBaumOverview(pack); } }, "Nur Hauptäste"),
    el("span", { class: "bm-sep" }),
    el("button", { class: "btn small " + (bmFirmen ? "" : "secondary"), onclick: () => { bmFirmen = !bmFirmen; renderBaumOverview(pack); } }, "🏢 Firmen"),
    el("button", { class: "btn small " + (bmDozOn ? "" : "secondary"), onclick: () => { bmDozOn = !bmDozOn; if (!bmDozOn) bmHl = null; renderBaumOverview(pack); } }, "👤 Dozierende"));

  const legend = bmDozOn ? el("div", { class: "bm-legend" },
    el("span", { class: "small muted" }, "Dozierende anklicken, um ihre Bereiche hervorzuheben:"),
    (pack.dozierende || []).map(d => el("span", {
      class: "bm-doz big" + (bmHl === d.id ? " on" : ""), title: d.info,
      onclick: () => { bmHl = bmHl === d.id ? null : d.id; renderBaumOverview(pack); },
    }, bmShort(d.name)))) : null;
  if (bmHl && dm[bmHl]) info.replaceChildren(el("b", {}, dm[bmHl].name), " · " + dm[bmHl].info, " ",
    el("button", { class: "btn ghost small", onclick: () => { bmHl = null; renderBaumOverview(pack); } }, "✕ aufheben"));

  main().replaceChildren(el("div", { class: "wrap bm-wrap" },
    el("h1", {}, pack.fach),
    pack.beschreibung ? el("p", { class: "muted", style: "margin-top:0" }, pack.beschreibung) : null,
    tools, legend, info, view,
    el("div", { class: "small muted", style: "margin-top:8px" }, "Ziehen oder Mausrad = verschieben · Strg + Mausrad (oder + / −) = zoomen · Kästchen anklicken = Ast auf-/zuklappen · Quelle: " + (pack.quelle || ""))));

  requestAnimationFrame(() => {
    if (!v.s) fit(); else apply();
    drawLines();
    const h = bmHl && world.querySelector(".bm-box.hl");
    if (h && !renderBaumOverview._noJump) {
      const vr = view.getBoundingClientRect(), r = h.getBoundingClientRect();
      if (r.top < vr.top || r.bottom > vr.bottom || r.left < vr.left || r.right > vr.right) {
        v.x += vr.left + vr.width / 2 - (r.left + r.width / 2); v.y += vr.top + 80 - r.top; apply();
      }
    }
  });
  if (!renderBaumOverview._key) {
    renderBaumOverview._key = true;
    document.addEventListener("keydown", e => {
      const p = state.activePack;
      if (!p || !isBaumPack(p) || state.session || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const vw = document.querySelector(".bm-view"); if (!vw) return;
      const t = vw.parentElement.querySelector(".bm-tools").children;
      if (e.key === "+" || e.key === "=") t[2].click();
      else if (e.key === "-") t[0].click();
      else if (e.key === "0") t[3].click();
    });
  }
}
