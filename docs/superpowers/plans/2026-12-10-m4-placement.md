# Milestone 4: Placement system Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Place, select, move, rotate, resize, duplicate and delete generic plants and benches on sloped ground, with grid snapping, undo/redo for every design change, walk-mode collisions with objects, and 60 fps at 2,000 plants + 300 benches.

**Architecture:**
- Pure, tested logic lives in `src/renderer/objects/` (object types, footprints, ground height, validity), `src/renderer/state/history.ts` (undo stacks) and `src/renderer/walk/` (obstacles and a spatial grid).
- The Zustand store's `edit()` helper becomes the single place that records undo history.
- Drags preview locally in the scene component and commit once on release, so a drag is one undo step by construction.
- Plants are drawn with one `InstancedMesh` per part. Benches are ordinary meshes.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9, drei 10, Three.js 0.187, Zustand 5, Vitest, Playwright (Electron).

**Spec:** `docs/superpowers/specs/2026-12-10-placement-design.md`

## Global Constraints

- 1 scene unit = 1 m. Plan points are `Point = { x, z }` (`src/renderer/plot/geometry.ts`). Rotation is in degrees in data and UI.
- Bench rotation θ: 0 = length along +x. The length direction is `{ x: cos θ, z: −sin θ }`, matching Three's `rotation.y = θ` in radians.
- Plant: default height **1.0 m** (range **0.05–25 m**), spread **0.8 m** (range **0.05–20 m**). No rotation.
- Bench: default length **1.5 m** (range **0.8–3 m**), depth **0.6 m**, seat height **0.45 m**, back height **0.85 m**.
- Ids `p1, p2…` (plants) and `b1, b2…` (benches); names `Plant 1`, `Bench 1`…
- Rotate ring snaps to **15°**. Typed rotation is not snapped.
- Undo history holds **100** steps. View state (camera, view, selection, mode, snap step, notices, draft) is never part of history.
- Walk: plants **≥ 0.6 m** tall block you with a circle of **70%** of the crown radius (12-segment polygon). Plants under 0.6 m don't block. Benches block with their footprint's four sides.
- Obstacle spatial grid: **1 m** cells.
- Modules under `objects/`, `state/history.ts` and `walk/` must not import `three` or any `scene/` module.
- No new dependencies.
- Copy (exact):
  - Refusals by conflict: `That spot is outside the plot.` / `That spot is on a retaining wall.` / `That spot is on a flight of steps.` / `That spot overlaps a bench.` / `That spot is on a plant.`
  - Duplicate failure: `No free spot for the copy nearby.`
  - Objects now in the way after a terrain edit: `Now in the way of a wall or steps: <names joined by ", ">.`
  - Edge-length refusal (existing text, names now include objects): `Edge change refused: it would leave <names> outside the plot.`
  - Buttons: `Plant`, `Bench`, `Duplicate`, `Delete`, `Undo`, `Redo`; titles `Undo (Ctrl+Z)`, `Redo (Ctrl+Y)`.

## Review Focus

