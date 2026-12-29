# Garden Designer: Project Plan (draft for review)

## 1. Goal

A Windows desktop app for designing a garden in 3D. You lay out the plot, place plants, beds, furniture and structures (greenhouses, sheds and so on), orbit around the design from above, and switch to a first-person mode to walk through it at eye level. All measurements are metric.

---

## 2. Recommended technology

| Layer | Choice | Why |
|---|---|---|
| Desktop shell | **Electron** | Mature and well documented. Produces a normal Windows installer. Gives access to local files for save/load. |
| Language | **TypeScript** | Catches mistakes early and keeps a growing codebase manageable. |
| UI | **React** + a light component library | Suits panels, catalogues, property editors and toolbars. |
| 3D | **Three.js** via **React Three Fiber** + **drei** | The standard web 3D stack. Gives orbit controls, first-person "pointer lock" controls, shadows, gizmos and model loading. |
| State | **Zustand** with undo/redo history | Simple, fast, and easy to snapshot for undo and save. |
| Build | **Vite** + **electron-builder** | Fast dev reloads and a one-command Windows installer. |
| Tests | **Vitest** (logic) + **Playwright** (UI smoke tests) | |
| 3D assets | Free **CC0** model packs (e.g. Kenney, Quaternius, Poly Haven), plus procedurally generated shapes | No licensing problems. Shapes we generate ourselves (beds, sheds, fences) can be resized exactly. |

**Alternative:** a game engine (Godot 4) would give a more polished walk mode and nicer graphics with less effort. Building an editor-style UI (catalogues, property panels, numeric inputs) in it is clunkier, though. Since this is mostly a design tool with a walk mode added, the web stack is the better fit.

**Tooling on your machine:** Node.js v26.14 (LTS) with npm 11.21, and Git 2.56. Both are installed (checked 2026-12-07).

**Electron security:** the renderer runs with context isolation on and no Node.js access. File access (save, load, autosave, dialogs) goes only through a small IPC API in the main process, exposed via a preload script.

---

## 3. Core concepts

- **Units:** 1 scene unit = 1 metre. The UI shows m and cm, and inputs accept either (e.g. `2.4 m`, `240 cm`). Areas are in m².
- **Plot:** the garden boundary, drawn as a rectangle or a polygon with exact edge lengths. Can include the house wall as an edge.
- **Objects:** everything placed in the garden is an object with type, position, rotation, size and type-specific properties. Examples: a plant's species and maturity, or a bed's height and material.
- **Project file:** a single `.garden` JSON file, so it is easy to back up and version. It has a top-level `version` field from day one. When the format changes, migration functions upgrade older files on load, so old saves keep opening.
- **Autosave:** every 2 minutes and after significant edits (debounced). Autosaves go to the app's data folder (`%APPDATA%/Garden Designer/autosave/`), with the last few kept per project. After a crash, the app offers to restore the newest autosave if it is more recent than the saved file.
- **Terrain model (updated 2026-12-07):** the design is stored as layers: an existing-ground estimate (height at the house plus a fall towards the back), terraces, and later ponds. Heights, retaining walls and steps are derived from these layers rather than stored. With layers:
  - Objects find their ground height by evaluating the layers at their position.
  - Ponds are dug by lowering the ground inside the pond outline.
  - Patios, paths and decking are laid on the ground, or flatten it under themselves (terraces).
  - Retaining walls and steps appear where the height changes sharply.

  The ground mesh is rebuilt from the layers and clipped to the plot boundary. Ponds are cut out of it exactly, so no height grid was needed (M6). Heights are measured from the back door threshold (0 cm).
- **Performance target (agreed 2026-12-09):** at least 60 fps on a mid-range laptop with about 2,000 plants and 300 other objects. Repeated items such as hedging, plants of one type and fence panels are drawn with instancing, so many copies render as one.

---

## 4. Feature scope

