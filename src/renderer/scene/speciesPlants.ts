import { BufferGeometry, Color, Frustum, Group, InstancedMesh, Matrix4, Object3D, Sphere, Vector3, type Camera } from 'three'
import type { SpeciesId } from '../objects/types'
import { growCapacity, lightnessVariation, type Vec3 } from './objectInstances'
import { chooseDetail, type Seen } from './plantDetail'
import { plantMaterial, type Detail } from './plantModels/builder'
import { isMade, MODELS, plantGeometry, triangles } from './plantModels'

export type PlantState = 'normal' | 'selected' | 'flagged' | 'invalid'
/** A real plant as it stands: `base` is the point on the ground under it. `turn` (radians) is set for flat ones. */
export type StandingPlant = { id: string; species: SpeciesId; base: Vec3; height: number; spread: number; state: PlantState; turn?: number }

/** Tints that multiply the model's own colours, so they go above 1 to show on dark leaves. */
const TINT: Record<PlantState, [number, number, number]> = { normal: [1, 1, 1], selected: [2.6, 2, 0.5], flagged: [2.6, 0.7, 0.4], invalid: [3, 0.3, 0.3] }

type Entry = { species: SpeciesId; matrix: Matrix4; sphere: Sphere; colour: Color; detail: Detail }
type Kind = { entries: Entry[]; meshes: InstancedMesh[]; capacity: number; cost: [number, number]; stale: boolean }

const DETAILS: Detail[] = [0, 1, 2]
/** What a model that isn't made yet is taken to cost. */
const GUESS: [number, number] = [20_000, 5_000]
/** Stands in until a model is needed. */
const nothing = new BufferGeometry()
const scratch = new Object3D()

function describe(p: StandingPlant, detail: Detail): Entry {
  const model = MODELS[p.species]
  const vary = lightnessVariation(p.id)
  scratch.position.set(p.base.x, p.base.y, p.base.z)
  // Unless it is flat, it is turned by its id, so neighbours of one kind don't look like copies.
  scratch.rotation.set(0, p.turn ?? vary * 1000, 0)
  scratch.scale.set(p.spread / model.spread, p.height / model.height, p.spread / model.spread)
  scratch.updateMatrix()
  const [r, g, b] = TINT[p.state]
  return {
    species: p.species,
    matrix: scratch.matrix.clone(),
    sphere: new Sphere(new Vector3(p.base.x, p.base.y + p.height / 2, p.base.z), Math.hypot(p.height, p.spread) / 2),
    colour: new Color(r, g, b).multiplyScalar(1 + vary * 1.5),
    detail
  }
}

/** Draws the real plants, each kind in one batch per level of detail, and moves plants between levels as the camera moves. */
export class SpeciesPlants {
  readonly group = new Group()
  private readonly material = plantMaterial()
  private readonly kinds = new Map<SpeciesId, Kind>()
  private entries = new Map<string, Entry>()
  private changed = true
  private readonly lastView = new Matrix4()
  private readonly view = new Matrix4()
  private readonly frustum = new Frustum()
  private readonly eye = new Vector3()
  private lastHeight = 0

  /** Replace all the plants. */
  set(plants: readonly StandingPlant[]): void {
    const before = this.entries
    this.entries = new Map()
    for (const kind of this.kinds.values()) {
      if (kind.entries.length > 0) kind.stale = true
      kind.entries = []
    }
    for (const p of plants) {
      const entry = describe(p, before.get(p.id)?.detail ?? 2)
      this.entries.set(p.id, entry)
      const kind = this.kindOf(p.species)
      kind.entries.push(entry)
      kind.stale = true
    }
    for (const kind of this.kinds.values()) this.reserve(kind)
    this.changed = true
  }

  /** Redraw one plant that `set` already knows, as while it is dragged. */
  replace(p: StandingPlant): void {
    const entry = this.entries.get(p.id)
    if (entry === undefined) return
    Object.assign(entry, describe(p, entry.detail))
    this.kindOf(p.species).stale = true
    this.changed = true
  }