1. **Undo or redo that removes the selected object, or brings one back while another is selected.** The selection is kept only if its object or terrace still exists, and the panel never shows a stale object. Test in Task 3 (`undo clears a selection whose object no longer exists`).
2. **Ctrl+Z, Delete or Backspace pressed while typing in a panel field.** The field handles the key; the design is not undone and no object is deleted. Test in Task 8 (`shortcuts are ignored in text fields`).
3. **The pointer released outside the window, or capture lost, mid-drag.** The object goes back to its start, the orbit camera is re-enabled, and `dragging` is cleared, so undo works again. Test in Task 7 (`lost capture cancels the drag`) and Task 3 (`undo is refused while dragging`).
4. **A terrace raised, redrawn or given steps under an existing bench.** The bench is flagged with a notice, still accepts edits that don't add conflicts, and undo of the terrace edit clears the flag. Test in Task 4 (`terrace edit flags a bench in the way`, `flagged bench accepts a no-worse edit`).
5. **Snapping or a typed value that lands an object just outside the plot or on a wall line.** It is refused, never placed half outside. Test in Task 2 (`bench snapped across the boundary is outside-plot`).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/renderer/objects/types.ts` | `GardenObject`, `Plant`, `Bench`, `ObjectKind`, constants and limits |
| `src/renderer/objects/plant.ts` | `newPlant`, `plantCrownRadius`, `plantBlocks` |
| `src/renderer/objects/bench.ts` | `newBench`, `benchAlong`, `benchCorners`, `benchLegPoints` |
| `src/renderer/objects/ground.ts` | `plantBaseHeight`, `benchLayout` |
| `src/renderer/objects/placement.ts` | `Conflict`, `conflicts`, `noWorse`, `objectsInTheWay`, `objectsOutside`, `conflictMessage`, `duplicateSpot` |
| `src/renderer/terrain/types.ts` (modify) | `Design.objects` |
| `src/renderer/terrain/edges.ts` (modify) | `wallFootprints`, `flightFootprints` |
| `src/renderer/walk/ground.ts` (modify) | export `inFootprint` |
| `src/renderer/walk/fixtures.ts` (modify) | `objects: []` in `fixtureDesign` |
| `src/renderer/state/history.ts` | pure undo/redo stacks |
| `src/renderer/state/plotStore.ts` (modify) | history in `edit()`, object actions, placing mode, selection, plot-edit checks |
| `src/renderer/scene/useDesign.ts` (modify) | include `objects` |
| `src/renderer/walk/obstacles.ts` (modify) | object footprints; `ObstacleGrid` |
| `src/renderer/walk/move.ts`, `start.ts` (modify) | take an `ObstacleGrid` |
| `src/renderer/scene/PlantsMesh.tsx` | instanced plants, picking, tints |
| `src/renderer/scene/BenchesMesh.tsx` | bench meshes, picking, tints |
| `src/renderer/scene/objectDrag.ts` | `useObjectDrag` hook shared by plants and benches |
| `src/renderer/scene/PlaceTool.tsx` | placing preview and click-to-place |
| `src/renderer/scene/RotateRing.tsx` | rotate ring on the selected bench |
| `src/renderer/scene/TestProbe.tsx` | test hooks on `window.__gardenTest` |
| `src/renderer/scene/GardenScene.tsx` (modify) | mounts the above |
| `src/renderer/app/ObjectsPanel.tsx` | Objects tab |
| `src/renderer/app/SidePanel.tsx`, `Toolbar.tsx`, `ConfirmBoundary.tsx`, `GroundPanel.tsx` (modify) | tab, Undo/Redo, shortcuts, removal list, name-field grouping |
| `src/renderer/app/shortcuts.ts` | `handleShortcut` keyboard routing |
| `src/renderer/objects/stress.ts` | `stressDesign()` for the performance check |
| `e2e/objects.spec.ts`, `e2e/perf.spec.ts` | end-to-end and performance runs |

---

### Task 1: Object data model

**Files:**
- Create: `src/renderer/objects/types.ts`, `src/renderer/objects/plant.ts`, `src/renderer/objects/bench.ts`
- Modify: `src/renderer/terrain/types.ts`, `src/renderer/walk/fixtures.ts`, `src/renderer/scene/useDesign.ts`, `src/renderer/state/plotStore.ts` (`designOf`, `initialPlotState`), and any test that builds a `Design` literal
- Test: `src/renderer/objects/plant.test.ts`, `src/renderer/objects/bench.test.ts`

**Interfaces:**
- Produces:
  - `type Plant = { id: string; name: string; kind: 'plant'; position: Point; height: number; spread: number }`
  - `type Bench = { id: string; name: string; kind: 'bench'; position: Point; rotation: number; length: number }`
  - `type GardenObject = Plant | Bench`; `type ObjectKind = GardenObject['kind']`
  - Constants: `PLANT_DEFAULTS = { height: 1, spread: 0.8 }`, `PLANT_LIMITS = { height: [0.05, 25], spread: [0.05, 20] }`, `BENCH_DEFAULTS = { length: 1.5 }`, `BENCH_LIMITS = { length: [0.8, 3] }`, `BENCH_DEPTH = 0.6`, `BENCH_SEAT = 0.45`, `BENCH_BACK = 0.85`, `PLANT_BLOCK_HEIGHT = 0.6`, `PLANT_BLOCK_FRACTION = 0.7`
  - `newPlant(id: string, n: number, position: Point): Plant` (name `Plant ${n}`)
  - `newBench(id: string, n: number, position: Point): Bench` (rotation 0)
  - `plantCrownRadius(p: Plant): number` = spread / 2; `plantBlocks(p: Plant): boolean` = height ≥ 0.6
  - `benchAlong(b: Bench): Point` = `{ x: cos θ, z: −sin θ }`
  - `benchCorners(b: Bench): Point[]` (4 corners of length × 0.6, counter-clockwise from above)
  - `benchLegPoints(b: Bench): Point[]` (4 points, inset **0.1 m** along and **0.05 m** across from the corners)
  - `Design` gains `objects: GardenObject[]`; `designOf` and `useDesign` include it; `initialPlotState().objects` is `[]`.

- [ ] **Step 1: Write the failing tests**

```ts
it('benchAlong at 90° points along −z', () => {
  const a = benchAlong({ ...newBench('b1', 1, { x: 0, z: 0 }), rotation: 90 })
  expect(a.x).toBeCloseTo(0); expect(a.z).toBeCloseTo(-1)
})
it('benchCorners spans length × 0.6 around the centre', () => {
  const c = benchCorners({ ...newBench('b1', 1, { x: 2, z: 3 }), length: 2 })
  expect(c.map((p) => p.x).sort()).toEqual([1, 1, 3, 3]); expect(Math.min(...c.map((p) => p.z))).toBeCloseTo(2.7)
})
it('benchLegPoints are inset 0.1 along and 0.05 across', () => {
  const legs = benchLegPoints(newBench('b1', 1, { x: 0, z: 0 }))
  expect(Math.max(...legs.map((p) => p.x))).toBeCloseTo(0.65); expect(Math.max(...legs.map((p) => p.z))).toBeCloseTo(0.25)
})
it('plantBlocks from 0.6 m', () => {
  expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.59 })).toBe(false)
  expect(plantBlocks({ ...newPlant('p1', 1, { x: 0, z: 0 }), height: 0.6 })).toBe(true)
})
it('newPlant uses the defaults and name', () => {
  expect(newPlant('p3', 3, { x: 1, z: 2 })).toEqual({ id: 'p3', name: 'Plant 3', kind: 'plant', position: { x: 1, z: 2 }, height: 1, spread: 0.8 })
})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/objects` — expect FAIL (modules missing)**
- [ ] **Step 3: Implement the types, constants and helpers above; add `objects` to `Design`, `fixtureDesign` (`objects: []`), `designOf`, `useDesign`, `initialPlotState`**
- [ ] **Step 4: Run `npm run typecheck && npm test` — expect PASS (fix any `Design` literals in existing tests by adding `objects: []`)**
- [ ] **Step 5: Commit** `git commit -m "Objects: plant and bench data model"`

---

### Task 2: Ground height and validity

**Files:**
- Create: `src/renderer/objects/ground.ts`, `src/renderer/objects/placement.ts`
- Modify: `src/renderer/terrain/edges.ts`, `src/renderer/walk/ground.ts`
- Test: `src/renderer/objects/ground.test.ts`, `src/renderer/objects/placement.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers; `walkGroundAt(design, edges, p)`; `deriveEdges`, `wallHigherDir`, `WALL_THICKNESS`; `pointInPolygon`, `polygonWithin`, `polygonsOverlap`.
- Produces:
  - `export function inFootprint(p: Point, f: { centre: Point; along: Point; width: number; depth: number }): boolean` (moved to an export in `walk/ground.ts`)
  - `wallFootprints(design: Design, edges: DerivedEdges): Point[][]`: one quad per consecutive sample pair, front on the wall line and back `WALL_THICKNESS` towards the higher side. This is the same geometry `walkObstacles` uses today; refactor it to use this.
  - `flightFootprints(edges: DerivedEdges): Point[][]`: one rectangle per drawn tread and riser.
  - `plantBaseHeight(design: Design, edges: DerivedEdges, p: Plant): number` = `walkGroundAt` at its position.
  - `benchLayout(design: Design, edges: DerivedEdges, b: Bench): { seatY: number; legs: { p: Point; groundY: number }[] }`: `seatY` = max leg ground + 0.45.
  - `type Conflict = 'outside-plot' | 'wall' | 'flight' | 'bench' | 'plant'`
  - `conflicts(design: Design, edges: DerivedEdges, o: GardenObject, ignoreId?: string): Conflict[]` (deduplicated, in the order listed):
    - **plant:** `outside-plot` when the centre is not strictly inside the boundary; `wall` when the centre is in a wall footprint; `bench` when the centre is in another bench's footprint.
    - **bench:** `outside-plot` when the footprint isn't within the boundary; `wall` / `flight` when the footprint overlaps a wall or flight footprint; `bench` when it overlaps another bench; `plant` when a plant centre is inside it.
    - `ignoreId` skips the object being moved.
  - `noWorse(before: Conflict[], after: Conflict[]): boolean`: every conflict in `after` is also in `before`.
  - `objectsInTheWay(design: Design, edges: DerivedEdges): string[]`: ids whose conflicts include `wall` or `flight`.
  - `objectsOutside(boundary: Point[], objects: GardenObject[]): GardenObject[]` (the `outside-plot` rule only).
  - `conflictMessage(c: Conflict): string`: the copy in Global Constraints.
  - `duplicateSpot(design: Design, edges: DerivedEdges, o: GardenObject, snapStep: number): Point | null`: tries `position + (d, d)` with `d = max(snapStep, 0.5)`, then rings of candidates at steps of `d` outwards up to **5 m**, nearest first; the first with no conflicts wins.

