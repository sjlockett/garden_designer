# Milestone 2: Terrain + house (design)

**Status:** draft for review (2026-12-07)
**Builds on:** `PLAN.md` (sections 3, 4 "MVP 1", 6 "Milestone 2"), Milestone 1 code (`src/renderer/plot`, `state/plotStore.ts`, `scene/PlotGround.tsx`).

## 1. Intent and why

The garden is in a **new build the owners haven't moved into yet**. They want to design it before they arrive. The real ground is **higher near the house and falls away** towards the back boundary. Nobody has surveyed levels: heights are **estimates**, and will be revised once they can stand in the garden.

The design they have in mind is a **level patio outside the back door, then a step down** to a lawn that keeps the natural slope.

So the milestone has two jobs:
1. **Describe the ground as it is** quickly and roughly: one estimated fall from the house to the back.
2. **Design changes on top of it:** flat terraces (the patio), with retaining walls and steps where they meet lower ground.

Revisions must be cheap: changing the estimated fall, moving a terrace corner or changing its height must never lose the rest of the design.

## 2. Goals, non-goals, anti-goals

**Goals**
- The existing ground slopes away from the house by an amount the user types in.
- The user draws terraces (polygon outlines) and sets each one's height and surface. Each terrace stays editable: its height, surface, edge lengths and corner positions, and it can be deleted.
- Retaining walls appear automatically wherever a terrace edge meets ground at a different height. Any terrace edge can carry a flight of steps instead of a stretch of wall. The number of steps is worked out from the drop.
- A house block sits on one boundary edge, with a width, depth, height, a back door and windows.
- All heights are measured from the **back door threshold** (0 cm). For example, "patio −15 cm" means 15 cm below the door.
- A pure `heightAt(x, z)` function gives the finished ground height anywhere in the plot, for M3 (walking on slopes) and M4 (objects sitting on the ground).
- Walls and steps are available as plain data (line segments with heights), so M3 can use them for collisions.

**Non-goals (later milestones or phases)**
- Spot-height nudges and free sculpting or brushes. These may come later.
- Curved terrace edges (Phase 2).
- Wall materials, step styles and catalogue items (M5).
- Ponds (M6), which will become another layer in the same model.
- Undo/redo (M4) and save/load (M8). The design data must still be shaped so both are easy (section 6).
- A detailed house: no roof shape, interior or real window holes.

**Anti-goals (would be a failure even if it works)**
- Editing the fall estimate or the plot outline silently destroys or distorts terraces.
- Jagged, stair-stepped wall and terrace edges from the 10 cm grid. Edges must be crisp and straight.
- Heights shown as abstract numbers that don't relate to the house. Every height reads relative to the door.

## 3. Constraints

- Stack and conventions as in M1: React + R3F + drei, Zustand, metric units via `parseLength` / `formatLength` (already accepts negative values), pure logic in plain TS modules with Vitest tests written first, Playwright e2e for UI flows.
- 1 scene unit = 1 m. The ground plane is X/Z and **height is Y**. Y = 0 is the door threshold.
- Plot polygons stay `Point[]` `{ x, z }` from `plot/geometry.ts`.
- Invalid edits are refused with a message, never half-applied (the M1 pattern).

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Ground worked out from layers.** The project stores the design: the fall estimate, terrace outlines and heights, and the house. Heights, the mesh, walls and steps are all derived from that. | A bit more up-front code (the function that combines layers). In return everything stays editable, walls are crisp, undo and save are small, and ponds slot in as another layer. |
| B | Tools write heights directly into a 10 cm grid. | Simplest to start, but terraces can't be edited afterwards. Re-estimating the fall wrecks the design, walls must be guessed from height jumps (jagged), and undo or save must copy the whole grid. |
| C | No grid: exact geometry only. | Crisp, but drops the agreed grid, and ponds and many objects on slopes get harder later. |

The user picked **A**, after asking which is simplest technically (A, over the life of the app) and which is simplest to use (A, clearly).

**Consequence for `PLAN.md` section 3:** the height grid becomes a **derived cache**, not the thing tools edit. Update that bullet as part of this milestone. See section 5.5 for when the grid is actually built.

## 5. Design

### 5.1 Height reference
- Y = 0 is the back door threshold (finished floor level at the door).
- The UI shows every height as a signed length relative to it: "−15 cm", "−75 cm". The label "below the door" is used in the panel text.

### 5.2 Existing ground (as it is)
Two numbers, in a **Ground** section of the panel:
- **Ground at the house:** height of the existing ground along the house edge. Default **−15 cm**.
- **Fall towards the back:** how much lower the ground is at the point of the plot farthest from the house edge. Default **0 cm**, so a new project is flat and M1 behaviour is unchanged. A positive value drops away from the house. Negative values are allowed and rise away.

The existing surface is a **plane**. Its height falls linearly with perpendicular distance from the house edge's line. It reaches `groundAtHouse − fall` at the boundary vertex farthest from that line.

