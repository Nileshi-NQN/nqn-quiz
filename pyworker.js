/* NQN-Quiz: Python im Browser (Pyodide) für "Code schreiben" in Programmieren 1.
   Läuft als eigener Modul-Worker (Pyodide verlangt type: "module"), damit eine Endlosschleife die Seite nicht einfriert: p1code.js beendet ihn nach einem Zeitlimit.
   Nachrichten: {id, base, warm:true} lädt nur Python; {id, base, code, tests} führt den Code mit den Tests aus.
   Antwort: {id, ready:true} bzw. {id, res:"<JSON>"} oder {id, error:"..."}.
   HARNESS ist derselbe Python-Code wie im Generator quiz-app/generatoren/p1/make_prog1_code.py: bei Änderungen beide anpassen. */
const HARNESS = `
import sys, io, json, ast, math, traceback

def _nqn_norm(s):
    lines = [l.rstrip() for l in s.replace("\\r", "").split("\\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\\n".join(lines)

def _nqn_err(e):
    zeile = None
    for fr in traceback.extract_tb(e.__traceback__):
        if fr.filename == "<dein Code>":
            zeile = fr.lineno
    if isinstance(e, SyntaxError) and e.filename == "<dein Code>":
        zeile = e.lineno
    msg = e.msg if isinstance(e, SyntaxError) else str(e)
    return {"typ": type(e).__name__, "msg": msg, "zeile": zeile}

def _nqn_gleich(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) == type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if type(a) != type(b):
        return False
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(_nqn_gleich(x, y) for x, y in zip(a, b))
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(_nqn_gleich(a[k], b[k]) for k in a)
    return a == b

def nqn_run(code, tests_json):
    tests = json.loads(tests_json)
    res = {"tests": []}
    try:
        comp = compile(code, "<dein Code>", "exec")
    except SyntaxError as e:
        res["syntax"] = _nqn_err(e)
        return json.dumps(res)
    for t in tests:
        def _inp(prompt=""):
            raise EOFError("input() wird in dieser Aufgabe nicht gebraucht")
        ns = {"__name__": "__main__", "input": _inp}
        buf = io.StringIO()
        old = sys.stdout
        sys.stdout = buf
        r = {"call": t.get("call")}
        try:
            exec(comp, ns)
            if t.get("call"):
                buf.seek(0)
                buf.truncate()          # Ausgaben beim Definieren zählen nicht
                val = eval(t["call"], ns)
                r["ret"] = repr(val)
                if "ret" in t:
                    r["retOk"] = _nqn_gleich(val, ast.literal_eval(t["ret"]))
        except BaseException as e:
            r["err"] = _nqn_err(e)
        finally:
            sys.stdout = old
        out = _nqn_norm(buf.getvalue())
        if len(out) > 4000:
            out = out[:4000] + "\\n…"
        r["out"] = out
        ok = "err" not in r
        if "out" in t:
            ok = ok and out == _nqn_norm(t["out"])
        if "ret" in t:
            ok = ok and r.get("retOk", False)
        r["ok"] = ok
        res["tests"].append(r)
    return json.dumps(res)
`;

let py = null;
function laden(base) {
  if (!py) py = (async () => {
    const { loadPyodide } = await import(base + "pyodide.mjs");
    const p = await loadPyodide({ indexURL: base, stdout: () => {}, stderr: () => {} });
    p.runPython(HARNESS);
    return p;
  })().catch(err => { py = null; throw Object.assign(new Error(String(err && err.message || err)), { load: true }); });
  return py;
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    const p = await laden(m.base);
    if (m.warm) { self.postMessage({ id: m.id, ready: true }); return; }
    const run = p.globals.get("nqn_run");
    const res = run(m.code, JSON.stringify(m.tests || []));
    if (run.destroy) run.destroy();
    self.postMessage({ id: m.id, res });
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.message || err), load: !!(err && err.load) });
  }
};