- [ ] **Step 1: Write the failing tests** (use `fixtureDesign`, `patio`, `FLIGHT` from `walk/fixtures.ts`)

```ts
it('plant sits on a step tread', () => { /* plant at a tread centre of FLIGHT: plantBaseHeight equals that tread's height */ })
it('bench stays level on a slope, seat 0.45 above its highest leg', () => {
  const d = fixtureDesign([]); const e = deriveEdges(d)
  const l = benchLayout(d, e, { ...newBench('b1', 1, { x: 0, z: 2 }), rotation: 90 })
  expect(l.seatY).toBeCloseTo(Math.max(...l.legs.map((g) => g.groundY)) + 0.45)
  expect(new Set(l.legs.map((g) => g.groundY.toFixed(3))).size).toBeGreaterThan(1)
})
it('plant centre on the wall is a wall conflict', () => { /* plant at (2, -1.1) with patio(): ['wall'] */ })
it('plant crown may overhang the boundary', () => { /* plant at (4.9, 0) spread 2: [] */ })
it('bench snapped across the boundary is outside-plot', () => { /* bench at (4.5, 0) length 1.5: ['outside-plot'] */ })
it('bench over the flight is a flight conflict', () => { /* bench centred on FLIGHT's riser: includes 'flight' */ })
it('bench over a plant centre conflicts, and a plant in a bench conflicts', () => { /* both directions */ })
it('ignoreId lets an object move onto its own old spot', () => {})
it('noWorse accepts a subset and refuses a new conflict', () => {
  expect(noWorse(['wall'], ['wall'])).toBe(true); expect(noWorse(['wall'], [])).toBe(true); expect(noWorse(['wall'], ['wall', 'bench'])).toBe(false)
})
it('duplicateSpot offsets by max(snap, 0.5) and searches outwards when blocked', () => {})
it('duplicateSpot returns null when nothing within 5 m is free', () => {})
it('wallFootprints matches the segments walkObstacles used before', () => {})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/objects src/renderer/terrain` — expect FAIL**
- [ ] **Step 3: Implement as specified; refactor `walkObstacles` to build wall segments from `wallFootprints`**
- [ ] **Step 4: Run `npm test` — expect PASS (existing walk tests unchanged)**
- [ ] **Step 5: Commit** `git commit -m "Objects: ground height and placement rules"`

