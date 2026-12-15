import { test } from "node:test";
import assert from "node:assert/strict";
import { start } from "./local.js";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Local signup, verification, reset, revocation and persistence", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "codementor-"));
  const open = () => start(0, join(dir, "test.sqlite"));
  let app = open();
  await once(app, "listening");
  t.after(async () => {
    await new Promise((r) => app.close(r));
    rmSync(dir, { recursive: true, force: true });
  });
  const base = () => "http://127.0.0.1:" + app.address().port;
  let cookie = "";
  const post = async (path, data = {}) => {
    const res = await fetch(base() + "/" + path, {
      method: "POST",
      headers: { origin: base(), cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    return res.json();
  };
  const inbox = async () =>
    (await (await fetch(base() + "/inbox")).text()).match(/#([a-f0-9]{64})/)[1];
  const email = "practice@example.test",
    password = crypto.randomUUID(),
    next = crypto.randomUUID();
  assert((await post("signup", { name: "Juan", email, password })).pending);
  assert((await post("config")).err);
  const stale = await inbox();
  assert((await post("resend", { email })).ok);
  const token = await inbox();
  assert((await post("verify", { token: stale, password })).err);
  assert((await post("verify", { token, password })).ok);
  assert((await post("verify", { token, password })).err);
  assert((await post("login", { email, password })).ok);
  assert((await post("config")).verified);
  await post("score", { task: 0, ok: true });
  let old = cookie;
  assert((await post("forgot-password", { email })).ok);
  const code = await inbox();
  assert((await post("reset", { token: code, password: next })).ok);
  cookie = old;
  assert((await post("config")).err);
  assert((await post("reset", { token: code, password: next })).err);
  assert((await post("login", { email, password })).err);
  await new Promise((resolve) => app.close(resolve));
  app = open();
  await once(app, "listening");
  assert((await post("login", { email, password: next })).ok);
  assert.equal((await post("config")).attempts[0].wins, 1);
  assert((await post("logout")).ok);
  assert((await post("config")).err);
});

test("Room access and stale edits across two accounts", async (t) => {
  const app = start(0, ":memory:");
  await once(app, "listening");
  t.after(() => new Promise((resolve) => app.close(resolve)));
  const origin = "http://127.0.0.1:" + app.address().port;

  async function learner(name) {
    let cookie = "";
    async function post(route, data = {}) {
      const res = await fetch(origin + "/" + route, {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res.json();
    }
    const email = name + "@example.test";
    const password = crypto.randomUUID();
    assert((await post("signup", { name, email, password })).pending);
    const inbox = await (await fetch(origin + "/inbox")).text();
    const token = inbox.match(/#([a-f0-9]{64})/)[1];
    assert((await post("verify", { token, password })).ok);
    assert((await post("login", { email, password })).ok);
    return post;
  }

  const owner = await learner("owner");
  const peer = await learner("peer");
  const { code: id } = await owner("create", { kind: "room", title: "Practice" });
  assert(id);
  assert((await peer("read", { id })).err);
  assert((await peer("join", { id })).ok);
  assert((await peer("remove", { id })).err);
  const { rev } = await owner("read", { id });
  const body = "print(42)";
  assert.equal((await peer("write", { id, body, rev })).rev, rev + 1);
  assert((await owner("write", { id, body: "print(0)", rev })).err);
  assert.equal((await owner("read", { id })).body, body);
  assert((await owner("remove", { id })).ok);
  assert((await peer("read", { id })).err);
});
