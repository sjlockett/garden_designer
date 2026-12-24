# Milestone 5: Catalogue v1 (design)

**Status:** approved in conversation (2026-12-14). Part (a) is detailed here; parts (b) and (c) are outlined and get their details settled before each is planned.
**Builds on:** `PLAN.md` (section 4 "MVP 3. Catalogue panel" and "4. Placement and editing", section 6 "Milestone 5"), the Milestone 4 placement design (`2026-12-10-placement-design.md`) and its code: `objects/*`, `scene/PlaceTool.tsx`, `scene/PlantsMesh.tsx`, `scene/BenchesMesh.tsx`, `scene/RotateRing.tsx`, `app/ObjectsPanel.tsx`, `walk/obstacles.ts`, `state/plotStore.ts`.

## 1. Intent and why

The owners are designing the garden of a new-build house before moving in. Milestone 4 gave them the placement tools with two stand-in objects (a generic plant and a bench). Milestone 5 lets them try the **actual things they are planning**, at real sizes: kinds of plant, furniture, a shed or greenhouse, beds, paths and fences. That way they can see what fits and how it feels to walk around before buying or building anything.

## 2. What was agreed

The user approved this outline (2026-12-14):

- A **catalogue** in the Objects tab replaces the Plant and Bench buttons. It is grouped as Plants, Furniture, Structures, Beds, Landscaping and Boundaries. Click an item, or drag it onto the ground.
- Each item starts at a **typical size** (for example a 2.4 × 1.8 m shed), and you can **type exact sizes and rotate** it.
- **Plants:** trees, shrubs, perennials and grasses each get their own simple shape. Hedging is drawn as a line.
- **Furniture:** table, chair, bench, lounger and parasol. Each turns and stays level like the bench does.
- **Structures:** shed, greenhouse and summerhouse stand level on a base and block walking. You can walk under a pergola.
- **Beds:** drawn as outlines, either raised (timber, brick or sleeper, with a height) or ground-level borders.
- **Landscaping:** paths, gravel and decking are drawn outlines that follow the slope.
- **Fences and walls:** click points to draw them, with a height.
- The Milestone 4 placement rules and undo apply to everything. Identical items are drawn together so the view stays fast.
- The work is split into three parts, built in order: **(a)** the catalogue plus single items (plants, furniture, structures); **(b)** drawn areas (beds, paths, gravel, decking); **(c)** lines (fences, walls, hedging).

Findings that shaped the outline:
- **Retaining walls and steps** already exist: they are derived where terraces meet the ground (Milestone 2). The PLAN.md line "retaining walls/steps" is therefore met. "Walls" in M5 means freestanding garden walls, drawn like fences in part (c).
- A **patio** is a terrace with a paving surface, which already exists. Part (b) adds surfaces that lie on the slope without levelling it.

## 3. Goals, non-goals, anti-goals

**Goals (all of M5)**
- Every item listed in section 2 can be placed, moved, turned (where it has a direction), resized by typed values, duplicated, deleted and undone.
- Everything sits correctly on slopes, terraces and steps.
- Solid things block the walker.
- The performance target still holds: about 2,000 plants and 300 other objects at 60 fps.

**Non-goals**
- Going inside buildings: doors are drawn but don't open, and a shed is solid to the walker.
- Choosing colours or materials beyond what is listed (bed material, fence style).
- Importing 3D models (Phase 3), plant species or growth (Phase 2/3).
- Drag handles for resizing in the scene. Sizes are typed, as in M4.
- Ponds (M6), the tape measure and dimension readouts (M7), save/load (M8).

**Anti-goals (a failure even if it works)**
- Finding and placing a thing taking more clicks than the two M4 buttons did.
- Items floating above or buried in the ground, or a building tilting with the slope.
- The view getting slower as the catalogue grows. Each new item type must not add a full redraw of everything.
- Existing M4 behaviour breaking: plant and bench placing, dragging, rotating, undo and the walk rules.

## 4. Approaches

The user handed over the how; the choice below is *my call*.

1. **A generic rectangular "item" driven by catalogue entries (chosen).** Furniture and structures share one object kind: a level rectangle with a position, a rotation, a width and a depth (and a height for structures). Each catalogue entry is its own small module holding its defaults, limits, look (a list of simple parts), walk-blocking rule and overlap rule. Placement checks, walk obstacles, the rotate ring, dragging and the side panel then work once for every item. This keeps PLAN.md's "one module per object type" as one module per catalogue entry. *Trade-off:* items that aren't rectangles (the round parasol) need a small special case in the footprint.
2. **One object kind per item** (table, chair, shed and so on as separate kinds, like the M4 plant and bench). Each one adds a branch to the placement checks, walk obstacles, panel and instanced meshes, so roughly ten copies of the same logic. Rejected for the cost and the risk of rules drifting apart.
3. **Free CC0 3D models (.glb) for items.** They would look better, but they have to be scaled to fit and can't be resized exactly. PLAN.md prefers generated shapes for resizable things, and model import is a Phase 3 feature. Rejected for now. The item look is kept behind one function per entry, so a model could replace it later.