---

### Task 3: Undo history in the store

**Files:**
- Create: `src/renderer/state/history.ts`
- Modify: `src/renderer/state/plotStore.ts`, `src/renderer/app/GroundPanel.tsx` (name field passes a group key)
- Test: `src/renderer/state/history.test.ts`, `src/renderer/state/plotStore.test.ts`

**Interfaces:**
- Produces:
  - `type DesignData = Design` (the snapshot is exactly the `Design` fields)
  - `type History = { past: DesignData[]; future: DesignData[]; lastGroup: string | null }`
  - `emptyHistory(): History`
  - `record(h: History, before: DesignData, group?: string): History`: pushes `before` unless `group` equals `lastGroup`; clears `future`; caps `past` at 100 (drops oldest); sets `lastGroup = group ?? null`.
  - `undo(h: History, current: DesignData): { history: History; design: DesignData } | null`, and `redo(...)` likewise; both reset `lastGroup` to null.
  - Store data: `history: History`, `dragging: boolean`. Actions: `undo(): boolean`, `redo(): boolean`, `canUndo(): boolean`, `canRedo(): boolean`, `setDragging(on: boolean): void`.
  - `edit(patch, group?)` records the current design before applying the patch, but only when the patch changes a `Design` field. `setGroundType` moves to `edit`. `updateTerrace(id, patch, group?)` gains an optional group key; GroundPanel's name field passes `` `terrace-name:${id}` ``.
  - Undo and redo are refused (return false) when `mode` is `draw-plot`/`draw-terrace`, `pendingBoundary` is set, `dragging` is true, or `view === 'walk'`. On success they set `mode: 'select'`, clear `draft`, `drawError` and `notice`, and clear `selectedTerraceId`/`selectedObjectId` (Task 4) if their target no longer exists.

- [ ] **Step 1: Write the failing tests**

