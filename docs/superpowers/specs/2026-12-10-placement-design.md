# Milestone 4: Placement system (design)

**Status:** draft for review (2026-12-10)
**Builds on:** `PLAN.md` (section 3 "Objects" and "Performance target", section 4 "MVP 4. Placement and editing" and "6. Undo/redo", section 6 "Milestone 4"), the Milestone 2 and 3 designs, and their code: `state/plotStore.ts`, `terrain/height.ts`, `terrain/edges.ts`, `scene/pickSurface.ts`, `scene/TerraceHandles.tsx`, `walk/obstacles.ts`, `walk/move.ts`, `walk/start.ts`.

## 1. Intent and why

The owners are designing the garden of a new-build house they haven't moved into yet. So far they can shape the plot, the ground, the terraces and the house, and walk around the result. Milestone 4 lets them start filling the garden: put things down, move them around, try them at different angles and sizes, and take changes back when an idea doesn't work.

It delivers the placement tools plus two real object types, a **generic plant** and a **bench** (the user chose real items over placeholders). Plants are what they'll place most often, and they set the performance bar. The bench tests rotation, a solid footprint and sitting level on a slope. Milestone 5 adds the rest of the catalogue on top of these tools.

Undo matters because the design is now exploratory: the user should be able to try something and back out of it without worry.

## 2. Goals, non-goals, anti-goals

**Goals**
- Place plants and benches by clicking on the ground, snapped to the grid.
- Select, move (drag), rotate (benches), resize (typed values), duplicate and delete them.
- Objects sit on the finished ground: slopes, terraces, steps.
- Undo and redo for **every** design change, not only objects.
- Placed objects block you in walk mode by the agreed rule.
- About 2,000 plants and 300 other objects at 60 fps on a mid-range laptop (agreed 2026-12-09), in orbit, top and walk views.

**Non-goals (later milestones or not planned)**
- A catalogue panel or drag-from-catalogue (M5).
- Other object types: beds, furniture beyond the bench, structures, hard landscaping (M5).
- Drag handles for resizing in the scene (typed values only in M4, *my call*).
- Multi-select, box select, copy/paste between designs, grouping.
- Save/load (M8). Undo history is not saved.
- Plant species, maturity or growth (Phase 2/3).

**Anti-goals (would be a failure even if it works)**
- Ctrl+Z skipping a change, or undoing more or less than the user just did (one drag must be one step, not hundreds).
- Objects floating above or buried in the ground, especially after a terrace or the slope is edited.
- An object quietly ending up somewhere invalid (outside the plot, inside a wall) with nothing to say so.
- The view stuttering when the garden is full, or walk mode slowing down as plants are added.
- Losing work: a stray click or key press deleting something with no way back.

## 3. Behaviour (agreed in conversation)

### Placing
- A new **Objects** tab in the side panel with **Plant** and **Bench** buttons.
- Click one, then click on the ground to place it there, snapped to the current grid (Off, 10 cm, 50 cm, 1 m). A preview follows the pointer.
- Each click places another of the same kind. **Esc** stops placing.
- (Drag from a catalogue arrives in M5.)

### Selecting and editing
- Click an object to select it. Clicking empty ground deselects.
- **Drag** a selected object to move it along the ground, up and down slopes and terraces, snapping as it goes.
- A **ring handle** around a selected bench rotates it in **15° steps**.
- The side panel (Objects tab) shows the selected object's exact values, which can be typed: position (x, z), rotation (bench), height and spread (plant), length (bench).
- **Duplicate** and **Delete** buttons. **Delete** also works from the keyboard.

```
 Selected: Bench 2
 Position   x 4.50 m   z 2.00 m
 Rotation   90°
 Length     1.80 m
 [Duplicate] [Delete]
```

### On the ground
- Plants grow straight up, whatever the slope.
- A bench stays **level**, with its legs reaching down to the ground.
- Objects must be inside the plot and can't overlap the house or a retaining wall. **Plants may overlap each other.**

### Undo
- **Ctrl+Z** undo, **Ctrl+Y** (and Ctrl+Shift+Z) redo, plus **Undo** and **Redo** toolbar buttons.
- Covers every design change: the plot, ground settings, terraces, steps, the house and objects.
- One drag is one step.

