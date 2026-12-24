# Milestone 5 part (b): Drawn areas (design)

**Status:** approved by the user (2026-12-24).
**Builds on:** `2026-12-14-catalogue-design.md` (sections 2, 3 and 6), the terrace drawing tools (`scene/DrawOutlineTool.tsx`, `scene/TerraceHandles.tsx`), the placement rules (`objects/placement.ts`), walking (`walk/ground.ts`, `walk/obstacles.ts`) and the store (`state/plotStore.ts`).

"*My call*" marks a choice made by the builder of this design, not by the user.

## 1. Intent and why

The owners are designing the garden of a new-build house before moving in. They can already shape the ground and place plants, furniture and buildings. Part (b) adds the shapes that divide a garden up: beds to plant in, and the paths, gravel and decking you walk on. They can then see how much planting space there is and how it feels to walk between the beds.

## 2. What was agreed

The outline (2026-12-14):
- Beds are drawn outlines, either raised (timber, brick or sleeper, with a height) or ground-level borders. Plants may stand in beds.
- Paths, gravel and decking are drawn outlines.
- They are drawn with the terrace drawing tool and reshaped by dragging corners.
- Raised beds block the walker and borders don't.

The details (2026-12-24):
1. Each area sits wholly on one terrace or wholly on the open slope. It can't cross a terrace edge, wall or steps.
2. Beds can't overlap any other area. Paths, gravel and decking can overlap each other, with the most recently drawn on top. (Section 5.4 has one exception for decking.)
3. The top of a raised bed is level, and its sides reach down to the ground.
4. Decking is level, with its sides filled down to the ground. This replaces "follows the slope" in the outline.
5. Raised beds default to 0.4 m high. Paths are free outlines, not a line with a width.

## 3. Goals, non-goals, anti-goals

**Goals**
- Draw, select, move, reshape, duplicate, rename, delete and undo each of the five kinds of area.
- Plants, furniture, structures and the walker stand on the finished surface: soil in a raised bed, boards on a deck.
- The performance target still holds: 60 fps, and an edit under 10 ms.

**Non-goals**
- Curved edges (Phase 2).
- Steps or railings for decking, and a choice of deck height.
- Drawing a path as a centre line with a width.
- Changing the drawing order after the fact, or turning one kind of area into another.
- Area and volume readouts (M7), ponds (M6), and fences, walls and hedging (part c).

**Anti-goals**
- Surfaces that flicker against the ground or each other, or that cut into the slope.
- Plants left floating or buried when a bed is added, moved, resized or deleted.
- Existing terrace, object, undo or walk behaviour changing.

## 4. Approaches

1. **A separate list of areas in the design (chosen, *my call*).** `Design` gains `areas: Area[]`, beside `terraces` and `objects`. Areas have an outline and a drawing order, and no position or rotation. The outline drawing and corner handles are shared with terraces. *Trade-off:* the store gains a third kind of selection, and "what is the ground here?" needs one extra step.
2. **Areas as another kind of garden object.** This would reuse selection, duplicate and delete. But every object has a single position, and placing, dragging, instancing and the free-spot search all rely on it. Each would need an outline special case.
3. **Areas as a kind of terrace.** Raised beds and decks are level, like terraces. But terraces cut holes in the ground, create retaining walls and can't overlap, none of which fits a path or a border.

## 5. The design

### 5.1 Data

```ts
type AreaType = 'raised-bed' | 'border' | 'path' | 'gravel' | 'decking'
type BedMaterial = 'timber' | 'brick' | 'sleeper'
type AreaBase = { id: string; name: string; outline: Point[] }
type Area =
  | (AreaBase & { type: 'raised-bed'; height: number; material: BedMaterial })
  | (AreaBase & { type: Exclude<AreaType, 'raised-bed'> })
```

- `areas` is in drawing order: later entries are drawn on top.
- Ids use a new counter, `a1`, `a2` and so on, which `loadDesign` moves past the loaded ids.
- Names are "{Type} {n}" with the lowest free number, for example "Raised bed 1".
- Raised bed height: default 0.4 m, allowed 0.15–1 m. Material: default timber (*my calls*).
- `areas` joins the undo snapshot and the change checks.

### 5.2 Drawing and editing

The catalogue gains two groups:

```
 Structures
   [Shed] [Greenhouse] [Summerhouse] [Pergola]
 Beds
   [Raised bed] [Border]
 Landscaping
   [Path] [Gravel] [Decking]
 ─────────────
 Selected: Raised bed 1
 Name      [Raised bed 1]
 Height    [0.40 m]
 Material  [Timber v]
 Edges     [2.00 m] [1.00 m] [2.00 m] [1.00 m]
 [Duplicate] [Delete]
```