```ts
// history.test.ts
it('record pushes, clears future and caps at 100', () => {})
it('consecutive records with the same group make one step', () => {})
it('undo then redo round-trips', () => {})
// plotStore.test.ts
it.each([
  ['setRectangle', (s) => s.setRectangle(6, 5)],
  ['setEdgeLength', (s) => s.setEdgeLength(1, 7)],
  ['setGroundType', (s) => s.setGroundType('gravel')],
  ['setExistingGround', (s) => s.setExistingGround({ fall: 1 })],
  ['terrace draw', (s) => { s.startTerrace(); /* click a square */ }],
  ['updateTerrace', (s) => s.updateTerrace(id, { height: 0.3 })],
  ['setTerraceOutline', ...], ['deleteTerrace', ...], ['addFlight', ...], ['updateFlight', ...], ['removeFlight', ...],
  ['setHouse', ...], ['addWindow', ...], ['updateOpening', ...], ['removeOpening', ...], ['confirmBoundary', ...]
])('%s is undoable and redoable', ...) // design after undo equals designOf before; redo equals after
it('typing a terrace name is one undo step', () => {})
it('setSnapStep, selection and view changes are not undo steps', () => {})
it('undo is refused while drawing, confirming, dragging or walking', () => {})
it('undo clears a selection whose object no longer exists', () => {})
it('a new edit clears redo', () => {})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/state` — expect FAIL**
- [ ] **Step 3: Implement `history.ts` and wire it into `edit()`**
- [ ] **Step 4: Run `npm test` — expect PASS**
- [ ] **Step 5: Commit** `git commit -m "Undo and redo for every design change"`

---

### Task 4: Object actions, placing mode and plot-edit checks

