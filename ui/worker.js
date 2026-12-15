onmessage = async ({ data: { code, lang, tests } }) => {
  try {
    if (lang === "SQL") {
      importScripts(base + "sql-wasm.js");
      const sql = await initSqlJs({ locateFile: (f) => base + f });
      let db = new sql.Database();
      postMessage({
        out: db
          .exec(code)
          .map((t) =>
            [t.columns, ...t.values].map((r) => r.join(" | ")).join("\n"),
          )
          .join("\n"),
        steps: [],
      });
      return;
    }
    if (lang === "TypeScript") {
      importScripts(base + "typescript.js");
      code = ts.transpile(code, { target: ts.ScriptTarget.ES2020 });
    }
    if (lang == "JavaScript" || lang == "TypeScript") {
      let out = [];
      console.log = (...a) => out.push(a.join(" "));
      await Function("return (async()=>{" + code + "\n})()")();
      postMessage({ out: out.join("\n"), steps: [] });
      return;
    }
    importScripts(base + "pyodide.js");
    const py = await loadPyodide({ indexURL: base });
    py.globals.set("source", code);
    py.globals.set("cases", JSON.stringify(tests));
    postMessage(
      JSON.parse(
        py.runPython(`
import sys, json, io, traceback
steps=[]
buf=io.StringIO()
def trace(f,event,arg):
    if f.f_code.co_filename!='main.py': return None
    if len(steps)<500 and event in ('line','return','exception'):
        stack=[]
        p=f
        while p and p.f_code.co_filename=='main.py':
            stack.append(p.f_code.co_name)
            p=p.f_back
        vals={k:repr(v)[:120] for k,v in list(f.f_locals.items())[:40] if not k.startswith('_') and not callable(v)}
        if event=='return': vals['return']=repr(arg)[:120]
        steps.append(dict(line=f.f_lineno,stack=stack[::-1],vals=vals,event=event,out=buf.getvalue()[-500:]))
    return trace
err=''
results=[]
old=sys.stdout
sys.stdout=buf
try:
    env={'__name__':'__main__'}
    sys.settrace(trace)
    exec(compile(source,'main.py','exec'),env)
    sys.settrace(None)
    for x,y in json.loads(cases):
        got=env['solve'](x)
        results.append([x,y,repr(got),got==y])
except BaseException as e:
    err=''.join(traceback.format_exception(type(e),e,e.__traceback__.tb_next))
finally:
    sys.settrace(None)
    sys.stdout=old
json.dumps(dict(out=buf.getvalue()[:20000],err=err,steps=steps,results=results))
`),
      ),
    );
  } catch (e) {
    postMessage({ err: String(e), steps: [] });
  }
};