  /** Choose each plant's level for this camera and a view `height` pixels tall. Does nothing while nothing has moved. */
  update(camera: Camera, height: number): void {
    camera.updateMatrixWorld()
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!this.changed && height === this.lastHeight && this.view.equals(this.lastView)) return
    this.changed = false
    this.lastHeight = height
    this.lastView.copy(this.view)

    this.frustum.setFromProjectionMatrix(this.view)
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    const flat = 'isOrthographicCamera' in camera
    /** Pixels per metre: everywhere in a flat view, or one metre away in perspective. */
    const scale = (camera.projectionMatrix.elements[5] * height) / 2
    const all = [...this.entries.values()]
    const seen = all.map((e): Seen => {
      const size = e.sphere.radius * 2 * scale
      const px = !this.frustum.intersectsSphere(e.sphere) ? 0 : flat ? size : size / Math.max(0.1, this.eye.distanceTo(e.sphere.center) - e.sphere.radius * 0.5)
      return { px, cost: this.kindOf(e.species).cost, was: e.detail }
    })
    // A full model takes some tens of milliseconds to make, so make one a frame: until its turn, a plant is drawn more lightly.
    let made = false
    const ready = (species: SpeciesId, detail: Detail): Detail => {
      if (detail === 2 || isMade(species, detail)) return detail
      if (made) {
        this.changed = true
        return ready(species, detail === 0 && isMade(species, 1) ? 1 : 2)
      }
      made = true
      this.kindOf(species).cost[detail] = triangles(plantGeometry(species, detail))
      return detail
    }
    chooseDetail(seen).forEach((wanted, i) => {
      const detail = ready(all[i].species, wanted)
      if (all[i].detail === detail) return
      all[i].detail = detail
      this.kindOf(all[i].species).stale = true
    })
    for (const kind of this.kinds.values()) if (kind.stale) this.write(kind)
  }

  /** How many plants are drawn at each level, for tests. */
  counts(): number[] {
    return DETAILS.map((d) => [...this.kinds.values()].reduce((n, k) => n + k.meshes[d].count, 0))
  }

  dispose(): void {
    for (const kind of this.kinds.values()) kind.meshes.forEach((m) => m.dispose())
    this.material.dispose()
    this.group.clear()
    this.kinds.clear()
    this.entries.clear()
  }

  private kindOf(species: SpeciesId): Kind {
    let kind = this.kinds.get(species)
    if (kind === undefined) {
      const cost = GUESS.map((g, d) => (isMade(species, d as Detail) ? triangles(plantGeometry(species, d as Detail)) : g)) as [number, number]
      const meshes = DETAILS.map(() => new InstancedMesh<BufferGeometry>(nothing, this.material, 0))
      kind = { entries: [], meshes, capacity: 0, cost, stale: true }
      this.kinds.set(species, kind)
    }
    return kind
  }

  private reserve(kind: Kind): void {
    if (kind.entries.length <= kind.capacity) return
    kind.capacity = growCapacity(kind.capacity, kind.entries.length)
    kind.meshes = kind.meshes.map((old) => {
      this.group.remove(old)
      old.dispose()
      const mesh = new InstancedMesh(old.geometry, this.material, kind.capacity)
      mesh.count = 0
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      // Clicks are caught by simple stand-ins (see SpeciesMesh): a ray through the gaps between leaves should still hit.
      mesh.raycast = () => {}
      this.group.add(mesh)
      return mesh
    })
  }

  private write(kind: Kind): void {
    const species = kind.entries[0]?.species
    kind.stale = false
    const next = [0, 0, 0]
    for (const e of kind.entries) {
      const mesh = kind.meshes[e.detail]
      const i = next[e.detail]++
      mesh.setMatrixAt(i, e.matrix)
      mesh.setColorAt(i, e.colour)
    }
    kind.meshes.forEach((mesh, d) => {
      mesh.count = next[d]
      mesh.visible = next[d] > 0
      if (next[d] === 0 || species === undefined) return
      mesh.geometry = plantGeometry(species, d as Detail)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
    })
  }
}
