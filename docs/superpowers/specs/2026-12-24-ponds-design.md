# Milestone 6: Ponds (design)

**Status:** approved in conversation (2026-12-24). "*My call*" marks details filled in afterwards by the builder.
**Builds on:** `2026-12-24-drawn-areas-design.md`, `2026-12-24-lines-design.md`.

## 1. Intent and why

The owners want to see how a pond would sit in their garden: its size, how it meets a slope, and what it looks like from the patio. It must read as a real hole with water in it.

## 2. What was agreed

The Objects tab gains **Water**: Pond (drawn as an outline), Reeds and Water lily (placed). Editing works as for areas.

| | Default | Editable |
|---|---|---|
| Depth | 0.6 m | 0.2–1.5 m |
| Edging | Stone, 0.3 m wide | stone, decking (0.5 m) or liner (0.1 m) |

1. **Sides:** a shelf 0.3 m wide, 0.25 m below the ground, then steep sides. Skipped where a pond is under 0.4 m deep or too narrow; the sides are then upright.
2. **Slopes:** level water, 5 cm below the lowest edge. A pond, with its edging, is on one terrace or on the open slope, off steps and retaining walls.
3. **Overlaps:** only decking may cover a pond. Everything else keeps off the pond and its edging.
4. **Pond plants:** reeds and lilies go only in ponds, other plants never do. They move with their pond.
5. **Walking:** the water's edge blocks. Edging and decking over water can be walked on.
6. **Straight edges.** Curves stay in Phase 2.

## 3. Non-goals

Curves, fountains, streams, fish, raised ponds, moving water.

**Anti-goals:** grass or terrace showing through the water; furniture floating over a pond unnoticed; slower object editing.

## 4. Approaches

1. **A `ponds` list, with the ground mesh cut open inside each outline (chosen).** Exact edges, no height grid.
2. **A 10 cm height grid:** jagged pond edges, and a rebuild for every change.
3. **A pond as a drawn area:** no hole, and areas' rules differ in most respects.

## 5. Details (*my calls*)

- **Data:** `Pond = { id, name, outline, depth, edging }`, ids `o1`…; `Ground` includes ponds. Depth is measured from the lowest edge.
- **Edging** lies outside the drawn outline. An outline with a gap too narrow for its edging is refused.
- **On a deck over water**, items, plants, fences, walls and hedges are allowed when wholly on one deck.
- **Taking a deck away** leaves what stood on it over water: it gets the warning tint and a notice ("Now over water: Chair 1.").
- **Reeds** need water at most 0.4 m deep. Lilies float at the water level.
- **Editing a pond** is refused if it would leave one of its plants dry or too deep. **Deleting a pond** deletes its plants too, in one undo step.
- **After a terrain change** that leaves a pond across a terrace edge, on a wall or on steps, it is not dug: it is drawn as a flat warning-tinted shape until moved.
- **Stress garden:** gains 3 ponds.

## 6. Testing

Unit tests for the profile, heights, each rule, walking (edge, jetty), holes in the ground and the store; component tests for the panel; end-to-end tests for drawing, planting, moving, refusal and walking. Looks are checked by eye on a slope and on a terrace.
