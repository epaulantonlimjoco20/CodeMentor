let deviceAI = false,
  model,
  poll,
  attempts = [],
  visible = false,
  runner;
function isolated() {
  let frame = document.createElement("iframe"),
    channel = new MessageChannel();
  frame.hidden = true;
  frame.sandbox = "allow-scripts";
  frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: ${location.origin}/runtime/; connect-src ${location.origin}/runtime/; worker-src blob:"><script>onmessage=e=>{let w=new Worker(URL.createObjectURL(new Blob([e.data.runner],{type:'text/javascript'}))),port=e.ports[0];w.onmessage=m=>port.postMessage(m.data);w.onerror=()=>port.postMessage({err:'Runtime failed to load. Check your network.'});w.postMessage(e.data.data)}<\/script>`;
  let obj = {
    terminate() {
      channel.port1.close();
      frame.remove();
    },
    postMessage(data) {
      channel.port1.onmessage = (e) => obj.onmessage(e);
      frame.onload = () =>
        frame.contentWindow.postMessage({ runner, data }, "*", [channel.port2]);
      document.body.append(frame);
    },
  };
  return obj;
}
Object.assign(samples, {
  SQL: {
    "Group scores":
      "SELECT team, SUM(points) AS score FROM (SELECT 'Juan' team, 10 points UNION ALL SELECT 'Juan', 15) GROUP BY team;",
  },
  C: { Hello: '#include <stdio.h>\nint main(){puts("Hello");}' },
  "C#": {
    Hello:
      'class Program { static void Main(){ System.Console.WriteLine("Hello"); } }',
  },
  Rust: { Hello: 'fn main(){ println!("Hello"); }' },
  PHP: { Hello: '<?php echo "Hello";' },
  Go: {
    Hello: 'package main\nimport "fmt"\nfunc main(){ fmt.Println("Hello") }',
  },
  TypeScript: { Hello: 'const hello: string = "Hello"; console.log(hello);' },
});
lang.innerHTML = Object.keys(samples)
  .map((x) => "<option>" + x + "</option>")
  .join("");
Object.assign(pages, {
  Classrooms: "graduation-cap",
  Rooms: "users",
  Leaderboard: "medal",
});
document
  .querySelector("nav")
  .insertAdjacentHTML(
    "beforeend",
    "<label>COMMUNITY</label>" +
      ["Classrooms", "Rooms", "Leaderboard"].map(nav).join(""),
  );