### Walk mode
- A bench blocks you.
- A plant **under about 0.6 m tall** doesn't block you: you step over it or brush past.
- A **taller plant blocks you over most of its spread**, so you can't walk through a hedge but can reach in among shrubs.

## 4. Approaches

### 4.1 Undo
1. **Snapshots of the design (chosen).** Before each design change, push the current design data (plot, ground, terraces, house, objects) onto an undo stack; undo restores it. Unchanged parts are shared between snapshots (the store already replaces data immutably), so even 2,300 objects cost little per step. A whole drag saves one snapshot, at its start. View state (camera, selection, grid size, mode, notices) is not part of the snapshot. *Trade-off:* memory grows with history length, so the history is capped.
2. **Recorded actions with inverses.** Less memory, but every edit kind (and M5–M8 add many) needs its own correct reverse, and one bug corrupts the history.
3. **A separate undo for objects only.** Ctrl+Z would skip terrace and house changes, which breaks the first anti-goal.

The user picked **option 1**.

### 4.2 Drawing plants
1. **Shared (instanced) drawing for plants (chosen).** All plants are drawn as copies of one low-poly shape, each scaled to its height and spread: a few draw calls for 2,000 plants. Picking still identifies the plant hit (instance id). Benches, at a few dozen to a few hundred, are drawn as ordinary meshes (*my call*: within budget, and simpler).
2. **One mesh per plant.** Simpler, but 2,000 separate draw calls will likely miss 60 fps on a mid-range laptop, and fixing it later means rewriting the drawing.

The user picked **option 1**.

## 5. Design

### 5.1 Data model
- `Design` gains `objects: GardenObject[]`.
- `GardenObject` is a union, one variant per type (*my call*, field names left to the builder):
  - **Plant:** `id`, `name`, `kind: 'plant'`, `position: Point`, `height`, `spread` (crown diameter).
  - **Bench:** `id`, `name`, `kind: 'bench'`, `position: Point` (centre of its footprint), `rotation` (degrees, 0 = length along +x), `length`.
- Plants have **no rotation** in M4: the generic shape looks the same from every side (*my call*). M5 may add rotation when shapes become asymmetric.
- Defaults and limits (*my calls*):
  - Plant: height 1.0 m (range 0.05–25 m), spread 0.8 m (range 0.05–20 m).
  - Bench: length 1.5 m (range 0.8–3 m). Fixed depth 0.6 m, seat height 0.45 m, back height 0.85 m.
- Ids `p1`, `p2`… and `b1`, `b2`…; names "Plant 1", "Bench 1"… from counters, as terraces do. (M8 load must seed these counters too; add them to the M8 note in `PLAN.md`.)
- Following `PLAN.md` section 5, each type lives in its own module under `renderer/objects/` (defaults, limits, footprint, walk obstacle, 3D shape, panel fields), so M5 adds types the same way.

### 5.2 Ground height
- An object's ground height is derived, never stored, so it follows later edits to the slope and terraces.
- **Plant:** the base sits at `walkGroundAt(design, edges, position)` (the finished ground, including step treads).
- **Bench:** the seat is level at seat height above the **highest** ground under its four leg points. Each leg reaches down to the ground under it (*my call*: no leg floats, the seat never dips into a bank).

### 5.3 Where objects may go
A position is valid when (*my calls*, from "inside the plot, not overlapping the house or a wall"):
- **Plant:** its centre is inside the plot and not inside a retaining wall's footprint. Its crown may overhang the boundary and walls, as real plants do.
- **Bench:** its whole footprint (length × 0.6 m) is inside the plot and doesn't overlap a retaining wall footprint, a step flight, or another bench. A plant's centre may not be inside a bench footprint, and a bench may not be placed over a plant's centre.
- The house stands outside the plot (M2), so "inside the plot" already keeps objects out of it.

