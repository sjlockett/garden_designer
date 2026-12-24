# Milestone 7: Measure + properties

**Why:** check the design against the real garden: does the table fit, how wide is the gap, how long is that edge?
Approved in chat on 2026-12-24.

## What you can do
1. **Tape measure.** Measure (toolbar) or M, then click two points. The distance shows on the line between them and follows the mouse until the second click. A third click starts a new measurement. It works in the 3D and top views and stays while the camera moves or the view changes.
2. **Snapping.** Within a few pixels on screen, the tape catches corners first, then edges: plot, house, terraces, areas, ponds (water's edge and edging), fences, walls and hedges (their faces), furniture and structures, plus plant centres. Otherwise it measures exactly where you click; the grid is ignored.
3. **Heights.** The main figure is the level distance. A height difference of 0.5 cm or more is added: "3.20 m · 45 cm lower".
4. **Sizes on the selection.** Each edge of a selected area, pond, terrace or line has its length beside it, live while a corner is dragged. Furniture shows width and depth (or the diameter). An edge too short on screen for its label shows none.
5. **Gaps.** While furniture or a plant is dragged, a line on each of its four sides shows the distance to the first thing straight ahead.
6. **Side panel.** m² for areas, ponds and terraces; total length for lines; litres for ponds.

## Rules
- **Temporary:** one measurement, never saved and never an undo step. Esc clears it, and Esc again (or the button, or M) leaves the tool. Starting anything else also ends it.
- Refused while drawing (a half-drawn outline would be lost), walking, dragging or confirming a new boundary. Starting it clears the selection.
- **Gaps** are measured from the footprint's sides, over the full width of each side for furniture; for plants along the line through the centre, from the edge of the spread. They stop at: the plot boundary, solid parts of furniture and structures, fences, walls and hedges, retaining walls, steps, raised beds, pond edging, and plants 0.6 m or taller. Flat areas don't count. A thing the object overlaps is skipped, but a bed or pond it is wholly inside measures to its edge.
- **Litres** come from the drawn shape of the pond, filled to its water level, and are shown as "about". A pond that isn't dug shows none.

## Not included
Measuring in walk mode, angles, heights up walls or trees, keeping measurements.

## Approaches
- **Snapping in screen pixels** (chosen) works the same at any zoom and in both views. Snapping by metres on the ground would be too fussy far away and too greedy close up.
- **Tape as a mode in the store** (chosen), like placing. A local component state couldn't share Esc, Walk and the toolbar.
- **Labels as HTML** (chosen), as while drawing: sharp at any size, and there are few of them.

## Parts
`measure/` (no `three` or React): `tape.ts` (label text), `targets.ts` (what the tape can catch), `snap.ts` (screen-space snapping), `gaps.ts`. Scene: `MeasureTool.tsx`, `Dimensions.tsx`. Store: mode `measure`, `tape`.
