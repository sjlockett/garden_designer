import { useMemo } from 'react'
import { Shape, Vector2 } from 'three'
import { Line } from '@react-three/drei'
import type { Point } from '../plot/geometry'
import { usePlotStore, type GroundType } from '../state/plotStore'

export const GROUND_COLOURS: Record<GroundType, string> = {
  lawn: '#6fa84f',
  gravel: '#b9b3a6',
  soil: '#7a5a3c',
  paving: '#a7a29a'
}

/** Closed outline as [x, y, z] points for drei's Line. */
export function outlinePoints(poly: Point[], y: number): [number, number, number][] {
  return [...poly, poly[0]].map((p) => [p.x, y, p.z])
}

/** The garden plot: filled ground inside the boundary, an outline, and muted land outside. */
export function PlotGround() {
  const boundary = usePlotStore((s) => s.boundary)
  const groundType = usePlotStore((s) => s.groundType)

  // Shape lives in the XY plane; rotating -90° about X maps (x, y) → (x, 0, -y), so y = -z.
  const shape = useMemo(() => new Shape(boundary.map((p) => new Vector2(p.x, -p.z))), [boundary])

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#8a9a78" />
      </mesh>

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color={GROUND_COLOURS[groundType]} />
      </mesh>

      <Line points={outlinePoints(boundary, 0.01)} color="#2b3a22" lineWidth={2.5} />
    </group>
  )
}
