# Milestone 2: Terrain + House Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sloping existing ground, editable flat terraces with derived retaining walls and steps, and a house block on a boundary edge, all measured from the back door threshold (Y = 0).

**Architecture:** The design is stored as layers: the plot boundary, the existing-ground estimate, terraces and the house, held in the Zustand store. Pure functions derive everything else from that data: `heightAt`, walls and steps (`deriveEdges`), and the house wall frame. Scene components render from those functions. Every M2 surface is flat or planar, so meshes are exact polygons, not a height grid.

**Tech Stack:** TypeScript, React 19, React Three Fiber + drei, three 0.187, Zustand, Vitest, Playwright (Electron).

**Spec:** `docs/superpowers/specs/2026-12-07-terrain-house-design.md`

## Global Constraints

- 1 scene unit = 1 m. Points are `{ x, z }` (`Point` from `src/renderer/plot/geometry.ts`), and height is Y. **Y = 0 is the back door threshold.**
- Heights are shown with `formatLength` as signed values ("−15 cm"), and typed values go through `parseLength`, which already accepts a leading `-`.
- Defaults:
  - ground at the house −0.15 m, fall 0 m;
  - new terrace height −0.15 m, surface `paving`;
  - the first terrace touching the house edge is named "Patio", others "Terrace N";
  - flight width 1.2 m;
  - house: edge 0, full edge width, offset 0, depth 8 m, height 5.5 m;
  - door 0.9 × 2.1 m, centred;
  - two windows 1.2 × 1.2 m with a 0.9 m sill, one centred in each half of the wall beside the door.
- Thresholds:
  - walls and steps appear at a drop of ≥ 0.05 m;
  - step count `ceil(drop / 0.18)`, rise `drop / count`, going 0.30 m;
  - a flight on an edge shorter than 0.6 m is hidden;
  - walls are 0.2 m thick.
- An invalid edit is refused and changes nothing (the M1 pattern). A flight is never deleted by the app and never causes a refusal.
- Terraces are stored in absolute plot coordinates and never move when the boundary or house changes.
- Pure logic lives in plain TS modules with Vitest tests written first. Run `npm run typecheck && npx vitest run` after every task, and `npm run test:e2e` in Task 9.
- Design data must be plain JSON (no classes or Three objects). `designOf(state)` returns exactly the design part of the store, for M4 undo and M8 save.

## Review Focus

1. **Clockwise vs anticlockwise plot outlines.** The user may draw the boundary either way round. Inward normals, the house's outward side and "left as seen from the garden" must be right for both windings (tests in Tasks 1 and 3).
2. **A terrace on the boundary, or sharing an edge with another terrace.** Touching is allowed, and a wall must appear once, not twice and not missing (tests in Tasks 2 and 4).
3. **A fall entered as a negative number** (ground rising away from the house). Walls must flip to the sunken side, and steps must go up on the outside (tests in Tasks 2 and 4).
4. **Changing the house edge or its length while windows are near the end of the wall.** Openings shift inwards, or the edit is refused. They never overlap or spill off the wall (test in Task 3).
5. **A plot redraw or "Apply rectangle" that would cut off some terraces.** The user must be asked first, naming them. Cancelling changes nothing (tests in Tasks 5 and 9).

---

## File structure

| File | Responsibility |
|---|---|
| `src/renderer/plot/geometry.ts` (modify) | Add polygon predicates and edge-frame helpers |
| `src/renderer/terrain/types.ts` (create) | `Design`, `ExistingGround`, `Terrace`, `StepFlight`, `House`, `Opening` types |
| `src/renderer/terrain/height.ts` (create) | Existing plane, `heightAt`, `terraceAt` |
| `src/renderer/terrain/terraces.ts` (create) | Terrace validation, defaults, `terracesOutside` |
| `src/renderer/terrain/edges.ts` (create) | `deriveEdges`: walls, flights, treads, warnings |
| `src/renderer/house/house.ts` (create) | House defaults, wall frame, clamping, opening validation |
| `src/renderer/state/plotStore.ts` (modify) | Design and UI state, and all actions |
| `src/renderer/scene/TerrainGround.tsx` (create, replaces `PlotGround.tsx`) | Ground, terraces, outside land and outline meshes |
| `src/renderer/scene/WallsAndSteps.tsx` (create) | Meshes from `deriveEdges` |
| `src/renderer/scene/HouseMesh.tsx` (create) | House box and openings |
| `src/renderer/scene/DrawPlotTool.tsx` → `DrawOutlineTool.tsx` (rename) | Shared click-to-draw for the plot and terraces |
| `src/renderer/scene/TerraceHandles.tsx` (create) | Select a terrace by click, drag its corners |
| `src/renderer/app/PlotPanel.tsx` (modify), `GroundPanel.tsx`, `HousePanel.tsx`, `SidePanel.tsx`, `ConfirmBoundary.tsx` (create) | Tabbed panel UI |
| `e2e/terrain.spec.ts` (create) | End-to-end flows |

