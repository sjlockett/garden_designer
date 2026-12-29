import { useMemo } from 'react'
import { Mesh } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { houseWall } from '../house/house'
import { heightAt } from '../terrain/height'
import type { Opening } from '../terrain/types'
import { FRAME_PROUD, PANEL_PROUD, openingPanelCentres } from './houseLayout'
import { usePlotStore } from '../state/plotStore'
import { useDisposed } from './AreasMesh'
import { brickTexture, metricBox } from './brick'
import { INVALID_COLOUR, noRaycast, objectsInteractive, SELECTED_COLOUR } from './objectInteraction'
import { useOpeningDrag } from './useOpeningDrag'
import { useTerrain } from './useDesign'

const ROOF_COLOUR = '#5d5f66'
const GLASS_COLOUR = '#3b4048'
const DOOR_COLOUR = '#2f4b46'
const STONE_COLOUR = '#d8cfbd'
const FRAME_COLOUR = '#f4f1ea'
const FOUNDATION = 0.1
const FRAME_BORDER = 0.06
const LINTEL = 0.15
const SILL = 0.07
const SAMPLE_SPACING = 0.25
/** The top's place among a box's six faces. */
const TOP = 2

type PanelProps = {
  opening: Opening
  centre: { x: number; y: number; z: number }
  zSign: number
  rotationY: number
  /** Set to colour the frame: selected, or where it can't go. */
  highlight: string | null
  onPointerDown(e: ThreeEvent<PointerEvent>): void
}

/** A block on the wall, `proud` of it, at (x, y) from the middle of the opening. Give things that overlap different depths. */
type Block = { x: number; y: number; width: number; height: number; proud: number; colour: string }

function blocks({ kind, width, height }: Opening, frame: string): Block[] {
  const out: Block[] = [
    { x: 0, y: 0, width, height, proud: PANEL_PROUD, colour: kind === 'door' ? DOOR_COLOUR : GLASS_COLOUR },
    { x: 0, y: 0, width: width + 2 * FRAME_BORDER, height: height + 2 * FRAME_BORDER, proud: FRAME_PROUD, colour: frame },
    { x: 0, y: height / 2 + FRAME_BORDER + LINTEL / 2, width: width + 0.3, height: LINTEL, proud: 0.03, colour: STONE_COLOUR }
  ]
  if (kind === 'door') {
    out.push({ x: 0, y: height * 0.2, width: width * 0.62, height: height * 0.42, proud: 0.026, colour: GLASS_COLOUR })
    out.push({ x: width * 0.4, y: -height * 0.05, width: 0.035, height: 0.14, proud: 0.06, colour: STONE_COLOUR })
  } else {
    const panes = Math.max(2, Math.round(width / 0.6))
    for (let i = 1; i < panes; i++) out.push({ x: (i / panes - 0.5) * width, y: 0, width: 0.05, height, proud: 0.03, colour: frame })
    out.push({ x: 0, y: -height / 2 - FRAME_BORDER - SILL / 2, width: width + 0.2, height: SILL, proud: 0.08, colour: STONE_COLOUR })
  }
  return out
}

function OpeningPanel({ opening, centre, zSign, rotationY, highlight, onPointerDown }: PanelProps) {
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  return (
    <group
      position={[centre.x, centre.y, centre.z]}
      rotation-y={rotationY}
      onPointerDown={onPointerDown}
      // The press has selected it: don't let the click reach the ground behind, which would clear the selection.
      onClick={(e) => {
        if (interactive && usePlotStore.getState().selectedOpeningId === opening.id) e.stopPropagation()
      }}
    >
      {blocks(opening, highlight ?? FRAME_COLOUR).map((b, i) => (
        // `centre` is half of PANEL_PROUD out from the wall, and local +Z times zSign points into it.
        <mesh key={i} position={[b.x, b.y, zSign * ((PANEL_PROUD - b.proud) / 2)]} castShadow receiveShadow raycast={interactive ? Mesh.prototype.raycast : noRaycast}>
          <boxGeometry args={[b.width, b.height, b.proud]} />
          <meshStandardMaterial color={b.colour} />
        </mesh>
      ))}
    </group>
  )
}

/** The house: a red brick box standing on its wall line, extending outward, with doors and windows that drag over the wall. */
export function HouseMesh() {
  const design = useTerrain()
  const { boundary } = design
  const { onOpeningPointerDown, moved } = useOpeningDrag()
  const selectedId = usePlotStore((s) => (s.view === 'walk' ? null : s.selectedOpeningId))
  // While one is dragged, the wall is drawn with it where the pointer is.
  const house = moved === null ? design.house : { ...design.house, openings: design.house.openings.map((o) => (o.id === moved.opening.id ? moved.opening : o)) }
  const { left, right, along, outward } = houseWall(boundary, house)

  const samples = Math.max(1, Math.ceil(house.width / SAMPLE_SPACING))
  let lowest = Infinity
  for (let i = 0; i <= samples; i++) {
    const f = i / samples
    lowest = Math.min(lowest, heightAt(design, { x: left.x + (right.x - left.x) * f, z: left.z + (right.z - left.z) * f }))
  }
  const bottom = lowest - FOUNDATION
  const height = house.height - bottom
  const walls = useMemo(() => metricBox(house.width, height, house.depth), [house.width, height, house.depth])
  useDisposed(walls)

  // Local frame: X along the wall; zSign makes local +Z point outward.
  const rotationY = Math.atan2(-along.z, along.x)
  const localZ = { x: Math.sin(rotationY), z: Math.cos(rotationY) }
  const zSign = localZ.x * outward.x + localZ.z * outward.z >= 0 ? 1 : -1
  const panels = openingPanelCentres(boundary, house)

  return (
    <group>
      <group position={[left.x, 0, left.z]} rotation-y={rotationY}>
        <mesh geometry={walls} position={[house.width / 2, bottom + height / 2, zSign * (house.depth / 2)]} castShadow receiveShadow>
          {[0, 1, 2, 3, 4, 5].map((face) => (
            <meshStandardMaterial key={face} attach={`material-${face}`} roughness={0.95} {...(face === TOP ? { color: ROOF_COLOUR } : { map: brickTexture() })} />
          ))}
        </mesh>
      </group>
      {panels.map((p) => (
        <OpeningPanel
          key={p.id}
          opening={house.openings.find((o) => o.id === p.id)!}
          centre={p.centre}
          zSign={zSign}
          rotationY={rotationY}
          highlight={moved?.opening.id === p.id && !moved.valid ? INVALID_COLOUR : selectedId === p.id ? SELECTED_COLOUR : null}
          onPointerDown={(e) => onOpeningPointerDown(p.id, e)}
        />
      ))}
    </group>
  )
}
