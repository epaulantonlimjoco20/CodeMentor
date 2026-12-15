import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import app from "./server.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const read = (f) => readFileSync(root + f, "utf8");
const files = Object.fromEntries(
  readdirSync(root + "ui")
    .filter((f) => /\.(js|css|html)$/.test(f))
    .map((f) => [f, read("ui/" + f)]),
);
const runtime = new Set(readdirSync(root + "runtime"));
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export function start(port = 3000, filename = root + "data/app.sqlite") {
  mkdirSync(root + "data", { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec("CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)");
  for (const name of readdirSync(root + "drizzle")
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    if (db.prepare("SELECT name FROM migrations WHERE name=?").get(name))
      continue;
    db.exec("BEGIN");
    db.exec(read("drizzle/" + name));
    db.prepare("INSERT INTO migrations VALUES(?)").run(name);
    db.exec("COMMIT");
  }
  const DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...args) {
          return {
            run: () => ({ meta: statement.run(...args) }),
            first: () => statement.get(...args),
            all: () => ({ results: statement.all(...args) }),
          };
        },
      };
    },
    batch(items) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = items.map((item) => item.run());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const mail = [];
  const env = {
    DB,
    files,
    deliver(message) {
      mail.unshift(message);
      mail.splice(40);
      return true;
    },
  };
  const server = createServer(async (req, res) => {
    try {
      const host = "127.0.0.1:" + server.address().port;
      if (
        req.headers.host !== host ||
        !req.url.startsWith("/") ||
        req.url.startsWith("//")
      )
        return res.writeHead(403).end();
      const origin = "http://" + host;
      const route = req.url.split("?")[0];
      if (route.startsWith("/runtime/") && runtime.has(route.slice(9))) {
        const type = route.endsWith(".js")
          ? "text/javascript"
          : route.endsWith(".wasm")
            ? "application/wasm"
            : "application/octet-stream";
        res.writeHead(200, {
          "Content-Type": type,
          "Access-Control-Allow-Origin": "*",
        });
        return res.end(readFileSync(root + route.slice(1)));
      }
      if (route === "/inbox" && req.method === "GET") {
        res.writeHead(200, {
          "Content-Type": "text/html;charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Security-Policy":
            "default-src 'none';style-src 'self' 'unsafe-inline';frame-ancestors 'none'",
        });
        return res.end(
          `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Local inbox | CodeMentor</title><link rel=stylesheet href="/style.css"><main style="max-width:750px;margin:auto;padding:28px;overflow:auto"><h2><span class=brand></span>CodeMentor / Local inbox</h2><p>Development only. All test accounts share this inbox. No real email is sent. Messages clear on restart.</p><p><a href="/inbox">Refresh</a> · <a href="/login">Sign in</a></p>${mail.map((m) => `<article style="padding:20px;flex:none;margin:8px 0;overflow-wrap:anywhere"><small>${escape(m.to)} · ${m.time}</small><h3>${m.subject}</h3><p>Valid for ${m.minutes} minutes. Use the latest message only.</p><a href="${m.link}">${m.subject}</a></article>`).join("") || '<p>Nothing here yet. <a href="/signup">Create a test account</a></p>'}</main>`,
        );
      }
      let chunks = [],
        size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 150000) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const headers = new Headers(req.headers);
      headers.delete("cf-connecting-ip");
      const response = await app.fetch(
        new Request(origin + req.url, {
          method: req.method,
          headers,
          body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        }),
        env,
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      console.error(e.name);
      res.writeHead(500).end();
    }
  });
  server.on("close", () => db.close());
  return server.listen(port, "127.0.0.1");
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const url = "http://127.0.0.1:3000";
  start().on("listening", () => {
    console.log(
      "CodeMentor " +
        url +
        "\nLocal test inbox " +
        url +
        "/inbox\nCtrl+C to stop",
    );
    if (process.argv.includes("--open") && process.platform === "win32")
      spawn("cmd.exe", ["/c", "start", "", url]);
  });
}