---

### Task 1: Geometry helpers

**Files:**
- Modify: `src/renderer/plot/geometry.ts`
- Test: `src/renderer/plot/geometry.test.ts`

**Interfaces:**
- Produces:
  - `pointInPolygon(p: Point, poly: Point[]): 'inside' | 'on-edge' | 'outside'` (edge tolerance: the existing `EPS`)
  - `polygonWithin(inner: Point[], outer: Point[]): boolean`. Every vertex of `inner` is inside or on the edge of `outer`, no edge of `inner` properly crosses an edge of `outer`, and the midpoint of every `inner` edge is not outside.
  - `polygonsOverlap(a: Point[], b: Point[]): boolean`. True when the interiors share area; touching or a shared edge is false.
  - `inwardNormal(poly: Point[], i: number): Point`. A unit vector perpendicular to edge i, pointing into the polygon, decided by the sign of the signed area, so it works for both windings.
  - `edgeFrame(poly: Point[], i: number): { start: Point; end: Point; dir: Point; length: number; inward: Point }`. `dir` is the unit vector from start to end.

- [ ] **Step 1: Write the failing tests** in `geometry.test.ts`:

```ts
const sq = rectangle(10, 8) // (-5,-4) (5,-4) (5,4) (-5,4)
const cw = [...sq].reverse()
it('pointInPolygon', () => {
  expect(pointInPolygon({ x: 0, z: 0 }, sq)).toBe('inside')
  expect(pointInPolygon({ x: 5, z: 0 }, sq)).toBe('on-edge')
  expect(pointInPolygon({ x: 6, z: 0 }, sq)).toBe('outside')
})
it('inwardNormal works for both windings', () => {
  expect(inwardNormal(sq, 0)).toEqual({ x: 0, z: 1 })   // edge 0 lies on z = -4
  const i = cw.findIndex((p, k) => p.z === -4 && cw[(k + 1) % 4].z === -4)
  expect(inwardNormal(cw, i).z).toBeCloseTo(1)
})
it('polygonWithin allows touching the boundary', () => {
  expect(polygonWithin([{x:-5,z:-4},{x:0,z:-4},{x:0,z:0},{x:-5,z:0}], sq)).toBe(true)
  expect(polygonWithin([{x:4,z:0},{x:6,z:0},{x:6,z:1},{x:4,z:1}], sq)).toBe(false)
})
it('polygonWithin rejects an L-plot notch spanned by a terrace', () => {
  const L = [{x:0,z:0},{x:10,z:0},{x:10,z:4},{x:4,z:4},{x:4,z:10},{x:0,z:10}]
  expect(polygonWithin([{x:2,z:2},{x:8,z:2},{x:8,z:8},{x:2,z:8}], L)).toBe(false)
})
it('polygonsOverlap: shared edge is not overlap, identical/contained/crossing are', () => {
  const a = [{x:0,z:0},{x:2,z:0},{x:2,z:2},{x:0,z:2}]
  const right = [{x:2,z:0},{x:4,z:0},{x:4,z:2},{x:2,z:2}]
  expect(polygonsOverlap(a, right)).toBe(false)
  expect(polygonsOverlap(a, a)).toBe(true)
  expect(polygonsOverlap(a, [{x:0.5,z:0.5},{x:1,z:0.5},{x:1,z:1}])).toBe(true)
  expect(polygonsOverlap(a, [{x:1,z:-1},{x:3,z:-1},{x:3,z:1},{x:1,z:1}])).toBe(true)
})
```