Plants stay their own kind (they are round and have no rotation), with a new `form`.

## 5. Part (a): the catalogue and single items

### 5.1 The catalogue

The Objects tab shows the catalogue above the selected object's fields:

```
 Plants
   [Tree] [Shrub] [Perennial] [Grass]
 Furniture
   [Bench] [Table] [Chair] [Lounger] [Parasol]
 Structures
   [Shed] [Greenhouse] [Summerhouse] [Pergola]
 ─────────────
 Selected: Shed 1
 ...
```

- Each button shows the item's name, with its default size as a tooltip (for example "2.4 × 1.8 m").
- **Click** an item: place mode for it, exactly as in M4. A preview follows the pointer, each click places another, and Esc stops. Clicking the pressed button again also stops.
- **Drag** an item from the panel and release it over the ground: one is placed at the snapped spot under the pointer, if allowed. Releasing outside the view, or on a refused spot, places nothing (with the usual refusal message for a refused spot). While dragging over the view, the same preview shows (red where refused).
- Groups for Beds, Landscaping and Boundaries are added by parts (b) and (c). They are not shown as empty headings in part (a).
- Buttons stay as text, with no thumbnails in part (a) (*my call*: thumbnails are polish and can come later).

### 5.2 Plants

`Plant` gains `form: 'tree' | 'shrub' | 'perennial' | 'grass'`. Height, spread, the placement rules and the walk rule (plants 0.6 m or taller block over 70% of their spread) are unchanged.

| Form | Default height × spread | Look (low-poly, instanced per form) |
|---|---|---|
| Tree | 5 m × 3 m | A visible trunk for the lower ~40%, and a rounded crown above |
| Shrub | 1.2 m × 1 m | Today's plant: a short stem and a rounded crown |
| Perennial | 0.6 m × 0.5 m | A low dome sitting on the ground, with no visible stem, and a flower-tinted top (*my call*) |
| Grass | 0.8 m × 0.6 m | A tuft: a narrow cone or a cluster of blades, wider at the top than a shrub's stem |

- The side panel shows a **Form** dropdown. Changing the form keeps the height and spread (*my call*: the user may have typed them).
- The plant's default name follows its form ("Tree 1", "Shrub 2"). Numbering is per form, lowest free number, as M4 does per kind.
- Existing M4 plants (only in tests and the stress garden, since nothing is saved yet) become shrubs.

### 5.3 Items: furniture and structures

One kind, `item`:

```ts
type Item = {
  id: string; name: string; kind: 'item'
  type: ItemType   // 'bench' | 'table' | 'chair' | 'lounger' | 'parasol' | 'shed' | 'greenhouse' | 'summerhouse' | 'pergola'
  position: Point  // centre of the footprint
  rotation: number // degrees, as the M4 bench
  width: number    // along the item's length (the M4 bench's "length")
  depth: number
  height: number   // fixed per type for furniture, editable for structures
}
```

The M4 `Bench` kind is **migrated** into `item` with `type: 'bench'` (*my call*). This keeps one code path; the bench's look, level seat and legs stay as they are. Existing test ids (`place-bench`, `bench-length`) may be renamed. E2E tests are updated to match.

| Item | Default w × d × h | Editable | Look | Stands | Walk |
|---|---|---|---|---|---|
| Bench | 1.5 × 0.6 × 0.85 | width 0.8–3 | as M4 | level, legs to ground | blocks (footprint) |
| Table | 1.6 × 0.9 × 0.75 | width 0.6–3, depth 0.6–1.5 | top + 4 legs | level, legs to ground | blocks |
| Chair | 0.5 × 0.55 × 0.9 | none (fixed) | seat, back, 4 legs | level, legs to ground | blocks |
| Lounger | 2.0 × 0.7 × 0.4 | none | low frame with a raised back | level, legs to ground | blocks |
| Parasol | 2.7 Ø (canopy) | canopy diameter 1.8–4 | pole + cone canopy, top about 2.4 m | pole upright on ground | pole only (0.3 m) |
| Shed | 2.4 × 1.8 × 2.3 | width 1.2–6, depth 1–5, height 1.8–3.5 | walls, pitched roof, a door on the front | level base | blocks (footprint) |
| Greenhouse | 2.5 × 1.9 × 2.4 | as shed | frame + see-through glass, pitched roof, door at one end | level base | blocks |
| Summerhouse | 3.0 × 2.5 × 2.6 | as shed | walls, glazed front with door, pitched roof | level base | blocks |
| Pergola | 3.0 × 3.0 × 2.4 | width/depth 1.5–6, height 2.1–3 | 4 corner posts + beams across the top | posts on ground, beams level | posts only |

The sizes above are typical UK garden sizes (*my call*). The builder may adjust a default by a few centimetres for a cleaner look.