When an action would put an object somewhere invalid:
- **Placing:** the preview turns red and the click does nothing.
- **Dragging:** the object follows the pointer, shown red while the spot is invalid. Released there, it goes back to where the drag started (no undo step), with a notice saying why.
- **Typed values** (position, rotation, length) that make it invalid are refused with a notice, as edge-length edits are today. Typed rotation is not snapped to 15°.
- **Duplicate** puts the copy one grid step (at least 0.5 m) along +x and +z from the original, or at the nearest valid spot found by a short search; if none is found it is refused with a notice.

### 5.4 When other edits affect objects
- **Plot edits:** treated like terraces today. An edge-length edit that would leave an object outside the plot is refused with a notice; redrawing the plot or "Apply rectangle" asks for confirmation first, listing the objects (and terraces) it would remove.
- **Terrace and slope edits** never move objects: they follow the new ground height. If a terrace edit puts a retaining wall or step flight through an object, the edit is still allowed (*my call*: refusing would make terraces hard to edit in a planted garden), and a notice names the objects now in the way. Those objects are drawn with a warning tint until moved.
- **Flagged objects** (*my call*, so they never get stuck): whether an object is in the way is worked out from the current design, never stored, so undo and redo set and clear it naturally. Any edit to a flagged object is allowed as long as it makes nothing worse (no new conflicts); moving it clear removes the tint. A flagged object still counts as an obstacle when other objects are checked, and still blocks the walker. Duplicating a flagged object places the copy by the normal duplicate rule, and the copy must be fully valid.
- **House edits** don't affect objects (the house is outside the plot).

### 5.5 Selection and modes
- The store gets `selectedObjectId`. Selecting an object clears the terrace selection and vice versa (*my call*: one selection at a time keeps the panel and Delete key unambiguous).
- `Mode` gains `'place'`, with the kind being placed. Placing ends with Esc, by choosing another tool, or by switching tab.
- Placing, dragging and the rotate ring are unavailable while drawing a plot or terrace, and in walk mode (where objects are shown but nothing is editable, as today).
- **Pointer on objects** (*my calls*):
  - In select mode, pressing on any object selects it, and dragging from that press moves it in the same gesture (no separate click to select first). A press that doesn't move far is just a select.
  - In place mode, objects under the pointer don't intercept the click: it places another object at the ground point under the pointer, subject to the normal validity rules (a plant may go over another plant; a bench may not go over a plant's centre).
- While dragging an object or the rotate ring, the orbit camera doesn't move.
- The selected object is highlighted (outline or tint, *builder's choice*). Selection and highlight are hidden in walk mode.

### 5.6 Keyboard
All ignored while typing in a field and in walk mode, as the existing shortcuts are. Delete and Ctrl+D act on **objects only**: with a terrace selected they do nothing, since deleting a terrace takes its walls and steps with it and should stay a deliberate button press (*my call*). Esc deselects either.
- **Delete** (and **Backspace** in select mode only, since Backspace removes the last corner while drawing): delete the selected object.
- **Ctrl+D**: duplicate the selected object.
- **Esc**: stop placing; otherwise deselect.
- **Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z**: undo / redo (see 5.7).

### 5.7 Undo and redo
- Implemented in the existing store: the `edit()` helper becomes the single place that records history. Every action that changes design data (`Design` + `objects`) goes through it. A unit test checks that each store action that changes the design is undoable.
- **History:** up to **100** steps (*my call*). A new edit clears the redo stack.
- **Grouping into one step:**
  - A drag (object move, rotate ring, terrace corner handle) records one snapshot at its start; intermediate moves don't record.
  - Typed values record one step when committed (Enter or leaving the field). Text fields that save on every keystroke (terrace names) group consecutive edits to the same field into one step (*my call*).
  - A confirmed plot redraw that removes terraces and objects is one step.
- **What undo restores:** design data only. The selection is kept if the selected thing still exists, otherwise cleared. Mode is reset to select. Any notice is cleared.
- **When unavailable:** while drawing (Backspace still removes corners), while a confirmation is open, during a drag, and in walk mode. The toolbar buttons show disabled when there is nothing to undo or redo, with titles "Undo (Ctrl+Z)" and "Redo (Ctrl+Y)".
- Ctrl+Z inside a text field keeps the field's own text undo (the shortcut is ignored while typing, as above).

### 5.8 Drawing
- **Plants:** one low-poly shape (a short stem and a faceted crown, in keeping with the low-poly style), drawn with instancing, each instance scaled to height and spread and given a slight colour variation so a border doesn't look like one green mass (*my call*). Picking uses the instance id.
- **Benches:** built from boxes (seat slats, back, legs), with legs lengthened per 5.2. Each bench's boxes may be merged into one mesh to keep draw calls down (builder's choice).
- Instance buffers are updated when objects change, not every frame. A drag updates only the dragged object.
- **Preview** while placing: a semi-transparent copy at the snapped pointer position, red when invalid.
- **Rotate ring:** a flat ring around the selected bench, sized to stay usable at any zoom (as terrace corner handles do).

