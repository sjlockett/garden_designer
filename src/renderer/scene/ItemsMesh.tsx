import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { itemLayout } from '../objects/ground'
import { inTheWayFor } from '../objects/derived'
import type { Item } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import {
  clickObject,
  FLAGGED_COLOUR,
  INVALID_COLOUR,
  noRaycast,
  objectsInteractive,
  SELECTED_COLOUR,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { batchParts, itemParts, rangesToRewrite, type BatchKey, type ItemPart, type PartBatch, type PartMaterial, type PartShape } from './itemParts'
import { GLASS_OPACITY, GLASS_RENDER_ORDER, MATERIAL_COLOURS, unitGeometry } from './itemLooks'
import { growCapacity } from './objectInstances'
import { useEdges, useTerrain } from './useDesign'

const scratch = new Object3D()
const colour = new Color()

/** The item being dragged or turned: its id, whether its spot is valid, and its re-laid parts of one batch key. */
type BatchOverride = { id: string; valid: boolean; parts: ItemPart[] | null }

function ItemBatch({ batchKey, batch, selectedId, view, flagged, override, interactive, onObjectPointerDown }: {
  batchKey: BatchKey
  batch: PartBatch
  selectedId: string | null
  view: string
  flagged: ReadonlySet<string>
  override: BatchOverride | null
  interactive: boolean
  onObjectPointerDown?: ObjectPointerDown
}) {
  const [shape, materialName] = batchKey.split('/') as [PartShape, PartMaterial]
  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, batch.parts.length)
  const cap = capacity.current
  const geometry = useMemo(() => unitGeometry(shape), [shape])
  const glass = materialName === 'glass'
  const material = useMemo(
    () =>
      new MeshStandardMaterial(
        glass ? { color: '#ffffff', transparent: true, opacity: GLASS_OPACITY, depthWrite: false } : { color: '#ffffff' }
      ),
    [glass]
  )
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  const ref = useRef<InstancedMesh>(null)
  /** What the instances were last fully written from, and the override drawn then. */
  const written = useRef<{ inputs: unknown[]; overrideId: string | null } | null>(null)

  const overrideId = override?.id ?? null
  const overrideValid = override?.valid ?? true
  const overrideParts = override?.parts ?? null
  useLayoutEffect(() => {
    const mesh = ref.current
    if (mesh === null) return
    const inputs = [batch, selectedId, view, flagged, materialName, mesh]
    const last = written.current
    const unchanged = last !== null && inputs.every((x, i) => x === last.inputs[i])
    written.current = { inputs: unchanged ? last.inputs : inputs, overrideId }

    const write = (i: number) => {
      const owner = batch.owners[i]
      let p = batch.parts[i]
      let hex: string
      if (owner === overrideId) {
        const start = batch.ranges.get(owner)?.[0] ?? i
        p = overrideParts?.[i - start] ?? p
        hex = overrideValid ? SELECTED_COLOUR : INVALID_COLOUR
      } else if (owner === selectedId && view !== 'walk') hex = SELECTED_COLOUR
      else if (flagged.has(owner)) hex = FLAGGED_COLOUR
      else hex = MATERIAL_COLOURS[materialName]
      scratch.position.set(p.position.x, p.position.y, p.position.z)
      scratch.rotation.set(0, p.rotationY, 0)
      scratch.scale.set(p.scale.x, p.scale.y, p.scale.z)
      scratch.updateMatrix()
      mesh.setMatrixAt(i, scratch.matrix)
      mesh.setColorAt(i, colour.set(hex))
    }

    // A drag or turn only changes the override: just the overridden item's parts (and the one before) are rewritten,
    // and a batch holding no part of either is left alone.
    const rewrite = rangesToRewrite(unchanged, batch.ranges, last?.overrideId ?? null, overrideId)
    if (rewrite === 'all') {
      for (let i = 0; i < batch.parts.length; i++) write(i)
      mesh.count = batch.parts.length
      mesh.computeBoundingSphere()
    } else {
      if (rewrite.length === 0) return
      for (const [start, count] of rewrite) for (let i = start; i < start + count; i++) write(i)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
  }, [batch, selectedId, view, flagged, materialName, overrideId, overrideValid, overrideParts, cap])

  const ownerAt = (e: { instanceId?: number }) => (e.instanceId === undefined ? undefined : batch.owners[e.instanceId])
  return (
    <instancedMesh
      key={cap}
      ref={ref}
      args={[geometry, material, cap]}
      castShadow={!glass}
      receiveShadow
      renderOrder={glass ? GLASS_RENDER_ORDER : 0}
      frustumCulled={false}
      // Outside select mode (e.g. placing) items let clicks through to the ground and tools behind them.
      raycast={interactive ? InstancedMesh.prototype.raycast : noRaycast}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const id = ownerAt(e)
        if (id !== undefined && onObjectPointerDown !== undefined) onObjectPointerDown(id, e)
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const id = ownerAt(e)
        if (id !== undefined) clickObject(id, e)
      }}
    />
  )
}

/** Every item in the design, drawn with one InstancedMesh per part shape and material. */
export function ItemsMesh({ onObjectPointerDown, override = null }: {
  onObjectPointerDown?: ObjectPointerDown
  /** Draw this item at a drag or rotate preview instead (red while it is invalid). */
  override?: ObjectOverride | null
}) {
  const terrain = useTerrain()
  const objects = usePlotStore((s) => s.objects)
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const edges = useEdges()
  // Recomputed only when the terrain or the objects change (shared with the plants and the store).
  const flagged = useMemo(() => inTheWayFor({ ...terrain, objects }), [terrain, objects])
  const items = useMemo(() => objects.filter((o): o is Item => o.kind === 'item'), [objects])
  // The design's batches stay the same while dragging or turning; only the previewed item is laid out again.
  const batches = useMemo(
    () => batchParts(items.map((item) => ({ id: item.id, parts: itemParts(item, itemLayout(terrain, edges, item)) }))),
    [items, terrain, edges]
  )
  const moved = useMemo(() => {
    if (override === null) return null
    const item = items.find((i) => i.id === override.id)
    if (item === undefined) return null
    const shown = { ...item, position: override.position, rotation: override.rotation ?? item.rotation }
    return { id: item.id, valid: override.valid, batches: batchParts([{ id: item.id, parts: itemParts(shown, itemLayout(terrain, edges, shown)) }]) }
  }, [override, items, terrain, edges])

  return (
    <group>
      {[...batches].map(([key, batch]) => (
        <ItemBatch
          key={key}
          batchKey={key}
          batch={batch}
          selectedId={selectedId}
          view={view}
          flagged={flagged}
          override={moved === null ? null : { id: moved.id, valid: moved.valid, parts: moved.batches.get(key)?.parts ?? null }}
          interactive={interactive}
          onObjectPointerDown={onObjectPointerDown}
        />
      ))}
    </group>
  )
}
