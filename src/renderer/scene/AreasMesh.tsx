import { memo, useEffect, useMemo, useRef } from 'react'
import type { BufferGeometry } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { areaBase, areaEdgeHeight, areaTop, type AreaBase } from '../areas/heights'
import type { Area, AreaType, BedMaterial } from '../areas/types'
import type { DerivedEdges } from '../terrain/edges'
import type { Terrain } from '../terrain/types'
import { movedOutline } from '../areas/areas'
import { moveAreaBy } from '../areas/rules'
import { areasInTheWayFor, edgesFor } from '../objects/derived'
import type { Point } from '../plot/geometry'
import { designOf, usePlotStore } from '../state/plotStore'
import { bandedSides, bedRim, deckLifts } from './areaMesh'
import { areaTexture, type PatternName } from './areaTextures'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { FLAGGED_COLOUR, INVALID_COLOUR, objectsInteractive } from './objectInteraction'
import { TERRAIN_SURFACE } from './pickSurface'
import { flatGeometry } from './terrainMesh'
import { useEdges, useGround, useTerrain } from './useDesign'
import { useShapeDrag, type ShapeFor } from './useShapeDrag'

const SURFACE: Record<AreaType, { colour: string; pattern: PatternName }> = {
  'raised-bed': { colour: '#6b4a31', pattern: 'soil' },
  border: { colour: '#7a5a3c', pattern: 'soil' },
  path: { colour: '#d3cbbb', pattern: 'slabs' },
  gravel: { colour: '#c4bcab', pattern: 'stones' },
  decking: { colour: '#b98a5a', pattern: 'boards' }
}
/** `band` is the height of a board or course on the bed's sides; `rim` is how thick its sides are. */
const BED_LOOKS: Record<BedMaterial, { colour: string; band: number; rim: number }> = {
  timber: { colour: '#b08a5c', band: 0.15, rim: 0.05 },
  brick: { colour: '#a8593f', band: 0.075, rim: 0.1 },
  sleeper: { colour: '#7d5f43', band: 0.2, rim: 0.15 }
}
const DECK_BAND = 0.15
const SELECTED_COLOUR = '#f28c28'
const OUTLINE_LIFT = 0.02
/** Areas that lie on the ground are drawn this far above it, clear of terrace tops and the tops of retaining walls. */
const FLAT_LIFT = 0.02

export function useDisposed(geometry: BufferGeometry | null): void {
  useEffect(() => () => geometry?.dispose(), [geometry])
}

/**
 * One area. Flat areas don't write depth and are drawn after everything solid in list order, so overlapping ones
 * never flicker and the later one shows.
 */
const AreaMesh = memo(function AreaMesh({ area, base, order, lift, flagged }: {
  area: Area
  base: AreaBase
  order: number
  lift: number
  flagged: boolean
}) {
  const top = areaTop(base, area)
  const surface = useMemo(
    () => flatGeometry(area.outline, [], top === null ? (p) => base.groundAt(p) + FLAT_LIFT : () => top + lift),
    [area.outline, base, top, lift]
  )
  const sides = useMemo(() => {
    if (top === null) return null
    if (area.type === 'raised-bed') return bandedSides(area.outline, base.highest + area.height, base.footAt, BED_LOOKS[area.material].band)
    return bandedSides(area.outline, top + lift, base.footAt, DECK_BAND)
  }, [area, base, top, lift])
  const rim = useMemo(
    () =>
      area.type === 'raised-bed' && top !== null
        ? bedRim(area.outline, base.highest + area.height, top, BED_LOOKS[area.material].rim)
        : null,
    [area, base, top]
  )
  useDisposed(surface)
  useDisposed(sides)
  useDisposed(rim)

  const { colour, pattern } = SURFACE[area.type]
  const solid = flagged ? FLAGGED_COLOUR : area.type === 'raised-bed' ? BED_LOOKS[area.material].colour : colour
  const flat = top === null
  const data = { areaId: area.id, areaOrder: order }
  return (
    <group>
      <mesh geometry={surface} receiveShadow castShadow={!flat} renderOrder={flat ? 1 + order : 0} userData={{ ...TERRAIN_SURFACE, ...data }}>
        <meshStandardMaterial
          color={flagged ? FLAGGED_COLOUR : colour}
          map={areaTexture(pattern)}
          depthWrite={!flat}
          polygonOffset={flat}
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {[sides, rim].map(
        (g, i) =>
          g !== null && (
            <mesh key={i} geometry={g} receiveShadow castShadow userData={i === 1 ? { ...TERRAIN_SURFACE, ...data } : data}>
              <meshStandardMaterial color={solid} vertexColors />
            </mesh>
          )
      )}
    </group>
  )
})

