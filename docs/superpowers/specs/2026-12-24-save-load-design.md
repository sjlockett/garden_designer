# Milestone 8: Save/load + polish

**Why:** nothing is kept today; closing the window loses the garden.
Approved in chat on 2026-12-24. The app keeps running through `npm run dev` / `npm run preview`; code signing is left out.

## What you can do
1. **Garden files.** New, Open, Save, Save As (Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Shift+S) in a File menu, with Open and Save in the toolbar. One `.garden` file per garden.
2. **Unsaved changes.** The title bar reads "● Back garden – Garden Designer" (no dot once saved). New, Open and closing ask "Save / Don't save / Cancel". Undoing back to the saved version counts as saved.
3. **Recent gardens.** The last eight in the File menu. The app starts with the last garden you opened or saved.
4. **Autosave and recovery.** While there are unsaved changes, a safety copy is written 5 seconds after the last edit and at least every 2 minutes. If the app ends without the changes being saved or turned down, the next start offers to restore them.
5. **Safe files.** A failed save leaves the old file whole. Damaged files and files from a newer version are refused with a message, and the current garden stays open.
6. **Shortcut list.** F1 or the Help menu.
7. **Small fixes.** "Apply rectangle" asks before replacing a plot that isn't a plain rectangle. Resizing the window in the top view keeps the same part of the garden in view.

## Rules
- **Format:** JSON `{ format: "garden-designer", version: 1, design }`. The version is checked first; older ones will go through migrations. Everything is then checked and rebuilt field by field, so nothing unknown gets in: finite numbers, known types, unique ids, outlines that don't cross themselves, edges that exist. A size slightly outside today's limits is accepted. Undo history, the view, the selection, the snap setting and the tape aren't saved.
- **Unsaved** means the design differs from the one last saved or opened. A half-typed field is committed first by Save, New, Open and closing.
- **Safety copies** live in the app's data folder under `autosave/`, five per garden file; gardens never saved share one set. File > Show Safety Copies opens the folder. A copy opened from there becomes an untitled garden, so saving can't overwrite the copy.
- **Recovery** is offered only when the app ended unexpectedly: saving, "Don't save", undoing back to saved, and a normal close all cancel it. A restored garden counts as unsaved. Turning it down leaves the copy in the folder.
- **Security:** the renderer never names a path to write. The main process keeps the current path, changes it only when the renderer accepts what was opened, and reads only files chosen in its dialog or in the recent list.
- One window at a time: a second start brings the first to the front, so two copies can't fight over the safety copies.
- The old built-in menu goes, with its Reload command.

## Not included
Signing, opening a garden by double-clicking it, cloud sync, saving undo history.

## Approaches
- **Current path in the main process** (chosen) over the renderer passing paths: the renderer can't be tricked into writing elsewhere.
- **"Unsaved" by comparing with the saved design by reference** (chosen): undo restores the very same objects, so it is instant even in the test garden, and undoing back to the saved version just works.
- **In-app dialogs** (chosen) for the questions, as for the plot; the system's own for choosing files.

## Parts
Main: `gardenFiles.ts` (files, safety copies, recent list; no Electron), `menu.ts`, `index.ts` (window, IPC). Renderer `project/`: `format.ts`, `project.ts` (store and actions), `ProjectDialogs.tsx`.
