/* NQN-Quiz Web: ersetzt das Python-Backend der exe (window.pywebview.api).
 * Login über Supabase (E-Mail + Passwort). Fragenpakete liegen in Supabase und
 * sind nur für freigeschaltete Nutzer lesbar (Row Level Security).
 * Fortschritt liegt im localStorage und wird zusätzlich pro Nutzer in der Supabase-Tabelle
 * "fortschritt" gespeichert (geräteübergreifend, zusammengeführt pro Frage nach Zeitstempel).
 * Importierte Pakete bleiben nur im Browser. */
"use strict";
(function () {
  const LS_PROG = "nqnFortschritt", LS_IMPORT = "nqnImport", LS_CACHE = "nqnPaketeCache";
  const cfg = window.NQN_CONFIG || {};
  let sb = null, packs = [];

  function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }
  function lsSet(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function validPack(p) {
    return p && typeof p === "object" && "id" in p && ("bloecke" in p || "probepruefung" in p || "zeitstrahl" in p || "baum" in p);
  }

  /* ---------- Fortschritt geräteübergreifend ---------- */
  const isObj = o => o && typeof o === "object" && !Array.isArray(o);
  const stamp = o => typeof o.ts === "number" ? o.ts : (typeof o.last === "number" && o.last > 1e11 ? o.last : null);
  const isRec = o => isObj(o) && stamp(o) !== null;
  function merge(a, b) {          // a = Server, b = dieses Gerät
    if (a === undefined) return b;
    if (b === undefined) return a;
    if (isRec(a) && isRec(b)) return stamp(a) > stamp(b) ? a : b;
    if (isObj(a) && isObj(b)) {
      const out = {};
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = merge(a[k], b[k]);
      return out;
    }
    if (Array.isArray(a) && Array.isArray(b) && b.every(x => isObj(x) && "id" in x) && a.every(x => isObj(x) && "id" in x)) {
      const ids = new Set(b.map(x => x.id));
      return [...b, ...a.filter(x => !ids.has(x.id))];
    }
    return b;
  }
  function mergeProgress(remote, local) {
    const m = merge(remote || {}, local || {});
    for (const key of ["_resets", "_kalReset"]) {         // Zurücksetzen: jüngster Zeitpunkt gilt
      const r = (remote || {})[key] || {}, l = (local || {})[key] || {};
      const o = {}; for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) o[k] = Math.max(r[k] || 0, l[k] || 0);
      if (Object.keys(o).length) m[key] = o;
    }
    for (const [pid, t] of Object.entries(m._resets || {})) {   // im Fach zurückgesetzt -> ältere Antworten verwerfen
      const p = m[pid]; if (!isObj(p)) continue;
      for (const [k, v] of Object.entries(p)) if (isRec(v) && stamp(v) < t) delete p[k];
    }
    return m;
  }
  let syncTimer = null, syncOk = true, lastSync = 0;
  async function remoteLoad() {
    if (!sb || !window.nqnUser || !syncOk) return null;
    const { data, error } = await sb.from("fortschritt").select("data, aktualisiert").eq("user_id", window.nqnUser.id).maybeSingle();
    if (error) { if (/does not exist|schema cache|permission/i.test(error.message)) syncOk = false; return null; }
    return data || { data: null, aktualisiert: null };
  }
  function applyLocal(m) {   // zusammengeführten Stand übernehmen, ohne laufende Objekte zu ersetzen
    lsSet(LS_PROG, m);
    if (typeof state === "undefined" || !state.progress) return;
    for (const k of Object.keys(m)) state.progress[k] = m[k];
  }
  async function push() {
    const r = await remoteLoad();
    if (!r) return;
    const local = lsGet(LS_PROG, {});
    const m = r.data ? mergeProgress(r.data, local) : local;
    if (JSON.stringify(m) !== JSON.stringify(local)) applyLocal(m);
    const now = new Date().toISOString();
    const { error } = await sb.from("fortschritt").upsert({ user_id: window.nqnUser.id, data: m, aktualisiert: now });
    if (!error) lastSync = Date.parse(now);
  }
  function schedulePush(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(() => push().catch(() => {}), ms); }
  async function pull() {          // beim Zurückkehren zur Seite: Stand der anderen Geräte holen
    const r = await remoteLoad();
    if (!r || !r.data || (r.aktualisiert && Date.parse(r.aktualisiert) <= lastSync)) return;
    const local = lsGet(LS_PROG, {}), m = mergeProgress(r.data, local);
    lastSync = Date.parse(r.aktualisiert) || Date.now();
    if (JSON.stringify(m) === JSON.stringify(local)) return;
    applyLocal(m);
    if (typeof render === "function" && typeof state !== "undefined" && !state.session && !state.fc && !state.zgame) render();
  }
  document.addEventListener("visibilitychange", () => {
    if (!window.nqnUser) return;
    if (document.visibilityState === "visible") pull().catch(() => {});
    else if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; push().catch(() => {}); }
  });

  const api = {
    async list_packs() {
      const all = {};
      packs.forEach(p => { all[p.id] = p; });
      Object.values(lsGet(LS_IMPORT, {})).forEach(p => { all[p.id] = p; });
      return { packs: Object.values(all), errors: [] };
    },
    async save_pack(filename, text) {
      let pack;
      try { pack = JSON.parse(text); } catch (e) { return { ok: false, error: filename + ": keine gültige JSON-Datei" }; }
      if (!validPack(pack)) return { ok: false, error: filename + ": kein gültiges Fragenpaket (id/bloecke fehlen)" };
      const imp = lsGet(LS_IMPORT, {}); imp[pack.id] = pack;
      try { lsSet(LS_IMPORT, imp); } catch (e) { return { ok: false, error: filename + ": Speicher voll" }; }
      return { ok: true, fach: pack.fach || pack.id };
    },
    async delete_pack(id) { const imp = lsGet(LS_IMPORT, {}); const had = id in imp; delete imp[id]; lsSet(LS_IMPORT, imp); return had; },
    async load_progress() {
      const local = lsGet(LS_PROG, {});
      let r = null; try { r = await remoteLoad(); } catch (e) {}
      if (!r) return local;
      const m = r.data ? mergeProgress(r.data, local) : local;
      lsSet(LS_PROG, m);
      lastSync = Date.parse(r.aktualisiert || 0) || 0;
      schedulePush(500);
      return m;
    },
    async save_progress(p) { lsSet(LS_PROG, p); schedulePush(2000); return true; },
  };

  /* ---------- Oberfläche vor dem Start ---------- */
  function screen(html) {
    let box = document.getElementById("login");
    if (!box) { box = document.createElement("div"); box.id = "login"; document.body.append(box); }
    box.innerHTML = `<div class="login-card"><img src="icon.png" alt="" class="login-logo"><h1>NQN-Quiz</h1>${html}</div>`;
    return box;
  }

  function start() {
    document.getElementById("login")?.remove();
    window.pywebview = { api };
    window.dispatchEvent(new Event("pywebviewready"));
  }

  function showLogin(msg) {
    const box = screen(`<form>
        <p class="login-sub">Anmelden oder neu registrieren.</p>
        <input name="email" type="email" placeholder="E-Mail" autocomplete="username" required>
        <input name="vorname" type="text" placeholder="Vorname (optional, für Registrierung)" autocomplete="given-name">
        <input name="pw" type="password" placeholder="Passwort (mind. 8 Zeichen)" autocomplete="current-password" minlength="8" required>
        <button class="btn" type="submit" value="login">Anmelden</button>
        <button class="btn secondary" type="submit" value="signup">Registrieren</button>
        <p class="login-err"></p>
      </form>`);
    const f = box.querySelector("form"), err = box.querySelector(".login-err");
    if (msg) err.textContent = msg;
    f.addEventListener("submit", async ev => {
      ev.preventDefault();
      const mode = ev.submitter && ev.submitter.value;
      const cred = { email: f.email.value.trim().toLowerCase(), password: f.pw.value };
      f.querySelectorAll("button").forEach(b => b.disabled = true);
      err.textContent = mode === "signup" ? "Registriere …" : "Melde an …";
      const { data, error } = mode === "signup" ? await sb.auth.signUp({ ...cred, options: { data: { vorname: f.vorname.value.trim() } } }) : await sb.auth.signInWithPassword(cred);
      if (!error && mode === "signup" && !data.session) return showLogin("Registriert. Bitte zuerst die Bestätigungs-Mail öffnen, dann anmelden.");
      if (error) {
        err.textContent = /invalid login/i.test(error.message) ? "E-Mail oder Passwort falsch."
          : /already registered/i.test(error.message) ? "Diese E-Mail ist schon registriert – bitte anmelden."
          : error.message;
        f.querySelectorAll("button").forEach(b => b.disabled = false);
        return;
      }
      afterLogin();
    });
  }

  function showPending(email) {
    const box = screen(`<p class="login-sub">Angemeldet als <b></b>.</p>
      <p>Dein Konto wartet noch auf Freischaltung. Sobald du freigeschaltet bist, geht es hier weiter.</p>
      <button class="btn" id="re">Erneut prüfen</button>
      <button class="btn secondary" id="out">Abmelden</button>`);
    box.querySelector("b").textContent = email;
    box.querySelector("#re").onclick = afterLogin;
    box.querySelector("#out").onclick = window.nqnLogout;
  }

  async function afterLogin() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    const { data, error } = await sb.from("pakete").select("data");
    if (error) {
      const cache = lsGet(LS_CACHE, null);   // offline: zuletzt geladene Pakete
      if (cache) { packs = cache; return start(); }
      return showLogin("Pakete konnten nicht geladen werden: " + error.message);
    }
    if (!data.length) return showPending(session.user.email);   // RLS liefert nichts, solange nicht freigeschaltet
    packs = data.map(r => r.data);
    window.nqnSb = sb; window.nqnUser = session.user;
    try { lsSet(LS_CACHE, packs); } catch (e) {}
    start();
  }

  window.nqnLogout = async function () {
    localStorage.removeItem(LS_CACHE);
    if (sb) await sb.auth.signOut();
    location.reload();
  };

  function boot() {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) {
      screen(`<p class="login-err">Noch nicht eingerichtet: Supabase-Daten fehlen in config.js.</p>`);
      return;
    }
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    afterLogin().catch(e => showLogin(String(e.message || e)));
  }

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

/* Tabs ein-/ausklappen (Home, Feedback, Abmelden bleiben) */
window.nqnToggleTabs = function () {
  const zu = document.body.classList.toggle("tabs-zu");
};
