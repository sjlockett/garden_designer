import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Vector3 } from 'three'
import { usePlotStore } from '../state/plotStore'
import { stressDesign } from '../objects/stress'
import { ndcToClient } from './screen'

const v = new Vector3()

/** Exposes `window.__gardenTest` (screen projection and the store) to the end-to-end tests and the devtools console. */
export function TestProbe() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    window.__gardenTest = {
      /** A world point in page (client) pixels, using the current camera and the canvas's current place on the page. */
      toScreen(x, y, z) {
        const { camera, gl } = get()
        camera.updateMatrixWorld()
        v.set(x, y, z).project(camera)
        return ndcToClient(v, gl.domElement.getBoundingClientRect())
      },
      store: usePlotStore,
      /** Replace the design with the stress design: 2,000 plants of mixed forms and 300 mixed items (clears history). */
      loadStress() {
        usePlotStore.getState().loadDesign(stressDesign())
      }
    }
    return () => {
      delete window.__gardenTest
    }
  }, [get])
  return null
}
