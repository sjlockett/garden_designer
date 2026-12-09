import { useEffect, useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { deriveEdges, wallHigherDir, type FlightInfo, type WallRun } from '../terrain/edges'
import type { Point } from '../plot/geometry'
import type { Design } from '../terrain/types'
import { usePlotStore } from '../state/plotStore'
import { buildWallGeometry } from './terrainMesh'
import { useDesign } from './useDesign'

const WALL_COLOUR = '#9c958a'
const STEP_COLOUR = '#b4ada2'

/** A click (not a drag) on a wall or step in select mode stops there instead of reaching the ground and deselecting. */
function keepSelection(e: ThreeEvent<MouseEvent>): void {
  if (e.delta > 4 || usePlotStore.getState().mode !== 'select' || usePlotStore.getState().view === 'walk') return
  e.stopPropagation()
}

function Wall({ run, design }: { run: WallRun; design: Design }) {
  const geometry = useMemo(() => {
    const terrace = design.terraces.find((t) => t.id === run.terraceId)
    if (terrace === undefined) return null
    return buildWallGeometry(run, wallHigherDir(run, terrace))
  }, [run, design])
  useEffect(() => () => geometry?.dispose(), [geometry])
  if (geometry === null) return null
  return (
    <mesh geometry={geometry} castShadow receiveShadow onClick={keepSelection}>
      <meshStandardMaterial color={WALL_COLOUR} />
    </mesh>
  )
}

/** A box from `bottom` to `top`, centred on `centre` in plan, its width running along `along`. */
function Block({ centre, along, width, depth, bottom, top }: {
  centre: Point
  along: Point
  width: number
  depth: number
  bottom: number
  top: number
}) {
  return (
    <mesh
      position={[centre.x, (bottom + top) / 2, centre.z]}
      rotation-y={Math.atan2(-along.z, along.x)}
      castShadow
      receiveShadow
      onClick={keepSelection}
    >
      <boxGeometry args={[width, top - bottom, depth]} />
      <meshStandardMaterial color={STEP_COLOUR} />
    </mesh>
  )
}

function Flight({ flight }: { flight: FlightInfo }) {
  const { riser } = flight
  if (!flight.drawn || riser === null) return null
  // The riser fills the wall cut up to the higher level; treads are solid blocks from the lower level up.
  return (
    <>
      <Block {...riser} />
      {flight.treads.map((t, i) => (
        <Block key={i} centre={t.centre} along={t.along} width={t.width} depth={t.depth} bottom={riser.bottom} top={t.height} />
      ))}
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
