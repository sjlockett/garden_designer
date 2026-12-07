# Milestone 1: Plot + camera (implementation plan)

**Spec:** `PLAN.md` (sections 3, 4 "MVP 1–2", 6 "Milestone 1").
**Outcome you can try:** draw an irregular plot, orbit around it, toggle a top-down view.

## Global constraints
- 1 scene unit = 1 m. Ground plane is X/Z; plot points are `{ x, z }` in metres.
- Lengths typed by the user go through `parseLength`; lengths shown go through `formatLength` / `formatArea`.
- Pure logic lives in plain TS modules with Vitest tests written first (RED → GREEN).
- No terrain, house or undo in this milestone (M2 / M4).
- Test command for every task: `npm run typecheck && npx vitest run`.

## Interfaces
- Task 1 produces `src/renderer/plot/geometry.ts`: `Point`, `rectangle`, `edgeLengths`, `polygonArea`, `isSimplePolygon`, `setEdgeLength`, `snapPoint`, `bounds`.
- Task 2 consumes Task 1 and produces `src/renderer/state/plotStore.ts` (Zustand) and `src/renderer/plot/draw.ts` (pure draw-state reducer).
- Tasks 3–4 consume Tasks 1–2 (React/R3F components, no new logic).
- Task 5 consumes everything (Playwright e2e).

## Task 1: Plot geometry functions

File: `src/renderer/plot/geometry.ts`, tests in `geometry.test.ts`.

- `type Point = { x: number; z: number }`; a polygon is `Point[]`, implicitly closed (last → first).
- `rectangle(width, length): Point[]` → corners `(0,0) (w,0) (w,l) (0,l)`, centred on the origin (subtract `w/2`, `l/2`).
- `edgeLengths(poly): number[]` → length of edge i = `poly[i] → poly[(i+1)%n]`.
- `polygonArea(poly): number` → absolute shoelace area.
- `isSimplePolygon(poly): boolean` → ≥ 3 points, no zero-length edges, no two non-adjacent edges intersect (touching counts as intersecting).
- `setEdgeLength(poly, i, length): Point[] | null` → move vertices `i+1` and `i+2` (mod n) together by `(length − current) × unit direction of edge i`. Edge i+1 keeps its length and direction; edge i+2 absorbs the change. A rectangle stays a rectangle. Returns `null` if `length ≤ 0`, or if the result is not simple.
- `snapPoint(p, step): Point` → round x and z to the nearest multiple of `step` (`step ≤ 0` → unchanged).
- `bounds(poly)` → `{ minX, maxX, minZ, maxZ }`.

Tests: rectangle 10 × 8 has area 80, edges [10, 8, 10, 8]; L-shape area; bow-tie is not simple; duplicate point is not simple; setting edge 0 of a 10 × 8 rectangle to 12 gives edges [12, 8, 12, 8], area 96; `setEdgeLength` to 0 → null; to a length that makes it self-intersect → null; triangle edge change; snap 0.26 at step 0.5 → 0.5, −0.24 → 0 (no −0 issue: compare with toBeCloseTo).

Expected: tests fail before the module exists, then pass.

## Task 2: Plot store and draw state

Files: `src/renderer/plot/draw.ts` (+ test), `src/renderer/state/plotStore.ts` (+ test).

`draw.ts`: a pure reducer for drawing a polygon by clicking.
- `type DrawState = { points: Point[] }`; `startDraw(): DrawState`.
- `addPoint(state, p, closeRadius = 0.3)` → `{ state, closed: Point[] | null }`. If ≥ 3 points and `p` is within `closeRadius` of the first point, close: return `closed = points` when they form a simple polygon, otherwise leave state unchanged with `closed = null`. If `p` duplicates the last point, ignore it. Otherwise append.
- `removeLastPoint(state)`; `tryClose(state)` → polygon or null (≥ 3 points and simple).

`plotStore.ts` (Zustand, `create` from `zustand`):
- State: `boundary: Point[]` (default `rectangle(10, 8)`), `groundType: 'lawn' | 'gravel' | 'soil' | 'paving'` (default `'lawn'`), `snapStep: number` (default 0.5), `mode: 'select' | 'draw-plot'`, `draft: DrawState | null`, `view: 'orbit' | 'top'`.
- Actions: `setRectangle(w, l)`, `setEdgeLength(i, length): boolean` (false and no change if invalid), `setGroundType`, `setSnapStep`, `startDrawing()`, `cancelDrawing()`, `drawClick(p)` (snaps with `snapStep`, closes and replaces boundary when the reducer closes), `drawUndoPoint()`, `finishDrawing(): boolean`, `toggleView()`.
- Store is testable in Node (no React needed): tests call `usePlotStore.getState()`, and reset with `usePlotStore.setState(initialPlotState())` in `beforeEach`.

