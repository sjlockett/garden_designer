# Milestone 3: Walk mode (design)

**Status:** draft for review (2026-12-08)
**Builds on:** `PLAN.md` (section 4 "MVP 2. Camera modes", section 6 "Milestone 3"), the Milestone 2 design (`docs/superpowers/specs/2026-12-07-terrain-house-design.md`) and its code: `terrain/height.ts`, `terrain/edges.ts`, `house/house.ts`, `scene/CameraRig.tsx`, `state/plotStore.ts`.

## 1. Intent and why

The owners are designing a garden for a new-build house they haven't moved into yet. The orbit and top views show the layout, but not how it feels to stand in it: how big the patio is, how deep the step down to the lawn feels, and what you see from the back door. Walk mode lets them stand in the design at eye height and walk around it, the way they will once they move in.

It has to feel like a real garden. You follow the slope, you can't walk through retaining walls, and you change level only by the steps. If the design has no way down from the patio, walk mode should make that obvious, because the real garden would have the same problem.

## 2. Goals, non-goals, anti-goals

**Goals**
- A first-person walk mode, entered from the toolbar or a key, and left with Esc.
- Eye height is 1.65 m above the finished ground, following slopes, terraces and steps.
- You can't leave the plot, walk into the house, or cross a retaining wall in either direction. Steps are the only way between levels.
- Movement slides along whatever you hit rather than stopping dead.
- Collision and ground-height logic is pure, tested code built on the M2 derived data, so M4–5 can add placed objects as extra obstacles.

**Non-goals (later milestones or not planned)**
- Collisions with placed objects. They arrive in M4–5 as each type does.
- Walking through doors or into the house (it has no interior).
- Jumping, crouching, falling, head bob, footstep sounds.
- Settings for eye height, speed or mouse sensitivity.
- Touch or gamepad controls.

**Anti-goals (would be a failure even if it works)**
- Getting stuck in or snagged on corners, or slipping through a wall when walking fast or when the frame rate dips.
- Jerky height changes: popping up a step or juddering on a slope.
- Walking a different garden from the one drawn: a wall that blocks where none is drawn, or a gap in a wall where it is drawn.
- Losing the user's place: leaving walk mode should return to the view they had, not reset the camera.

## 3. Behaviour (agreed in conversation)

### Getting in and out
- A **Walk** button in the toolbar, and the shortcut **W** (ignored while typing in a field, as the T shortcut is).
- You start **just outside the back door**, facing straight into the garden.
- The mouse pointer is locked for looking around. A small overlay shows the controls: "WASD / arrows to walk · Shift to hurry · Esc to leave".
- **Esc** leaves walk mode and returns to the view you came from (orbit or top).

### Moving
- **W A S D** or the **arrow keys** to walk at about **1.4 m/s**; **Shift** doubles it (about 2.8 m/s).
- Mouse to look around. Looking up and down stops just short of straight up and straight down.
- Eye height is **1.65 m** above the ground under you. On steps the height eases up or down rather than jumping tread by tread.

### What stops you
- The **plot boundary**.
- The **house**. It stands outside the plot on a boundary edge (M2), so the boundary already keeps you out of it.
- **Retaining walls**, both ways. A flight of steps cuts its wall, and you can pass there.
- Your body is a circle of **25 cm radius**, and you slide along whatever you touch.

## 4. Approaches

1. **A custom walker on the 2D plan (chosen).** Each frame: move on the flat plan, push the body circle out of any obstacle it overlaps, then set eye height from the ground-height function. Obstacles come from data the app already derives: boundary edges, and the retaining-wall runs from `deriveEdges()`, which already have gaps where flights cut them. No new libraries. It is small, fast and unit-testable, and it stays correct as terraces are edited because it reads the same derived data the walls are drawn from. M4–5 objects add their footprints as more obstacles. *Trade-off:* it only understands walls on a plan. Walking under or over things (a bridge, a pergola roof) would need extending.
2. **A physics engine (Rapier via `@react-three/rapier`).** It handles any 3D shape and could do jumping or falling. But it is a large WebAssembly dependency, its colliders must be rebuilt on every design change, it is harder to test, and it can feel floaty on steps unless tuned. Overkill for walking on the ground and not going through walls.
3. **Ray-casting against the rendered meshes (three-mesh-bvh).** No separate collision data. But collisions become tied to how things look: decorative geometry would block you and gaps between meshes would let you through. Slower and harder to test than option 1.

The user picked **option 1**.

## 5. Design

### 5.1 State
- `View` gains `'walk'`: `'orbit' | 'top' | 'walk'`.
- The store remembers the view walk mode was entered from (`walkReturnView`), and Esc restores it.
- Entering walk mode is refused while drawing a plot or terrace: the Walk button is disabled and W does nothing (*my call*; cancelling the drawing would throw away clicked corners).
- When you enter walk mode **from orbit**, the orbit camera's position and target are saved. Leaving walk mode restores them (*my call*, from the "don't reset the camera" anti-goal). This applies only on leaving walk mode: switching from top to orbit with T keeps today's behaviour (`OrbitRig` remounts at its fixed position). Entering from top view returns you to top view, re-fitted to the plot as it is now.
- **No editing while walking** (*my call*): while the view is `'walk'`, the toolbar and side panels are inert (for example with the HTML `inert` attribute) and the T shortcut is ignored. This holds even when the pointer is unlocked. The design therefore can't change mid-walk, so the walker never has to cope with a wall appearing on top of it. The only ways out are Esc, or a "Leave walk mode" button in the overlay.