async function record(task, ok) {
  let a = attempts.find((x) => x.task === task);
  if (!a) {
    a = { task, tries: 0, wins: 0 };
    attempts.push(a);
  }
  a.tries++;
  if (ok) a.wins = 1;
  if (!(await api("score", { task, ok })).ok)
    $("state").textContent = "Local save failed";
}
function recommend() {
  const left = tasks.map((_, i) => i).filter((i) => !user.done.includes(i));
  let weak = attempts
    .filter((a) => !a.wins)
    .sort((a, b) => b.tries - a.tries)[0];
  return (
    weak?.task ??
    left[0] ??
    [...attempts].sort((a, b) => b.tries - a.tries)[0]?.task ??
    0
  );
}
async function updateProfile() {
  visible = $("visible").checked;
  let r = await api("profile", { name: user.name, visible });
  if (r.ok) go("Dashboard");
  else alert(r.err);
}
async function enableAI() {
  try {
    if (
      !window.LanguageModel ||
      (await LanguageModel.availability()) === "unavailable"
    )
      throw Error("On-device language model unavailable in this browser.");
    $("device").textContent = "Preparing model…";
    model = await LanguageModel.create();
    ai = deviceAI = true;
    intro();
    go("Playground");
  } catch (e) {
    $("device").textContent = e.message;
  }
}
async function localAI(body) {
  try {
    return {
      answer: await model.prompt(
        "Teach programming in the requested mode. Answer concisely. " +
          JSON.stringify(body).slice(0, 5000),
      ),
    };
  } catch (e) {
    return { err: e.message };
  }
}
async function plan() {
  let el = $("plan");
  el.textContent = "Preparing…";
  if (ai) {
    let r = await api("mentor", {
      mode: "Tutor",
      question:
        "Create a three-day study plan based on this list and attempts. Task IDs start at zero.",
      topics: tasks.map((t) => t[0]),
      attempts,
    });
    el.textContent = r.answer || r.err;
  } else {
    let i = recommend();
    el.textContent =
      "Day 1 · " +
      tasks[i][3] +
      "\nDay 2 · Solve " +
      tasks[i][0] +
      " without hints.\nDay 3 · Try " +
      tasks[(i + 1) % 8][0] +
      ". Explain both solutions aloud.";
  }
}
function listen(btn) {
  let Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech)
    return alert("Voice input unavailable. Type your answer instead.");
  let s = new Speech();
  s.lang = "en-PH";
  s.onresult = (e) => ($("answer").value += " " + e.results[0][0].transcript);
  s.onerror = (e) => alert(e.error);
  s.onend = () => (btn.textContent = "Speak answer");
  s.start();
  btn.textContent = "Listening…";
}
const page = $("page");
async function createSpace(kind) {
  let title = $("group").value.trim();
  if (!title) return;
  let r = await api("create", { kind, title });
  if (r.code) openSpace(r.code);
  else alert(r.err);
}
async function joinSpace() {
  let id = $("invite").value.trim(),
    r = await api("join", { id });
  if (r.ok) openSpace(id);
  else alert(r.err);
}
async function changeSpace(path, id) {
  if (path === "remove" && !confirm("Delete this group for everyone?")) return;
  let r = await api(path, { id, task: $("assignment")?.value });
  if (!r.ok) return alert(r.err);
  if (path === "remove") go($("title").textContent);
  else openSpace(id);
}
async function openSpace(id) {
  clearInterval(poll);
  let s = await api("read", { id });
  if (s.err) return alert(s.err);
  if (!["Rooms", "Classrooms"].includes($("title").textContent)) return;
  spaceView(s);
  if (s.kind === "class") return;
  let box = $("pair"),
    sync = $("sync"),
    base = s.body,
    rev = s.rev,
    busy = false;
  box.value = base;
  $("reload").onclick = () => {
    if (box.value === base || confirm("Discard local changes?")) openSpace(id);
  };
  $("copy").onclick = () => {
    samples.Python["Room copy"] = box.value;
    lang.value = "Python";
    load("Room copy");
    ed.setValue(box.value);
    go("Playground");
  };
  box.oninput = () => (sync.textContent = "Unsaved edits");
  poll = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      let draft = box.value,
        dirty = draft !== base,
        r = await api(dirty ? "write" : "read", { id, body: draft, rev });
      if (r.err) {
        sync.textContent = r.err;
        return;
      }
      if (dirty) {
        rev = r.rev;
        base = draft;
      } else if (r.rev > rev && box.value === base) {
        box.value = base = r.body;
        rev = r.rev;
      }
      sync.textContent =
        box.value === base ? "Synced · v" + rev : "Unsaved edits";
    } finally {
      busy = false;
    }
  }, 1500);
}
let emailVerified = false;
async function boot() {
  if (
    ["/reset", "/verify", "/resend", "/forgot-password", "/recovery"].includes(
      location.pathname,
    )
  ) {
    loginView();
    return;
  }
  let r = await api("config", {});
  if (!r.person) {
    loginView(r.err);
    return;
  }
  accountEmail = r.email;
  emailVerified = r.verified;
  if (location.pathname !== "/") window.history.replaceState(null, "", "/");
  scope = r.scope;
  attempts = r.attempts;
  visible = r.person.visible;
  ai = r.ai;
  user = {
    ...JSON.parse(localStorage[scope + "user"] || '{"runs":0}'),
    name: r.person.alias,
    done: attempts.filter((x) => x.wins).map((x) => x.task),
  };
  runner =
    "const base=" +
    JSON.stringify(location.origin + "/runtime/") +
    ";\n" +
    (await (await fetch("/worker.js")).text());
  $("login").hidden = true;
  document.querySelector("aside").hidden = false;
  document.querySelector("main").hidden = false;
  save();
  load();
  go(sessionStorage.getItem("suggestBackup") ? "Profile" : "Dashboard");
  sessionStorage.removeItem("suggestBackup");
}
boot();