Tests: defaults; setRectangle replaces boundary; setEdgeLength valid/invalid; draw 4 clicks + click near start closes and sets boundary and mode back to select; clicks are snapped; finishDrawing with 2 points fails and keeps drawing; cancel restores previous boundary untouched; toggleView flips.

Expected: tests fail first, then pass.

## Task 3: Plot mesh and draw tool in the scene

Files: `src/renderer/scene/PlotGround.tsx`, `src/renderer/scene/DrawPlotTool.tsx`, update `GardenScene.tsx`.

- `PlotGround`: `THREE.Shape` from the boundary (shape coords `(x, -z)`, mesh rotated −90° about X), coloured by ground type (lawn `#6fa84f`, gravel `#b9b3a6`, soil `#7a5a3c`, paving `#a7a29a`), receives shadows; a dark outline (`Line` from drei) at y = 0.01; a surrounding "outside the plot" ground plane (muted green-grey, 200 × 200 m) at y = −0.01. Replace the placeholder lawn and cube. Grid stays (100 × 100 m, fade).
- `DrawPlotTool` (only in `draw-plot` mode): an invisible 200 × 200 m plane catching pointer events. Pointer move → snapped cursor marker. Click (ignore when `event.delta > 4` px, i.e. a drag) → `drawClick`. Show placed points, the polyline plus a rubber-band segment to the cursor, and the live length of the rubber-band segment (drei `Html` label using `formatLength`). Highlight the first point when the cursor is within the close radius.
- Keyboard while drawing: Enter → `finishDrawing`, Backspace → `drawUndoPoint`, Escape → `cancelDrawing`.

Expected: `npm run typecheck` clean; existing tests still pass; manual check in the app.

## Task 4: Plot panel and top-down view

Files: `src/renderer/app/PlotPanel.tsx`, `src/renderer/app/Toolbar.tsx`, `src/renderer/scene/CameraRig.tsx`, update `App.tsx`, `app.css`.

- Toolbar: "Draw plot" (toggles draw mode), "Top view" toggle (also key `T` when not typing in an input), snap select (10 cm / 50 cm / 1 m).
- Plot panel (right side, 280 px): area (`formatArea`), ground type select, "Rectangle" form (width, length text inputs parsed with `parseLength`, Apply button), edge list (edge N: length input; on blur/Enter, parse and `setEdgeLength`; invalid → red outline and value restored). In draw mode the panel shows drawing help (click to add points, click the first point or Enter to finish, Backspace undo, Esc cancel) and the point count.
- `CameraRig`: orbit view = perspective camera + OrbitControls as now. Top view = drei `OrthographicCamera makeDefault`, positioned above the plot centre looking straight down, zoom fitted to the plot bounds with 15% margin, OrbitControls with rotation disabled and left-drag panning. Re-fit when entering top view.
- Data attributes for e2e: `data-testid="plot-area"`, `"edge-input-<i>"`, `"draw-plot"`, `"top-view"`, `"rect-width"`, `"rect-length"`, `"rect-apply"`.

Expected: typecheck clean; tests pass; manual check of orbit/top view.

## Task 5: End-to-end test

File: `e2e/plot.spec.ts`.

- Launch, apply a 12 m × 6 m rectangle → area shows `72.00 m²`.
- Set edge 1 (index 0) to `1400 cm` → area `84.00 m²`.
- Toggle top view; enter draw mode; click four canvas points forming a quadrilateral and click the first point again → panel shows 4 edges and an area > 0; mode is back to select.
- Toggle back to orbit; screenshot `test-results/m1-plot.png`.

Expected: `npx playwright test` passes (packaged test skipped).

## Review focus
- Edge editing on non-rectangular polygons (sliding edge i+1 can create self-intersection: must be rejected, not applied).
- Click vs drag discrimination while orbiting in draw mode.
- Keyboard shortcuts must not fire while typing in panel inputs.
- Top view zoom fit for very small and very long plots.