**Files:**
- Modify: `src/renderer/state/plotStore.ts`, `src/renderer/app/ConfirmBoundary.tsx` (no change if it already joins `removes`; verify)
- Test: `src/renderer/state/plotStore.test.ts` (new `describe('objects')`)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `Mode` gains `'place'`; data gains `placeKind: ObjectKind | null`, `selectedObjectId: string | null`.
  - `startPlacing(kind: ObjectKind): void`: refused while drawing or walking; clears both selections.
  - `stopPlacing(): void`
  - `placeObject(p: Point): boolean`: snaps `p`, creates the object with the next id, and commits if `conflicts` is empty, otherwise sets a notice with `conflictMessage(first)` and returns false. It stays in place mode.
  - `selectObject(id: string | null): void`: clears `selectedTerraceId`. `selectTerrace` now clears `selectedObjectId`.
  - `moveObject(id: string, p: Point): boolean`, `setBenchRotation(id: string, degrees: number): boolean`, `updatePlant(id: string, patch: Partial<Pick<Plant, 'height' | 'spread'>>): boolean`, `updateBench(id: string, patch: Partial<Pick<Bench, 'length'>>): boolean`: each is accepted when `noWorse(conflicts(before), conflicts(after))` holds (so a valid object must stay valid) and the values are within limits. Otherwise a notice and false. `moveObject` snaps; typed positions use `moveObject` with snap bypassed: `moveObject(id, p, { snap: false })`.
  - `duplicateObject(id: string): boolean`: uses `duplicateSpot`, selects the copy, or shows the duplicate-failure notice.
  - `deleteObject(id: string): void`: clears the selection if it pointed there.
  - Plot edits: `setEdgeLength` also refuses when `objectsOutside` is non-empty (names joined with the terraces' names). `proposeBoundary` and `confirmBoundary` also list and remove objects outside, in one undo step.
  - Terrain edits: after any `edit()` that changes something other than `objects`, compare `objectsInTheWay` before and after; if new ids appear, set the "Now in the way…" notice naming them (instead of clearing the notice).
  - Id counters `plantCounter`, `benchCounter` (add them to the M8 seeding note already in `PLAN.md`).

- [ ] **Step 1: Write the failing tests**

```ts
it('placeObject snaps and adds a plant, staying in place mode', () => {})
it('placeObject outside the plot is refused with the message', () => {
  // expect(store().notice).toBe('That spot is outside the plot.')
})
it('moveObject refuses a wall and keeps the old position', () => {})
it('typed position is not snapped', () => {})
it('selecting an object clears the terrace selection and vice versa', () => {})
it('duplicateObject places the copy at +max(snap,0.5) and selects it', () => {})
it('deleteObject clears the selection', () => {})
it('edge-length edit that strands a bench is refused, naming it', () => {})
it('plot redraw asks to remove objects outside and removes them in one undo step', () => {})
it('terrace edit flags a bench in the way', () => {
  // raise a terrace whose new wall runs under Bench 1; notice === 'Now in the way of a wall or steps: Bench 1.'
})
it('flagged bench accepts a no-worse edit and refuses a new conflict', () => {})
it('undoing the terrace edit clears the flag', () => {})
it('limits are enforced: plant height 0.04 and bench length 3.1 refused', () => {})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/state` — expect FAIL**
- [ ] **Step 3: Implement the actions**
- [ ] **Step 4: Run `npm test` — expect PASS**
- [ ] **Step 5: Commit** `git commit -m "Store: place, move, edit, duplicate and delete objects"`

---

### Task 5: Walk collisions with objects and a spatial grid

**Files:**
- Modify: `src/renderer/walk/obstacles.ts`, `src/renderer/walk/move.ts`, `src/renderer/walk/start.ts`, `src/renderer/scene/WalkRig.tsx`
- Test: `src/renderer/walk/obstacles.test.ts`, `move.test.ts`, `start.test.ts`

**Interfaces:**
- Consumes: `benchCorners`, `plantBlocks`, `plantCrownRadius`.
- Produces:
  - `walkObstacles(design, edges): Segment[]` adds bench sides and the 12-segment circles of blocking plants (radius = 0.7 × crown radius).
  - `type ObstacleGrid = { near(p: Point, reach: number): Segment[] }`; `obstacleGrid(segments: Segment[], cell = 1): ObstacleGrid` (each segment is listed in every cell its bounding box touches; `near` returns each segment at most once).
  - `moveWalker(pos, delta, obstacles: ObstacleGrid, radius?)`, `overlaps(p, obstacles: ObstacleGrid, radius?)`, `walkStart(design, obstacles: ObstacleGrid)`. Callers build the grid once per design (`useMemo` in `WalkRig`).

- [ ] **Step 1: Write the failing tests**

```ts
it('a bench adds its four footprint sides', () => {})
it('a 0.6 m plant adds a 12-gon of 0.7 × crown radius; a 0.59 m plant adds nothing', () => {})
it('grid near() finds the same collisions as a full scan', () => {
  // 500 random points over a design with 200 random plants: overlaps via grid === overlaps via a single-cell grid covering everything
})
it('the walker is stopped by a bench and slides along it', () => {})
it('walkStart avoids a bench placed at the default start spot', () => {})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/walk` — expect FAIL**
- [ ] **Step 3: Implement; update `WalkRig` to build `obstacleGrid(walkObstacles(...))`**
- [ ] **Step 4: Run `npm test` — expect PASS**
- [ ] **Step 5: Commit** `git commit -m "Walk: objects block the walker; spatial grid for obstacles"`

---

### Task 6: Drawing plants and benches

**Files:**
- Create: `src/renderer/scene/PlantsMesh.tsx`, `src/renderer/scene/BenchesMesh.tsx`, `src/renderer/scene/TestProbe.tsx`
- Modify: `src/renderer/scene/GardenScene.tsx`, `src/renderer/env.d.ts`

**Interfaces:**
- Consumes: `useDesign`, `deriveEdges`, `plantBaseHeight`, `benchLayout`, `objectsInTheWay`, `selectedObjectId`.
- Produces:
  - `PlantsMesh`: two `InstancedMesh`es (stem: a cylinder; crown: a low-detail icosahedron). The matrix per plant scales the crown to spread × (height × 0.75) × spread, centred at base + height × 0.625, with the stem at height × 0.25. Capacity grows by doubling; `count` = number of plants. A per-instance colour gives a deterministic ±8% lightness variation from the id; selected = highlight colour, flagged = warning tint. Matrices update in `useLayoutEffect` when `objects`/edges change, not in `useFrame`. Props: `onObjectPointerDown?(id, e)`.
  - `BenchesMesh`: one `<group>` per bench (seat slats, back, legs reaching `groundY`). `rotation-y` = θ in radians. Same tint rules and pointer prop.
  - `TestProbe` writes `window.__gardenTest = { toScreen(x, y, z): { x: number; y: number }; groundAt(x, z): number; store: typeof usePlotStore }`, mounted only when `import.meta.env.MODE !== 'production'` **or** `process.env.GARDEN_E2E` is passed through by the e2e launch (match how `__gardenCamera` is exposed today: if it is always on, keep this always on too).
  - Objects stay visible in walk mode; selection tint is hidden in walk mode.

- [ ] **Step 1: Mount both meshes and `TestProbe` in `GardenScene`**
- [ ] **Step 2: Run `npm run dev`, place objects through `window.__gardenTest.store.getState().placeObject(...)` in the devtools console, and check by eye: a plant on the slope, on the patio and on a tread; a bench on the slope (level seat, legs reaching down); a bench at 45°; selected and flagged tints**
- [ ] **Step 3: Run `npm run typecheck && npm test` — expect PASS**
- [ ] **Step 4: Commit** `git commit -m "Scene: draw plants (instanced) and benches"`

---

### Task 7: Placing, dragging and the rotate ring

**Files:**
- Create: `src/renderer/scene/PlaceTool.tsx`, `src/renderer/scene/objectDrag.ts`, `src/renderer/scene/RotateRing.tsx`
- Modify: `src/renderer/scene/PlantsMesh.tsx`, `BenchesMesh.tsx`, `GardenScene.tsx`, `TerrainGround.tsx` (ground click doesn't deselect in place mode)
- Test: `src/renderer/scene/objectDrag.test.ts` (the pure parts)

**Interfaces:**
- Consumes: `pickSurface`, `snapPoint`, `conflicts`, `conflictMessage`, store actions from Task 4, `setDragging`.
- Produces:
  - `PlaceTool` (mounted when `mode === 'place'`): a semi-transparent preview of `placeKind` at the snapped ground point under the pointer, red when `conflicts` isn't empty. Click → `placeObject`. Objects under the pointer don't intercept clicks in place mode (the meshes ignore pointer events then).
  - `useObjectDrag()` returns `onObjectPointerDown(id, e)` for the meshes:
    - Press: select, capture the pointer, `setDragging(true)`, disable orbit controls.
    - Movement under **4 px** is just a select.
    - Moving: preview position (local state passed to the meshes as an override `{ id, position, valid }`).
    - Release: `moveObject` if valid. If invalid, go back to the start and show the conflict notice.
    - Lost capture or Esc: cancel. All end paths call `setDragging(false)` and re-enable the controls (the same pattern as `TerraceHandles`).
  - Pure helper `dragOutcome(start: Point, current: Point, valid: boolean, movedPx: number): 'select' | 'commit' | 'revert'`.
  - `RotateRing`: a flat ring around the selected bench, radius `length / 2 + 0.3`, kept usable at any zoom like `TerraceHandles`. Dragging sets a preview rotation snapped to 15° from the pointer's angle about the bench centre. Release → `setBenchRotation` (one step), revert on refusal. Same capture, dragging and controls handling.
  - None of these mount in walk mode or while drawing.

- [ ] **Step 1: Write the failing test for `dragOutcome`** (`3 px` → select; valid & 10 px → commit; invalid & 10 px → revert)
- [ ] **Step 2: Run `npx vitest run src/renderer/scene` — expect FAIL**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run `npm test` — expect PASS; then check by eye in `npm run dev`: place, press-and-drag an unselected bench, drag onto a wall (red, reverts with notice), rotate in 15° steps, release outside the window (reverts, camera works after)**
- [ ] **Step 5: Commit** `git commit -m "Scene: place, drag and rotate objects"`

---

### Task 8: Objects panel, Undo/Redo buttons and shortcuts

**Files:**
- Create: `src/renderer/app/ObjectsPanel.tsx`, `src/renderer/app/shortcuts.ts`
- Modify: `src/renderer/app/SidePanel.tsx`, `src/renderer/app/Toolbar.tsx`
- Test: `src/renderer/app/ObjectsPanel.test.tsx`, `src/renderer/app/shortcuts.test.ts`

**Interfaces:**
- Consumes: store actions from Tasks 3–4; `LengthInput`; `isTypingTarget`.
- Produces:
  - Tab `{ id: 'objects', label: 'Objects' }`. Selecting an object (`selectedObjectId` becomes non-null) or `startPlacing` switches to it.
  - `ObjectsPanel` test ids: `place-plant`, `place-bench` (`aria-pressed` while placing that kind), `object-name`, `object-x`, `object-z`, `object-rotation` (bench), `plant-height`, `plant-spread`, `bench-length`, `duplicate-object`, `delete-object`. Rotation input: a number field in degrees that commits on Enter/blur like `LengthInput`.
  - Toolbar buttons `undo` / `redo` (test ids), disabled when `!canUndo()` / `!canRedo()`.
  - `handleShortcut(e: KeyboardEvent, s: PlotStore): boolean` (true = handled, caller calls `preventDefault`):
    - Ignored when `isTypingTarget(e.target)` or `view === 'walk'`.
    - `Ctrl+Z` → undo; `Ctrl+Y` / `Ctrl+Shift+Z` → redo.
    - `Delete` (and `Backspace` only when `mode === 'select'`) → delete the selected object.
    - `Ctrl+D` → duplicate the selected object.
    - `Escape` → `stopPlacing` if placing, else clear both selections, but not while drawing, a drag is active or a confirm dialog is open (those own Esc).
    - Delete and Ctrl+D do nothing when only a terrace is selected.
  - The toolbar's existing W/T handler calls `handleShortcut` first.

- [ ] **Step 1: Write the failing tests**

```ts
it('shortcuts are ignored in text fields', () => { /* Ctrl+Z, Delete, Backspace with target = input → false, design unchanged */ })
it('Delete removes the selected object but not a selected terrace', () => {})
it('Backspace deletes only in select mode', () => {})
it('Escape stops placing, then deselects', () => {})
it('Ctrl+Shift+Z redoes', () => {})
it('ObjectsPanel shows bench fields and commits a typed length', () => {})
it('ObjectsPanel shows a refused value restored with the notice', () => {})
it('Undo button is disabled with no history', () => {})
```

- [ ] **Step 2: Run `npx vitest run src/renderer/app` — expect FAIL**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run `npm run typecheck && npm test` — expect PASS**
- [ ] **Step 5: Commit** `git commit -m "Objects panel, undo/redo buttons and keyboard shortcuts"`

---

### Task 9: End-to-end tests

**Files:**
- Create: `e2e/objects.spec.ts`

**Interfaces:**
- Consumes: `window.__gardenTest.toScreen`, `.store`; the test ids from Task 8; the launch and focus setup pattern from `e2e/walk.spec.ts`.

- [ ] **Step 1: Write the tests (serial, one app window)**
  - Place a plant and a bench by clicking the canvas at `toScreen` of plot points; the store has 2 objects.
  - Click outside the plot while placing → no object, the notice is shown.
  - Esc stops placing.
  - Click a bench → the Objects tab shows `bench-length`. Drag it 1 m → its position changes by 1 m (snap 50 cm).
  - Drag the rotate ring → rotation is a multiple of 15.
  - Type a length → it updates.
  - Duplicate → 3 objects; Delete key → 2.
  - Ctrl+Z restores 3; Ctrl+Y → 2; the toolbar Undo button works too.
  - Walk mode with a bench placed directly in the walking line from the start spot: holding W for 2 s leaves the camera short of the bench.
- [ ] **Step 2: Run `npm run test:e2e` — expect all specs PASS (including the existing ones)**
- [ ] **Step 3: Commit** `git commit -m "E2E: placing and editing objects, undo, walk collisions"`

---

### Task 10: Performance check

**Files:**
- Create: `src/renderer/objects/stress.ts`, `e2e/perf.spec.ts`
- Modify: `package.json` (script `"test:perf": "npm run build && playwright test e2e/perf.spec.ts"`), `playwright.config.ts` (exclude `perf.spec.ts` from the default run via `testIgnore` unless `PERF=1`)
- Test: `src/renderer/objects/stress.test.ts`

**Interfaces:**
- Produces: `stressDesign(): Design`: a 40 × 30 m plot, the default house, 300 benches in a grid and 2,000 plants (heights 0.3–3 m, spreads 0.3–2 m, deterministic), all with `conflicts` empty. The test hook gains `loadStress()`, which applies it via a store action `loadDesign(d: Design)` (clears history; this is also the shape M8's load will use).

- [ ] **Step 1: Write the failing test** `stressDesign has 2000 plants and 300 benches, all valid`
- [ ] **Step 2: Implement; run `npm test` — PASS**
- [ ] **Step 3: Write `perf.spec.ts`:** `loadStress()`, then count `requestAnimationFrame` callbacks over 5 s in orbit view, top view, and walk view (holding W). Log each figure, and assert ≥ 55 fps on average so a real regression fails.
- [ ] **Step 4: Run `npm run test:perf` and record the three figures**
- [ ] **Step 5: Commit** `git commit -m "Performance check: 2,000 plants and 300 benches"`

---

### Task 11: Wrap-up

- [ ] **Step 1:** Run `npm run typecheck && npm test && npm run test:e2e`: all PASS.
- [ ] **Step 2:** Update `PLAN.md` "Progress" with a Milestone 4 entry, written in the style of the M3 entry: what you can do, the e2e and perf files, the measured fps, the design and plan paths, and any deferred polish found in review.
- [ ] **Step 3:** Commit `git commit -m "Record Milestone 4 progress in PLAN.md"`.
- [ ] **Step 4:** Launch the app (`npm run dev`) for the user to try.
