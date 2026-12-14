# Milestone 5 part (a): Catalogue and single items Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A catalogue in the Objects tab for placing four plant forms, five kinds of furniture and four structures, by clicking or by dragging onto the ground. Each item can be moved, turned, resized, duplicated, deleted and undone, sits correctly on slopes, and blocks the walker by its solid parts.

**Architecture:**
- The M4 `Bench` kind is first migrated into one generic `Item` kind (`type: 'bench'`), with behaviour unchanged. The other item types are then added as entries in one spec table (`objects/items.ts`). Placement rules, walk obstacles, the rotate ring, dragging and the panel work once for every item.
- Plants stay their own kind and gain a `form`.
- Pure logic stays in `objects/`, `walk/` and `scene/itemParts.ts` (no `three`).
- Items are drawn by one generic `ItemsMesh`: one `InstancedMesh` per (shape, material) pair, with each item's instance range recorded so a drag rewrites only the dragged item.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9, drei 10, Three.js 0.187, Zustand 5, Vitest, Playwright (Electron).

**Spec:** `docs/superpowers/specs/2026-12-14-catalogue-design.md` (part (a), sections 5.1–5.8). Read it with this plan. The M4 spec and plan (`2026-12-10-*`) describe the code this builds on.

## Global Constraints

- 1 scene unit = 1 m. `Point = { x, z }`. Rotation is in degrees. θ = 0 puts the width along +x; the along vector is `{ x: cos θ, z: −sin θ }` (as the M4 bench).
- Plant forms, default height × spread: **tree 5 × 3 m, shrub 1.2 × 1 m, perennial 0.6 × 0.5 m, grass 0.8 × 0.6 m**. M4 limits are unchanged: height 0.05–25 m, spread 0.05–20 m. The walk rule is unchanged: plants ≥ 0.6 m block with 70% of their crown radius.
- Item specs, default width × depth × height (m), [editable ranges], standing:
  - Bench: 1.5 × 0.6 × 0.85, width [0.8, 3], legs (seat 0.45 m, as M4).
  - Table: 1.6 × 0.9 × 0.75, width [0.6, 3], depth [0.6, 1.5], legs.
  - Chair: 0.5 × 0.55 × 0.9, fixed, legs.
  - Lounger: 2.0 × 0.7 × 0.4, fixed, legs.
  - Parasol: 2.7 × 2.7 × 2.4 (round: depth always equals width; shown as "Diameter"), width [1.8, 4], pole.
  - Shed: 2.4 × 1.8 × 2.3, width [1.2, 6], depth [1, 5], height [1.8, 3.5], base.
  - Greenhouse: 2.5 × 1.9 × 2.4, same ranges as the shed, base.
  - Summerhouse: 3.0 × 2.5 × 2.6, same ranges as the shed, base.
  - Pergola: 3.0 × 3.0 × 2.4, width [1.5, 6], depth [1.5, 6], height [2.1, 3], posts.
- Solid footprints:
  - legs and base: the full rectangle;
  - pergola: 4 post squares of **0.12 m**, each in a corner of the rectangle;
  - parasol: a **0.3 m** pole square at the centre.
- Overall footprints: the full rectangle; for the parasol, a 16-sided circle of radius width / 2.
- Support points:
  - legs: the 4 leg points inset **0.1 m** along and **0.05 m** across (as M4);
  - base: the 4 corners and the centre;
  - posts: the post centres;
  - pole: the centre.
- `baseY` is the highest ground under the support points.
  - Legged furniture: its top heights are measured from `baseY`.
  - Structures: the floor top is `baseY + 0.1`, and a plinth reaches down to the lowest support ground.
  - Pergola beams: level, with their top at `baseY + height`.
  - Parasol: the canopy top at `baseY + height`.
- Ids: plants `p<n>`, items `i<n>` (one counter for all items; the `b` counter is removed). Names: `<Label> <n>`, lowest free number per label (`Tree 1`, `Shed 2`).
- Catalogue ids (`CatalogueId`): `tree shrub perennial grass bench table chair lounger parasol shed greenhouse summerhouse pergola`. Groups and labels in this order:
  - Plants: Tree, Shrub, Perennial, Grass
  - Furniture: Bench, Table, Chair, Lounger, Parasol
  - Structures: Shed, Greenhouse, Summerhouse, Pergola