- **Draw:** click a button, then click the corners. Closing, Enter, Backspace and Esc work as for a terrace. The finished area is selected and drawing stops, as for a terrace. Clicking the pressed button again cancels.
- These buttons can't be dragged onto the ground, because there is no outline to drop. The tooltip says "Click, then draw the outline".
- **Refused outline:** the drawing stays open with a message, as for a terrace.
- **Select:** click the area in select mode. Terrace, object and area selections are exclusive. An object standing on an area is picked first.
- **Reshape:** drag a corner, or type an edge length. A refused shape springs back with a message.
- **Move (*my call*):** select the area, then drag it, snapped to the grid. An unselected area doesn't catch the drag, so you can still turn the view from a large path or deck. It commits once on release, and Esc cancels.
  - **Plants inside a bed move with it**, in the same undo step. If a plant would land somewhere it isn't allowed, the whole move is refused.
  - Nothing moves with a path, gravel or decking.
- **Duplicate:** copies the area to the nearest free spot, without its plants (*my call*).
- **Delete:** removes the area only. Anything on it drops to the ground below. The Delete key and Ctrl+D work as for objects.

### 5.3 Heights

An area's **level** is the terrace that contains it, or the open slope. Height must be read from that level, not from `heightAt` at each corner: on a shared terrace edge `heightAt` returns the highest terrace, which may be the neighbour. The open slope is a single flat plane, so the highest ground under an area is always at one of its corners.

| Area | Surface | Sides |
|---|---|---|
| Border, path, gravel | on the ground, following the slope | none |
| Decking | level, 0.1 m above the highest ground under it (*my call*) | boards down to the ground |
| Raised bed | rim level at its height above the highest ground; soil 5 cm below the rim (*my call*) | bed material down to the ground |

One shared "finished ground" function gives the height at a point: the top of the terrain, step treads, bed soil and deck boards. Plants, items and the walker all use it, so changing an area moves whatever stands there. Placement previews and object drags also pick points on bed soil and deck boards.

### 5.4 Placement rules

**An area** must:
- be a valid outline inside the plot;
- sit on one level: wholly within one terrace, or overlapping none. It may run right up to a terrace edge, including over the top of a retaining wall on its own level (*my call*);
- keep off steps;
- not overlap another area if either one is a bed;
- for a raised bed, keep off the solid parts of furniture and structures. Existing plants under a new bed are fine and rise into it.

**Decking against paths and gravel:** decking is raised, so it always shows above a path or gravel it overlaps, whichever was drawn last. "Most recently drawn on top" applies between paths and gravel. Between two decks the higher one shows, and the later one if they are equal.

**Objects:**
- Plants may stand on any area. Their existing rules are unchanged.
- Furniture and structures may stand on paths, gravel, decking and borders (*my call*), but not in a raised bed. The message is "That spot is in a raised bed."

**After a terrain change:**
- If a terrace is drawn or reshaped, or steps are added, so that an area no longer sits on one level or is on steps, the change still goes ahead, as for objects. The area gets the warning tint and the existing "Now in the way…" message names it.
- Until it is fixed, a flagged area is drawn level at the highest ground under it, so it stays visible and clickable (*my call*).
- A flagged area may be edited if that adds no new kind of conflict (the "no worse" rule).
- A plot change that would leave an area outside is refused, or asks first, exactly as for terraces and objects.

### 5.5 Walk mode

- A raised bed's outline blocks the walker.
- The walker steps up onto decking. A deck edge blocks where its top is more than 0.25 m above the ground beside it (*my call*, about one tall step). The highest side is only 0.1 m up, so there is normally a way on.
- Borders, paths and gravel don't affect walking.
- The walk start spot must not be inside a raised bed.

### 5.6 Looks and speed

- Soil for beds; a visible rim for raised beds (thin boards for timber, courses for brick, chunky for sleepers); pale paving for paths; gravel as the existing ground colour; boards for decking. All low-poly, matching the present style.
- Flat areas must not flicker against the ground or each other in the orbit, top or walk view.
- Each area is its own mesh, rebuilt only when that area or the terrain changes. Gardens have tens of areas, not thousands.
- The performance garden gains 40 mixed areas, with some of its plants in beds. The limits stay the same.

## 6. Testing

- **Unit:** each rule in 5.4; heights on slopes, terraces and shared terrace edges; finished ground on beds and decks; walk blocking at bed and deck edges; moving a bed with its plants; undo; id seeding.
- **Component:** the new catalogue groups (click to draw, click again to cancel, not draggable) and the fields for each type.
- **End to end:** draw one of each; reshape and move a bed holding a plant, then undo; refuse an outline crossing a terrace edge; walk into a raised bed (blocked) and onto a deck (raised).
- **By eye:** flicker and overlaps in all three views, on a slope and on a terrace.

## 7. Left to the builder

- Exact colours, board sizes and rim thickness.
- How flat surfaces are kept from flickering (small lifts, polygon offset or drawing order).
- How the terrace drawing and handle code is shared, and test id names.
