/* NQN-Quiz Web: ersetzt das Python-Backend der exe (window.pywebview.api).
 * Login über Supabase (E-Mail + Passwort). Fragenpakete liegen in Supabase und
 * sind nur für freigeschaltete Nutzer lesbar (Row Level Security).
 * Fortschritt und importierte Pakete liegen im localStorage des Browsers. */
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
    async load_progress() { return lsGet(LS_PROG, {}); },
    async save_progress(p) { lsSet(LS_PROG, p); return true; },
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
        <input name="vorname" type="text" placeholder="Vorname (nur bei Registrierung, optional)" autocomplete="given-name">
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
  try { localStorage.setItem("nqnTabsZu", zu ? "1" : "0"); } catch (e) {}
};
try { if (localStorage.getItem("nqnTabsZu") === "1") document.body.classList.add("tabs-zu"); } catch (e) {}
