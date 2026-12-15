# CodeMentor

CodeMentor is a browser-based programming studio for learning how code runs. Step through a Python function and watch its local variables, return values and call stack change with each line. The editor also runs JavaScript, TypeScript and SQL in browser workers.

![Factorial trace showing the call stack growing and unwinding](docs/images/recursion.gif)

## Open the studio

Install Node.js 24 or newer. On Windows, double-click **Start.bat** to start the local server and open the studio in your browser. From a terminal, run the following command in the project folder and open [the studio on localhost](http://127.0.0.1:3000/).

```sh
npm start
```

The project bundles its browser runtimes and uses Node's built-in SQLite support. You can start it directly after cloning.

## Try a Python trace

1. Create a sample account with an address such as `learner@example.test`. Open the [local test inbox](http://127.0.0.1:3000/inbox), follow the verification link and sign in.
2. In **Playground**, choose **Recursion** and select **Visualize**. Step forward until `n` reaches 1, then follow each return as the result builds back up to 120.
3. Switch to **Debug a loop** and trace the exception to see which index caused it.

![Python playground with a Fibonacci example](docs/images/playground.png)

## Practice and collaborate

Work through eight Python challenges and use previous attempts to choose what to practice next. With two test accounts in separate browser profiles, you can share a Python room or assign a classroom exercise. Rooms use revision checks to catch conflicting edits.

Accounts, progress and shared rooms are stored locally in SQLite. The development inbox is shared across test accounts on the machine. Use sample credentials and trusted code, and keep the service on localhost.

## Tests and documentation

Run `npm test` to exercise signup, verification, recovery, persistence and shared-room editing against a disposable database.

- [Architecture and execution model](docs/ARCHITECTURE.md)
- [Local setup, database and inbox](docs/LOCAL.md)
- [Bundled dependencies and licenses](docs/DEPENDENCIES.md)

Built with AI-assisted development.
