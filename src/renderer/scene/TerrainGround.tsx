import { useEffect, useMemo } from 'react'
import { Path, Shape, Vector2 } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import type { Point } from '../plot/geometry'
import { usePlotStore, type GroundType } from '../state/plotStore'
import { pondShapesFor } from '../ponds/shape'
import { heightAt } from '../terrain/height'
import type { Terrace } from '../terrain/types'
import { TERRAIN_SURFACE } from './pickSurface'
import { buildGroundGeometry, buildOutsideGeometry } from './terrainMesh'
import { useEdges, useTerrain } from './useDesign'

export const GROUND_COLOURS: Record<GroundType, string> = {
  lawn: '#6fa84f',
  gravel: '#b9b3a6',
  soil: '#7a5a3c',
  paving: '#a7a29a'
}

const SELECTED_COLOUR = '#f28c28'
const TERRACE_LIFT = 0.005
const NO_PONDS: Point[][] = []

/** Closed outline as [x, y, z] points for drei's Line. */
export function outlinePoints(poly: Point[], y: number): [number, number, number][] {
  return [...poly, poly[0]].map((p) => [p.x, y, p.z])
}

/** `ponds` are the outlines of the ponds dug into the terrace. */
function TerraceTop({ terrace, ponds, selected }: { terrace: Terrace; ponds: Point[][]; selected: boolean }) {
  const selectTerrace = usePlotStore((s) => s.selectTerrace)
  // Shape lives in the XY plane; rotating -90° about X maps (x, y) → (x, 0, -y), so y = -z.
  const shape = useMemo(() => {
    const flat = (poly: Point[]) => poly.map((p) => new Vector2(p.x, -p.z))
    const s = new Shape(flat(terrace.outline))
    s.holes = ponds.map((o) => new Path(flat(o)))
    return s
  }, [terrace.outline, ponds])

  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    if (e.delta > 4 || usePlotStore.getState().mode !== 'select' || usePlotStore.getState().view === 'walk') return
    e.stopPropagation()
    selectTerrace(terrace.id)
  }

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={terrace.height + TERRACE_LIFT} receiveShadow castShadow onClick={onClick} userData={TERRAIN_SURFACE}>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color={GROUND_COLOURS[terrace.surface]} />
      </mesh>
      {selected && <Line points={outlinePoints(terrace.outline, terrace.height + 0.02)} color={SELECTED_COLOUR} lineWidth={3} />}
    </group>
  )
}

/** The plot: sloped ground with holes for terraces and ponds, terrace tops, outline, and muted land outside. */
export function TerrainGround() {
  const design = useTerrain()
  const selectedTerraceId = usePlotStore((s) => s.selectedTerraceId)

  const selectTerrace = usePlotStore((s) => s.selectTerrace)
  /** Clicking empty ground in select mode deselects the terrace. */
  const clearSelection = (e: ThreeEvent<MouseEvent>): void => {
    if (e.delta > 4 || usePlotStore.getState().mode !== 'select' || usePlotStore.getState().view === 'walk') return
    selectTerrace(null)
  }

  const ponds = usePlotStore((s) => s.ponds)
  const edges = useEdges()
  /** The outlines of the dug ponds, by the terrace they are in (null for the open slope). */
  const holes = useMemo(() => {
    const byTerrace = new Map<string | null, Point[][]>()
    for (const s of pondShapesFor({ ...design, ponds }, edges)) {
      if (!s.flagged) byTerrace.set(s.terraceId, [...(byTerrace.get(s.terraceId) ?? []), s.pond.outline])
    }
    return byTerrace
  }, [design, edges, ponds])
  const ground = useMemo(() => buildGroundGeometry(design, holes.get(null)), [design, holes])
  const outside = useMemo(() => buildOutsideGeometry(design), [design])
  useEffect(() => () => ground.dispose(), [ground])
  useEffect(() => () => outside.dispose(), [outside])
  const outline = useMemo(
    () => [...design.boundary, design.boundary[0]].map((p): [number, number, number] => [p.x, heightAt(design, p) + 0.01, p.z]),
    [design]
  )

  return (
    <group>
      <mesh geometry={outside} receiveShadow onClick={clearSelection}>
        <meshStandardMaterial color="#8a9a78" />
      </mesh>

      <mesh geometry={ground} receiveShadow castShadow onClick={clearSelection} userData={TERRAIN_SURFACE}>
        <meshStandardMaterial color={GROUND_COLOURS[design.groundType]} />
      </mesh>

      {design.terraces.map((t) => (
        <TerraceTop key={t.id} terrace={t} ponds={holes.get(t.id) ?? NO_PONDS} selected={t.id === selectedTerraceId} />
      ))}

      <Line points={outline} color="#2b3a22" lineWidth={2.5} />
    </group>
  )
}
