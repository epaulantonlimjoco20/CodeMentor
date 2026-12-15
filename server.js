const bytes = (s) => new TextEncoder().encode(s);
const hex = (b) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (s) => hex(await crypto.subtle.digest("SHA-256", bytes(s)));
async function derive(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: bytes(salt),
        iterations: 100000,
        hash: "SHA-512",
      },
      key,
      256,
    ),
  );
}
function equal(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export default {
  async fetch(req, env, ctx) {
    const files = env.files;
    const url = new URL(req.url),
      path = url.pathname.slice(1) || "index.html";
    const reply = (data, status = 200, cookie) =>
      Response.json(data, {
        status,
        headers: {
          "Cache-Control": "no-store",
          ...(cookie ? { "Set-Cookie": cookie } : {}),
        },
      });
    const asset = [
      "login",
      "signup",
      "verify",
      "resend",
      "forgot-password",
      "reset",
      "recovery",
    ].includes(path)
      ? "index.html"
      : path;
    if (req.method === "GET" && Object.hasOwn(files, asset))
      return new Response(files[asset], {
        headers: {
          "Content-Type": asset.endsWith("html")
            ? "text/html;charset=utf-8"
            : asset.endsWith("css")
              ? "text/css"
              : "text/javascript;charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
          "Referrer-Policy": "same-origin",
        },
      });
    if (
      req.method !== "POST" ||
      req.headers.get("Origin") !== url.origin ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({ err: "Request denied" }, 403);
    if (Number(req.headers.get("Content-Length")) > 150000)
      return reply({ err: "Request too large" }, 413);
    const d = await req.json().catch(() => null);
    if (!d || typeof d !== "object")
      return reply({ err: "Invalid input" }, 400);
    const q = (sql, ...args) => env.DB.prepare(sql).bind(...args),
      all = async (...a) => (await q(...a).all()).results;
    const now = Date.now(),
      cookieKey = "cm_local",
      cookie = (v, age) =>
        cookieKey +
        "=" +
        v +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        age;
    const token = (req.headers.get("Cookie") || "")
      .split(/;\s*/)
      .find((p) => p.startsWith(cookieKey + "="))
      ?.split("=")[1];
    const digest = token ? await hash(token) : "";
    const mailReady = true;
    const origin = url.origin;
    const limited = async (key, max, seconds) => {
      const bucket = await hash(key),
        period = Math.floor(now / (seconds * 1000));
      const row = await q(
        "INSERT INTO auth_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN starts=excluded.starts THEN hits+1 ELSE 1 END, starts=excluded.starts RETURNING hits",
        bucket,
        period,
      ).first();
      return row.hits > max;
    };
    const issue = async (uid, purpose, ttl) => {
      const value = random();
      await q(
        "INSERT INTO actions VALUES(?,?,?,?) ON CONFLICT(uid,purpose) DO UPDATE SET digest=excluded.digest,expires=excluded.expires",
        await hash(value),
        uid,
        purpose,
        now + ttl,
      ).run();
      return value;
    };
    const send = async (account, purpose) => {
      const isReset = purpose === "reset",
        minutes = isReset ? 20 : 60;
      const value = await issue(account.uid, purpose, minutes * 60000);
      const link = origin + "/" + purpose + "#" + value;
      const title = isReset
        ? "Reset your CodeMentor password"
        : "Verify your CodeMentor email";
      return env.deliver({
        subject: title,
        to: account.email,
        link,
        minutes,
        time: new Date().toLocaleString(),
      });
    };
    const ip = req.headers.get("CF-Connecting-IP") || "shared";
    if (path === "mail-status") return reply({ ready: mailReady });
    if (path === "forgot-password" || path === "resend") {
      if (!mailReady)
        return reply(
          {
            err: "Email delivery is not connected yet. Use a saved recovery code if you have one.",
          },
          503,
        );
      const email = String(d.email || "")
        .trim()
        .toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
        return reply({ err: "Enter a valid email address." }, 400);
      if (
        (await limited("mail-ip:" + ip, 30, 900)) ||
        (await limited("mail:" + email, 4, 900))
      )
        return reply(
          { err: "Too many requests. Wait 15 minutes before retrying." },
          429,
        );
      const a = await q(
        "SELECT uid,email,verified FROM accounts WHERE email=?",
        email,
      ).first();
      if (a && (path === "forgot-password" || !a.verified)) {
        const job = send(a, path === "forgot-password" ? "reset" : "verify");
        if (ctx?.waitUntil) ctx.waitUntil(job);
        else await job;
      }
      return reply({ ok: true });
    }
    if (path === "verify" || path === "reset") {
      const bad = () =>
        reply(
          {
            err: "This link or code is invalid, expired or already used. Request a new one.",
          },
          400,
        );
      if (await limited("redeem:" + ip, 40, 900))
        return reply({ err: "Please try again in 15 minutes." }, 429);
      if (typeof d.token !== "string" || !/^[a-f0-9]{64}$/.test(d.token))
        return bad();
      const key = await hash(d.token),
        purpose = path === "reset" && d.backup ? "backup" : path;
      const record = await q(
        "SELECT uid,salt,verifier FROM actions JOIN accounts USING(uid) WHERE digest=? AND purpose=? AND expires>?",
        key,
        purpose,
        now,
      ).first();
      if (!record) return bad();
      if (
        typeof d.password !== "string" ||
        d.password.length < 12 ||
        d.password.length > 128
      )
        return reply({ err: "Use 12–128 characters." }, 400);
      const uid = record.uid,
        verify = purpose === "verify",
        salt = verify ? record.salt : random(),
        v = await derive(d.password, salt);
      if (verify && !equal(v, record.verifier))
        return reply(
          {
            err: "Incorrect password. Use Forgot password if you need to set a new one.",
          },
          400,
        );
      const guard =
        "uid=? AND EXISTS (SELECT 1 FROM actions WHERE digest=? AND uid=? AND purpose=? AND expires>?)";
      const args = [uid, key, uid, purpose, Date.now()];
      const changes = await env.DB.batch([
        q(
          "UPDATE accounts SET salt=?, verifier=?, verified=CASE WHEN ? THEN verified ELSE 1 END WHERE " +
            guard,
          salt,
          v,
          purpose === "backup" ? 1 : 0,
          ...args,
        ),
        q("DELETE FROM sessions WHERE " + guard, ...args),
        q("DELETE FROM actions WHERE " + guard, ...args),
      ]);
      return changes[0].meta.changes
        ? reply({ ok: true }, 200, cookie("", 0))
        : bad();
    }
    if (path === "logout") {
      if (digest) await q("DELETE FROM sessions WHERE digest=?", digest).run();
      return reply({ ok: true }, 200, cookie("", 0));
    }
    if (path === "signup" || path === "login") {
      const email =
          typeof d.email === "string" ? d.email.trim().toLowerCase() : "",
        pw = d.password,
        signup = path === "signup";
      if (
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
        email.length > 254 ||
        typeof pw !== "string" ||
        pw.length > 128 ||
        pw.length < 12
      )
        return reply(
          {
            err: "Enter a valid email and a password of 12 to 128 characters.",
          },
          400,
        );
      const window = Math.floor(now / 900000);
      for (const [key, max] of [
        ["ip:" + (req.headers.get("CF-Connecting-IP") || "shared"), 60],
        ["email:" + email, 12],
      ]) {
        const bucket = await hash(key);
        const rate = await q(
          "INSERT INTO auth_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN starts=excluded.starts THEN hits+1 ELSE 1 END, starts=excluded.starts RETURNING hits",
          bucket,
          window,
        ).first();
        if (rate.hits > max)
          return reply(
            { err: "Too many attempts. Try again in 15 minutes." },
            429,
          );
      }
      const a = await q(
        "SELECT uid,salt,verifier,verified FROM accounts WHERE email=?",
        email,
      ).first();
      const salt = a?.salt || random(),
        verifier = await derive(pw, salt);
      let uid = a?.uid;
      if (signup) {
        const alias =
          typeof d.name === "string" ? d.name.trim().slice(0, 30) : "";
        if (!alias) return reply({ err: "Enter a display name." }, 400);
        uid = "cm_" + crypto.randomUUID();
        const created = await q(
          "INSERT OR IGNORE INTO accounts(uid,email,salt,verifier) VALUES(?,?,?,?)",
          uid,
          email,
          salt,
          verifier,
        ).run();
        if (!created.meta.changes)
          return reply(
            { err: "Unable to register this email. Try signing in instead." },
            409,
          );
        await q(
          "INSERT INTO learners(uid,alias) VALUES(?,?)",
          uid,
          alias,
        ).run();
      } else if (!a || !equal(verifier, a.verifier))
        return reply({ err: "Incorrect email or password." }, 401);
      if (mailReady && !a?.verified) {
        if (
          (await limited("mail-ip:" + ip, 30, 900)) ||
          (await limited("mail:" + email, 4, 900))
        )
          return reply(
            {
              err: "Too many email requests. Wait 15 minutes before retrying.",
            },
            429,
          );
        const sent = await send({ uid, email }, "verify");
        return reply(
          sent
            ? { pending: true }
            : {
                err: "Verification email could not be sent. Try Resend verification later.",
              },
        );
      }
      const fresh = random(),
        age = 7 * 86400;
      await env.DB.batch([
        q("DELETE FROM sessions WHERE expires<=?", now),
        q("DELETE FROM auth_limits WHERE starts<?", window - 1),
        q("DELETE FROM sessions WHERE digest=?", digest),
        q(
          "INSERT INTO sessions VALUES(?,?,?)",
          await hash(fresh),
          uid,
          now + age * 1000,
        ),
      ]);
      return reply({ ok: true }, 200, cookie(fresh, age));
    }
    const session = digest
      ? await q(
          "SELECT uid,email,verified FROM sessions JOIN accounts USING(uid) WHERE digest=? AND expires>?",
          digest,
          now,
        ).first()
      : null;
    if (!session) return reply({ err: "Sign in to continue" }, 401);
    if (mailReady && !session.verified)
      return reply({ err: "Sign in to verify your email." }, 401);
    const uid = session.uid;
    if (path === "backup") {
      if (await limited("backup:" + uid, 8, 900))
        return reply({ err: "Please try again later." }, 429);
      const a = await q(
        "SELECT salt,verifier FROM accounts WHERE uid=?",
        uid,
      ).first();
      if (
        typeof d.password !== "string" ||
        !equal(await derive(d.password, a.salt), a.verifier)
      )
        return reply({ err: "Incorrect password." }, 400);
      return reply({ code: await issue(uid, "backup", 365 * 86400000) });
    }
    const id = d.id || "",
      task = Number(d.task),
      valid = Number.isInteger(task) && task >= 0 && task < 8;
    if (path === "config") {
      await q(
        "INSERT OR IGNORE INTO learners(uid,alias) VALUES(?,?)",
        uid,
        "Coder " + crypto.randomUUID().slice(0, 5),
      ).run();
      return reply({
        verified: !!session.verified,
        mailReady,
        email: session.email,
        ai: false,
        person: await q(
          "SELECT alias,visible FROM learners WHERE uid=?",
          uid,
        ).first(),
        attempts: await all(
          "SELECT task,wins,tries FROM attempts WHERE uid=?",
          uid,
        ),
        scope:
          (
            await crypto.subtle.digest("SHA-256", new TextEncoder().encode(uid))
          ).slice(0, 8).byteLength +
          "-" +
          Array.from(
            new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(uid),
              ),
            ),
          )
            .slice(0, 10)
            .join("-"),
      });
    }
    if (path === "profile")
      await q(
        "UPDATE learners SET alias=?,visible=? WHERE uid=?",
        String(d.name).trim().slice(0, 30) || "Coder",
        +!!d.visible,
        uid,
      ).run();
    else if (path === "score" && valid)
      await q(
        "INSERT INTO attempts VALUES(?,?,?,1) ON CONFLICT(uid,task) DO UPDATE SET wins=max(wins,excluded.wins), tries=tries+1",
        uid,
        task,
        +!!d.ok,
      ).run();
    else if (path === "board")
      return reply({
        rows: await all(
          "SELECT alias,sum(wins)*100 xp FROM learners JOIN attempts USING(uid) WHERE visible=1 GROUP BY uid ORDER BY xp DESC,alias LIMIT 100",
        ),
      });
    else if (path === "spaces")
      return reply({
        rows: await all(
          "SELECT s.code,s.title,s.kind,s.task,s.owner=? AS mine FROM spaces s JOIN members m USING(code) WHERE m.uid=?",
          uid,
          uid,
        ),
      });
    else if (path === "create") {
      let code = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
      await env.DB.batch([
        q(
          "INSERT INTO spaces(code,owner,kind,title,body) VALUES(?,?,?,?,?)",
          code,
          uid,
          d.kind === "class" ? "class" : "room",
          String(d.title).slice(0, 60),
          '# Shared Python workspace\nprint("Hello, team!")',
        ),
        q("INSERT INTO members VALUES(?,?)", code, uid),
      ]);
      return reply({ code });
    } else if (path === "join") {
      if (!(await q("SELECT code FROM spaces WHERE code=?", id).first()))
        return reply({ err: "Unknown invite code" });
      await q("INSERT OR IGNORE INTO members VALUES(?,?)", id, uid).run();
    } else if (["read", "write", "assign", "remove"].includes(path)) {
      let s = await q(
        "SELECT s.* FROM spaces s JOIN members m USING(code) WHERE code=? AND m.uid=?",
        id,
        uid,
      ).first();
      if (!s) return reply({ err: "Membership required" }, 403);
      let mine = s.owner === uid;
      if (path === "write" && s.kind === "room") {
        let res = await q(
          "UPDATE spaces SET body=?,rev=rev+1 WHERE code=? AND rev=?",
          String(d.body).slice(0, 30000),
          id,
          d.rev,
        ).run();
        return reply(
          res.meta.changes
            ? { rev: d.rev + 1 }
            : {
                err: "Someone else saved first. Copy your draft before reloading.",
              },
        );
      }
      if (path === "assign" && mine && valid && s.kind === "class")
        await q("UPDATE spaces SET task=? WHERE code=?", task, id).run();
      else if (path === "remove" && mine) {
        await env.DB.batch([
          q("DELETE FROM members WHERE code=?", id),
          q("DELETE FROM spaces WHERE code=?", id),
        ]);
      } else if (path === "read") {
        let rows =
          mine && s.kind === "class"
            ? await all(
                "SELECT alias,coalesce(sum(wins),0) solved,max(CASE WHEN task=? THEN wins ELSE 0 END) done FROM members JOIN learners USING(uid) LEFT JOIN attempts USING(uid) WHERE code=? GROUP BY uid",
                s.task,
                id,
              )
            : [];
        delete s.owner;
        return reply({ ...s, mine, rows });
      } else return reply({ err: "Owner access required" }, 403);
    } else
      return reply({
        err: "Local execution supports Python, JavaScript, SQL and TypeScript.",
      });
    return reply({ ok: true });
  },
};
