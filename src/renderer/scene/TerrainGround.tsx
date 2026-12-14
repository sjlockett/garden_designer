import { useEffect, useMemo } from 'react'
import { Shape, Vector2 } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import type { Point } from '../plot/geometry'
import { usePlotStore, type GroundType } from '../state/plotStore'
import { heightAt } from '../terrain/height'
import type { Terrace } from '../terrain/types'
import { TERRAIN_SURFACE } from './pickSurface'
import { buildGroundGeometry, buildOutsideGeometry } from './terrainMesh'
import { useTerrain } from './useDesign'

export const GROUND_COLOURS: Record<GroundType, string> = {
  lawn: '#6fa84f',
  gravel: '#b9b3a6',
  soil: '#7a5a3c',
  paving: '#a7a29a'
}

const SELECTED_COLOUR = '#f28c28'
const TERRACE_LIFT = 0.005

/** Closed outline as [x, y, z] points for drei's Line. */
export function outlinePoints(poly: Point[], y: number): [number, number, number][] {
  return [...poly, poly[0]].map((p) => [p.x, y, p.z])
}

function TerraceTop({ terrace, selected }: { terrace: Terrace; selected: boolean }) {
  const selectTerrace = usePlotStore((s) => s.selectTerrace)
  // Shape lives in the XY plane; rotating -90° about X maps (x, y) → (x, 0, -y), so y = -z.
  const shape = useMemo(() => new Shape(terrace.outline.map((p) => new Vector2(p.x, -p.z))), [terrace.outline])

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

/** The plot: sloped ground with terrace holes, terrace tops, outline, and muted land outside. */
export function TerrainGround() {
  const design = useTerrain()
  const selectedTerraceId = usePlotStore((s) => s.selectedTerraceId)

  const selectTerrace = usePlotStore((s) => s.selectTerrace)
  /** Clicking empty ground in select mode deselects the terrace. */
  const clearSelection = (e: ThreeEvent<MouseEvent>): void => {
    if (e.delta > 4 || usePlotStore.getState().mode !== 'select' || usePlotStore.getState().view === 'walk') return
    selectTerrace(null)
  }

  const ground = useMemo(() => buildGroundGeometry(design), [design])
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
        <TerraceTop key={t.id} terrace={t} selected={t.id === selectedTerraceId} />
      ))}

      <Line points={outline} color="#2b3a22" lineWidth={2.5} />
    </group>
  )
}
