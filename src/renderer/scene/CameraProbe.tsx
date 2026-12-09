import { useFrame } from '@react-three/fiber'

/** Copies the active camera's position to `window.__gardenCamera` each frame, for the end-to-end tests. */
export function CameraProbe() {
  useFrame(({ camera }) => {
    const probe = (window.__gardenCamera ??= { x: 0, y: 0, z: 0 })
    probe.x = camera.position.x
    probe.y = camera.position.y
    probe.z = camera.position.z
  })
  return null
}
