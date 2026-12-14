import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  BufferGeometry
} from 'three'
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
  WOOD_COLOUR,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { itemParts, type ItemPart, type PartMaterial, type PartShape } from './itemParts'
import { growCapacity } from './objectInstances'
import { useEdges, useTerrain } from './useDesign'

const scratch = new Object3D()
const colour = new Color()

type Tint = 'none' | 'selected' | 'flagged' | 'invalid'
type Layout = { item: Item; parts: ItemPart[] }
/** All parts of one shape and material, drawn by one InstancedMesh; `owners[i]` and `tints[i]` belong to part i. */
type Batch = { shape: PartShape; material: PartMaterial; parts: ItemPart[]; owners: Item[]; tints: Tint[] }

/** Untinted colour of each material. */
const MATERIAL_COLOURS: Record<PartMaterial, string> = {
  wood: WOOD_COLOUR,
  paint: '#8fa89a',
  roof: '#4a4440',
  glass: '#cfe8f0',
  metal: '#b4b9be',
  fabric: '#ece4cf',
  stone: '#a59d92'
}
/** Glass is see-through: drawn faint, and without hiding what is behind it. */
const GLASS_OPACITY = 0.35

const TINT_COLOURS: Record<Exclude<Tint, 'none'>, string> = {
  selected: SELECTED_COLOUR,
  flagged: FLAGGED_COLOUR,
  invalid: INVALID_COLOUR
}

/**
 * The unit gable: a triangular prism 1 wide (x), 1 tall (y), 1 deep (z), centred like the unit box, its base at
 * y -0.5 and its ridge along x at y +0.5, z 0. Unindexed, so each face gets flat normals.
 */
function gableGeometry(): BufferGeometry {
  const corners = (x: number) => ({ a: [x, -0.5, -0.5], b: [x, -0.5, 0.5], c: [x, 0.5, 0] })
  const l = corners(-0.5)
  const r = corners(0.5)
  // Triangles wound anticlockwise seen from outside.
  const triangles = [
    [l.a, l.b, l.c], // -x end
    [r.a, r.c, r.b], // +x end
    [l.a, r.a, r.b], // base
    [l.a, r.b, l.b],
    [l.a, r.c, r.a], // front (-z) slope
    [l.a, l.c, r.c],
    [l.b, r.b, r.c], // back (+z) slope
    [l.b, r.c, l.c]
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(triangles.flat(2), 3))
  geometry.computeVertexNormals()
  return geometry
}

/** A unit shape, centred on the origin; see itemParts for each shape's unit size. */
function unitGeometry(shape: PartShape): BufferGeometry {
  switch (shape) {
    case 'box':
      return new BoxGeometry(1, 1, 1)
    case 'cylinder':
      return new CylinderGeometry(0.5, 0.5, 1, 12)
    case 'cone':
      return new ConeGeometry(0.5, 1, 16)
    case 'gable':
      return gableGeometry()
  }
}

/** Groups every item's parts by `${shape}/${material}`, in item order. */
function batchLayouts(layouts: Layout[], tints: Tint[]): Map<string, Batch> {
  const batches = new Map<string, Batch>()
  layouts.forEach(({ item, parts }, k) => {
    for (const p of parts) {
      const key = `${p.shape}/${p.material}`
      let b = batches.get(key)
      if (b === undefined) {
        b = { shape: p.shape, material: p.material, parts: [], owners: [], tints: [] }
        batches.set(key, b)
      }
      b.parts.push(p)
      b.owners.push(item)
      b.tints.push(tints[k])
    }
  })
  return batches
}

function ItemBatch({ batch, interactive, onObjectPointerDown }: {
  batch: Batch
  interactive: boolean
  onObjectPointerDown?: ObjectPointerDown
}) {
  const { shape, material: materialName, parts, owners, tints } = batch
  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, parts.length)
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

  useLayoutEffect(() => {
    const mesh = ref.current
    if (mesh === null) return
    parts.forEach((p, i) => {
      scratch.position.set(p.position.x, p.position.y, p.position.z)
      scratch.rotation.set(0, p.rotationY, 0)
      scratch.scale.set(p.scale.x, p.scale.y, p.scale.z)
      scratch.updateMatrix()
      mesh.setMatrixAt(i, scratch.matrix)
      const t = tints[i]
      mesh.setColorAt(i, colour.set(t === 'none' ? MATERIAL_COLOURS[materialName] : TINT_COLOURS[t]))
    })
    mesh.count = parts.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [parts, tints, materialName, cap])

  const itemAt = (e: { instanceId?: number }) => (e.instanceId === undefined ? undefined : owners[e.instanceId])
  return (
    <instancedMesh
      key={cap}
      ref={ref}
      args={[geometry, material, cap]}
      castShadow={!glass}
      receiveShadow
      frustumCulled={false}
      // Outside select mode (e.g. placing) items let clicks through to the ground and tools behind them.
      raycast={interactive ? InstancedMesh.prototype.raycast : noRaycast}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const item = itemAt(e)
        if (item !== undefined && onObjectPointerDown !== undefined) onObjectPointerDown(item.id, e)
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const item = itemAt(e)
        if (item !== undefined) clickObject(item.id, e)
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
  const layoutOf = (item: Item): Layout => ({ item, parts: itemParts(item, itemLayout(terrain, edges, item)) })
  const designLayouts = useMemo<Layout[]>(
    () => objects.filter((o): o is Item => o.kind === 'item').map(layoutOf),
    [objects, terrain, edges]
  )
  // Only the previewed item is laid out again while dragging or rotating.
  const layouts = useMemo<Layout[]>(
    () =>
      override === null
        ? designLayouts
        : designLayouts.map((l) =>
            l.item.id === override.id
              ? layoutOf({ ...l.item, position: override.position, rotation: override.rotation ?? l.item.rotation })
              : l
          ),
    [designLayouts, override]
  )
  const tints = useMemo(
    () =>
      layouts.map(({ item }): Tint => {
        if (override !== null && override.id === item.id) return override.valid ? 'selected' : 'invalid'
        if (item.id === selectedId && view !== 'walk') return 'selected'
        return flagged.has(item.id) ? 'flagged' : 'none'
      }),
    [layouts, selectedId, view, flagged, override]
  )
  const batches = useMemo(() => batchLayouts(layouts, tints), [layouts, tints])
  return (
    <group>
      {[...batches].map(([key, batch]) => (
        <ItemBatch key={key} batch={batch} interactive={interactive} onObjectPointerDown={onObjectPointerDown} />
      ))}
    </group>
  )
}
