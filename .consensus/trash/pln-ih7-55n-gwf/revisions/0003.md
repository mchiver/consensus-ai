# Changes 2026-10-27

## Desktop

- The title bar should read "Consensus Desktop".

### The About Window:

- The line which shows the signed-in user should be moved to the bottom underneath a title "User". There should be Sign-in and Sign-out buttons here.
-  Get rid of the line showing the server.
-  Add a line displaying the project folder or the connected server.

### The Settings Window

The Project Settings are stored with the project.

The Project Settings page should be split into sections:

### Project Settings
- Project Name
- Project States
### Workspace
- Folder Location
- Include
- Exclude
- Commands (what is this? is it used?)
### Source Control
- Git Sync before LLM Call
- Auto-Commit Build Log
### View Options
- Theme
- Size
- Margins
- Editor (Monaco/CodeMirror)
- Confirm Changes on Close
### Other Options
what are these? what are they used for?
- Preview Hidden
- Source Mode
- Threads Hidden
- Tree Hidden
- Show Updated

## Server

- The title bar should model the one found in Desktop. Remove the system titlebar and replace it with our own.
- The title should read "Consensus Server"
- The root Server node should be removed from the project tree.
- The menu items for the root Server node should be moved to the main Consensus menu.

