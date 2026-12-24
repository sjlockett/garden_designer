# Milestone 5 part (c): Fences, walls and hedging (design)

**Status:** approved in conversation (2026-12-24). "*My call*" marks details filled in afterwards by the builder.
**Builds on:** `2026-12-14-catalogue-design.md`, `2026-12-24-drawn-areas-design.md`.

## 1. Intent and why

The owners are designing the garden of a new-build house. Fences, walls and hedges enclose and divide it, so they decide how private it feels and how you move through it. This part completes the catalogue (Milestone 5).

## 2. What was agreed

The Objects tab gains **Boundaries**: Fence, Garden wall, Hedge. Click points along the line and press Enter to finish; clicking the first point closes a loop. Select, move, reshape, duplicate, delete and undo work as for areas.

| | Default | Editable |
|---|---|---|
| Fence | 1.8 m high, panels | height 0.3–2.5 m, style |
| Garden wall | 1 m high, 0.2 m thick, brick | height 0.3–2.5 m, thickness 0.1–0.4 m |
| Hedge | 1.2 m high, 0.6 m wide | height 0.3–4 m, width 0.3–2 m |

1. **Fence styles:** solid panels with posts every 1.8 m, and a picket fence that starts at 0.9 m high.
2. **Slopes:** fences and walls go down in level steps, a section at a time. Hedges follow the slope smoothly.
3. **Terraces:** lines may cross terrace edges, but not a flight of steps.
4. **Plot boundary:** a line drawn along the boundary sits just inside it, with its whole thickness in the garden.
5. **Overlaps:** lines may cross each other, beds, paths and decking. They keep off furniture, buildings and plant centres, and those keep off lines.
6. **No gates** yet. Leave a gap between two lines.
7. **Walking:** fences and walls always block. Hedges block from 0.6 m high, over 70% of their width, as plants do.

## 3. Non-goals

Gates, curves, joining separate lines, other materials, and dragging in the scene to change height.

**Anti-goals:** gaps under a line on a slope; a line poking through the plot boundary along its length; slower object editing.

## 4. Approaches

1. **A separate `lines` list (chosen).** Points plus sizes. Everything else (footprint, sections, looks) is derived.
2. **Lines as thin areas:** both sides of every fence would have to be drawn, and beds' level rule would forbid terrace edges.
3. **One object per fence panel:** reuses items, but a boundary becomes dozens of things to place and move.

## 5. Details

- **Data:** `Line = { id, name, points, closed }` plus `fence { style, height }`, `wall { height, thickness }` or `hedge { height, width }`. Ids `l1`, `l2`…; names "Fence 1", "Garden wall 1", "Hedge 1".
- **Footprint:** one rectangle per segment, lengthened at corners so the outer edges meet. Fences count as 0.1 m thick (the posts). A diagonal line that ends on the boundary may overhang by a few centimetres at its end (*my call*).
- **Heights (*my calls*):** a segment is split where the ground changes level, then into equal sections of at most 1.8 m. Each section's height is measured from its highest ground, and its foot reaches its lowest. Lines stand on decking. Hedges root in a raised bed's soil. Fences and walls ignore raised beds, so a boundary fence keeps its height behind a bed.
- **Changing style** keeps a typed height, but swaps one style's default height for the other's (*my call*).
- **Edge lengths:** typing one slides the following points along, as for the plot.
- **After a terrain change:** if steps are added under a line, it gets the warning tint and message, and may be edited if that is no worse. A plot change that strands a line is refused, or asks first.
- **Selection:** the selected line is tinted, as objects are. Only a selected line can be dragged.
- **Speed:** each line is one mesh pair, rebuilt only when it or the ground changes. The stress garden gains 6 lines, including a fence round three sides.

## 6. Testing

Unit tests for footprints (corners, along the boundary), sections on slopes and terraces, each rule, walk blocking and the store actions; component tests for the buttons and fields; end-to-end tests for drawing each kind, looping, moving, refusing steps and walking into a fence. Looks are checked by eye on a slope with a terrace.