- Conflict order: `outside-plot, wall, flight, item, plant`.
- Copy (exact; the M4 text is unchanged apart from the bench line):
  - `That spot is outside the plot.` / `That spot is on a retaining wall.` / `That spot is on a flight of steps.` / `That spot is on a plant.`
  - `That spot overlaps a <label in lower case>.` (for example `That spot overlaps a shed.`), replacing `That spot overlaps a bench.`
  - `No free spot for the copy nearby.`
- Modules in `objects/`, `walk/` and `scene/itemParts.ts` must not import `three` or React.
- No new dependencies. Undo goes through the store's existing `edit()`.

## Review Focus

1. **A typed size that makes an item overlap a neighbour or leave the plot** (a table widened into a bench, a parasol widened past the boundary). The edit is refused with the conflict message, and the field shows the old value. Tests: Task 5 `updateItem refuses a width that overlaps the next item`, Task 8 `refused width reverts the field`.
2. **A catalogue drag released off the ground, on a refused spot, or while drawing, walking or confirming a boundary.** Nothing is placed, and a refused spot gives its message. Test: Task 9 `dropObject is refused while drawing, walking or confirming`.
3. **Undo straight after a catalogue drop.** One Ctrl+Z removes the dropped item and clears its selection. Test: Task 9 `undo removes a dropped item in one step`.
4. **A shed on a steep slope.** The floor is level, 0.1 m above the highest ground, with no gap under the low side. Test: Task 6 `shed on a slope: floor above highest support, plinth down to lowest`.
5. **A terrace edit that puts a retaining wall under a pergola, between its posts.** It is not flagged as in the way. A wall under a post is flagged. Test: Task 5 `wall between pergola posts is not in the way`.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/renderer/objects/types.ts` (modify) | `PlantForm`, `Plant.form`, `ItemType`, `Item`, `GardenObject = Plant \| Item`, `ObjectKind`, `CatalogueId` |
| `src/renderer/objects/items.ts` (new; replaces `bench.ts`) | `ITEM_SPECS`, `newItem`, `itemAlong`, `itemCorners`, `solidFootprints`, `overallFootprint`, `supportPoints` |
| `src/renderer/objects/plant.ts` (modify) | `PLANT_FORMS`, `newPlant(id, n, position, form)` |
| `src/renderer/objects/catalogue.ts` (new) | `CATALOGUE`, `catalogueIdOf`, `labelOf`, `newObjectFor`, `sizeLabel`, drag MIME helpers |
| `src/renderer/objects/ground.ts` (modify) | `itemLayout` (replaces `benchLayout`) |
| `src/renderer/objects/placement.ts` (modify) | item rules, `'item'` conflict, `overlappedItemType`, `conflictMessage(c, type?)` |
| `src/renderer/objects/stress.ts` (modify) | mixed forms and items |
| `src/renderer/walk/obstacles.ts`, `walk/start.ts` (modify) | solid footprints |
| `src/renderer/scene/itemParts.ts` (new; bench parts move here from `objectInstances.ts`) | `ItemPart`, `itemParts`, `batchParts`, `rangesToRewrite` |
| `src/renderer/scene/objectInstances.ts` (modify) | form-aware `plantInstanceTransform` |
| `src/renderer/scene/ItemsMesh.tsx` (new; replaces `BenchesMesh.tsx`) | generic instanced items |
| `src/renderer/scene/PlantsMesh.tsx`, `PlaceTool.tsx`, `RotateRing.tsx`, `objectDrag.ts`, `GardenScene.tsx`, `TestProbe.tsx` (modify) | forms, items, drop |
| `src/renderer/scene/CatalogueDrop.tsx` (new) | drag-from-catalogue onto the canvas |
| `src/renderer/state/plotStore.ts` (modify) | `placeId`, `startPlacing(id)`, `dropObject`, `setItemRotation`, `updateItem`, `updatePlant` with form |
| `src/renderer/app/CataloguePanel.tsx` (new), `app/ObjectsPanel.tsx` (modify) | catalogue buttons; item and plant fields |
| `e2e/objects.spec.ts`, `e2e/catalogue.spec.ts` (new), `e2e/perf.spec.ts` | end-to-end |
| `PLAN.md` | progress note |

---

### Task 1: Item specs and footprints

**Files:**
- Create: `src/renderer/objects/items.ts`, `src/renderer/objects/items.test.ts`
- Modify: `src/renderer/objects/types.ts` (add types only; the union is unchanged until Task 2)

**Interfaces:**
- Produces, in `types.ts`:
  - `type ItemType = 'bench' | 'table' | 'chair' | 'lounger' | 'parasol' | 'shed' | 'greenhouse' | 'summerhouse' | 'pergola'`
  - `type Item = { id: string; name: string; kind: 'item'; type: ItemType; position: Point; rotation: number; width: number; depth: number; height: number }`
- Produces, in `items.ts`:
  - `type Range = readonly [number, number]`
  - `type ItemSpec = { label: string; group: 'furniture' | 'structure'; size: { width: number; depth: number; height: number }; editable: { width?: Range; depth?: Range; height?: Range }; stands: 'legs' | 'base' | 'posts' | 'pole'; round?: true }`
  - `ITEM_SPECS: Record<ItemType, ItemSpec>` (values from Global Constraints)
  - `STRUCTURE_FLOOR = 0.1`, `POST_SIZE = 0.12`, `POLE_SIZE = 0.3`, `BENCH_SEAT = 0.45`
  - `newItem(type: ItemType, id: string, n: number, position: Point): Item` (name `${label} ${n}`, rotation 0, spec size)
  - `itemAlong(i: Item): Point`; `itemCorners(i: Item): Point[]` (CCW from above, as `benchCorners`)
  - `solidFootprints(i: Item): Point[][]`; `overallFootprint(i: Item): Point[]`; `supportPoints(i: Item): Point[]`

- [ ] **Step 1: Write the failing tests** in `items.test.ts`:
  - `every spec's defaults lie inside its editable ranges`
  - `newItem('shed', 'i1', 1, p)` gives `name: 'Shed 1'`, width 2.4, depth 1.8, height 2.3, rotation 0
  - `itemCorners of a 2 x 1 item at the origin turned 90°` equals `benchCorners` of the M4 test case (port the cases from `bench.test.ts`)
  - `solidFootprints`: a table gives one polygon equal to its corners; a pergola 3 × 3 gives 4 squares of side 0.12, each touching a corner; a parasol gives one 0.3 square centred on its position
  - `overallFootprint` of a parasol has 16 points, all at distance 1.35 from its centre
  - `supportPoints`: a bench gives the M4 `benchLegPoints`; a shed gives 5 points (corners and centre); a pergola gives the 4 post centres; a parasol gives `[position]`