**On the ground (*my calls*):**
- Furniture stays level, with legs reaching down, exactly like the M4 bench: the seat or top sits at its set height above the highest leg's ground.
- Structures (shed, greenhouse, summerhouse) sit on a **level base**. The floor top is 0.1 m above the highest ground under the footprint's corners and centre. A plinth fills down to the ground all round, so nothing floats on a slope.
- Pergola posts each reach their own ground. The beams are level at the set height above the highest post base.
- The parasol pole stands on the ground at its centre, and the canopy is level.

**Rotation:** the ring handle (M4's `RotateRing`) works for every item. The parasol's rotation is accepted but has no visible effect (*my call*). Plants still have no rotation.

**Side panel** for a selected item: Name, X, Z, Rotation, and the editable sizes for its type from the table (Width, Depth, Height, or Diameter for the parasol). Then Duplicate and Delete. Fixed sizes are not shown as fields (*my call*); the item's size shows as read-only text, for example "0.50 × 0.55 m".

### 5.4 Placement rules (extending M4)

M4's rules still apply: inside the plot, off retaining walls, a refusal message naming why, the "no worse" rule for flagged objects, and the warning tint after terrain edits.

- Every item stays off **steps** (as the M4 bench did).
- Each item has a **solid footprint**: the full rectangle for most items, the 4 post squares (0.12 m) for the pergola, and the 0.3 m pole square for the parasol. It also has an **overall footprint**: the full rectangle, or the canopy circle for the parasol.
- **Item against item:** two solid footprints may not overlap, with these exceptions:
  - a chair may overlap a table (tucked under it);
  - a parasol pole may stand inside a table (through it).
- Anything except a structure may stand **under a pergola**: its overall footprint may overlap the pergola's as long as the solid footprints don't meet. A structure may not overlap a pergola's overall footprint.
- **Items and plants:** as for the M4 bench, an item's solid footprint keeps off plant centres, and a plant centre keeps off items' solid footprints. A plant may stand under a pergola or parasol.
- Conflict reasons gain one kind: `'item'` with the message "That spot overlaps a {type}" (for example "a shed"). The M4 `'bench'` reason is folded into this.

### 5.5 Walk mode

Each item's **solid footprint** becomes walk obstacle segments, as the bench's footprint does today. You can walk under the pergola beams and the parasol canopy. Plants are unchanged.

### 5.6 Drawing and speed

- Each item type's parts are drawn as instanced meshes, one per part per type (for example "table top" and "table legs"). Structures may use plain meshes, as they are few and unique, if that's simpler.
- M4's rule holds: dragging or rotating one object rewrites only that object's instances. This is already true for plants. Part (a) should bring it to items, which fixes the M4 deferred note that a bench drag redraws all 300 benches.
- The stress garden (`objects/stress.ts`, `npm run test:perf`) is updated to 2,000 plants of mixed forms and 300 mixed items. It must still reach 60 fps, and an edit must take under 10 ms.

### 5.7 Undo, ids and names

- Every change goes through the store's existing `edit()`, so undo works unchanged. One drag from the catalogue is one step.
- Ids: plants keep `p`; items use one counter `i` (`i1`, `i2`…) (*my call*), replacing `b`. `loadDesign` seeds `p` and `i`. PLAN.md's M8 note is updated.
- Names: "{Type} {n}" with the lowest free number per type (forms for plants, types for items), as in M4.

### 5.8 Testing

- Unit tests for each catalogue entry's footprints and defaults, the new placement rules (chair under table, parasol in table, things under a pergola, a structure refused against a pergola), walk obstacles per item, base heights on slopes, and the instance transforms.
- Component tests for the catalogue (click to place mode, a pressed button stops) and the item fields per type.
- E2E: place one of each item and form; drag an item from the catalogue onto the ground; rotate and resize a shed; walk into a shed (blocked) and under the pergola (not blocked); undo a catalogue drop. Existing `objects.spec.ts` checks are updated for the bench migration.

## 6. Parts (b) and (c): outline

These follow the agreed outline in section 2. Details (exact defaults, how beds and paths overlap terraces, fence styles) are settled with the user before each part is planned.

**(b) Drawn areas.** Now detailed in `2026-12-24-drawn-areas-design.md`, which replaces this paragraph where they differ (decking is level). These are drawn by clicking corners with the terrace drawing tool, and reshaped by dragging corners as terraces are.
- *Beds:* either raised (timber, brick or sleeper, with a height) or a ground-level border. Plants may stand in beds. Raised beds block the walker and borders don't.
- *Paths, gravel and decking:* surfaces that follow the slope, drawn just above the ground. Decking has a small thickness.

They join the placement rules and walk obstacles through their outlines.

**(c) Lines.** Now detailed in `2026-12-24-lines-design.md`. These are drawn by clicking points.
- *Fences:* panel fencing with a height.
- *Garden walls:* brick, with a height and thickness.
- *Hedging:* a line of plant-like shape with a height and spread.

All three follow the ground and block the walker (hedging by the plant rule).

## 7. Left to the builder

- Exact low-poly shapes and colours within the looks described.
- Whether structures are instanced or plain meshes.
- How the HTML drag from the panel hands its pointer position to the scene for picking.
- Test id names.
