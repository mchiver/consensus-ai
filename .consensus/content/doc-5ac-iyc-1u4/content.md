# Changes

Work that changed the codebase and belongs to no plan, newest first (plan Parameters of Interaction, Step 5). Each entry is a record: it opens no thread and waits on no one.

## 2026-12-02: Shell menu and reserved ports

- **What and where:** `bin/shell-menu.js` and the script `shell-menu` in `package.json`: "Open in Consensus" in the Windows file explorer's menu for a folder and for the empty space inside one, opening the folder in the Sidecar of the checkout (`install`, `remove`, `show`; written under the current user's registry keys). In `src/Server.js`, a port the system has reserved (EACCES, which Windows gives for the ranges Hyper-V and WSL exclude) is treated as a port in use, so the sidecar steps to the next port and a configured port gives way to a free one.
- **Why:** the user asked for the menu; the Sidecar could not open a folder whose port, 52120, lay in a range Windows had reserved (52098 to 52197).
- **How it was checked:** the menu was installed and used once; a test in `test/Sidecar.test.js` stands in for the refusal and checks the step, failing without the fix and passing with it.
- **Commit:** 4056080, "Shell menu and reserved ports 2026-12-02".
- **Model:** Claude Fable 5.2.