- [ ] **Step 2: Run** `npx vitest run src/renderer/objects/items.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `items.ts`** using the `at(along, across)` helper pattern from `bench.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Item specs and footprints for the catalogue"` with the two files and `types.ts`.

---

### Task 2: Migrate the bench into the generic item

Behaviour must stay exactly as in M4. Only names and ids change.

**Files:**
- Delete: `objects/bench.ts`, `objects/bench.test.ts` (cases now in `items.test.ts`), `scene/BenchesMesh.tsx`
- Create: `scene/itemParts.ts`, `scene/itemParts.test.ts`, `scene/ItemsMesh.tsx`
- Modify:
  - `objects/types.ts` (`GardenObject = Plant | Item`, `ObjectKind = 'plant' | 'item'`)
  - `objects/ground.ts`, `objects/placement.ts`, `objects/stress.ts`
  - `walk/obstacles.ts`, `walk/start.ts`
  - `scene/objectInstances.ts`, `scene/objectDrag.ts`, `scene/RotateRing.tsx`, `scene/PlaceTool.tsx`, `scene/GardenScene.tsx`, `scene/useObjectDrag.ts`
  - `state/plotStore.ts`, `app/ObjectsPanel.tsx`
  - all their tests, and `e2e/objects.spec.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `itemLayout(terrain: Terrain, edges: DerivedEdges, item: Item): { baseY: number; supports: { p: Point; groundY: number }[] }` in `ground.ts`, replacing `benchLayout`. For a bench, `seatY = baseY + BENCH_SEAT`.
  - `ringHeight(terrain, edges, item: Item, preview)` returns `itemLayout(...).baseY + RING_LIFT`.
  - In `itemParts.ts`:
    - `type PartShape = 'box' | 'cylinder' | 'cone' | 'gable'`
    - `type PartMaterial = 'wood' | 'paint' | 'roof' | 'glass' | 'metal' | 'fabric' | 'stone'`
    - `type ItemPart = { shape: PartShape; material: PartMaterial; position: Vec3; rotationY: number; scale: Vec3 }`
    - `itemParts(item: Item, layout: ReturnType<typeof itemLayout>): ItemPart[]` (the bench only for now: the M4 slats, back and legs as `box`/`wood`)
  - In `placement.ts`:
    - `Conflict = 'outside-plot' | 'wall' | 'flight' | 'item' | 'plant'`
    - `conflictMessage(c: Conflict, itemType?: ItemType): string`
    - `overlappedItemType(design: Design, o: GardenObject, ignoreId?: string): ItemType | undefined`
  - In `plotStore.ts`:
    - `setItemRotation(id, degrees): boolean` (renames `setBenchRotation`)
    - `updateItem(id, patch: Partial<Pick<Item, 'width' | 'depth' | 'height'>>): boolean` (renames `updateBench`; accepts only the dimensions the spec lists as editable, within range)
    - item ids `i<n>`; `loadDesign` seeds `p` and `i`.
  - Test ids: `bench-length` becomes `item-width`. `place-bench` stays.

- [ ] **Step 1: Update the tests first.**
  - Rename bench fixtures to `newItem('bench', …)`. Change `kind === 'bench'` assertions to `kind === 'item' && type === 'bench'`, ids `b<n>` to `i<n>`, `setBenchRotation`/`updateBench({length})` to `setItemRotation`/`updateItem({width})`, and the bench conflict to `'item'` with message `That spot overlaps a bench.`
  - Add to `itemParts.test.ts`: `bench parts match the M4 benchPartTransforms` (port the cases from `objectInstances.test.ts`).
  - Add to `plotStore.test.ts`: `updateItem refuses depth and height on a bench`.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL (compile errors, missing exports).
- [ ] **Step 3: Migrate the code.**
  - `ItemsMesh` replaces `BenchesMesh`. It groups `itemParts` by `${shape}/${material}` with `batchParts` (Task 7 extends this; here a plain grouping is enough), one `InstancedMesh` per group.
  - The M4 bench colours, tints and click and pointer-down handlers carry over unchanged.
  - `RotateRing` shows for any selected item. Its radius is `max(width, depth) / 2 + RING_GAP`.
- [ ] **Step 4: Run** `npm run typecheck`, then `npx vitest run`, then `npm run test:e2e -- e2e/objects.spec.ts`. Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "Benches become generic items (type bench), behaviour unchanged"`.