### Decisions (agreed 2026-12-07)
- Stack: Electron + TypeScript + React + Three.js (agreed)
- Visual style: clean low-poly / stylised for now
- Irregular plot shapes **and slopes are required in the MVP**
- Plants: generic types sized by height/spread are fine for now
- Sun position/shade: nice-to-have, stays in Phase 2 (simplified on 2026-12-25: pick the light's angle; no dates or location)
- House shown in the scene: **MVP**
- Output: visual design only (no exports, shopping lists or costs)
- Ponds: **added to the MVP**
- Terrain: **layers** (existing ground, terraces, later ponds) with derived heights, walls and steps, as described in section 3
- Performance target (agreed 2026-12-09): about 2,000 plants and 300 other objects at 60 fps

### MVP (first usable version)
1. **Plot setup:** draw an irregular polygon boundary with exact edge lengths (or start from a width × length rectangle). Ground type (lawn by default).
   - **Terrain:** set heights at points or areas, creating slopes and level terraces. Retaining walls and steps between levels. Objects sit on the ground surface automatically.
   - **House:** a simple house block placed on one boundary edge. You set its width, depth and height, plus where the back door and windows go.
2. **Camera modes**
   - *Design mode:* orbit, pan and zoom, plus a top-down 2D-style view toggle.
   - *Walk mode:* first-person, WASD + mouse look, eye height about 1.65 m, collision with sheds, walls, fences and other solid objects. Esc returns to design mode.
3. **Catalogue panel**, with categories:
   - Plants: trees, shrubs, perennials, grasses, hedging (generic models scaled by height and spread)
   - Beds: raised beds (timber/brick/sleeper) and ground-level borders, with drawn outlines
   - Furniture: tables, chairs, benches, loungers, parasol
   - Structures: shed, greenhouse, summerhouse, pergola, fence panels, walls
   - Hard landscaping: patio, paths, decking, gravel areas (drawn as polygon shapes)
   - Water: **ponds** drawn as an outline with set depth. The ground is excavated, and the pond gets a water surface, edging (stone/liner/decking) and optional marginal plants.
4. **Placement and editing:** drag from the catalogue, snap to a grid (adjustable, e.g. 10 cm / 50 cm / 1 m), move/rotate gizmos, exact numeric dimensions in a properties panel, duplicate, delete.
5. **Measuring:** dimension readouts on the selected object, and a tape-measure tool for any two points.
6. **Undo/redo**, **save/load** to file, autosave.
7. **Sun and shadows:** fixed nice-looking default lighting.

### Phase 2
- Curved edges for beds, paths, ponds and the boundary
- ~~Sun position by location, date and time~~ Simplified on 2026-12-25 to picking the light's direction and height (done)
- ~~Plant growth slider~~ Dropped on 2026-12-25: not needed
- Seasonal look (spring/summer/autumn/winter foliage)

### Phase 3 (nice to have)
- Real plant database (common + Latin names, mature size, sun/soil needs, flowering months) — in progress (2026-12-25)
  - **Done:** 57 common UK garden plants, each with its own 3D model at three levels of detail, made in code (`src/renderer/scene/plantModels/`: `kit.ts` has the shared parts). The app picks the level from a plant's size on screen, within a fixed limit on detailed models, and makes each model when it is first needed. The Objects tab lists the plants in six groups, with a search over common and Latin names. Sizes are typical ones, from general gardening knowledge.
  - Flat plants (the pleached Photinia) turn like furniture, with `flat` in `species.ts` as their depth against their spread. Climbers stand on their own support for now; growing them up walls and fences is still to do.
  - **Still to do:** details for each plant (sun, soil, flowering, evergreen, harmful to pets) and filters on them, then adding your own plants.
- **House in red brick, with doors and windows you place yourself** — done (2026-12-25)
  - Drag a door or window over the garden wall in the 3D view, or type its position. Windows can go upstairs, and there can be more than one door. Only the wall facing the garden has them.
- Fountains and streams, lighting at night, day/night cycle
- Importing your own 3D models (.glb)
- More realistic visual style

### Out of scope (for now)
- Plan export (PNG/PDF), shopping lists, cost estimates

---

## 5. Architecture overview

```
src/
  main/            Electron main process: windows, menus, file dialogs, save/load
  renderer/
    app/           React shell, layout, toolbars
    scene/         Three.js scene: ground, lighting, sky, camera rigs (orbit + walk)
    objects/       One module per object type: 3D builder, default props, property schema
    catalogue/     Catalogue definitions and thumbnails
    tools/         Select, place, draw-bed, measure tools
    state/         Zustand store, undo/redo, project (de)serialisation
    units/         Metric parsing and formatting
  assets/          CC0 models and textures
```

Each object type is a self-contained module. Adding a new feature (e.g. a pond) means adding one module and a catalogue entry.

---

## 6. Milestones

| # | Milestone | Outcome you can try |
|---|---|---|
| 0 | Project setup | App window opens with an empty 3D scene; installer builds |
| 1 | Plot + camera | Draw an irregular plot, orbit around it, toggle top-down view |
| 2 | Terrain + house | Add slopes and level terraces, place the house on the boundary |
| 3 | Walk mode | Walk around the garden in first person, following the slopes, with collisions against the house, the plot boundary and retaining walls (collisions with placed objects are added in M4–5 as each type arrives) |
| 4 | Placement system | Place, move, rotate, resize and delete objects on sloped ground, with grid snapping and undo |
| 5 | Catalogue v1 | Plants, beds, furniture, shed, greenhouse, fences, patio/paths, retaining walls/steps |
| 6 | Ponds | Draw ponds with depth, water surface and edging |
| 7 | Measure + properties | Exact metric dimensions, tape-measure tool |
| 8 | Save/load + polish | `.garden` files, autosave, keyboard shortcuts, Windows installer → **MVP done** |
| 9+ | Phase 2 features | In priority order, as agreed with you |

At the end of each milestone I'll run the tests and launch the app so you can check it.

---

### Progress
- **Milestone 0 done (2026-12-07).** The app opens an empty 3D scene (a 20 × 20 m lawn with a 1 m grid and orbit controls). Units parsing and formatting are tested. `npm run dist` builds `release/Garden Designer-Setup-0.1.0.exe` (about 122 MB, mostly Electron itself).
- **Milestone 1 done (2026-12-07):**
  - Draw an irregular plot by clicking corners (snapped to a 10 cm, 50 cm or 1 m grid), or start from a width × length rectangle.
  - Edit any edge length exactly. The next edge slides along with it, and invalid shapes are refused with a message.
  - Choose the ground type.
  - Orbit in 3D, or press T for a top-down view fitted to the plot.
  - Detailed plan: `docs/plans/m1-plot-camera.md`.
  - Deferred polish from review:
    - The close target and corner markers are small on large plots.
    - The 3D view re-centres on the origin when you leave top view.
    - Space on the focused "Cancel drawing" button cancels drawing.
    - Very large plots (over about 100 m) are not supported.
- **Milestone 2 done (2026-12-07):**
  - Sloped existing ground (height at the house and a fall towards the back), measured from the back door.
  - Draw terraces (patio, lawn, gravel and so on) by clicking corners, and drag their corners to reshape them. Edit height, surface and edge lengths exactly.
  - Retaining walls and steps are derived where terraces meet the ground, with step counts and rise shown.
  - A house on a chosen plot edge with a door and windows, all editable. A new house goes on the longest plot edge.
  - An edge-length edit that would cut off a terrace is refused; redrawing the plot or "Apply rectangle" asks for confirmation first if it would remove terraces.
  - End-to-end tests: `e2e/terrain.spec.ts`.
  - Design: `docs/superpowers/specs/2026-12-07-terrain-house-design.md`. Plan: `docs/superpowers/plans/2026-12-07-m2-terrain-house.md`.
  - **Must handle in later milestones:**
    - M8 load: object ids (`t1`, `f1`, `w3`, and from M4 `p1`, `b1`…) come from counters, so loading a saved design must seed them past the highest id in the file. Since M4, `loadDesign` does this.
    - Any future "add/remove corner" tool must remap the `edgeIndex` of a terrace's flights of steps.
  - Deferred polish from review:
    - Terrace corner handles are only available in select mode.
    - The terrace 3D screenshots are checked by eye, not by automated image comparison.
    - Flight offset and width past the end of the edge are accepted silently; the steps are clamped when drawn.
    - Terrace names can be empty or duplicated, and the name field saves on every keystroke.
    - Some house refusals (a width past the edge, sizes of zero or less) show only the input's error tooltip, with no message.
    - A flight on the stretch along the house steps towards the house with no warning.
    - Small visual gaps: the tops of walls round a sunken terrace are flat under sloping ground (up to about 1.5 cm). Step blocks can float or sink a few millimetres on a slope, and the riser top may flicker against the paving at some angles.
    - Tests still to add: clockwise outlines for the overlap, height and ground-mesh helpers, and component tests for the House panel, the confirm dialog and the tabs.
    - One e2e step waits a fixed 300 ms after "Draw terrace", which could be flaky.
- **Milestone 3 done (2026-12-09):**
  - Walk mode: press W or the Walk button to stand just outside the back door at eye height (1.65 m). WASD or the arrow keys walk, Shift hurries, the mouse looks around, and Esc (or "Leave walk mode") goes back to the view you came from, with the orbit camera where you left it.
  - You follow the ground, up and down slopes and steps. The plot boundary, the house and retaining walls stop you and you slide along them. Walls block you from both sides, so steps are the only way between levels.
  - Editing is switched off while walking: the toolbar and side panel are locked, and Walk is unavailable while drawing.
  - End-to-end tests: `e2e/walk.spec.ts`. They ignore real mouse movement while the mouse is captured, so using the PC during a run doesn't break them.
  - Design: `docs/superpowers/specs/2026-12-08-walk-mode-design.md`. Plan: `docs/superpowers/plans/2026-12-08-m3-walk-mode.md`.
  - **Must handle in later milestones:**
    - M4–5: objects join walk collisions by adding their footprints to `walkObstacles`.
  - Deferred polish from review:
    - Alt-tabbing away while walking may drop you back to the orbit view instead of showing "Click to look around". This couldn't be checked automatically.
    - On a tiny plot with no free spot near the door, the start spot isn't checked against walls.
    - The Walk button looks enabled while a "redraw the plot?" confirmation is open (it does nothing).
    - Clicking the view within about a second of leaving walk mode logs a harmless console error.
  - Run `GARDEN_DISPLAY=secondary npm run dev` (or the e2e tests) to open the window on a second screen.
  - Known limits (accepted in the design): a flight narrower than about 0.5 m can't be walked through, steps have open sides, there is no slope limit, and a terrace walled all round with no steps can't be reached (or left, if the door opens onto it).
- **Milestone 4 done (2026-12-14):**
  - Two object types: a generic plant (height and spread) and a bench (length). Place them from the new Objects tab: click Plant or Bench, then click on the ground. Each click places another, and Esc stops.
  - Click an object to select it, and drag it to move it along the ground, snapped to the grid. A ring around a selected bench rotates it in 15° steps. The Objects tab shows exact values to type: position, rotation, height and spread, or length. There are Duplicate and Delete buttons, and Delete and Ctrl+D also work from the keyboard.
  - Plants stand upright on slopes, terraces and steps, and benches stay level with their legs reaching the ground. Objects must stay inside the plot and off retaining walls; benches also keep off steps, other benches and plant centres. Plants may overlap each other. A spot that isn't allowed shows red and is refused with a message saying why.
  - If a terrace or slope change puts a wall or steps through an object, the change still goes ahead. The object gets a warning tint and a message names it, and it stays editable until you move it clear. A plot change that would leave objects outside is refused, or asks first, as for terraces.
  - Undo and redo (Ctrl+Z, Ctrl+Y, and toolbar buttons) cover every design change, including the plot, ground, terraces, steps and the house, for up to 100 steps. One drag is one step, and typing a name is one step.
  - Walk mode: benches block you, and so do plants 0.6 m or taller (over 70% of their spread). Shorter plants don't.
  - Speed: with 2,000 plants and 300 benches the view runs at the screen's full rate (60–165 fps measured on the development PC), and an edit takes under 10 ms. Run `npm run test:perf` to check (it opens the app with a 40 × 30 m test garden).
  - End-to-end tests: `e2e/objects.spec.ts`; performance check: `e2e/perf.spec.ts`.
  - Design: `docs/superpowers/specs/2026-12-10-placement-design.md`. Plan: `docs/superpowers/plans/2026-12-10-m4-placement.md`.
  - **Must handle in later milestones:**
    - M5: done for single items in part (a) (each item type has its own footprints in `objects/items.ts`). Beds, paths, gravel and decking: done in part (b) (`areas/`). Fences, walls and hedging: done in part (c) (`lines/`), with their outlines in the placement rules and walk collisions (`objects/placement.ts`, `walk/obstacles.ts`). Plants may need rotation once their shapes stop being round.
    - M8: `loadDesign` already seeds the id counters (`t`, `f`, `w`, `p`, `i`, `a`, `l`, `o`) past the loaded ids. Use it for file load. Undo history isn't saved.
  - Deferred polish from review:
    - A flagged object may be moved from one wall onto another (the "no worse" rule compares kinds of conflict, not which wall or bench).
    - The test hooks (`window.__gardenTest`, including the stress-garden loader) are present in every build.
    - A refused placement still uses up an id number, so ids can skip (p3, then p5).
    - ~~Dragging or rotating a bench still redraws all 300 benches on each move.~~ Fixed in M5 part (a): only the moved item's instances are rewritten.
    - Object names can be left empty.
    - A typed rotation that isn't a multiple of 15° jumps to the nearest 15° when you use the ring.
    - Releasing the mouse outside the window during a drag finishes the drag rather than cancelling it.
    - Some end-to-end checks only count objects after undo, duplicate and delete. They don't check which object came back.
  - Known issue (from before Milestone 4): three older end-to-end tests (in `plot.spec.ts` and `walk.spec.ts`) fail when the window opens on the second screen (`GARDEN_DISPLAY=secondary`). They pass on the main screen.
- **Milestone 5 part (a) done (2026-12-17):**
  - The Objects tab is now a catalogue in three groups. Plants: tree, shrub, perennial and grass, each with its own shape and default size. Furniture: bench, table, chair, lounger and parasol. Structures: shed, greenhouse, summerhouse and pergola. Hover a button to see its default size.
  - Place things by clicking a catalogue button and then the ground (each click places another, Esc stops), or drag a button straight onto the ground. A see-through preview follows the drag, and the dropped object is placed and selected in one undo step.
  - Every item can be moved, rotated with the ring and duplicated. The Objects tab shows the fields each type allows: width for a bench, width and depth for a table, size across for a parasol, and width, depth and height for structures. A plant's form can be changed after placing it.
  - Placement rules: chairs may tuck under a table and a parasol may stand in one. Furniture and plants may stand under a pergola, but a shed, greenhouse or summerhouse can't overlap one. Plants may stand under a parasol's canopy, away from its pole. Furniture stays level with its legs reaching the ground; structures sit on a base that fills any slope beneath them.
  - Walk mode: furniture and structures block you by their solid parts. You can walk under a pergola (between its posts) and under a parasol (around its pole), but not through a shed.
  - Speed: the test garden is now 2,000 plants of all four forms and 300 mixed items (benches, tables, chairs and parasols in a grid, and sheds, greenhouses, loungers, summerhouses and pergolas in a strip). On the development PC it ran at about 127 fps in the orbit, top and walk views (the screen's full rate at the time), and an edit (moving an item, timed in the running app) took at most 4.6 ms; the check asserts under 10 ms. The check makes 30 back-to-back store commits, not a drag, and the longest frame in that loop (including the redraw) was about 16 ms; that isn't asserted. A real drag previews locally, and its preview rewrites only the moved item's instances, then commits once on release. Run `npm run test:perf` to check.
  - End-to-end tests: `e2e/catalogue.spec.ts` (and the older `e2e/objects.spec.ts`); performance check: `e2e/perf.spec.ts`.
  - Design: `docs/superpowers/specs/2026-12-14-catalogue-design.md`. Plan: `docs/superpowers/plans/2026-12-14-m5a-catalogue.md`.
  - Deferred polish from review:
    - While drawing a terrace or the plot, dragging a catalogue button over the ground still shows its preview, though the drop is refused.
    - Items with some fixed sizes (bench, table) don't show their fixed depth or height in the Objects tab.
    - A refused placement still uses up an id number, so ids can skip (from M4, still true).
    - Pergola beams and roof eaves overhang their footprint a little, so they can poke into the house wall.
    - Glass isn't depth-sorted, so overlapping glass (greenhouses) may draw in the wrong order now and then.
    - The perennial is a full ellipsoid rather than a dome with a flat bottom.
- **Milestone 5 part (b) done (2026-12-24):**
  - The Objects tab gains Beds (raised bed, border) and Landscaping (path, gravel, decking). Click a button, then click the corners on the ground, as for a terrace. The finished area is selected.
  - Reshape an area by dragging a corner or typing an edge length. Select it and drag it to move it; a bed takes its plants along. Duplicate, Delete, Ctrl+D and the Delete key work, and every change can be undone. Only a selected area can be dragged, so you can still turn the view from a large path or deck.
  - Raised beds are level (0.15–1 m high, in timber, brick or sleepers) and decking is level, 0.1 m above its highest ground. Both have sides down to the ground. Plants and furniture stand on the soil or boards.
  - Rules: an area sits on one terrace or on the open slope, and keeps off steps. Beds overlap nothing; paths, gravel and decking may overlap each other. Furniture and structures can't stand in a raised bed. If a terrace change puts an area across an edge or under steps, it gets the warning tint and a message.
  - Walk mode: raised beds block you. You step up onto decking, and its edge blocks where the drop is over 0.25 m.
  - Speed: the test garden gains 40 areas. An edit took 7–8 ms without a graphics card (limit 10 ms). The frame rate still needs checking on the development PC (`npm run test:perf`); it couldn't be measured where this part was built.
  - End-to-end tests: `e2e/areas.spec.ts`. Design: `docs/superpowers/specs/2026-12-24-drawn-areas-design.md`. Plan: `docs/superpowers/plans/2026-12-24-m5b-drawn-areas.md`.
  - Known limits: decking has no steps or height setting, and areas can't be reordered after drawing (the later path or gravel shows on top).
- **Milestone 5 part (c) done (2026-12-24), which completes the catalogue:**
  - The Objects tab gains Boundaries: Fence, Garden wall and Hedge. Click points along the line and press Enter, or click the first point to close a loop. Select a line to drag it, drag its points, type its sizes, duplicate or delete it. Everything can be undone.
  - Fences have two styles: panels (1.8 m) and picket (0.9 m). Fences and walls go down a slope in level steps of at most 1.8 m; hedges follow the ground.
  - Lines may cross terrace edges, areas and each other, but not steps, furniture, buildings or plant centres. A line along the plot boundary sits just inside it.
  - Walk mode: fences and walls always block; hedges block from 0.6 m high, over 70% of their width.
  - Speed: the test garden gains 6 lines. An edit took 5.6 ms without a graphics card (limit 10 ms). The frame rate still needs checking on the development PC (`npm run test:perf`).
  - End-to-end tests: `e2e/lines.spec.ts`. Design: `docs/superpowers/specs/2026-12-24-lines-design.md`. Plan: `docs/superpowers/plans/2026-12-24-m5c-lines.md`.
  - Known limits: no gates (leave a gap between two lines).
- **Milestone 6 done (2026-12-24): ponds.**
  - The Objects tab gains Water: Pond (click its corners, as for a bed), Reeds and Water lily. Set a pond's depth (0.2–1.5 m) and edging (stone, decking or liner). Select, drag, reshape, duplicate, delete and undo work as for areas.
  - The ground is dug out, with a planting shelf and steep sides where there is room. The water is level, 5 cm below the lowest edge.
  - Rules: a pond and its edging sit on one terrace or on the open slope, and only decking may go over them. Things can stand on that decking; taking it away flags them. Reeds need water at most 0.4 m deep. Pond plants move, and are deleted, with their pond.
  - Walk mode: the water's edge stops you, and decking carries you over.
  - Speed: the test garden gains 3 ponds. The frame rate and edit time need checking on the development PC (`npm run test:perf`).
  - End-to-end tests: `e2e/ponds.spec.ts`. Design: `docs/superpowers/specs/2026-12-24-ponds-design.md`. Plan: `docs/superpowers/plans/2026-12-24-m6-ponds.md`.
  - Known limits: straight edges only (curves are Phase 2). A pond left across a new terrace edge is drawn flat in the warning colour until moved.
- **Milestone 7 done (2026-12-24): measure and properties.**
  - Tape measure: click Measure or press M, then click two points. The level distance shows on the line, plus how much higher or lower the second point is. It works in the 3D and top views. It is temporary: a third click starts again, and Esc or any change to the design clears it.
  - The tape catches corners and edges of the plot, house, terraces, areas, ponds, fences, walls, hedges and furniture, and plant centres, within a few pixels on screen. Pointing at the top corner of a building or a piece of furniture measures from its foot. Otherwise it measures exactly where you click, ignoring the grid.
  - A selected area, pond, terrace or line shows the length of each edge, live while you drag a corner. Selected furniture shows its width and depth.
  - Dragging furniture or a plant shows the gap from each of its four sides to the first solid thing or boundary straight ahead.
  - The side panel gains m² for areas, ponds and terraces, total length for lines, and approximate litres for ponds.
  - End-to-end tests: `e2e/measure.spec.ts`. Design: `docs/superpowers/specs/2026-12-24-measure-design.md`. Plan: `docs/superpowers/plans/2026-12-24-m7-measure.md`.
  - Known limits: no measuring in walk mode, and no angles or heights up walls. Gaps for a plant look straight out from its middle, so they miss things to one side. The tape can catch a corner hidden behind something.
- **Milestone 8 done (2026-12-24): save/load and polish. This completes the first full version.**
  - Garden files: New, Open, Save and Save As, from the File menu or the keyboard, with Open and Save in the toolbar. The app starts with the last garden, and the File menu lists the last eight.
  - The title bar marks unsaved changes. New, Open and closing ask first. Undoing back to the saved version counts as saved.
  - Safety copies go to the app's data folder 5 seconds after the last edit, and at least every 2 minutes. Five are kept per garden. After a crash the next start offers the newest. File > Show Safety Copies opens the folder.
  - A save replaces the file in one step, so a failed save leaves the old one whole. Damaged files, and files from a newer version, are refused.
  - F1 lists the keyboard shortcuts. The built-in menu, with its Reload command, is gone.
  - "Apply rectangle" asks before replacing a plot that isn't a plain rectangle. The views now follow the window's size, and the top view keeps the garden in view.
  - Only one copy of the app runs at a time. A second start brings the first to the front.
  - **When the design's shape changes:** raise `FILE_VERSION` in `project/format.ts`, add a migration for older files, and extend the checks there. New fields are dropped on opening until they are added.
  - End-to-end tests start the app with their own data folder (`e2e/launch.ts`), so they never touch real gardens. New ones: `e2e/files.spec.ts`. Design: `docs/superpowers/specs/2026-12-24-save-load-design.md`. Plan: `docs/superpowers/plans/2026-12-24-m8-save-load.md`.
  - Known limits: double-clicking a `.garden` file doesn't open it. A file changed by another program while it is open is overwritten on save. Undo history isn't saved.
- **Phase 2, light angle done (2026-12-25):** the Plot tab has a Light section with two sliders, direction (clockwise from the top of the top view) and height (10–90°). The shadows follow. The app remembers the setting; it isn't part of a garden's file or undo. End-to-end test: `e2e/light.spec.ts`.
- **Known issue: Windows Smart App Control.** It is switched on on the development PC and blocks unsigned programs, so the packaged `.exe` and installer cannot run there. Development builds (`npm run dev`) are unaffected. Options are covered in section 7.

---

## 7. Open decisions

Decisions so far are recorded in section 4. To confirm before the milestone that needs them:
- **Running the installed app under Smart App Control.** Decided on 2026-12-24: option 3 for now. The options were:
  - Option 1: buy a code-signing certificate, or use Azure Trusted Signing (a monthly fee), and sign the installer.
  - Option 2: switch Smart App Control off. It cannot be switched back on without reinstalling Windows.
  - Option 3: keep running the app through `npm run dev` / `npm run preview` on this PC.