- [ ] **Step 2: Run** `npx vitest run src/renderer/plot/geometry.test.ts`. Expected: FAIL, because the functions are not exported.
- [ ] **Step 3: Implement the four functions.**
  - `polygonsOverlap`: true if any pair of edges cross strictly (opposite strict signs on both sides, unlike the existing `segmentsIntersect`, which counts touching). Otherwise true if any vertex or edge midpoint of either polygon is `'inside'` the other. Otherwise true if an interior point of `a` is `'inside'` `b`, or the reverse. For the interior point, use the centroid of the first ear triangle (three consecutive vertices whose triangle contains no other vertex and turns with the polygon's winding).
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run `npm run typecheck`.
- [ ] **Step 5: Commit** with the message `Add polygon containment, overlap and edge-frame helpers`.

---

### Task 2: Design types, existing ground, heightAt and terrace validation

**Files:**
- Create: `src/renderer/terrain/types.ts`, `src/renderer/terrain/height.ts`, `src/renderer/terrain/terraces.ts`
- Test: `src/renderer/terrain/height.test.ts`, `src/renderer/terrain/terraces.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers, `GroundType` (move it from `plotStore.ts` into `types.ts` and re-export it from `plotStore.ts`).
- Produces (`types.ts`):

```ts
export type ExistingGround = { atHouse: number; fall: number }
export type StepFlight = { id: string; edgeIndex: number; offset: number; width: number }
export type Terrace = { id: string; name: string; outline: Point[]; height: number; surface: GroundType; flights: StepFlight[] }
export type Opening = { id: string; kind: 'door' | 'window'; offset: number; width: number; height: number; sill: number }
export type House = { edgeIndex: number; offset: number; width: number; depth: number; height: number; openings: Opening[] }
export type Design = { boundary: Point[]; groundType: GroundType; existing: ExistingGround; terraces: Terrace[]; house: House }
```

  - Both `House.offset` (along the boundary edge) and `Opening.offset` (along the wall) are measured from the left end as seen from the garden (Task 3). For an anticlockwise outline that is the edge start, as the spec says. The door has `sill: 0`.
- Produces (`height.ts`):
  - `existingHeightAt(design: Design, p: Point): number`. Uses `edgeFrame(boundary, house.edgeIndex)`. Let `d` be the distance of `p` from the house edge line along `inward`, and `D` the largest such distance over the boundary vertices. The result is `atHouse − fall × d / D`, or `atHouse` when `D = 0`. It is defined outside the plot too, as an extended plane.
  - `terraceAt(design: Design, p: Point, excludeId?: string): Terrace | null`. The terrace whose outline contains `p` (inside or on the edge). If several match on a shared edge, the highest wins.
  - `heightAt(design: Design, p: Point, excludeId?: string): number`. The terrace height if `terraceAt` finds one, otherwise `existingHeightAt`.
- Produces (`terraces.ts`):
  - `type TerraceError = 'invalid-shape' | 'outside-plot' | 'overlaps'`
  - `terraceError(design: Design, outline: Point[], ignoreId?: string): TerraceError | null`
  - `terracesOutside(boundary: Point[], terraces: Terrace[]): Terrace[]`
  - `newTerrace(design: Design, outline: Point[], id: string): Terrace`. Applies the name, height, surface and flight defaults from Global Constraints. "Touching the house edge" means a terrace edge lies along boundary edge `house.edgeIndex` within `EPS`.

- [ ] **Step 1: Write the failing tests.** Use `rectangle(10, 8)`, house edge 0 (z = −4), `D = 8`.
  - `existingHeightAt` gives −0.15 at z = −4, −0.45 at z = 0 and −0.75 at z = 4 with `fall = 0.6`.
  - With `fall = −0.3` it gives +0.15 at z = 4.
  - With the house on edge 1 (x = 5) it falls towards x = −5.
  - `heightAt` returns the terrace height inside a terrace, the existing height outside it, and the existing height again when `excludeId` is that terrace.
  - On a shared edge between terraces at −0.15 and −0.6, `heightAt` returns −0.15.
  - `terraceError`:
    - `null` for a terrace touching the boundary;
    - `'outside-plot'` for one past the boundary;
    - `'overlaps'` for one overlapping an existing terrace;
    - `null` when it only shares an edge;
    - `'invalid-shape'` for a bow-tie;
    - `ignoreId` skips the terrace being edited.
  - `terracesOutside(rectangle(4, 4), [patioAtEdge])` returns that terrace.
  - `newTerrace` names the first terrace touching z = −4 "Patio" with surface `paving` and height −0.15. Another terrace is named "Terrace 2" when one terrace already exists.
- [ ] **Step 2: Run** `npx vitest run src/renderer/terrain`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `types.ts`, `height.ts` and `terraces.ts` with the signatures above.
- [ ] **Step 4: Run** the same command and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `Add terrain design types, heightAt and terrace validation`.

---

### Task 3: House model

**Files:**
- Create: `src/renderer/house/house.ts`
- Test: `src/renderer/house/house.test.ts`

**Interfaces:**
- Consumes: `edgeFrame` (Task 1), `House` and `Opening` (Task 2).
- Produces:
  - `defaultHouse(boundary: Point[]): House`. Uses the defaults in Global Constraints. Opening ids are `'door'`, `'win-1'` and `'win-2'`.
  - `houseWall(boundary: Point[], house: House): { left: Point; right: Point; along: Point; outward: Point }`. These are the wall's two ends as seen from the garden, looking outward. `along` points from left to right. Left is the end that lies further along `(outward.z, −outward.x)`.
  - `defaultOpenings(width: number): Opening[]`. Windows are omitted when the wall is too narrow for them to fit.
  - `openingsError(house: House): 'off-wall' | 'overlap' | 'no-door' | null`.
  - `fitHouseToEdge(house: House, edgeLength: number): House | null`.
    - `width = min(width, edgeLength)`.
    - `offset` is clamped to `[0, edgeLength − width]`.
    - Each opening whose right end is past `width` slides left to `width − opening.width`.
    - Returns `null` if any opening then has an offset below 0 or `openingsError` is not null.
  - `houseForNewBoundary(boundary: Point[], prev: House): House`. Edge 0, full width, offset 0, keeping `prev.depth` and `prev.height`. It keeps `prev.openings` if they pass `openingsError` at the new width, and uses `defaultOpenings` otherwise.

- [ ] **Step 1: Write the failing tests.**
  - `defaultHouse(rectangle(10, 8))`: width 10; door at offset 4.55; windows at offsets 1.675 and 7.125.
  - `houseWall` on `rectangle(10, 8)` gives `left = (-5,-4)` and `outward = (0,-1)`. On the reversed (clockwise) rectangle, `left` is still `(-5,-4)`.
  - `fitHouseToEdge(width 10 house, 6)`: width 6, and `win-2` slides to 4.8, then overlaps the door, so the result is `null`.
  - `fitHouseToEdge(house with only door at 8, 6)`: the door moves to 5.1.
  - `openingsError`: `'overlap'` for two overlapping openings, `'no-door'` without a door, `'off-wall'` when an opening's offset is below 0.
  - `houseForNewBoundary`: keeps depth and height; resets to default openings when the old ones don't fit.
- [ ] **Step 2: Run** `npx vitest run src/renderer/house`. Expected: FAIL.
- [ ] **Step 3: Implement** `house.ts`.
- [ ] **Step 4: Run** the same command and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `Add house model: defaults, wall frame, fitting and opening rules`.

---

### Task 4: Derived walls and steps

**Files:**
- Create: `src/renderer/terrain/edges.ts`
- Test: `src/renderer/terrain/edges.test.ts`

**Interfaces:**
- Consumes: `heightAt`, `terraceAt` (Task 2), `houseWall` (Task 3), `edgeFrame`, `pointInPolygon` (Task 1).
- Produces:

```ts
export type WallSample = { p: Point; bottom: number; top: number }
export type WallRun = { terraceId: string; edgeIndex: number; samples: WallSample[]; lowerSide: 'outside' | 'inside' }
export type Tread = { centre: Point; along: Point; width: number; depth: number; height: number }
export type FlightInfo = {
  terraceId: string; flightId: string; drawn: boolean
  hiddenReason: 'edge-too-short' | 'drop-too-small' | null
  count: number; rise: number; drop: number; treads: Tread[]
  warnings: ({ kind: 'outside-plot' } | { kind: 'into-terrace'; name: string })[]
}
export type DerivedEdges = { walls: WallRun[]; flights: FlightInfo[] }
export function deriveEdges(design: Design): DerivedEdges
```

- **Algorithm (not fixed by the tests alone):**
  - Sample each terrace edge every 0.25 m, including both ends.
  - At each sample `q`:
    - `outside = heightAt(design, q, terrace.id)`. Sampling at `q` itself, with this terrace excluded, gives the neighbouring terrace on a shared edge and the existing plane otherwise. `diff = terrace.height − outside`.
    - The sample has a wall when `|diff| ≥ 0.05`, `q` is not within the house wall's span on the house edge, and `terraceAt(design, q, terrace.id)` is not higher than this terrace.
    - `bottom = min(terrace.height, outside)` and `top = max(...)`.
  - Consecutive wall samples form one `WallRun`. The run breaks where a flight occupies the edge: the flight's clamped `[offset, offset + width]` interval removes the samples inside it, plus an added sample at each end.
  - A flight is clamped at derive time only and is never written back:
    - `width' = min(width, edgeLength)`, `offset' = clamp(offset, 0, edgeLength − width')`.
    - The drop is `|diff|` at the clamped centre.
    - Hidden if the edge is under 0.6 m or the drop is under 0.05 m.
    - `count = ceil(drop / 0.18)`, `rise = drop / count`.
    - There are `count − 1` treads, each 0.30 m deep, stepping down from the higher side on the lower side. Tread k (1-based) is at height `higher − k × rise` and spans the distance `(k − 1) × 0.3` to `k × 0.3` from the wall line.
  - Warnings come from the tread rectangles' corners: outside the boundary gives `outside-plot`, and inside another terrace gives `into-terrace` with its name.

- [ ] **Step 1: Write the failing tests.** Use plot `rectangle(10, 8)`, house edge 0, fall 0.6, and a patio from x −5..5, z −4..−1 at −0.15.
  - The patio's far edge (z = −1) gives one `WallRun` with bottom −0.375 and top −0.15 at every sample, and `lowerSide: 'outside'`.
  - The patio edge on z = −4 (the house) has no wall.
  - The side edges (x = ±5) have walls only where the drop is at least 5 cm, more than 0.667 m from the house. Their bottom decreases to −0.375 at z = −1.
  - A patio at −0.45 (lower than the ground at z = −1) has `lowerSide: 'inside'`.
  - With fall −0.3, the far edge has a wall with `lowerSide: 'inside'`.
  - Two adjacent terraces at −0.15 and −0.6 sharing the edge z = −1 produce exactly one wall run on that edge, belonging to the higher terrace.
  - A flight `{edgeIndex: far edge, offset: 4.4, width: 1.2}` gives `count 2`, `rise 0.1125` and one tread, and removes the wall samples between x −0.6 and 0.6.
  - A flight with a 20 m offset is clamped to the end of the edge.
  - A flight with fall 0 and patio −0.15 at existing −0.15 gives `drawn false` and `hiddenReason 'drop-too-small'`.
  - A flight whose treads cross into a lower terrace gives an `into-terrace` warning with its name.
- [ ] **Step 2: Run** `npx vitest run src/renderer/terrain/edges.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `deriveEdges` as above.
- [ ] **Step 4: Run** the same command and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `Derive retaining walls and step flights from terraces`.

---

### Task 5: Store — design state, terraces, flights, house and plot-edit rules

**Files:**
- Modify: `src/renderer/state/plotStore.ts`, `src/renderer/state/plotStore.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces (additions to `PlotData` and `PlotActions`; the M1 fields and actions keep their names):
  - **State:**
    - `existing: ExistingGround`, `terraces: Terrace[]`, `house: House` (from `defaultHouse(boundary)`).
    - `mode: 'select' | 'draw-plot' | 'draw-terrace'`.
    - `selectedTerraceId: string | null`.
    - `drawError: DrawError | TerraceError | null` (extend `DRAW_ERROR_TEXT` in Task 8).
    - `notice: string | null`, the last refusal message for the panel.
    - `pendingBoundary: { boundary: Point[]; removes: string[] } | null`, where `removes` holds terrace names.
  - `designOf(s: PlotData): Design`, exported.
  - **Existing ground:** `setExistingGround(patch: Partial<ExistingGround>): void`.
  - **Terraces:**
    - `startTerrace(): void`. In `draw-terrace` mode, `drawClick` and `finishDrawing` validate with `terraceError`, then add `newTerrace(...)` and select it.
    - `selectTerrace(id: string | null)`.
    - `updateTerrace(id, patch: Partial<Pick<Terrace, 'name' | 'height' | 'surface'>>)`.
    - `setTerraceOutline(id, outline): TerraceError | null`.
    - `setTerraceEdgeLength(id, i, length): boolean`, which uses `setEdgeLength` from geometry and then `terraceError`.
    - `deleteTerrace(id)`.
  - **Flights:** `addFlight(terraceId, edgeIndex)` (centred, width 1.2), `updateFlight(terraceId, flightId, patch: Partial<Pick<StepFlight, 'offset' | 'width'>>)`, `removeFlight(terraceId, flightId)`.
  - **House:**
    - `setHouse(patch: Partial<Pick<House, 'edgeIndex' | 'offset' | 'width' | 'depth' | 'height'>>): boolean`. Changing the edge runs `fitHouseToEdge`, and the change is refused if that returns null, or if the width, depth or height is ≤ 0.
    - `addWindow(): boolean`. Adds a 1.2 × 1.2 m window with a 0.9 m sill at the first free offset; returns false if none fits.
    - `updateOpening(id, patch: Partial<Pick<Opening, 'offset' | 'width' | 'height' | 'sill'>>): boolean`.
    - `removeOpening(id): boolean`. Returns false for the door.
  - **Plot rules:**
    - `setEdgeLength` refuses when `terracesOutside` is not empty, setting `notice` to `Edge change refused: it would leave Patio outside the plot.` It also refuses when `fitHouseToEdge` returns null.
    - `setRectangle`, and closing a plot drawing, call an internal `proposeBoundary(next)`. That applies the boundary straight away if no terrace would be outside. Otherwise it sets `pendingBoundary` and leaves the plot unchanged.
    - `confirmBoundary()` applies it, removes those terraces and sets `house = houseForNewBoundary(...)`. `cancelBoundary()` clears it.
    - Applying any new boundary resets the house via `houseForNewBoundary`. Edge-length edits use `fitHouseToEdge` instead.
  - Ids come from a module counter: `t1, t2…` and `f1…`, and `w3…` for added windows.

- [ ] **Step 1: Write the failing tests.**
  - **Defaults:**
    - `existing` is `{ atHouse: -0.15, fall: 0 }`;
    - `terraces` is `[]`;
    - the house width is 10;
    - `designOf` returns exactly the keys `boundary, groundType, existing, terraces, house`.
  - **Drawing a terrace:**
    - In terrace mode, drawing 4 points against edge 0 and finishing adds "Patio", selects it and returns to `select` mode.
    - Drawing one that overlaps it sets `drawError: 'overlaps'` and adds nothing.
  - `setTerraceEdgeLength` returns false and changes nothing when the result would leave the plot.
  - `setEdgeLength(1, 2)` with the patio (z −4..−1) returns false and sets a `notice` containing "Patio".
  - **Apply rectangle:**
    - `setRectangle(4, 4)` with the patio sets `pendingBoundary.removes` to `['Patio']` and leaves the boundary unchanged.
    - `confirmBoundary` applies it and removes the patio.
    - `cancelBoundary` leaves everything as it was.
  - **House:**
    - `setHouse({ edgeIndex: 1 })` on 10 × 8 gives width 8.
    - `removeOpening('door')` returns false.
    - `addWindow()` on a full wall returns false.
  - **Flights:** `addFlight` then `setExistingGround({ fall: 0 })` keeps the flight in the data (never deleted).
- [ ] **Step 2: Run** `npx vitest run src/renderer/state`. Expected: the new tests FAIL and the M1 tests still pass.
- [ ] **Step 3: Implement** the additions.
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run`. Expected: all PASS.
- [ ] **Step 5: Commit** with the message `Store terrain, terraces, flights and house; guard plot edits`.

---

### Task 6: Scene — sloped ground, terraces, walls, steps and house

**Files:**
- Create: `src/renderer/scene/TerrainGround.tsx`, `src/renderer/scene/WallsAndSteps.tsx`, `src/renderer/scene/HouseMesh.tsx`
- Delete: `src/renderer/scene/PlotGround.tsx`. Move `GROUND_COLOURS` and `outlinePoints` into `TerrainGround.tsx` and update their imports.
- Modify: `src/renderer/scene/GardenScene.tsx`
- Test: `src/renderer/scene/terrainMesh.test.ts` for the pure mesh builder below.

**Interfaces:**
- Consumes: `designOf`, `heightAt`, `existingHeightAt`, `deriveEdges`, `houseWall`.
- Produces: `buildGroundGeometry(design: Design): BufferGeometry` in `src/renderer/scene/terrainMesh.ts`. It builds the plot polygon with terrace holes, triangulated with `ShapeUtils.triangulateShape`, with each vertex's Y set to `existingHeightAt`.

- [ ] **Step 1: Write the failing test.**
  - With the patio as a hole and fall 0.6, every position in `buildGroundGeometry(...)` has `y` equal to `existingHeightAt` within 1e-9.
  - The summed triangle area equals the plot area minus the patio area (80 − 30 = 50).
- [ ] **Step 2: Run** `npx vitest run src/renderer/scene`. Expected: FAIL.
- [ ] **Step 3: Implement** the mesh builder and the components:
  - **Ground:** use `buildGroundGeometry`, coloured by `groundType`.
  - **Terraces:** each terrace is a flat `ShapeGeometry` at its height, coloured `GROUND_COLOURS[surface]`, with `onClick → selectTerrace(id)` (ignore drags where `delta > 4`). The selected terrace has an orange outline.
  - **Outside land:** a 200 × 200 m plane, tilted to follow `existingHeightAt` and placed 1 cm below it.
  - **Boundary outline:** drawn at `heightAt + 0.01` at each vertex.
  - **Walls:** quad strips from `WallRun.samples`, 0.2 m thick on the higher side, stone `#9c958a`.
  - **Steps:** one box per tread, `#b4ada2`.
  - **House:** a box at the wall from the lowest `heightAt` along the wall minus 0.1 m up to `house.height`, extending `depth` along `outward`, colour `#e9e4da`. Openings are dark `#3b4048` panels 2 cm proud of the wall with a 6 cm light frame, and the door's bottom is at Y = 0.
  - All of these cast and receive shadows.
  - **Grid:** the M1 `Grid` renders only when `view === 'top'`.
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run`, then `npm run dev`. Check by eye: set a 60 cm fall in the store via devtools, and see that the ground tilts and the house sits on edge 0.
- [ ] **Step 5: Commit** with the message `Render sloped ground, terraces, walls, steps and the house`.

---

### Task 7: Scene tools — draw terraces, select and drag corners

**Files:**
- Rename: `src/renderer/scene/DrawPlotTool.tsx` → `DrawOutlineTool.tsx`. It is rendered when the mode is `draw-plot` or `draw-terrace`, with the same keys and behaviour. In `draw-terrace` the line colour is `#1971c2`, and the hit plane sits at `heightAt` so clicks land on the sloped ground. Raycast against the ground and terrace meshes instead of the flat plane.
- Create: `src/renderer/scene/TerraceHandles.tsx`
- Modify: `GardenScene.tsx`

**Interfaces:**
- Consumes: `setTerraceOutline`, `selectTerrace`, `snapStep`, and `snapPoint` from the store.
- Produces: corner handles (spheres, radius `max(0.12, 0.015 × camera distance)`) on the selected terrace.
  - Dragging a handle previews the outline locally. It disables `OrbitControls` while dragging.
  - On release it calls `setTerraceOutline`. If that returns an error, the preview reverts and `notice` shows the reason.
  - Esc during a drag cancels.
  - Clicking empty ground in `select` mode calls `selectTerrace(null)`.

- [ ] **Step 1: Implement**, then run `npm run typecheck && npx vitest run`. Expected: PASS. This UI glue is covered by the e2e tests in Task 9.
- [ ] **Step 2: Manual check** with `npm run dev`: draw a terrace on the slope in 3D view and in top view, drag a corner, drag it outside the plot and see it revert.
- [ ] **Step 3: Commit** with the message `Draw terraces and drag their corners`.

---

### Task 8: Panels — Plot / Ground / House tabs, confirm dialog, toolbar

**Files:**
- Create: `src/renderer/app/SidePanel.tsx` (tabs Plot | Ground | House, `data-testid="tab-plot|tab-ground|tab-house"`), `GroundPanel.tsx`, `HousePanel.tsx`, `ConfirmBoundary.tsx`
- Modify:
  - `PlotPanel.tsx`: its body moves under the Plot tab, and it shows `notice` in `data-testid="notice"`.
  - `App.tsx`: renders `SidePanel` and `ConfirmBoundary`.
  - `Toolbar.tsx`: a "Draw terrace" button, `data-testid="draw-terrace"`. It toggles like "Draw plot", and only one drawing mode is active at a time.
  - `LengthInput.tsx`: add an optional `errorTitle` prop (default: the current text).
  - `ViewHint` in `App.tsx`: a terrace hint when drawing a terrace.

**Interfaces:**
- Consumes: the Task 5 store actions.
- Produces these UI texts and test ids:
  - **Ground tab:**
    - `ground-at-house` (LengthInput, label "Ground at the house") and `ground-fall` (label "Fall towards the back"), with the note "Heights are measured from the back door (0 cm). A positive fall drops away from the house."
    - The terrace list `terrace-list`: one row per terrace, showing name, `formatLength(height)` and surface. Clicking a row selects the terrace.
    - The button `start-terrace`.
  - **Selected terrace editor:**
    - name input `terrace-name`, height `terrace-height`, surface select `terrace-surface`;
    - edge inputs `terrace-edge-input-{i}`, each with an "Add steps" button `add-steps-{i}`;
    - flight rows with `flight-offset-{id}`, `flight-width-{id}`, a remove button and info `flight-info-{id}`. The info text is `"{count} steps, {formatLength(rise)} each"`, or `"Not drawn: the edge is too short"` / `"Not drawn: less than 5 cm drop"`, followed by any warnings ("Runs outside the plot." / "Runs into {name}.");
    - `delete-terrace`;
    - a wall summary `wall-summary`: "Retaining wall on N edges".
  - **Drawing errors:** `DRAW_ERROR_TEXT` gains `'outside-plot': 'The terrace must be inside the plot.'` and `'overlaps': 'The terrace overlaps {another terrace}. Terraces may share an edge but not overlap.'`. Use the literal text "another terrace".
  - **House tab:**
    - `house-edge` (select "Edge 1…n"), `house-width`, `house-offset`, `house-depth`, `house-height`;
    - opening rows `opening-{id}-offset`, `-width`, `-height`, and `-sill` for windows only;
    - `add-window`, and a remove button for windows only.
  - **`ConfirmBoundary`:** shown when `pendingBoundary` is set. It is a modal with the text "This removes {names joined with ' and '}. Continue?" and buttons `confirm-boundary` ("Remove and continue") and `cancel-boundary` ("Cancel").

- [ ] **Step 1: Write the failing component test** `src/renderer/app/GroundPanel.test.tsx` (Testing Library, following `LengthInput.test.tsx`). With a store holding one patio, a flight, fall 0.6 and the patio at −0.15, it renders `flight-info-f1` with the text "2 steps, 11.3 cm each". Typing "-45 cm" into `terrace-height` and pressing Enter updates the row to show "-45 cm".
- [ ] **Step 2: Run** `npx vitest run src/renderer/app`. Expected: FAIL.
- [ ] **Step 3: Implement** the components above.
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `Add Ground and House panels, boundary confirmation and Draw terrace`.

---

### Task 9: End-to-end tests and PLAN.md

**Files:**
- Create: `e2e/terrain.spec.ts` (same launch pattern as `e2e/plot.spec.ts`)
- Modify: `PLAN.md` (the section 3 terrain bullet, and the Progress section)

- [ ] **Step 1: Write the e2e tests:**
  1. On the Ground tab, set `ground-fall` to "60 cm" and see the value "60 cm".
  2. Switch to top view and click `start-terrace`. Click 4 points along the top (house) edge of the default 10 × 8 plot, covering about the first third of its depth, then close the outline. `terrace-list` shows "Patio" with "-15 cm", and `wall-summary` shows "Retaining wall on 3 edges".
  3. Click `add-steps-{far edge}`. `flight-info-*` matches `/\d steps, [\d.]+ cm each/`.
  4. On the Plot tab, set the far-side edge so the plot no longer contains the patio. The `notice` mentions "Patio", and the area is unchanged.
  5. Apply a 4 × 4 m rectangle. The dialog names Patio. Cancel, and the area is still 80.00 m². Apply again and confirm, and `terrace-list` is empty.
  6. On the House tab, set `house-width` to "6 m" and `opening-door-offset` to "1 m". Both show the new values. Then save the screenshot `test-results/m2-house.png`.
- [ ] **Step 2: Run** `npm run test:e2e`. Expected: all M1 and M2 specs PASS. If any fail, fix the cause in the owning task's code and re-run.
- [ ] **Step 3: Update `PLAN.md`.**
  - The section 3 terrain bullet should now say that the design is stored as layers (existing-ground estimate, terraces and later ponds), and that heights, walls and steps are derived from them. The 10 cm grid becomes a cache added when non-planar layers arrive (M6).
  - Add a Progress entry for Milestone 2, including any deferred polish.
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run && npm run test:e2e`. Expected: all PASS.
- [ ] **Step 5: Commit** with the message `Add terrain end-to-end tests and record Milestone 2`.
