# Milestone 5 part (b): Drawn areas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draw, edit and walk among raised beds, borders, paths, gravel and decking.

**Architecture:** `Design` gains an ordered `areas` list. Pure rules and heights live in a new `areas/` folder. One "finished ground" function (`walkGroundAt`) learns about bed soil and deck boards, so plants, items and the walker follow. The terrace outline tool and corner handles are shared.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9, Three.js, Zustand 5, Vitest, Playwright (Electron). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-drawn-areas-design.md`

## Global Constraints

- Area types, labels and order: Beds: `raised-bed` "Raised bed", `border` "Border". Landscaping: `path` "Path", `gravel` "Gravel", `decking` "Decking".
- Raised bed: height 0.4 m by default, 0.15–1 m allowed; material `timber` (default), `brick`, `sleeper`; soil 0.05 m below the rim. Deck top 0.1 m above its highest ground. Deck edges block the walker where the drop is over 0.25 m.
- Ids `a<n>`. Names `<Label> <n>`, lowest free number.
- Type `Terrain` excludes objects and areas. `Ground` is `Terrain` plus `areas`. Terrain meshes must not rebuild when an area changes.
- Copy: `That area is not a valid shape.` / `That area is outside the plot.` / `That area crosses the edge of a terrace.` / `That area is on a flight of steps.` / `That area overlaps <name>.` / `That raised bed would be under <name>.` / objects: `That spot is in a raised bed.` / button tooltip: `Click, then draw the outline`.
- `areas/` and `walk/` must not import `three` or React.
- Every change goes through the store's `edit()`. A drag commits once, on release.

## Review Focus

1. **Moving a bed whose plant would land on a wall or item**: the whole move is refused and nothing changes. Task 3 test.
2. **An area drawn right up to a terrace edge shared with a higher terrace**: it stays at its own terrace's height. Task 1 test.
3. **Deleting a bed that holds plants**: the plants stay and drop to the ground. Task 2 test.
4. **A deck on a steep slope**: you can step on at the high side, and its low edge blocks you. Task 2 test.
5. **Starting a walk with a raised bed in front of the back door**: you start outside it. Task 2 test.

## File Structure

| File (under `src/renderer/`) | Responsibility |
|---|---|
| `areas/types.ts` (new) | `AreaType`, `BedMaterial`, `Area`, `RaisedBed` |
| `areas/areas.ts` (new) | labels, catalogue groups, limits, `newArea`, `isBed`, `movedOutline` |
| `areas/heights.ts` (new) | an area's level, base, surface heights and the cached raised platforms |
| `areas/rules.ts` (new) | conflicts, messages, flagged areas, moving a bed with its plants |
| `terrain/types.ts`, `objects/placement.ts`, `objects/ground.ts`, `walk/*` | use areas |
| `state/plotStore.ts` | areas state and actions |
| `app/AreaPanel.tsx` (new), `CataloguePanel`, `ObjectsPanel`, `SidePanel`, `App`, `shortcuts` | the UI |
| `scene/areaMesh.ts`, `AreasMesh.tsx`, `useAreaDrag.ts`, `AreaHandles.tsx`, `OutlineHandles.tsx` (new) | drawing, dragging, handles |

---

### Task 1: Area data, heights and rules

**Interfaces (produces):**
- `newArea(type, id, n, outline): Area`; `AREA_LABELS`; `AREA_GROUPS`; `BED_HEIGHT_LIMITS`; `isBed(type): boolean`
- `areaBase(terrain, edges, outline): { flagged: boolean; highest: number; groundAt(p): number }`
- `areaTop(base, area): number | null` (soil or board height; null for flat areas)
- `platformsFor(ground, edges): { poly; box; top }[]`, cached per areas list
- `areaConflicts(design, edges, area, ignoreId?): AreaConflict[]`, `areaConflictMessage(...)`, `areasInTheWay(ground, edges): string[]`, `areasOutside(boundary, areas)`

- [ ] **Step 1:** Write failing tests in `areas/heights.test.ts` and `areas/rules.test.ts`:
  - a bed on the slope uses its highest corner; soil = highest + 0.35; deck = highest + 0.1
  - an area against a shared edge keeps its own terrace's height
  - an area inside a terrace and touching its edge is allowed; crossing the edge is `level`; surrounding a terrace is `level`; on steps is `flight`
  - bed over path is `area`; path over deck is allowed; touching beds are allowed
  - a raised bed under a bench is `item`; a border under a bench and a raised bed over a plant are allowed
- [ ] **Step 2:** Run them; expect FAIL. Implement. Run again; expect PASS.
- [ ] **Step 3:** Commit "Drawn areas: data, heights and rules".

### Task 2: Things stand on areas, and the walker meets them

- [ ] **Step 1:** Failing tests:
  - `walkGroundAt` returns soil height in a bed, board height on a deck, and plain ground on a path; plants and item supports follow; removing the bed drops the plant
  - an item in a raised bed conflicts as `bed`; a plant doesn't; a bench on a deck or border doesn't
  - walk: a raised bed blocks, a border doesn't; a level deck can be walked onto; a deck on a steep slope blocks on its low edge only; the start spot is outside a bed at the door
- [ ] **Step 2:** Run, implement (`Ground` type for `walkGroundAt`, `plantBaseHeight`, `itemLayout`; obstacles; start), run. Typecheck finds every caller.
- [ ] **Step 3:** Commit "Plants, items and the walker stand on beds and decks".

### Task 3: Store

**Interfaces (produces):** state `areas`, `selectedAreaId`, `drawAreaType`, mode `'draw-area'`; `isDrawing(mode)`; actions `startArea(type)`, `selectArea(id)`, `setAreaOutline(id, outline): boolean`, `setAreaEdgeLength(id, i, m): boolean`, `moveArea(id, delta): boolean`, `updateArea(id, { height?, material? }): boolean`, `renameArea(id, name)`, `duplicateArea(id): boolean`, `deleteArea(id)`.

- [ ] **Step 1:** Failing tests: draw and close adds and selects; a refused outline keeps the draft and sets the notice; exclusive selection; reshape refused and accepted; `moveArea` carries plants in one undo step; refused when a plant can't go; duplicate leaves plants behind; delete; height limits; a terrace drawn over a path flags it and names it; a flagged area may be edited if no worse; plot changes refuse or ask; undo/redo; `loadDesign` seeds ids.
- [ ] **Step 2:** Run, implement, run.
- [ ] **Step 3:** Commit "Store: draw, edit, move and undo areas".

### Task 4: Catalogue and panels

- [ ] **Step 1:** Failing component tests: two new groups; click starts drawing, click again cancels, not draggable, tooltip; the raised bed's fields (height, material, edges) and the path's (no height); selecting an area shows the Objects tab; Delete and Ctrl+D act on an area.
- [ ] **Step 2:** Run, implement, run.
- [ ] **Step 3:** Commit "Beds and landscaping in the catalogue".

### Task 5: Scene

- [ ] **Step 1:** Failing tests for `areaMesh.ts`: tops face up at the right heights; sides reach the ground exactly on a slope with no gap; the rim is mitred at inner corners; overlapping equal decks get increasing lifts.
- [ ] **Step 2:** Implement the geometry, then `AreasMesh`, `OutlineHandles` (extracted from `TerraceHandles`), `AreaHandles` and `useAreaDrag`. Flat areas: no depth write, drawn in list order, lifted 12 mm. Only a selected area can be dragged, so dragging the view from a large path still orbits.
- [ ] **Step 3:** Run all tests and the typecheck. Look at screenshots in orbit, top and walk views.
- [ ] **Step 4:** Commit "Draw, drag and reshape areas in the scene".

### Task 6: End to end, performance, docs

- [ ] **Step 1:** Add 40 mixed areas to the stress garden, conflict-free.
- [ ] **Step 2:** `e2e/areas.spec.ts`: draw one of each; reshape and move a bed holding a plant, then undo; an outline crossing a terrace is refused; a raised bed blocks the walker and a deck lifts them.
- [ ] **Step 3:** Run e2e and perf where Electron is available. Record what ran and what didn't.
- [ ] **Step 4:** Update `PLAN.md` progress. Review the whole branch. Commit and push.
