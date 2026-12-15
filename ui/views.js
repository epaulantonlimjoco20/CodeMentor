const topics = [
  "Expressions",
  "Lists and strings",
  "Conditions and recursion",
  "Iteration and sequences",
];
const logout =
  '<button class="action" onclick="signOut()">' +
  icon("log-out") +
  " Sign out</button>";
function closeMenu() {
  $("account").hidden = true;
  $("avatar").setAttribute("aria-expanded", "false");
}
function accountMenu() {
  const a = $("account");
  if (!a.hidden) return closeMenu();
  a.innerHTML =
    "<strong>" +
    esc(user.name) +
    "</strong><p>" +
    esc(accountEmail) +
    "</p>" +
    nav("Profile") +
    nav("Settings") +
    logout;
  a.hidden = false;
  $("avatar").setAttribute("aria-expanded", "true");
  draw();
}
document.addEventListener("click", (e) => {
  if (!e.target.closest("#avatar,#account")) closeMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenu();
});
function terrain() {
  let lines = "";
  for (let j = 0; j < 31; j++) {
    let points = [];
    for (let i = 0; i <= 75; i++) {
      const x = i * 6 + j * 2.2,
        y =
          80 +
          3.8 * j -
          78 *
            Math.exp(
              -(((i - 43 - j * 0.23) / 10) ** 2 + ((j - 11) / 10) ** 2),
            ) -
          44 * Math.exp(-(((i - 22) / 10) ** 2 + ((j - 21) / 9) ** 2)) +
          10 * Math.sin(i * 0.18 + j * 0.24);
      points.push(x.toFixed(1) + "," + y.toFixed(1));
    }
    lines +=
      '<polyline points="' +
      points.join(" ") +
      '" opacity="' +
      (0.33 + j * 0.019) +
      '"/>';
  }
  return (
    '<svg class=terrain aria-hidden=true viewBox="0 0 520 210" fill="none" stroke="currentColor">' +
    lines +
    "</svg>"
  );
}
let accountEmail = "";
async function signOut() {
  let res = await api("logout", {});
  if (res.ok) {
    localStorage.setItem("cmSignedOut", Date.now());
    location.replace("/login");
  } else alert("Could not sign out. Please retry.");
}
window.addEventListener("storage", (e) => {
  if (e.key === "cmSignedOut" && accountEmail) location.replace("/login");
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
function recoveryView(kind, token) {
  const backup = kind === "recovery",
    reset = kind === "reset" || backup,
    verify = kind === "verify",
    email = !reset && !verify;
  const [title, body, submit] = {
    "forgot-password": [
      "Forgot password?",
      "Enter the email you used for CodeMentor. Reset links expire after 20 minutes.",
      "Send reset link",
    ],
    resend: [
      "Resend verification",
      "Enter your account email. Verification links expire after one hour.",
      "Send verification link",
    ],
    verify: [
      "Verify your email",
      "Enter your CodeMentor password to confirm this address.",
      "Verify email",
    ],
    reset: [
      "Set a new password",
      "Use 12–128 characters. This signs you out on all devices.",
      "Reset password",
    ],
    recovery: [
      "Use a recovery code",
      "Paste your saved one-time code and choose a new password of 12–128 characters.",
      "Reset password",
    ],
  }[kind];
  const form = $("credentials");
  form.innerHTML = `<h2><span class=brand></span>CodeMentor</h2><h1>${title}</h1><p>${body}</p>
 ${backup ? "<label for=backupCode>Recovery code</label><input id=backupCode required autocomplete=off spellcheck=false>" : ""}
 ${email ? '<label for=email>Email address</label><input type=email id=email required maxlength=254 autocomplete=email placeholder="you@example.com">' : `<label for=password>${verify ? "Current" : "New"} password</label><input type=password required minlength=12 maxlength=128 id=password autocomplete="${verify ? "current" : "new"}-password">`}
 ${reset ? "<label for=confirmPw>Confirm password</label><input type=password required id=confirmPw autocomplete=new-password>" : ""}
 <p role=alert id=notice></p><button class=primary id=submitAuth>${submit}</button><div class=authlinks>${kind === "forgot-password" ? '<a href="/recovery">Use a saved recovery code</a>' : ""}${verify ? '<a href="/resend">Request a new link</a><a href="/forgot-password">Forgot password?</a>' : ""}${kind === "reset" ? '<a href="/forgot-password">Request a new link</a>' : ""}<a href="/login">Back to sign in</a></div>`;
  if (email)
    api("mail-status", {}).then((r) => {
      if (r.ready === false) {
        $("notice").textContent = "Email delivery isn’t connected yet.";
        $("submitAuth").disabled = true;
      }
    });
  if (!email && !backup && !token) {
    $("notice").textContent = "Open the complete link from your email.";
    $("submitAuth").disabled = true;
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (reset && $("password").value !== $("confirmPw").value) {
      $("notice").textContent = "Passwords do not match.";
      return;
    }
    let btn = $("submitAuth");
    btn.disabled = true;
    btn.textContent = "Please wait…";
    let r = await api(
      backup ? "reset" : kind,
      email
        ? { email: $("email").value }
        : {
            token: backup ? $("backupCode").value.trim() : token,
            password: $("password").value,
            backup,
          },
    );
    if (r.ok) {
      if (!email) localStorage.setItem("cmSignedOut", Date.now());
      form.innerHTML =
        "<h1>" +
        (email
          ? "Check the local inbox"
          : verify
            ? "Email verified"
            : "Password updated") +
        "</h1><p>" +
        (email
          ? 'If the account exists, its link appears in the local inbox. <a href="/inbox">Open local test inbox</a>'
          : "Sign in to continue to your workspace.") +
        '</p><a class="action primary" href="/login">Sign in</a>';
    } else {
      $("notice").textContent = r.err;
      btn.disabled = false;
      btn.textContent = submit;
    }
  };
}
async function makeBackup(e) {
  e.preventDefault();
  const form = e.currentTarget;
  let r = await api("backup", { password: $("currentPw").value });
  $("currentPw").value = "";
  if (!r.code) {
    $("backupResult").textContent = r.err;
    return;
  }
  form.innerHTML =
    "<p>Save this code privately. It is shown once, expires in a year and replaces your previous code.</p><pre class=accent></pre>";
  form.querySelector("pre").textContent = r.code;
}
function loginView(err) {
  const signup = location.pathname === "/signup";
  $("login").innerHTML = `<section class=access>
 <div class=cover><h2><span class=brand></span>CodeMentor</h2><div class=copy><span class=eyebrow>Python / Practice</span><h1>See how your<br>code runs.</h1><p>Trace each step, inspect variables and practice with classmates.</p></div>${terrain()}</div>
 <form id=credentials>
 <h2><span class=brand></span>CodeMentor</h2>
 <h1>${signup ? "Create an account" : "Sign in"}</h1>
 <p>${signup ? "Use test data only. Messages go to the shared local inbox." : "Local demo · Use a test email and a unique test password."}</p>
 ${signup ? '<label for=alias>Display name</label><input id=alias required maxlength=30 autocomplete=nickname placeholder="Your name">' : ""}
 <label for=email>Email address</label><input type=email id=email required maxlength=254 autocomplete=username placeholder="you@example.com">
 <label for=password>Password</label><div class=pass><input id=password type=password required minlength=12 maxlength=128 autocomplete="${signup ? "new" : "current"}-password"><button id=reveal type=button aria-label="Show password">${icon("eye")}</button></div>
 ${signup ? "<small>Use 12–128 characters.</small>" : '<div class=authlinks><a href="/forgot-password">Forgot password?</a></div>'}
 <p role=alert id=notice></p><button class=primary id=submitAuth>${signup ? "Create account" : "Sign in"}</button>
 <p class=swap>${signup ? 'Already have an account? <a href="/login">Sign in</a>' : 'New to CodeMentor? <a href="/signup">Sign up</a>'}</p>
 <div class=authlinks><a href="/resend">Resend verification email</a><a href="/inbox">Local inbox</a></div></form></section>`;
  const kind = location.pathname.slice(1);
  if (
    ["resend", "verify", "reset", "forgot-password", "recovery"].includes(kind)
  ) {
    const token = location.hash.slice(1);
    if (token) window.history.replaceState(null, "", location.pathname);
    recoveryView(kind, token);
    return;
  }
  if (err && err.includes("Connection")) $("notice").textContent = err;
  draw();
  $("reveal").onclick = () => {
    let show = $("password").type === "password";
    $("password").type = show ? "text" : "password";
    $("reveal").innerHTML = icon(show ? "eye-off" : "eye");
    $("reveal").setAttribute(
      "aria-label",
      show ? "Hide password" : "Show password",
    );
    draw();
  };
  $("credentials").onsubmit = async (e) => {
    e.preventDefault();
    let btn = $("submitAuth"),
      label = btn.textContent;
    btn.disabled = true;
    btn.textContent = signup ? "Creating account…" : "Signing in…";
    $("notice").textContent = "";
    let r = await api(signup ? "signup" : "login", {
      email: $("email").value,
      password: $("password").value,
      name: $("alias")?.value,
    });
    if (r.pending) {
      $("credentials").innerHTML =
        '<h1>Check the local inbox</h1><p>Open the verification link within one hour, then confirm your password. Only the newest link works.</p><a class="action primary" href="/inbox">Open local test inbox</a><div class=authlinks><a href="/resend">Resend verification email</a><a href="/inbox">Local inbox</a><a href="/login">Back to sign in</a></div>';
      return;
    }
    if (r.ok) {
      let check = await api("config", {});
      if (check.person) {
        if (signup && !check.mailReady)
          sessionStorage.setItem("suggestBackup", "yes");
        location.replace("/");
        return;
      }
      r.err = "Your session could not start. Allow cookies and sign in again.";
    }
    $("notice").textContent = r.err || "Please try again.";
    btn.disabled = false;
    btn.textContent = label;
  };
}
const num = (i) => String(i + 1).padStart(2, "0");
const done = (i) => user.done.includes(i),
  tried = (i) => attempts.find((a) => a.task === i)?.tries || 0;
const statusOf = (i) =>
  done(i) ? "Solved" : tried(i) ? "In progress" : "Not started";
function heading(title, subtitle = "", action = "") {
  return `<div class=heading><div><h1>${title}</h1>${subtitle ? "<p>" + subtitle + "</p>" : ""}</div>${action}</div>`;
}
function taskRow(i) {
  return `<button class=problem data-status="${statusOf(i)}" onclick="start(${i})"><span class=mono>${num(i)}</span><span>${tasks[i][0]}</span><span class="state ${done(i) ? "accent" : ""}">${icon(done(i) ? "check-circle" : tried(i) ? "circle-dot" : "circle")}${statusOf(i)}</span><span class=mono>${done(i) ? "100 XP" : "+100 XP"}</span></button>`;
}
function pick(i, title) {
  return `<div class=pick><div class=eyebrow>${title} &nbsp; / &nbsp; Python</div><h2>${tasks[i][0]}</h2><p>${tasks[i][1]}</p><button class=primary onclick="start(${i})">${icon("square-terminal")}${done(i) ? "Review" : tried(i) ? "Resume" : "Start"} challenge</button></div>`;
}
function renderPage(n) {
  const d = user.done.length,
    i = recommend(),
    today =
      Math.floor(
        (Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000,
      ) % 8;
  let html = "",
    progress = `<div class=segments>${tasks.map((t, j) => '<button title="' + t[0] + " · " + statusOf(j) + '" class="' + (done(j) ? "filled" : "") + '" onclick="start(' + j + ')"></button>').join("")}</div>`;
  const name = esc(user.name),
    stats = `<div class=stats>${[
      ["Solved", d + " / 8"],
      ["Total XP", d * 100],
      ["Attempts", attempts.reduce((sum, a) => sum + a.tries, 0)],
      ["Local runs", user.runs],
    ]
      .map(
        ([k, v]) =>
          "<div><small>" + k + "</small><strong>" + v + "</strong></div>",
      )
      .join("")}</div>`;
  if (n === "Dashboard") {
    let order = [
      i,
      ...tasks.map((_, j) => j).filter((j) => j !== i && !done(j)),
      ...user.done.filter((j) => j !== i),
    ];
    html =
      heading(
        "Welcome, " + name,
        "",
        `<button onclick="go('Playground')">${icon("terminal")}Open playground</button>`,
      ) +
      `<section class=feature>${terrain()}${pick(i, d === 8 ? "Review" : "Up next")}</section>${stats}
 <div class=columns><div><div class=row><h3>Practice queue</h3><span class=space></span><button class=link onclick="go('Challenges')">All challenges</button></div>${order.slice(0, 5).map(taskRow).join("")}</div>
 <div class=rail><h3>Python fundamentals</h3>${progress}<p>${d} of 8 completed</p><button class=link onclick="go('Roadmap')">View roadmap</button><div class=rule></div><div class=eyebrow>Daily practice</div><h3>${tasks[today][0]}</h3><p>${tasks[today][1]}</p><button onclick="start(${today})">Open exercise</button></div></div>`;
  } else if (n === "Challenges") {
    html =
      heading(
        "Python challenges",
        "Earn 100 XP the first time you solve each exercise.",
        `<span class=mono>${d} / 8 solved</span>`,
      ) +
      `<div class=filters>${["All", "Not started", "In progress", "Solved"].map((f, j) => `<button class="${j ? "" : "selected"}" onclick="filterTasks(this)">${f}</button>`).join("")}</div>${tasks.map((_, j) => taskRow(j)).join("")}<p hidden id=noMatches>No challenges match this filter.</p>`;
  } else if (n === "Roadmap") {
    html =
      heading("Python fundamentals", "Four units · Eight exercises") +
      progress +
      `<div class=columns><div>${topics.map((title, k) => `<div class=unit><h3><span class=mono>${num(k)}</span> ${title}</h3>${taskRow(k * 2) + taskRow(k * 2 + 1)}</div>`).join("")}</div><div class=rail>${pick(i, "Suggested")}<div class=rule></div><h3>Three-day plan</h3><p>Based on your attempts and completed challenges.</p><button onclick="plan()">Build study plan</button><pre id=plan></pre></div></div>`;
  } else if (n === "Achievements") {
    html =
      heading("Achievements", "Milestones in your Python practice.") +
      stats +
      [
        ["First run", "Run code on this device.", user.runs, "terminal"],
        ["First solve", "Pass every test in one challenge.", d, "check-circle"],
        ["Halfway there", "Solve four different challenges.", d >= 4, "flag"],
        ["Python finisher", "Solve all eight challenges.", d === 8, "award"],
      ]
        .map(
          ([t, h, v, x]) =>
            `<div class=line><span class="${v ? "accent" : "mono"}">${icon(x)}</span><div><strong>${t}</strong><p>${h}</p></div><span class=space></span><span class=mono>${v ? "Earned" : "Locked"}</span></div>`,
        )
        .join("");
  } else if (n === "Interview") {
    html =
      heading(
        "Technical interview",
        "Practice explaining your reasoning out loud or in writing.",
      ) +
      `<div class=columns><div><select aria-label="Question" id=prompt onchange="switchQuestion()">${interviews.map((t, j) => '<option value="' + j + '">' + num(j) + " / " + ["Arrays", "Recursion", "Sorting"][j] + "</option>").join("")}</select><h2 id=problemText></h2><button class=link onclick="speak($('problemText'))">${icon("volume-2")}Read aloud</button><textarea id=answer aria-label="Your answer" placeholder="Walk through your approach…" rows=10></textarea><div class=row><button onclick="listen(this)">${icon("mic")}Speak answer</button><button class=primary onclick="review()">Review answer</button></div><p>Voice input may use your browser’s speech service.</p></div><div class=rail><h3>${ai ? "Feedback" : "Self-check"}</h3><pre id=feedback>Review your answer to see what to check.</pre><button class=link onclick="speak($('feedback'))">${icon("volume-2")}Read feedback</button></div></div>`;
  } else if (n === "Profile") {
    html =
      heading("Your profile", "" + esc(accountEmail) + "", logout) +
      stats +
      `<div class=columns><form onsubmit="event.preventDefault();user.name=$('name').value.trim()||'Coder';updateProfile()"><h3>Display name</h3><input required id=name maxlength=30 aria-label="Display name"><p>Shown to classmates and other learners if you join the leaderboard.</p><label class=check><input id=visible type=checkbox ${visible ? "checked" : ""}>Show my name and XP on the leaderboard</label><button class=primary>Save changes</button></form><div class=rail><div class=eyebrow>Current rank</div><h2>${d >= 5 ? "Beginner Coder" : "Hello World"}</h2>${progress}<p>${d >= 5 ? "You reached 500 XP." : 500 - d * 100 + " XP until Beginner Coder."}</p></div></div>`;
  } else if (n === "Settings") {
    html =
      heading("Settings", "Preferences for this workspace.") +
      `<div class=line><div><strong>Appearance</strong><p>Saved on this device.</p></div><span class=space></span><div class=filters>${["Dark", "Light"].map((v, j) => `<button class="${!!j === !!user.light ? "selected" : ""}" onclick="user.light=${!!j};go('Settings')">${v}</button>`).join("")}</div></div>
 <div class=line><div><strong>Mentor</strong><p>${deviceAI ? "On-device model enabled." : "Using built-in hints. A compatible browser can download a local model."}</p></div><span class=space></span><button id=device onclick="enableAI()" ${deviceAI ? "disabled" : ""}>${deviceAI ? "Enabled" : "Enable local model"}</button></div>
 <div class=line><div><strong>Code execution</strong><p>Python, SQL, JavaScript and TypeScript run in your browser. Other languages are edit-only here.</p></div></div><div class=line><div><strong>Account</strong><p>Progress is saved in local SQLite. Code drafts stay in this browser.</p></div><span class=space></span>${logout}</div>`;
  } else {
    page.innerHTML = "<div id=list>Loading…</div>";
    listing(n, $("list"));
    return;
  }
  if (n === "Profile")
    html += `<div class=rule></div><h3>Email status</h3><p>${emailVerified ? "Verified" : "Unverified · Email delivery is not connected."}</p><div class=rule></div><h3>Recovery code</h3><p>Save a one-time code now in case you forget your password. Generating a new code replaces the old one.</p><form onsubmit="makeBackup(event)"><input id=currentPw type=password autocomplete=current-password placeholder="Current password" required maxlength=128><button>Generate recovery code</button><p id=backupResult role=alert></p></form>`;
  page.innerHTML = html;
  if (n === "Profile") $("name").value = user.name;
  if (n === "Interview") switchQuestion();
  draw();
}
function switchQuestion() {
  $("problemText").textContent = interviews[$("prompt").selectedIndex];
  $("answer").value = "";
  $("feedback").textContent = "Review your answer to see what to check.";
}
function speak(el) {
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(el.textContent));
}
function filterTasks(el) {
  let matches = 0;
  for (let b of el.parentElement.children)
    b.classList.toggle("selected", b === el);
  for (let b of page.querySelectorAll(".problem")) {
    b.hidden = el.textContent !== "All" && el.textContent !== b.dataset.status;
    if (!b.hidden) matches++;
  }
  $("noMatches").hidden = matches > 0;
}
async function listing(n, el) {
  const board = n === "Leaderboard",
    room = n === "Rooms",
    kind = room ? "room" : "class";
  let r = await api(board ? "board" : "spaces", {});
  if (!r.rows) {
    el.textContent = r.err;
    return;
  }
  if (board) {
    el.innerHTML =
      heading(
        "Leaderboard",
        "Practice scores are self-reported. Rankings include learners who opt in.",
        `<button onclick="go('Profile')">${visible ? "Manage visibility" : "Join leaderboard"}</button>`,
      ) +
      `<div class=line><span class=mono>Rank</span> Learner <span class=space></span>XP</div>` +
      (r.rows
        .map(
          (v, i) =>
            `<div class=line><span class=mono>${num(i)}</span><strong>${esc(v.alias)}</strong><span class=space></span><span class=accent>${v.xp}</span></div>`,
        )
        .join("") ||
        "<p>No scores yet. Enable leaderboard visibility in Profile and try a challenge.</p>");
  } else {
    let rows = r.rows.filter((x) => x.kind === kind);
    el.innerHTML =
      heading(
        n,
        room
          ? "Share Python edits with a partner. Run a private copy when you’re ready."
          : "Assign Python exercises and track completion.",
      ) +
      `<div class=columns><div><h3>Your ${n.toLowerCase()} <span class=mono>${rows.length}</span></h3>${rows.map((s) => `<div class=line>${icon(room ? "code" : "graduation-cap")}<div><strong>${esc(s.title)}</strong><p>${s.mine ? "Owner" : "Member"}${room ? "" : " · " + tasks[s.task][0]}</p></div><span class=space></span><button onclick="openSpace('${s.code}')">Open</button></div>`).join("") || `<div class=empty>${icon(room ? "terminal" : "graduation-cap")}<h3>No ${n.toLowerCase()} yet</h3><p>Create a ${kind} or join with an invite code.</p></div>`}</div><div class=rail><form onsubmit="event.preventDefault();createSpace('${kind}')"><h3>New ${kind}</h3><input id=group maxlength=60 required placeholder="${room ? "Room" : "Class"} name"><button class=primary>Create ${kind}</button></form><div class=rule></div><form onsubmit="event.preventDefault();joinSpace()"><h3>Join by code</h3><p>${room ? "Members can read and edit shared code." : "Class owners see your display name and challenge progress."}</p><input required id=invite placeholder="Invite code"><button>Join ${kind}</button></form></div></div>`;
  }
  draw();
}
function spaceView(s) {
  const name = s.kind === "room" ? "Rooms" : "Classrooms";
  $("title").textContent = name;
  page.scrollTop = 0;
  let html =
    `<button class=link onclick="go('${name}')">All ${name.toLowerCase()}</button>` +
    heading(
      esc(s.title),
      "",
      s.mine
        ? `<button onclick="changeSpace('remove','${s.code}')">Delete ${s.kind}</button>`
        : "",
    ) +
    `<div class=line>Invite code <code class=accent>${s.code}</code></div>`;
  if (s.kind === "class") {
    html += pick(s.task, "Assignment");
    if (s.mine)
      html +=
        `<div class=line><select aria-label="Assignment" id=assignment>${tasks.map(([t], i) => '<option value="' + i + '" ' + (i === s.task ? "selected" : "") + ">" + t + "</option>").join("")}</select><button onclick="changeSpace('assign','${s.code}')">Assign</button></div><h3>Class progress</h3>` +
        s.rows
          .map(
            (x) =>
              `<div class=line>${esc(x.alias)}<span class=space></span><span class=mono>${x.solved}/8 solved</span>${x.done ? "Complete" : "Pending"}</div>`,
          )
          .join("");
  } else
    html +=
      '<div class=line><strong>Python</strong><span class=mono id=sync>Connected</span><span class=space></span><button id=reload>Reload shared copy</button><button class=primary id=copy>Open private copy</button></div><textarea id=pair aria-label="Shared Python editor" maxlength=30000 spellcheck=false></textarea><p>Wait for edits to sync before leaving. Read shared code before running it.</p>';
  page.innerHTML = html;
  draw();
}