### 5.3 Terraces (the design)
- **Drawing:** a "Draw terrace" button. It reuses the M1 click-to-draw reducer (`plot/draw.ts`) and the snapping, help text and keys (Enter, Backspace, Esc).
- **Data:** `{ id, name, outline: Point[], height, surface }`. The name defaults to "Terrace 1", "Terrace 2" and so on. The first terrace drawn touching the house edge defaults to the name "Patio" and the surface "paving".
  - Default height for a new terrace: **−15 cm** (just below the door).
  - Surfaces are the existing `GroundType` values (lawn, gravel, soil, paving). The default is paving.
- **Rules:** these are checked on draw and on every edit, and an edit that breaks them is refused with a message.
  - The outline must be a simple polygon.
  - It must lie inside the plot boundary. Touching the boundary is allowed.
  - It must not overlap another terrace. Sharing an edge or part of one is allowed.
- **Editing:** select a terrace by clicking it in the scene or in the terrace list. The panel then shows its name, height, surface, edge lengths (the same edge editor as the plot) and a Delete button. In the scene, the selected terrace shows corner handles that can be dragged, snapped to the snap step. Dragging previews live and is refused on release if the result breaks the rules.
- **Plot outline edits (decided by the user: terraces stay put):** terraces are stored in absolute plot coordinates and never move when the boundary or house edge changes.
  - If the house edge moves away from a patio, the strip of existing ground that opens up is shown as it is, with walls as derived.
  - An edge-length edit that would leave a terrace outside the plot is refused, with a message naming the terrace.
  - Redrawing the plot or "Apply rectangle" asks first if any terrace would end up outside the new outline: "This removes Patio and Terrace 2. Continue?". On yes, those terraces are removed. Terraces still inside are kept.

### 5.4 Retaining walls and steps (derived)
- **Walls:** for each terrace edge, compare the terrace height with the finished ground just outside that edge. "Just outside" means sampled with `heightAt` excluding this terrace, so it is the existing slope or a neighbouring terrace.
  - Where the difference is **5 cm or more**, draw a wall face from the lower to the higher surface. Because the slope varies along an edge, the wall height varies too: sample along the edge.
  - Walls are about 20 cm thick, with the top flush with the higher side, and plain stone-coloured.
  - Where two terraces share an edge, the wall is generated once, from the higher terrace.
  - Terrace edges get no wall along the stretch the **house wall covers**. Claude's call: elsewhere along that boundary edge, past the end of the house, walls are generated as usual.