---

### Task 3: The catalogue model, plant forms and placing by catalogue id

**Files:**
- Create: `objects/catalogue.ts`, `objects/catalogue.test.ts`
- Modify:
  - `objects/types.ts` (`PlantForm = 'tree' | 'shrub' | 'perennial' | 'grass'`, `Plant.form`, `CatalogueId = PlantForm | ItemType`)
  - `objects/plant.ts`, `objects/plant.test.ts`
  - `state/plotStore.ts`, `state/plotStore.test.ts`
  - `app/shortcuts.test.ts`, `scene/PlaceTool.tsx`, `objects/stress.ts` (pass a form)

**Interfaces:**
- Produces:
  - `PLANT_FORMS: Record<PlantForm, { label: string; height: number; spread: number }>`
  - `newPlant(id: string, n: number, position: Point, form: PlantForm = 'shrub'): Plant` (name `${label} ${n}`)
  - `CATALOGUE: { group: 'Plants' | 'Furniture' | 'Structures'; ids: CatalogueId[] }[]` (order from Global Constraints)
  - `labelOf(id: CatalogueId): string`
  - `catalogueIdOf(o: GardenObject): CatalogueId` (`form` or `type`)
  - `newObjectFor(id: CatalogueId, objectId: string, n: number, position: Point): GardenObject`
  - `sizeLabel(id: CatalogueId): string` (formats with `units/`):
    - plants: `"1.20 m tall, 1.00 m across"`
    - parasol: `"2.70 m across"`
    - other items: `"2.40 × 1.80 m"`
    - Use the project's existing metre formatter; match whatever it prints.
  - Store:
    - `placeKind` is renamed `placeId: CatalogueId | null`.
    - `startPlacing(id: CatalogueId)`.
    - `makeObject(id, position)` uses the `p` counter for plant forms and the `i` counter for items. Names number per label.
    - `updatePlant(id, patch: Partial<Pick<Plant, 'height' | 'spread' | 'form'>>)`: changing the form keeps the sizes and does not rename the plant.
    - `duplicateObject` uses `catalogueIdOf`.

- [ ] **Step 1: Write the failing tests.**
  - `catalogue.test.ts`:
    - `CATALOGUE lists all 13 ids once, in order`
    - `newObjectFor('tree', 'p1', 1, p)` gives a plant with `form: 'tree'`, height 5, spread 3, name `Tree 1`
    - `newObjectFor('pergola', 'i1', 2, p)` gives `Pergola 2`
    - `catalogueIdOf` round-trips every id
  - `plotStore.test.ts`:
    - `startPlacing('grass') then placeObject places a grass plant named Grass 1`
    - `placing a tree after a shrub names it Tree 1, not Plant 2`
    - `updatePlant form keeps height, spread and name`
    - `duplicate of Shed 1 is Shed 2 with the next i id`
