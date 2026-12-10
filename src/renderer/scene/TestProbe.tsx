import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Vector3 } from 'three'
import { usePlotStore } from '../state/plotStore'

const v = new Vector3()

/** Exposes `window.__gardenTest` (screen projection and the store) to the end-to-end tests and the devtools console. */
export function TestProbe() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useEffect(() => {
    window.__gardenTest = {
      toScreen(x, y, z) {
        camera.updateMatrixWorld()
        v.set(x, y, z).project(camera)
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height }
      },
      store: usePlotStore
    }
    return () => {
      delete window.__gardenTest
    }
  }, [camera, size])
  return null
}