- **Steps:** a terrace edge can hold one or more **flights**: `{ edgeIndex, offset along the edge (m), width (default 1.2 m) }`. They are added from the terrace's edge list ("Add steps"), with offset and width editable.
  - The flight replaces that stretch of wall.
  - Steps are built on the **lower side**, going away from the wall.
  - Number of steps = `ceil(drop / 0.18)`, rise = `drop / count` and going (tread depth) = 30 cm. The drop is measured at the flight's centre.
  - The panel shows "4 steps, 16.3 cm each".
  - If the drop is under 5 cm, no steps are drawn and the panel says so.
  - **When the terrace changes (Claude's call):** a flight is never deleted silently, and never blocks an edit.
    - If its edge gets shorter, its width and offset clamp to fit.
    - If the edge becomes shorter than 0.6 m, or the drop falls under 5 cm, the flight is kept but not drawn. Its row in the panel says why.
    - Changing the fall estimate is therefore never refused because of steps.
  - **What steps run into (Claude's call):** flights are not trimmed or refused in M2.
    - The drop is measured at the wall line only.
    - A flight that runs outside the plot or into another terrace still draws, with a warning on its panel row ("runs outside the plot", "runs into Terrace 2").
    - `heightAt` ignores steps in M2. `deriveEdges` returns each tread (position, size, height), so M3 can walk on them.
- Walls and steps are output by a pure function (for example `deriveEdges(design)`). It returns segments with start and end points, bottom and top heights along them, and their kind (wall or steps). The scene renders from this, and M3 uses it for collisions.

### 5.5 Height lookup and the ground mesh
- **`heightAt(x, z)`:** returns the terrace height if the point is inside a terrace, otherwise the existing plane. It is pure and takes the design data.
- **Mesh in M2:** every surface in M2 is flat or planar, so the ground is drawn **exactly** rather than from grid cells:
  - each terrace is a flat polygon at its height in its surface colour.
  - the remaining ground is the plot polygon with the terraces as holes, triangulated, with each vertex's Y set from the existing plane. It is drawn in the plot's ground type colour.
  - wall and step meshes come from `deriveEdges`.
  This gives crisp edges and meets the anti-goal.
- **The 10 cm grid** is not needed for anything in M2. `heightAt` is cheap with a handful of terraces. **Builder's call (Claude's proposal):** don't build the grid in M2. Introduce it as a cache of `heightAt` when a non-planar layer arrives (ponds in M6, or spot nudges), or if profiling shows `heightAt` is too slow. The data model doesn't change either way.
- **Outside the plot:** the surrounding "muted land" follows the existing plane, extended, so the plot doesn't float above or sink below it on a slope.
- **The M1 grid overlay** (1 m lines at y = 0) would cut through sloped ground. Show it only in top view, or draw it just above `heightAt`. Builder's call; top view only is the simpler choice.

### 5.6 House
- **Data:** `{ edgeIndex, offset (from the edge's start, m), width, depth, height, openings[] }`.
  - **Defaults:** the longest boundary edge (lowest-numbered on a tie), width = the full edge length, offset 0, depth 8 m, height 5.5 m.
  - The house sits **outside** the plot, against that boundary edge. Its garden-facing wall lies on the edge.
- **Openings** sit on the garden-facing wall: `{ kind: 'door' | 'window', offset along the wall (m, from the left as seen from the garden), width, height, sill (windows) }`.
  - Default back door: 0.9 × 2.1 m, centred.
  - Default windows: two, 1.2 × 1.2 m, sill 0.9 m, one either side of the door.
  - Openings must fit within the wall and must not overlap; an edit that breaks this is refused.
  - Exactly one opening is the back door. It can be moved but not deleted, because it defines Y = 0.
- **Rendering:**
  - The house is a plain low-poly box from just below the lowest finished ground along its wall (existing ground or any terrace against it, Claude's call) up to `height`.
  - Openings are drawn as inset dark panels with a light frame, with no real holes. The door's bottom edge is at Y = 0.
  - A single flat top, light render colour. It casts and receives shadows.
- **Panel:** a **House** section with a choice of edge (Edge 1…n, matching the plot's edge list), width, offset, depth, height, and an openings list (add window, edit offset, width, height and sill, delete windows).
- **Plot edits and the house:**
  - If the house's edge gets shorter, the house width and offset clamp to fit, and openings that no longer fit move inwards. If they still can't fit, the edit is refused.
  - Redrawing the plot or "Apply rectangle" resets the house to the longest edge (lowest-numbered on a tie), full width, keeping its depth, height and openings if they fit; otherwise default openings.
  - *Changed in the final review (2026-12-07):* the default house edge was edge 0. It moved to the longest edge so that a short first edge (a chamfered corner, say) can never leave the house with no room for its door. One side effect: a rectangle whose length is greater than its width puts the house on a side edge, so the fall runs across the plot.
  - The house edge also sets the **direction of the fall** (5.2).

### 5.7 Panel and toolbar
- The right panel is split into **Plot**, **Ground** and **House** sections or tabs. Builder's call; tabs keep the panel short.
- **Ground** contains: ground at the house, fall towards the back, the terrace list (name, height, surface), "Draw terrace", and the selected terrace's editor including its edges, walls or steps and flights.
- The toolbar gets "Draw terrace" next to "Draw plot". Only one drawing mode is active at a time.

### 5.8 State shape (for M4 undo and M8 save)
- Keep the **design data** (boundary, ground type, existing ground, terraces, house) separate from **UI state** (mode, view, draft, selection, snap). M4 can then snapshot just the design, and M8 can save it as JSON as it is.
- The design data is plain JSON-serialisable: no class instances or Three.js objects.
- Builder's call: whether that means one design store plus one UI store, or one store with a `design` sub-object.

## 6. Testing
- **Vitest (written first):**
  - `heightAt`: flat, sloped, inside or outside a terrace, rising (negative) fall.
  - The existing-plane direction for each house edge.
  - Terrace validation: inside the plot, overlaps, shared edges.
  - `deriveEdges`: wall heights on a sloping edge, under 5 cm gives no wall, shared edge generated once, house edge gives no wall, step count and rise.
  - House clamping when the edge changes, and opening validation.
  - Refusal of edge edits that would orphan a terrace, and the list of terraces a redraw would remove.
- **Playwright e2e:**
  - Set a 60 cm fall.
  - Draw a patio against the house and set it to −15 cm.
  - The panel shows walls and step info.
  - Add a flight of steps and see "N steps, X cm each".
  - Edit a plot edge so it would cut off the patio, and see a refusal message. Apply a smaller rectangle, and see the confirmation naming the patio.
  - Change the house width and door position.
  Expose counts and values through `data-testid`s in the panel, as M1 does.

## 7. Left to the builder
- Exact component and file layout, following `PLAN.md` section 5 (for example `terrain/`, `house/`, and the `scene/` components).
- Visual details: colours, wall coping, handle size (bear in mind the M1 note that handles are small on large plots), and top-view height labels on terraces (nice to have).
- The triangulation method for the ground with holes. Three's `ShapeGeometry` with holes then setting Y per vertex is one option.
- Tabs versus sections, and the store split (5.7, 5.8).
- Whether to build the grid cache now (5.5).