- [ ] **Step 2: Run** `npx vitest run src/renderer/objects src/renderer/state`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above. The panel's temporary `PlaceButton`s now call `startPlacing('shrub')` and `startPlacing('bench')`. Use test id `place-shrub` (rename the e2e use of `place-plant` to match).
- [ ] **Step 4: Run** `npm run typecheck && npx vitest run`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Catalogue ids, plant forms and placing by catalogue id"`.

---

### Task 4: Plant looks per form

**Files:**
- Modify: `scene/objectInstances.ts`, `scene/objectInstances.test.ts`, `scene/PlantsMesh.tsx`, `scene/PlaceTool.tsx`, `scene/objectInteraction.ts` (colours)

**Interfaces:**
- Produces: `plantInstanceTransform(plant, baseY): { crown: { shape: 'round' | 'cone'; position: Vec3; scale: Vec3; colour: string }; stem: { position: Vec3; scale: Vec3 } | null }`
  - **tree:** stem is the lower 40% of the height, radius `min(0.3, max(0.05, spread × 0.06))`; round crown from 35% to 100% of the height.
  - **shrub:** exactly the M4 transform.
  - **perennial:** no stem; round crown, a dome from the ground to the full height; flower-tint colour.
  - **grass:** no stem; cone crown from the ground to the full height, widest (the spread) at the top. Use an inverted cone or a cone with the wide end up; the builder picks.
  - Colours: add `PERENNIAL_COLOUR` (a muted purple, e.g. `#9b6fa8`) and `GRASS_COLOUR` (e.g. `#a3b354`) in `objectInteraction.ts`.
- `PlantsMesh`:
  - one instanced mesh each for round crowns, cone crowns and stems;
  - each plant's instance index in its mesh is recorded;
  - the M4 drag-only rewrite (`instancesToRewrite`) still applies, per mesh;
  - the lightness variation still applies.

- [ ] **Step 1: Write the failing tests** in `objectInstances.test.ts`:
  - `tree stem covers the lower 40% and the crown tops out at the height`
  - `perennial and grass have no stem and start at the ground`
  - `grass crown is a cone`
  - `shrub matches the M4 transform`
- [ ] **Step 2: Run** `npx vitest run src/renderer/scene/objectInstances.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the transform, then update `PlantsMesh` and the `PlaceTool` preview to use it.
- [ ] **Step 4: Run** the tests, then `npm run dev`. Place one of each form; they look distinct, and dragging a plant still updates only that plant. Expected: PASS, checked by eye.
- [ ] **Step 5: Commit** `git commit -m "Trees, shrubs, perennials and grasses each get their own shape"`.

---

### Task 5: Placement rules and walk obstacles for all items

**Files:**
- Modify: `objects/placement.ts`, `objects/placement.test.ts`, `walk/obstacles.ts`, `walk/obstacles.test.ts`, `walk/start.ts`, `walk/start.test.ts`, `state/plotStore.test.ts`

**Interfaces:**
- Produces, in `placement.ts`:
  - `itemsClash(a: Item, b: Item): boolean`:
    - a chair with a table, or a parasol with a table: no clash;
    - a pergola with a structure (any `group: 'structure'` item, including another pergola): clash when the overall footprints overlap;
    - otherwise: clash when any solid footprint of one overlaps any solid footprint of the other.
- Rules in `conflicts()`:
  - **outside-plot:** the item's overall footprint must lie within the boundary.
  - **wall/flight:** tested with the solid footprints only.
  - **item:** `itemsClash` with any other item.
  - **plant:** a plant centre touching any solid footprint (from either side, as M4 did for benches).
  - `objectsInTheWay` and `objectsOutside` use the same footprints.
- `walkObstacles`: the edges of every solid-footprint polygon. `start.ts`: a point inside any solid footprint is blocked.

- [ ] **Step 1: Write the failing tests.**
  - `placement.test.ts`:
    - `chair under a table is allowed`
    - `parasol pole inside a table is allowed`
    - `two tables overlapping clash`
    - `bench under a pergola between its posts is allowed`
    - `bench on a pergola post clashes`
    - `shed overlapping a pergola's outline clashes`
    - `two pergolas overlapping clash`
    - `parasol canopy past the boundary is outside-plot`
    - `plant under a pergola is allowed; plant on a shed is refused`
    - `wall between pergola posts is not in the way`
    - `wall under a pergola post is in the way`
    - `conflictMessage('item', 'shed')` is `That spot overlaps a shed.`
    - `overlappedItemType` names the shed
  - `obstacles.test.ts`:
    - `pergola contributes only its 4 post squares (16 segments)`
    - `parasol contributes its pole square only`
    - `shed contributes its 4 sides`
  - `start.test.ts`: `start point inside a shed is blocked`.
  - `plotStore.test.ts`: `updateItem refuses a width that overlaps the next item`, which refuses with `That spot overlaps a bench.` and leaves the width unchanged.
