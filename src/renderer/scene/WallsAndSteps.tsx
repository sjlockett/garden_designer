import { useMemo } from 'react'
import { deriveEdges, type FlightInfo, type WallRun } from '../terrain/edges'
import { inwardNormal } from '../plot/geometry'
import type { Design } from '../terrain/types'
import { buildWallGeometry } from './terrainMesh'
import { useDesign } from './useDesign'

const WALL_COLOUR = '#9c958a'
const STEP_COLOUR = '#b4ada2'

function Wall({ run, design }: { run: WallRun; design: Design }) {
  const geometry = useMemo(() => {
    const terrace = design.terraces.find((t) => t.id === run.terraceId)
    if (terrace === undefined) return null
    const inward = inwardNormal(terrace.outline, run.edgeIndex)
    // 'outside' is lower: the terrace (inward) side is the higher one.
    const higher = run.lowerSide === 'outside' ? inward : { x: -inward.x + 0, z: -inward.z + 0 }
    return buildWallGeometry(run, higher)
  }, [run, design])
  if (geometry === null) return null
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={WALL_COLOUR} side={2} />
    </mesh>
  )
}

function Flight({ flight }: { flight: FlightInfo }) {
  if (!flight.drawn || flight.treads.length === 0) return null
  // Treads are solid blocks from the lowest ground level up to each tread's top.
  const floor = flight.treads[0].height + flight.rise - flight.drop
  return (
    <>
      {flight.treads.map((t, i) => {
        const height = t.height - floor
        return (
          <mesh
            key={i}
            position={[t.centre.x, floor + height / 2, t.centre.z]}
            rotation-y={Math.atan2(-t.along.z, t.along.x)}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[t.width, height, t.depth]} />
            <meshStandardMaterial color={STEP_COLOUR} />
          </mesh>
        )
      })}
    </>
  )
}

/** Retaining walls and step flights derived from the terraces. */
export function WallsAndSteps() {
  const design = useDesign()
  const { walls, flights } = useMemo(() => deriveEdges(design), [design])
  return (
    <group>
      {walls.map((run, i) => (
        <Wall key={`${run.terraceId}-${run.edgeIndex}-${i}`} run={run} design={design} />
      ))}
      {flights.map((f) => (
        <Flight key={`${f.terraceId}-${f.flightId}`} flight={f} />
      ))}
    </group>
  )
}
