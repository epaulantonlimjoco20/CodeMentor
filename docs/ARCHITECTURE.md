# How CodeMentor works

## From a Python program to a replay

The editor sends the current source to a dedicated browser worker. Pyodide runs Python and a trace callback samples the learner’s program. The browser receives the result and snapshots together. Moving backward through a trace reads saved state without rerunning the code.

~~~mermaid
sequenceDiagram
    participant E as Editor
    participant W as Worker
    participant P as Python
    E->>W: Source and practice cases
    W->>P: Install trace and execute main.py
    loop First 500 trace events
        P-->>W: Line, return or exception
        W->>W: Capture locals, stack and recent output
    end
    P-->>W: Program finishes
    W-->>E: Trace, output and test results
    E->>E: Replay selected snapshot
~~~

A line event shows state **before** the highlighted statement. For example, an assignment becomes visible at the next event. The console shows final output while the visualizer shows output up to the current step.

The 500-event limit bounds the number of snapshots. Long programs can finish after recording stops. A fresh worker isolates execution from the editor's event loop, but resource use still matters. Run only trusted snippets.

See [worker.js](../ui/worker.js), [app.js](../ui/app.js) and [cloud.js](../ui/cloud.js).

## Where data lives

| Store | Contents | Lifetime |
| --- | --- | --- |
| Browser storage | Drafts, appearance, local run count | Until browser data is cleared |
| SQLite | Accounts, session digests, attempts, classes, rooms | Across restarts |
| Server memory | Local test messages | Until the server stops |
| Browser worker | Current program and runtime | One execution |

The server applies ordered SQL migrations at startup. [local.js](../local.js) handles HTTP, SQLite and the development inbox. [server.js](../server.js) handles account and collaboration requests.

## Two people edit the same room

If two tabs read revision 4 and both save, only the first write advances the database to revision 5. The second update matches no row because its expected revision is stale. The editor preserves that draft so the learner can copy it before reloading. This approach is simple to test and does not automatically merge simultaneous changes.

## Limits of this demo

The inbox is a development fixture. Anyone with local access can see its links. Scores are self-reported by the client. A public deployment would need a separate mail transport, independent grading, and a fresh review of execution isolation and access controls.