- [ ] **Step 2: Run** `npx vitest run src/renderer/objects src/renderer/walk src/renderer/state`. Expected: FAIL.
- [ ] **Step 3: Implement.** The store's two notice sites (`changeObject` and `placeObject`) call `conflictMessage(c, overlappedItemType(design, o, ignoreId))`. Keep the M4 bounding-box pre-checks in `terrainConflicts` (build `Shape`s from the solid footprints).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Placement rules and walk collisions for every item type"`.

---

### Task 6: Item ground layout and looks

**Files:**
- Modify: `objects/ground.ts`, `objects/ground.test.ts`, `scene/itemParts.ts`, `scene/itemParts.test.ts`

**Interfaces:**
- Consumes: `itemLayout` (Task 2), `ITEM_SPECS` (Task 1).
- Produces: `itemParts(item, layout)` for all 9 types. **The number of parts, and each part's shape and material, depend only on the item's type**, never on its size or the ground (Task 7 relies on this).

Looks are left to the builder within spec 5.3 (low-poly, `box`, `cylinder`, `cone` and `gable` unit shapes). These heights are pinned:
- **table:** top surface at `baseY + 0.75`, plus 4 legs.
- **chair:** seat at `baseY + 0.45`, back top at `baseY + 0.9`, 4 legs.
- **lounger:** frame top at `baseY + 0.4`, plus a raised back rest at one end.
- **legged furniture:** each leg runs from its own `groundY` up to the underside of the top or seat (as the M4 bench).
- **shed, greenhouse, summerhouse:**
  - a `stone` plinth from the lowest support `groundY` to `baseY + STRUCTURE_FLOOR`;
  - walls from the floor up to the eaves;
  - a `gable` roof whose ridge is at `baseY + STRUCTURE_FLOOR + height`;
  - a door on the front face (local −z side; the greenhouse door is at one end);
  - greenhouse walls and roof are `glass` with a `metal` frame;
  - the summerhouse front is `glass` with a `paint` frame.
- **pergola:** 4 posts, each from its own `groundY` up to `baseY + height`; beams level at the top.
- **parasol:** a `metal` pole from the ground at the centre up to the canopy; a `fabric` `cone` canopy with its top at `baseY + height` and diameter = width.

- [ ] **Step 1: Write the failing tests.**
  - `ground.test.ts`: `shed on a slope: floor above highest support, plinth down to lowest`. Use a fixture with `existing.fall` set so the corners differ by at least 0.3 m. Assert the floor top = max ground + 0.1, and that the plinth part's bottom equals the min ground (read from `itemParts`).
  - `itemParts.test.ts`:
    - `part count and shapes are the same for two sizes and two slopes of each type` (loop over all 9 types)
    - `table top is at baseY + 0.75`
    - `pergola posts reach their own ground and beams are level`
    - `parasol canopy top is at baseY + height`
    - `shed ridge is at floor + height`
- [ ] **Step 2: Run** `npx vitest run src/renderer/objects/ground.test.ts src/renderer/scene/itemParts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `itemParts` per type (one small function per type in `itemParts.ts`, dispatched from a `Record<ItemType, …>`).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Ground layout and low-poly looks for every item"`.

---

### Task 7: Drawing items fast, with preview and rotate ring for all types

**Files:**
- Modify: `scene/itemParts.ts` (+ test), `scene/ItemsMesh.tsx`, `scene/PlaceTool.tsx`, `scene/RotateRing.tsx`

**Interfaces:**
- Produces, in `itemParts.ts`:
  - `type BatchKey = \`${PartShape}/${PartMaterial}\``
  - `batchParts(entries: { id: string; parts: ItemPart[] }[]): Map<BatchKey, { parts: ItemPart[]; owners: string[]; ranges: Map<string, [start: number, count: number]> }>`
  - `rangesToRewrite(inputsUnchanged: boolean, ranges: ReadonlyMap<string, [number, number]>, prevId: string | null, nextId: string | null): 'all' | [number, number][]` (the item version of `instancesToRewrite`)