/** The area under the pointer: the nearest, or the last drawn of overlapping ones on the same surface. */
function pickedArea(e: ThreeEvent<MouseEvent>): string | null {
  let best: { id: string; order: number; distance: number } | null = null
  for (const hit of e.intersections) {
    const { areaId: id, areaOrder: order } = hit.object.userData as { areaId?: string; areaOrder?: number }
    if (id === undefined || order === undefined) continue
    if (best === null) best = { id, order, distance: hit.distance }
    else if (hit.distance - best.distance < 1e-3 && order > best.order) best = { id, order, distance: best.distance }
  }
  return best?.id ?? null
}

/** What each area stands on. An area keeps the same object until its outline or the terrain changes, so only it is redrawn. */
function useBases(areas: Area[], terrain: Terrain, edges: DerivedEdges): Map<string, AreaBase> {
  const last = useRef<{ terrain: Terrain; edges: DerivedEdges; made: Map<Area['outline'], AreaBase> } | null>(null)
  return useMemo(() => {
    const kept = last.current?.terrain === terrain && last.current.edges === edges ? last.current.made : null
    const made = new Map(areas.map((a) => [a.outline, kept?.get(a.outline) ?? areaBase(terrain, edges, a.outline)]))
    last.current = { terrain, edges, made }
    return new Map(areas.map((a) => [a.id, made.get(a.outline)!]))
  }, [areas, terrain, edges])
}

const GHOST_LIFT = 0.05

/** Dragging an area: only the selected one moves, so pressing on any other still turns the view. */
const areaDrag: ShapeFor = (s, id) => {
  const area = s.areas.find((a) => a.id === id)
  if (area === undefined || s.selectedAreaId !== id) return null
  const design = designOf(s)
  const edges = edgesFor(design)
  const base = areaBase(design, edges, area.outline)
  return {
    corner: area.outline[0],
    surface: (p: Point) => areaEdgeHeight(base, area, p),
    ghostAt(delta) {
      const outline = movedOutline(area.outline, delta)
      const moved = areaBase(design, edges, outline)
      return {
        points: [...outline, outline[0]].map((p) => [p.x, areaEdgeHeight(moved, area, p) + GHOST_LIFT, p.z]),
        valid: moveAreaBy(design, edges, area, delta).ok
      }
    },
    commit: (delta) => usePlotStore.getState().moveArea(id, delta)
  }
}

/** Every drawn area: click to select, then drag to move. */
export function AreasMesh() {
  const terrain = useTerrain()
  const ground = useGround()
  const edges = useEdges()
  const selectedId = usePlotStore((s) => s.selectedAreaId)
  const view = usePlotStore((s) => s.view)
  const { onShapePointerDown, ghost } = useShapeDrag(areaDrag)
  const { areas } = ground
  const flagged = useMemo(() => areasInTheWayFor(ground), [ground])
  const bases = useBases(areas, terrain, edges)
  const lifts = useMemo(() => deckLifts(areas, (a) => bases.get(a.id)!.highest), [areas, bases])
  const selected = view === 'walk' ? undefined : areas.find((a) => a.id === selectedId)

  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    const s = usePlotStore.getState()
    const id = pickedArea(e)
    if (id === null || e.delta > DRAG_THRESHOLD_PX || !objectsInteractive(s.mode, s.view)) return
    e.stopPropagation()
    s.selectArea(id)
  }

  return (
    <group>
      <group
        onClick={onClick}
        onPointerDown={(e) => {
          const id = pickedArea(e)
          if (id !== null) onShapePointerDown(id, e)
        }}
      >
        {areas.map((a, i) => (
          <AreaMesh key={a.id} area={a} base={bases.get(a.id)!} order={i} lift={lifts.get(a.id) ?? 0} flagged={flagged.has(a.id)} />
        ))}
      </group>
      {selected && (
        <Line
          points={[...selected.outline, selected.outline[0]].map((p): [number, number, number] => [
            p.x,
            areaEdgeHeight(bases.get(selected.id)!, selected, p) + FLAT_LIFT + OUTLINE_LIFT,
            p.z
          ])}
          color={SELECTED_COLOUR}
          lineWidth={3}
        />
      )}
      {ghost && <Line points={ghost.points} color={ghost.valid ? SELECTED_COLOUR : INVALID_COLOUR} lineWidth={3} dashed dashSize={0.2} gapSize={0.12} />}
    </group>
  )
}
