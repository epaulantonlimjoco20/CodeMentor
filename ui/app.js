const $ = (id) => document.getElementById(id),
  esc = (x) => String(x).replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
  icon = (x) => '<i data-lucide="' + x + '"></i>',
  draw = () => lucide.createIcons();
const samples = {
  Python: {
    "Fibonacci sequence": `# Generate the first 8 Fibonacci numbers
def fibonacci(n):
    sequence = []
    a, b = 0, 1

    for i in range(n):
        sequence.append(a)
        a, b = b, a + b

    return sequence

print(fibonacci(8))`,
    Recursion: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

print(factorial(5))`,
    "Debug a loop": `numbers = [10, 20, 30]

for i in range(4):
    print(numbers[i])`,
    "Bubble sort": `a = [8, 2, 5, 1]
for end in range(len(a)-1, 0, -1):
    for i in range(end):
        if a[i] > a[i+1]:
            a[i], a[i+1] = a[i+1], a[i]
print(a)`,
  },
  JavaScript: {
    Squares: "const squares = [1,2,3,4].map(n => n*n);\nconsole.log(squares);",
  },
  "C++": { Hello: '#include <iostream>\nint main(){ std::cout << "Hello"; }' },
  Java: {
    Hello:
      'public class Main {\n    public static void main(String[] args){\n        System.out.println("Hello");\n    }\n}',
  },
};
const tasks = [
  [
    "Double it",
    "Return twice the input number.",
    [
      [2, 4],
      [-3, -6],
      [0, 0],
    ],
    "Multiply x by 2.",
  ],
  [
    "Even check",
    "Return True for even integers and False otherwise.",
    [
      [0, true],
      [7, false],
      [-2, true],
    ],
    "Check the remainder using %.",
  ],
  [
    "Array sum",
    "Add every number in a list.",
    [
      [[1, 2, 3], 6],
      [[], 0],
      [[-1, 2], 1],
    ],
    "Start a total at zero and add each item.",
  ],
  [
    "Reverse",
    "Return the text in reverse order.",
    [
      ["abc", "cba"],
      ["", ""],
      ["Juan", "nauJ"],
    ],
    "Try a slice with step -1.",
  ],
  [
    "Palindrome",
    "Check whether the string reads the same backwards.",
    [
      ["aba", true],
      ["hello", false],
      ["", true],
    ],
    "Compare x with its reverse.",
  ],
  [
    "Factorial",
    "Return the factorial of a nonnegative integer.",
    [
      [0, 1],
      [4, 24],
      [6, 720],
    ],
    "Use 1 as the base case.",
  ],
  [
    "Unique values",
    "Remove duplicates while keeping the original order.",
    [
      [
        [3, 1, 3],
        [3, 1],
      ],
      [[], []],
      [[2, 2], [2]],
    ],
    "Append only unseen items.",
  ],
  [
    "Fibonacci",
    "Return term x, starting with F(0)=0, F(1)=1.",
    [
      [0, 0],
      [1, 1],
      [7, 13],
    ],
    "Track two consecutive terms.",
  ],
];
tasks.forEach(
  ([name, , tests]) =>
    (samples.Python[name] =
      "def solve(x):\n    pass\n\nprint(solve(" +
      JSON.stringify(tests[0][0]) +
      "))"),
);
const lang = $("lang"),
  example = $("example"),
  ed = CodeMirror.fromTextArea($("code"), {
    lineNumbers: true,
    indentUnit: 4,
    extraKeys: {
      Tab: (c) => c.replaceSelection("    "),
      "Ctrl-Enter": () => run(false),
    },
  });
let scope = "",
  user = JSON.parse('{"name":"Guest","done":[],"runs":0}'),
  result = {},
  timer,
  worker,
  limit,
  index = 0,
  mark,
  ai = false,
  task = -1;
const key = () => scope + lang.value + "-" + example.value;
function save() {
  localStorage[scope + "user"] = JSON.stringify(user);
  $("avatar").textContent = user.name.slice(0, 2).toUpperCase();
  $("xp").textContent = user.done.length * 100 + " XP";
  document.body.classList.toggle("light", !!user.light);
}
function stop() {
  worker?.terminate();
  clearTimeout(limit);
  clearInterval(timer);
  timer = null;
  if (mark) ed.removeLineClass(mark, "background", "highlight");
  mark = null;
}
function invalidate() {
  stop();
  result = {};
  $("steps").textContent = "Choose Visualize to trace Python.";
  $("state").textContent = "Ready";
  $("out").textContent = "";
}
ed.on("change", () => {
  localStorage[key()] = ed.getValue();
  invalidate();
});
ed.on("cursorActivity", () => {
  let p = ed.getCursor();
  $("cursor").textContent = "Ln " + (p.line + 1) + ", Col " + (p.ch + 1);
});
function load(name) {
  history = [];
  let l = lang.value;
  example.innerHTML = Object.keys(samples[l])
    .map((n) => "<option>" + n + "</option>")
    .join("");
  if (name) example.value = name;
  task = l == "Python" ? tasks.findIndex((t) => t[0] == example.value) : -1;
  $("task").hidden = task < 0;
  if (task >= 0)
    $("task").textContent =
      tasks[task][1] + " Implement solve(x), then run to grade.";
  $("visual").hidden = l != "Python";
  $("visual").style.display = l == "Python" ? "" : "none";
  $("file").textContent =
    "" +
      {
        Python: "main.py",
        JavaScript: "main.js",
        Java: "Main.java",
        "C++": "main.cpp",
        SQL: "main.sql",
        C: "main.c",
        "C#": "Main.cs",
        Go: "main.go",
        Rust: "main.rs",
        PHP: "main.php",
        TypeScript: "main.ts",
      }[l] || "main." + l.toLowerCase();
  ed.setOption(
    "mode",
    {
      Python: "python",
      JavaScript: "javascript",
      Java: "text/x-java",
      "C++": "text/x-c++src",
    }[l] || "text/plain",
  );
  ed.setValue(localStorage[key()] ?? samples[l][example.value]);
  ed.clearHistory();
  intro();
  panel(false);
}
lang.onchange = () => load();
example.onchange = () => load(example.value);
function reset() {
  if (confirm("Replace this draft with the starter?"))
    ed.setValue(samples[lang.value][example.value]);
}
function downloadCode() {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ed.getValue()]));
  a.download = $("file").textContent;
  a.click();
}
async function run(vis) {
  invalidate();
  $("state").textContent = "Running…";
  $("out").textContent = "";
  panel(vis);
  let data = {
    code: ed.getValue(),
    lang: lang.value,
    tests: tasks[task]?.[2] || [],
  };
  if (!["Python", "JavaScript", "SQL", "TypeScript"].includes(data.lang)) {
    let k = key(),
      src = data.code;
    let r = await api("compile", data);
    if (k == key() && src == ed.getValue()) finish(r);
    return;
  }
  worker = isolated();
  worker.onmessage = (e) => finish(e.data);
  worker.onerror = (e) => finish({ err: e.message });
  limit = setTimeout(
    () => finish({ err: "Execution timed out after 45 seconds." }),
    45000,
  );
  worker.postMessage(data);
}
function finish(r) {
  stop();
  result = r;
  let tests = r.results || [],
    ok =
      !r.err && (task < 0 || (tests.length == 3 && tests.every((t) => t[3])));
  $("state").textContent = ok ? "Completed" : "Check code";
  $("out").textContent =
    [
      r.out,
      r.err,
      ...tests.map(
        ([x, y, z, pass]) =>
          (pass ? "✓ " : "× ") +
          JSON.stringify(x) +
          " → " +
          z +
          "   expected " +
          JSON.stringify(y),
      ),
    ]
      .filter(Boolean)
      .join("\n") || "No output";
  if (ok && task >= 0 && !user.done.includes(task)) {
    user.done.push(task);
    $("out").textContent += "\n+100 XP • Challenge solved!";
  }
  if (task >= 0) record(task, ok);
  user.runs++;
  save();
  if (r.steps?.length) {
    index = 0;
    renderStep();
  } else $("steps").textContent = r.err || "No Python steps recorded.";
}
function panel(trace) {
  if (trace) document.body.classList.remove("focus");
  $("chat").hidden = trace;
  $("steps").hidden = !trace;
  $("trace").classList.toggle("active", trace);
  $("tutor").classList.toggle("active", !trace);
  if (!trace) {
    clearInterval(timer);
    timer = null;
    if (mark) ed.removeLineClass(mark, "background", "highlight");
  } else if (result.steps?.length) renderStep();
}
let speed = 1;
function move(i) {
  index = Math.max(0, Math.min(result.steps.length - 1, +i));
  if (index == result.steps.length - 1) {
    clearInterval(timer);
    timer = null;
  }
  renderStep();
}
function play() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  } else {
    if (index == result.steps.length - 1) index = 0;
    timer = setInterval(() => move(index + 1), 800 / speed);
  }
  renderStep();
}
function renderStep() {
  let s = result.steps[index];
  if (mark) ed.removeLineClass(mark, "background", "highlight");
  if (!$("steps").hidden) {
    mark = ed.addLineClass(s.line - 1, "background", "highlight");
    ed.scrollIntoView({ line: s.line - 1, ch: 0 }, 50);
  }
  $("steps").innerHTML =
    `<strong>Step ${index + 1} / ${result.steps.length}</strong> · ${s.event == "line" ? "Before line" : s.event} ${s.line}
 <input type=range min=0 max=${result.steps.length - 1} value=${index} onchange="move(this.value)">
 <div class=row><button onclick="move(index-1)">←</button><button class=primary onclick="play()">${timer ? "Pause" : "Play"}</button><button onclick="move(index+1)">→</button><button onclick="speed=speed==4?0.5:speed*2;if(timer){play();play()}else renderStep()">${speed}×</button></div>
 <label>CALL STACK</label>${s.stack.map((v, i) => '<div class=accent style="padding-left:' + i * 12 + 'px">↳ ' + esc(v) + "</div>").join("")}
 <label>LOCAL VARIABLES</label>${
   Object.entries(s.vals)
     .map(([k, v]) => "<div class=bubble>" + esc(k) + " = " + esc(v) + "</div>")
     .join("") || "—"
 }
 <label>OUTPUT SO FAR</label><pre>${esc(s.out)}</pre>${result.steps.length == 500 ? "First 500 events only" : ""}`;
}
async function api(path, body) {
  try {
    if (path === "mentor" && deviceAI) return await localAI(body);
    let response = await fetch("/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 401 && accountEmail) {
      location.replace("/login");
      return { err: "Session expired" };
    }
    return await response.json();
  } catch {
    return { err: "Connection failed. Try again." };
  }
}
function intro() {
  draw();
  const name = example.value;
  const lessons = {
    "Fibonacci sequence": [
      "Each term is the sum of the two before it. Start with 0 and 1.",
      "Change 8 to 10 on the last line. Which two values will the loop add to the list?",
    ],
    Recursion: [
      "Each call to factorial waits for a smaller one to return.",
      "Open Visualize and step through the calls. When does the stack start to shrink?",
    ],
    "Debug a loop": [
      "The program reads a list one index at a time. The loop runs one step too far.",
      "Predict the last valid index, then run the program to check it.",
    ],
    "Bubble sort": [
      "Each pass moves the largest remaining number to the right.",
      "Try a list that is already sorted. How many swaps do you expect?",
    ],
    Squares: [
      "The map method applies the same function to each item in an array.",
      "Change the expression to n ** 3 and compare the results.",
    ],
    "Group scores": [
      "GROUP BY collects rows with the same team name before SUM adds their points.",
      "Give the second row a different team name. How many rows come back?",
    ],
  };
  const [desc, exercise] =
    task >= 0
      ? [
          tasks[task][1],
          "Write solve(x), then run the tests. Think about an input that might break your solution.",
        ]
      : lessons[name] || [
          "This " + lang.value + " example writes a message to the console.",
          "Change the greeting, then run your program.",
        ];
  $("messages").innerHTML =
    "<div class=lesson><small>" +
    (task >= 0 ? "Practice" : "Example") +
    " / " +
    esc(lang.value) +
    "</small><h3>" +
    esc(name === "Hello" ? "Hello, world" : name) +
    "</h3><p>" +
    desc +
    "</p>" +
    (name === "Fibonacci sequence"
      ? '<div class=plot aria-label="First eight Fibonacci terms">' +
        [0, 1, 1, 2, 3, 5, 8, 13]
          .map(
            (v) =>
              "<span>" +
              v +
              '<i style="height:' +
              (2 + v * 5) +
              'px"></i></span>',
          )
          .join("") +
        "</div>"
      : "") +
    "<h4>Try it</h4><p>" +
    exercise +
    "</p></div><div class=actions>" +
    ["Explain this code", "Help me debug", "Give me a hint", "Challenge me"]
      .map((x) => '<button onclick="ask(this.textContent)">' + x + "</button>")
      .join("") +
    "</div>";
  $("question").placeholder = ai
    ? "Ask about your code…"
    : "Use starter hints or enable AI in Settings";
}
function bubble(text) {
  let el = document.createElement("div");
  el.className = "bubble";
  el.textContent = text;
  $("messages").append(el);
  el.scrollIntoView({ block: "nearest" });
  return el;
}
let history = [];
async function ask(q) {
  q = q || $("question").value.trim();
  if (!q) return;
  $("question").value = "";
  bubble(q);
  let mode = $("mode").value;
  if (q == "Challenge me") {
    start(next());
    return;
  }
  if (ai) {
    let el = bubble("Thinking…"),
      r = await api("mentor", {
        mode,
        question: q,
        history: history.slice(-6),
        code: ed.getValue(),
        lang: lang.value,
        output: $("out").textContent.slice(-3000),
        problem: tasks[task]?.[1],
      });
    el.textContent = r.err || r.answer;
    if (r.answer)
      history.push(
        { role: "user", content: q },
        { role: "assistant", content: r.answer },
      );
    return;
  }
  let err = result.err || "",
    hint =
      tasks[task]?.[3] ||
      {
        "Fibonacci sequence":
          "Append a, then shift the pair. The new b is the sum of the old values.",
        Recursion:
          "Each call waits for factorial(n - 1). At 1, the calls start returning.",
        "Debug a loop":
          "There are three items. Use range(len(numbers)) so the last index is 2.",
        "Bubble sort":
          "Each pass swaps adjacent values until the largest reaches the right edge.",
        Squares:
          "map creates a new array by multiplying each number by itself.",
        Hello: "The program writes Hello to standard output.",
      }[example.value];
  if (err.includes("IndexError"))
    hint =
      "An index is outside the sequence. Check the last valid position, len(items) - 1.";
  if (err.includes("NameError"))
    hint = "Check spelling and whether the name is assigned before use.";
  if (err.includes("SyntaxError"))
    hint =
      "Check the indicated line and the one above for missing punctuation.";
  bubble(
    "Offline starter guide · " +
      (mode == "Taglish"
        ? "Tingnan ang bawat hakbang. Ano ang nagbago sa variable? "
        : mode == "Socratic"
          ? "What value do you expect after the first step? "
          : "") +
      hint,
  );
}
$("question").onkeydown = (e) => {
  if (e.key == "Enter" && !e.shiftKey) {
    e.preventDefault();
    ask();
  }
};
const pages = {
  Dashboard: "layout-dashboard",
  Playground: "square-terminal",
  Challenges: "trophy",
  Roadmap: "map",
  Interview: "mic",
  Achievements: "award",
  Profile: "user",
  Settings: "settings",
};
function nav(n) {
  return (
    '<button title="' +
    n +
    '" onclick="go(\'' +
    n +
    "')\">" +
    icon(pages[n]) +
    n +
    "</button>"
  );
}
document.querySelector("nav").innerHTML =
  "<label>WORKSPACE</label>" +
  Object.keys(pages).slice(0, 2).map(nav).join("") +
  "<label>LEARN</label>" +
  Object.keys(pages).slice(2, 6).map(nav).join("");
document.querySelector("footer").innerHTML = nav("Profile") + nav("Settings");
function next() {
  return recommend();
}
function start(i) {
  lang.value = "Python";
  load(tasks[i][0]);
  go("Playground");
}
const interviews = [
  "How would you find a duplicate in an array?",
  "Explain why recursive functions need a base case.",
  "What happens to bubble sort as input doubles?",
];
function go(n) {
  closeMenu();
  $("focus").hidden = n != "Playground";
  clearInterval(poll);
  save();
  clearInterval(timer);
  timer = null;
  $("title").textContent = n;
  document
    .querySelectorAll("aside button")
    .forEach((b) => b.classList.toggle("active", b.title == n));
  $("studio").hidden = n != "Playground";
  $("page").hidden = n == "Playground";
  if (n == "Playground") {
    ed.refresh();
    return;
  }
  page.scrollTop = 0;
  renderPage(n);
}
async function review() {
  let el = $("feedback");
  if (ai) {
    el.textContent = "Reviewing…";
    let r = await api("mentor", {
      mode: "Interviewer",
      question:
        "Review this answer: " +
        $("problemText").textContent +
        " " +
        $("answer").value,
    });
    el.textContent = r.answer || r.err;
  } else
    el.textContent =
      "Self-check · " +
      [
        "Did you discuss a set, O(n) expected time and extra space?",
        "Did you show a terminating input and how each call gets closer?",
        "Did you explain why quadratic work roughly quadruples in the worst case?",
      ][$("prompt").selectedIndex];
}