- `ItemsMesh`:
  - one `InstancedMesh` per batch key;
  - a `gable` unit geometry: a triangular prism 1 wide (x), 1 tall (y), 1 deep (z), ridge along x;
  - `glass` is transparent (opacity about 0.35, `depthWrite: false`);
  - tints replace the material colour per instance, as M4.
- While dragging or rotating, only the override item's ranges are rewritten. This fixes the M4 note that a bench drag redrew all 300 benches.
- `PlaceTool`'s preview draws any `CatalogueId` with `itemParts` or `plantInstanceTransform`. Export it as `PlacePreview({ id, at }: { id: CatalogueId; at: Point })` for Task 9.
- The ring sits at `ringHeight`, works for every item, and calls `setItemRotation`.

- [ ] **Step 1: Write the failing tests** in `itemParts.test.ts`:
  - `batchParts records each item's contiguous range per key`
  - `rangesToRewrite returns only the previous and next override ranges when inputs are unchanged`
  - `rangesToRewrite returns 'all' when inputs changed`
- [ ] **Step 2: Run** `npx vitest run src/renderer/scene/itemParts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers, then `ItemsMesh`, the preview and the ring.
- [ ] **Step 4: Run** the tests, then `npm run dev`. Place one of each item; drag a shed and turn a pergola with the ring. Check the preview is red on a wall. Expected: PASS, checked by eye.
- [ ] **Step 5: Commit** `git commit -m "Instanced items, previews and the rotate ring for every type"`.

---

### Task 8: The catalogue panel and item fields

**Files:**
- Create: `app/CataloguePanel.tsx`, `app/CataloguePanel.test.tsx`
- Modify: `app/ObjectsPanel.tsx`, `app/ObjectsPanel.test.tsx`

**Interfaces:**
- Consumes: `CATALOGUE`, `labelOf`, `sizeLabel` (Task 3), `ITEM_SPECS` (Task 1), store actions (Tasks 2–3).
- `CataloguePanel`:
  - each group is a heading (`Plants`, `Furniture`, `Structures`) followed by a row of buttons;
  - button text is `labelOf(id)`, `title` is `sizeLabel(id)`, `data-testid="place-<id>"`;
  - `aria-pressed` and class `active` while placing that id;
  - clicking toggles placing;
  - each button is `draggable` (Task 9 adds the drag data).
- `ObjectFields`, for a plant:
  - Name, X, Z;
  - **Form** `<select data-testid="plant-form">` with the four labels;
  - Height, Spread.
- `ObjectFields`, for an item:
  - Name, X, Z, Rotation;
  - then the editable sizes from `ITEM_SPECS[type].editable` in the order Width, Depth, Height, with test ids `item-width`, `item-depth`, `item-height`;
  - a round item shows one field labelled `Diameter` (test id `item-width`);
  - fixed items show read-only text `data-testid="item-size"` with `sizeLabel(type)`.
- Duplicate and Delete are unchanged.

- [ ] **Step 1: Write the failing tests.**
  - `CataloguePanel.test.tsx`:
    - `shows three groups with 4, 5 and 4 buttons`
    - `clicking Shed starts placing shed and presses it`
    - `clicking the pressed button stops placing`
    - `button title shows the default size`
  - `ObjectsPanel.test.tsx`:
    - `a selected table shows Width and Depth but not Height`
    - `a selected chair shows its fixed size and no size fields`
    - `a selected parasol shows Diameter`
    - `a selected shed shows Width, Depth and Height`
    - `changing Form to tree updates the plant`
    - `refused width reverts the field` (a table widened into a neighbouring bench: the field shows the old width and the notice text)
- [ ] **Step 2: Run** `npx vitest run src/renderer/app`. Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the temporary place buttons with `<CataloguePanel />`.
- [ ] **Step 4: Run** `npx vitest run src/renderer/app && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Catalogue panel and per-type object fields"`.

---

### Task 9: Drag from the catalogue onto the ground

**Files:**
- Create: `scene/CatalogueDrop.tsx`
- Modify: `objects/catalogue.ts` (+ test), `state/plotStore.ts` (+ test), `app/CataloguePanel.tsx`, `scene/GardenScene.tsx`

**Interfaces:**
- Produces, in `catalogue.ts`:
  - `catalogueDragType(id: CatalogueId): string`, which returns `application/x-garden-<id>`. The id is carried in the type name because `dataTransfer` data can't be read during `dragover`.
  - `catalogueIdFromTypes(types: readonly string[]): CatalogueId | null`
