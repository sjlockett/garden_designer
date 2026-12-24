import { useMemo, useRef, type ReactNode } from 'react'
import { Vector3 } from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { barriersFor, gapsAround } from '../measure/gaps'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { itemCorners, ITEM_SPECS } from '../objects/items'
import { usePlotStore } from '../state/plotStore'
import { formatLength } from '../units/units'
import type { ObjectOverride } from './objectInteraction'
import { useDesign, useEdges } from './useDesign'

export type V3 = [number, number, number]

/** An edge shorter than this on screen has no room for its label. */
const MIN_LABEL_PX = 36
const GAP_COLOUR = '#1864ab'
/** Lines and labels float this far above what they measure. */
const LIFT = 0.06

/**
 * HTML at a spot in the garden, above the 3D view and below dialogs. The pointer goes through it: the class is on
 * Html's own wrapper, which would otherwise catch clicks meant for the garden.
 */
export function SceneLabel({ at, children }: { at: V3; children: ReactNode }) {
  return (
    <Html position={at} center zIndexRange={[5, 0]} className="scene-label">
      {children}
    </Html>
  )
}

const middle = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

/** The level length of a–b, shown at its middle while there is room for it. */
export function EdgeLabel({ a, b }: { a: V3; b: V3 }) {
  const ref = useRef<HTMLDivElement>(null)
  const p = useRef(new Vector3())
  const q = useRef(new Vector3())
  useFrame(({ camera, size }) => {
    if (ref.current === null) return
    p.current.set(...a).project(camera)
    q.current.set(...b).project(camera)
    const px = Math.hypot(((p.current.x - q.current.x) * size.width) / 2, ((p.current.y - q.current.y) * size.height) / 2)
    ref.current.style.visibility = px < MIN_LABEL_PX ? 'hidden' : 'visible'
  })
  return (
    <SceneLabel at={middle(a, b)}>
      <div ref={ref} className="length-label size" data-testid="size-label">
        {formatLength(Math.hypot(b[0] - a[0], b[2] - a[2]))}
      </div>
    </SceneLabel>
  )
}

/** Width and depth beside the selected item (one diameter for a round one), following it while it is turned. */
export function ItemSizes({ override }: { override: ObjectOverride | null }) {
  const selected = usePlotStore((s) => s.objects.find((o) => o.id === s.selectedObjectId))
  const design = useDesign()
  const edges = useEdges()
  if (selected === undefined || selected.kind !== 'item') return null
  const item = { ...selected, rotation: override?.id === selected.id ? (override.rotation ?? selected.rotation) : selected.rotation }
  const y = itemLayout(design, edges, item).baseY + LIFT
  const [a, b, c, d] = itemCorners(item).map((p): V3 => [p.x, y, p.z])
  // Across the middle for a round item, whose corners are empty.
  if (ITEM_SPECS[item.type].round) return <EdgeLabel a={middle(a, d)} b={middle(b, c)} />
  return (
    <>
      <EdgeLabel a={c} b={d} />
      <EdgeLabel a={b} b={c} />
    </>
  )
}

/** While an object is dragged: how far each of its sides is from the first thing ahead. */
export function GapLines({ override }: { override: ObjectOverride }) {
  const design = useDesign()
  const edges = useEdges()
  const barriers = useMemo(() => barriersFor(design, edges, override.id), [design, edges, override.id])
  const object = design.objects.find((o) => o.id === override.id)
  if (object === undefined) return null
  const moved = { ...object, position: override.position }
  const y = (moved.kind === 'item' ? itemLayout(design, edges, moved).baseY : plantBaseHeight(design, edges, moved)) + LIFT
  return (
    <>
      {gapsAround(moved, design.boundary, barriers).map((g, i) => {
        const a: V3 = [g.from.x, y, g.from.z]
        const b: V3 = [g.to.x, y, g.to.z]
        return (
          <group key={i}>
            {g.distance > 0 && <Line points={[a, b]} color={GAP_COLOUR} lineWidth={2} depthTest={false} />}
            <SceneLabel at={middle(a, b)}>
              <div className="length-label gap" data-testid="gap-label">
                {formatLength(g.distance)}
              </div>
            </SceneLabel>
          </group>
        )
      })}
    </>
  )
}