### 5.9 Walk mode collisions
- `walkObstacles` adds object footprints, following the M3 "must handle" note:
  - **Bench:** the four sides of its footprint.
  - **Plant 0.6 m tall or more:** a circle of **70% of its crown radius** (*my call* for "most of its spread"), as a polygon of about 12 segments. Plants under 0.6 m add nothing.
- **Performance:** with 2,000 tall plants that is about 24,000 segments, too many to test every frame. Obstacles are bucketed in a coarse spatial grid (about 1 m cells) built when the design changes, and the walker only tests segments in nearby cells. `moveWalker` and `overlaps` keep their behaviour; the grid is an internal detail.
- The walk start spot already avoids obstacles, so it will avoid objects too.

### 5.10 UI
- **Side panel:** a new **Objects** tab: Plant and Bench buttons (pressed while placing that kind), then the selected object's fields and Duplicate / Delete. Selecting an object in the scene switches to this tab, as starting a terrace drawing switches to Ground.
- **Toolbar:** Undo and Redo buttons.
- Existing panels' terrace selection is unchanged.

### 5.11 Testing
- **Unit (Vitest):**
  - Undo/redo: each design action undoable; one step per drag and per committed field; redo cleared by a new edit; history cap; selection kept or cleared; unavailable states.
  - Placement validity for both types (plot edge, walls, flights, bench overlaps, plant centre in bench).
  - Ground height: plant on slope, terrace and tread; bench level on a slope with legs reaching down.
  - Plot edits refused or confirmed when objects would be left outside; terrace edits flagging objects in the way.
  - Walk obstacles: bench sides, tall plant circle, short plant ignored; spatial grid returns the same collisions as a full scan.
  - Duplicate offset and fallback.
- **Component tests:** the Objects panel fields and buttons.
- **E2E (Playwright, Electron):** place a plant and a bench; select, drag, rotate, type values, duplicate, delete; undo and redo each; Delete key; Esc; placing refused outside the plot; a bench blocking the walker.
- **Performance check:** a test-only way to fill a plot large enough to hold them validly (about 40 × 30 m) with 2,000 plants and 300 benches, then measure the frame rate in orbit and walk views. Run on the development PC and report the figures; 60 fps there is the bar (the PC stands in for "mid-range laptop").
- At the end of the milestone, launch the app so the user can try it.

## 6. Constraints
- Same stack and security model (`PLAN.md` section 2). No new runtime dependencies are expected: instancing is in Three.js, and undo is written in the existing Zustand store.
- 60 fps with about 2,000 plants and 300 other objects.
- All lengths in metres; rotation in degrees in the UI.
- New code follows the existing patterns: pure, tested logic separate from React/Three components.

## 7. Left to the builder
- Module and file names, and how undo is woven into the store (a wrapper around `edit()` or similar).
- The exact low-poly plant and bench shapes and colours, within the low-poly style.
- How the selection is highlighted.
- The spatial grid's cell size and structure.
- How drag-to-move picks the ground under the pointer (reusing `pickSurface` is expected).
- How the e2e tests drive the scene and read object positions (for example test-only hooks, as M3 did).

## 8. Known limitations (accepted)
- Plants have no rotation and no species in M4.
- Resizing is by typed values only.
- Undo history is lost when the app closes, and doesn't survive save/load (M8).
- The walk collision for a plant is a circle, so very irregular plant shapes (M5+) may need their own footprint.