- Produces, in the store: `dropObject(id: CatalogueId, p: Point): boolean`:
  - refused (false, no notice) while drawing, walking or confirming a boundary;
  - otherwise it makes the object at the snapped point;
  - on a conflict it sets the notice and returns false;
  - on success it makes one `edit()` that adds the object and selects it (clearing any terrace selection), and leaves the mode unchanged.
- `CataloguePanel` buttons: on `dragstart`, call `setData(catalogueDragType(id), id)` with `effectAllowed = 'copy'`.
- `CatalogueDrop` (inside the Canvas) attaches listeners to `gl.domElement`:
  - **`dragover`:** if a catalogue type is present, `preventDefault()`. Pick the ground point with `rayFromPointer` + `pickSurface`; the fallback is the ray's intersection with y = 0. Show `<PlacePreview id at={snapped} />`.
  - **`dragleave`:** clears the preview.
  - **`drop`:** calls `dropObject(id, point)` and clears the preview.
  - Releasing outside the canvas fires no `drop`, so nothing is placed.

- [ ] **Step 1: Write the failing tests.**
  - `catalogue.test.ts`: `catalogueIdFromTypes finds the id among other types and ignores unknown ones`.
  - `plotStore.test.ts`:
    - `dropObject places and selects a shed`
    - `dropObject is refused while drawing, walking or confirming` (no object added, returns false)
    - `dropObject on a wall refuses with the wall message`
    - `undo removes a dropped item in one step` (and clears the selection)
- [ ] **Step 2: Run** `npx vitest run src/renderer/objects/catalogue.test.ts src/renderer/state`. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers and `dropObject`, then `CatalogueDrop` and the `dragstart` handler.
- [ ] **Step 4: Run** the tests, then `npm run dev`. Drag Shed onto the lawn (placed and selected), onto a wall (red preview, refused), and off the window (nothing). Expected: PASS, checked by eye.
- [ ] **Step 5: Commit** `git commit -m "Drag items from the catalogue onto the ground"`.

---

### Task 10: Stress garden, end-to-end tests and progress note

**Files:**
- Create: `e2e/catalogue.spec.ts`
- Modify: `objects/stress.ts` (+ test), `scene/TestProbe.tsx` (comment), `e2e/perf.spec.ts` (if it names benches), `e2e/objects.spec.ts`, `PLAN.md`

- [ ] **Step 1: Update the stress garden.**
  - Keep the 20 × 15 grid of 300 items, but cycle the types `bench, table, chair, parasol` in grid order. Each fits a 1.8 × 1.4 m cell; parasol canopies may overlap, since only their poles are solid.
  - Plants: 2,000, with the form cycling `tree, shrub, perennial, grass` and random sizes as now. Keep them out of every item's full rectangle (not just the solid footprint) plus 0.15 m.
  - Ids are `i<n>` and `p<n>`.
  - `stress.test.ts`: `stress design has 2,000 plants of all four forms and 300 items with no conflicts`.
- [ ] **Step 2: Write the e2e tests** in `e2e/catalogue.spec.ts`. Reuse the `objects.spec.ts` setup: `window.__gardenTest.toScreen` to click world points, `store` for state.
  - `place one of each catalogue item by clicking`: 13 objects with the right forms and types.
  - `drag Shed from the catalogue onto the plot places and selects it`: use `locator.dragTo(canvas, { targetPosition })`. If Playwright's HTML drag doesn't reach the canvas in Electron, dispatch `dragstart`/`dragover`/`drop` with a shared `DataTransfer` via `page.evaluate`.
  - `rotate and resize a shed`: drag the ring, then type width 3.
  - `walking into a shed stops the walker; walking under the pergola does not`: use the `objects.spec.ts` walk pattern.
  - `undo removes a dropped shed`.
- [ ] **Step 3: Run** `npm run test:e2e`. Expected: all specs pass on the main screen. The 3 known second-screen failures are unchanged.
- [ ] **Step 4: Run** `npm run test:perf`. Expected: the view at 60 fps or more, and an edit under 10 ms, as the M4 check asserts.
- [ ] **Step 5: Update `PLAN.md`.** Add a "Milestone 5 part (a) done" progress entry in the style of the M4 entry (what you can do, speed, tests, design and plan paths, deferred polish found in review). Update the M4 note "M8: `loadDesign` seeds…" to the counters `t, f, w, p, i`.
- [ ] **Step 6: Commit** `git commit -m "Catalogue end-to-end tests, mixed stress garden, M5a progress"`.
