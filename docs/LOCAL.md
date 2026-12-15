# CodeMentor

A local programming tutor with an interactive Python execution trace, a practice dashboard and a built-in development inbox. Runs on Node.js 24 with SQLite. No API keys or package installation required.

## Quick start

Install [Node.js 24](https://nodejs.org/en/download), extract the repository, then double-click **Start.bat** on Windows. On any supported OS, open a terminal in the project directory and run

~~~sh
npm start
~~~

Open [CodeMentor](http://127.0.0.1:3000/) in Chrome or Edge. Keep the terminal running. Press Ctrl+C to stop.

## Try the account workflow

1. Choose **Sign up**. Use a test address such as learner@example.test and a unique test password of 12–128 characters.
2. Open the [local inbox](http://127.0.0.1:3000/inbox) and click the latest verification link. Confirm the password and sign in.
3. Solve **Double it** from Dashboard. In the playground, select **Recursion** and click **Visualize** to inspect each call.
4. Sign out. Click **Forgot password?** and enter the same address. Follow the newest reset link in the inbox and set a new password. Confirm the old password fails and the new one restores your progress.
5. To try shared rooms or classrooms, register a second test account in a separate browser profile on the same computer.

Verification links last one hour. Reset links last 20 minutes. Replacements invalidate previous links of the same type. Resetting the password revokes existing sessions. The inbox holds the latest 40 messages in memory and clears when the server stops. Request another link after restarting if needed.

**Local development only.** The inbox simulates email. It sends nothing to an external address and does not establish ownership of an actual mailbox. All users on this computer can access test messages. Use fictional data, unique test passwords and trusted code. Never expose this server through a tunnel or a public host.

## Features and limits

- CodeMirror editor, per-account browser drafts, console and Python step playback
- Bundled Python, JavaScript, SQL and TypeScript runtimes. Other languages are edit-only.
- Eight graded exercises, practice recommendations, interviews, leaderboard, rooms and classroom progress
- Built-in hints. Optional browser AI may need a separate model download. Browser speech recognition may use an external speech service.
- Local SQLite data in data/app.sqlite. Browser drafts and preferences remain in browser storage. This copy starts with an empty database and does not access the hosted site.

## Development

Run the local HTTP integration test with

~~~sh
npm test
~~~

The test uses a disposable database. It covers signup, verification, superseded links, single-use resets, session revocation, persistence and logout. GitHub Actions runs the same test on pushes and pull requests.

| Path | Role |
| --- | --- |
| local.js | Loopback HTTP server, SQLite migrations, local inbox and runtime assets |
| server.js | Account, challenge, class and room handlers |
| drizzle/ | Ordered SQLite schema migrations |
| ui/ | Application interface, editor and isolated execution worker |
| runtime/ | Vendored browser runtimes |
| test.js | HTTP integration test |

## Publishing the source on GitHub

Extract the archive and open the directory containing package.json in GitHub Desktop. Create a repository from that directory, review the files and publish when ready. Include .gitignore and .github/workflows/test.yml. Exclude data/, credentials and environment files. GitHub Pages cannot run the Node server or SQLite database.

Third-party packages retain their own licenses. See ui/LICENSE* and runtime/LICENSE* for CodeMirror 5.65.16, Lucide 0.468.0, Pyodide 0.27.7, Python, sql.js 1.13.0 and TypeScript 5.7.3.
