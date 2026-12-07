import { houseWall } from '../house/house'
import { heightAt } from '../terrain/height'
import type { Opening } from '../terrain/types'
import { useDesign } from './useDesign'

const HOUSE_COLOUR = '#e9e4da'
const OPENING_COLOUR = '#3b4048'
const FRAME_COLOUR = '#f4f1ea'
const FOUNDATION = 0.1
const PANEL_PROUD = 0.02
const FRAME_PROUD = 0.015
const FRAME_BORDER = 0.06
const SAMPLE_SPACING = 0.25

function OpeningPanel({ opening, zSign }: { opening: Opening; zSign: number }) {
  const x = opening.offset + opening.width / 2
  const y = opening.sill + opening.height / 2
  return (
    <group position={[x, y, 0]}>
      <mesh position-z={zSign * (FRAME_PROUD / 2)} castShadow receiveShadow>
        <boxGeometry args={[opening.width + 2 * FRAME_BORDER, opening.height + 2 * FRAME_BORDER, FRAME_PROUD]} />
        <meshStandardMaterial color={FRAME_COLOUR} />
      </mesh>
      <mesh position-z={zSign * (PANEL_PROUD / 2)} castShadow receiveShadow>
        <boxGeometry args={[opening.width, opening.height, PANEL_PROUD]} />
        <meshStandardMaterial color={OPENING_COLOUR} />
      </mesh>
    </group>
  )
}

/** The house: a box standing on its wall line, extending outward, with door and window panels. */
export function HouseMesh() {
  const design = useDesign()
  const { house } = design
  const { left, right, along, outward } = houseWall(design.boundary, house)

  const samples = Math.max(1, Math.ceil(house.width / SAMPLE_SPACING))
  let lowest = Infinity
  for (let i = 0; i <= samples; i++) {
    const f = i / samples
    lowest = Math.min(lowest, heightAt(design, { x: left.x + (right.x - left.x) * f, z: left.z + (right.z - left.z) * f }))
  }
  const bottom = lowest - FOUNDATION
  const height = house.height - bottom

  // Local frame: X along the wall, Z perpendicular; zSign makes local +Z point outward.
  const rotationY = Math.atan2(-along.z, along.x)
  const localZ = { x: Math.sin(rotationY), z: Math.cos(rotationY) }
  const zSign = localZ.x * outward.x + localZ.z * outward.z >= 0 ? 1 : -1

  return (
    <group position={[left.x, 0, left.z]} rotation-y={rotationY}>
      <mesh position={[house.width / 2, bottom + height / 2, zSign * (house.depth / 2)]} castShadow receiveShadow>
        <boxGeometry args={[house.width, height, house.depth]} />
        <meshStandardMaterial color={HOUSE_COLOUR} />
      </mesh>
      {house.openings.map((o) => (
        <OpeningPanel key={o.id} opening={o} zSign={zSign} />
      ))}
    </group>
  )
}
