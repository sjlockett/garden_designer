import { InstancedMesh, Matrix4, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { SpeciesPlants, type StandingPlant } from './speciesPlants'

const plant = (id: string, z: number, more: Partial<StandingPlant> = {}): StandingPlant => ({
  id, species: 'lavender', base: { x: 0, y: 0, z }, height: 0.6, spread: 0.8, state: 'normal', ...more
})
function camera(): PerspectiveCamera {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 500)
  c.position.set(0, 1, 0)
  c.lookAt(0, 0.5, -10)
  return c
}

it('draws near plants in full, distant ones lightly, and those behind the camera lightly', () => {
  const p = new SpeciesPlants()
  p.set([plant('a', -1.5), plant('b', -6), plant('c', -40), plant('d', 3)])
  const c = camera()
  p.update(c, 900)
  expect(p.counts()).toEqual([1, 1, 2])
  // Walking up to the far one swaps them over.
  c.position.z = -38.5
  p.update(c, 900)
  expect(p.counts()).toEqual([1, 0, 3])
  p.dispose()
})

it('works from above, where size does not depend on distance', () => {
  const p = new SpeciesPlants()
  p.set([plant('a', 0), plant('b', 1)])
  const c = new OrthographicCamera(-600, 600, 450, -450, 0.1, 500)
  c.position.set(0, 40, 0)
  c.lookAt(0, 0, 0)
  c.zoom = 100
  c.updateProjectionMatrix()
  p.update(c, 900)
  expect(p.counts()).toEqual([0, 2, 0])
  c.zoom = 20
  c.updateProjectionMatrix()
  p.update(c, 900)
  expect(p.counts()).toEqual([0, 0, 2])
  p.dispose()
})

it('replace moves one plant; set drops those that have gone and grows past any number', () => {
  const p = new SpeciesPlants()
  const c = camera()
  p.set([plant('a', -40), plant('b', -41)])
  p.replace(plant('b', -45, { state: 'invalid' }))
  p.update(c, 900)
  const far = p.group.children.find((m) => (m as InstancedMesh).count === 2) as InstancedMesh
  const m = new Matrix4()
  far.getMatrixAt(1, m)
  expect(new Vector3().setFromMatrixPosition(m).z).toBeCloseTo(-45)

  p.set(Array.from({ length: 300 }, (_, i) => plant(`p${i}`, -40)))
  p.update(c, 900)
  expect(p.counts()).toEqual([0, 0, 300])
  p.set([plant('p5', -40, { species: 'hosta' })])
  p.update(c, 900)
  expect(p.counts()).toEqual([0, 0, 1])
  p.dispose()
})