### 5.2 Pure walker logic (new module, e.g. `renderer/walk/`)
All plan-space, no Three.js, fully unit-tested.

- **Obstacles** `walkObstacles(design, edges)`, built once per design change (memoised like `WallsAndSteps`):
  - each **plot boundary edge** as a segment. The walker must stay on the inside.
  - each **retaining-wall run** as its real footprint: the wall stands on the higher side of the terrace edge and is `WALL_THICKNESS` (20 cm) thick (see `wallHigherDir` / `buildWallGeometry`). Consecutive samples along a run give the run's segments.
  - The house needs no obstacle of its own (see 3). A unit test should pin this down: a point just past the house wall is outside the plot.
- **Move and slide** `moveWalker(pos, delta, obstacles, radius)`: move by `delta`, then push the circle out of any overlapping obstacle along the contact normal. Repeat a few times so inside corners settle. The movement is split into sub-steps no longer than about 10 cm, so a long frame (a dropped frame, a slow laptop) can't tunnel through a 20 cm wall. The frame time is clamped (about 0.1 s) so a stall doesn't fling the walker.
- **Ground under the walker** `walkGroundAt(design, edges, p)`: `heightAt(design, p)`, raised to the top of any step tread or riser whose footprint contains `p` (treads sit on the lower ground and `heightAt` doesn't know about them).
- **Eye height**: target = ground + 1.65 m. The camera's height eases towards the target (exponential, time constant about 0.1 s, *my call*), so steps feel smooth and slopes are followed with no visible lag.
- **Start position** `walkStart(design, edges)`: the centre of the door on the house wall, moved 0.5 m into the garden along the edge's inward normal, facing inward. If that spot overlaps an obstacle (for example a wall close to the door), step further inward in 10 cm increments up to 3 m. Failing that, use the nearest free point to the door found by a coarse search over the plot (*my call*). The aim is that entering never puts you inside a wall.

### 5.3 Scene and controls
- `CameraRig` gets a third rig, `WalkRig`: a perspective camera (FOV about 70°, near plane about 5 cm, *my calls*) with drei's `PointerLockControls` for mouse look, and a `useFrame` loop that reads held keys, calls `moveWalker`, and sets the camera position.
- Movement is relative to where you're looking, flattened to the ground plane (looking down doesn't slow you).
- Key state comes from `keydown`/`keyup` on the window, and is cleared when walk mode ends or the window loses focus, so a key isn't left "stuck down". The W press that entered walk mode doesn't start walking until it's released and pressed again (*my call*).
- **Pointer lock:** it's requested on entering. If the browser refuses or the lock is lost without Esc (for example after alt-tab), you stay in walk mode with the overlay saying "Click to look around", and clicking the canvas re-locks. Esc, and the lock being released by Esc, leave walk mode. (Chromium sends no key event for the Esc that releases pointer lock, so leaving has to be detected from `pointerlockchange`, with care to tell Esc apart from other losses of the lock. How to tell them apart is left to the builder, for example by checking whether the window still has focus.)
- While walking, hide the editing overlays (terrace corner handles, the drawing tool) and don't let canvas clicks select or deselect terraces.

### 5.4 UI
- Toolbar: a **Walk** button next to Top view, `data-testid="walk"`, with the title "Walk around (W)". It's disabled while drawing.
- An overlay on the canvas while walking: the controls hint. When the pointer isn't locked, it also shows the "Click to look around" prompt and a "Leave walk mode" button.
- The side panels stay visible but inert (see 5.1).

### 5.5 Testing
- **Unit (Vitest):** obstacles (boundary, wall runs, gaps at flights, no house obstacle needed); `moveWalker` (stopping at a wall, sliding along it at an angle, settling in an inside corner, not tunnelling at high speed or a long frame, both directions across a wall); `walkGroundAt` (slopes, terraces, treads); `walkStart` (normal case, a wall near the door, a terrace outside the door).
- **E2E (Playwright, Electron):** the Walk button and W enter walk mode, and the overlay shows. Holding a movement key moves the camera. Esc (or a test hook if pointer lock can't be driven in the test runner) returns to the previous view. Walk is disabled while drawing. Toolbar and panel controls (and T) do nothing while walking. Leaving walk mode to orbit restores the orbit camera. How to read the camera position from the test is left to the builder (for example a test-only hook on `window`).
- At the end of the milestone, launch the app so the user can walk their design.

## 6. Constraints
- Same stack and security model as before (`PLAN.md` section 2). No new runtime dependencies are needed: `PointerLockControls` comes from drei, which is already installed.
- 60 fps on a mid-range laptop. Obstacles are rebuilt only when the design changes, never per frame.
- All lengths are in metres (1 scene unit = 1 m).

## 7. Left to the builder
- Module and file names, and how the walker's frame loop is split between React and plain functions.
- The exact collision maths (circle against segments and thin rectangles) and how many settling iterations are needed.
- Mouse sensitivity, the exact pitch limits, and the overlay's look (in keeping with the existing toolbar styling).
- How the e2e test drives pointer lock and reads the camera position.

## 8. Known limitations (accepted)
- A flight narrower than the body (about 0.5 m plus clearance) can't be walked through. Flights default to 1.2 m.
- Steps have no side cheeks, so you can step onto a tread from the side, as with real open-sided steps.
- There's no limit on how steep a slope you can walk up.
- A terrace with no steps traps you if you start on it (for example the patio outside the door). This is intended: the real garden would have the same problem.
