import { useLayoutEffect, useMemo, useRef } from 'react'
import { MOUSE, type PerspectiveCamera as PerspectiveCameraImpl } from 'three'
import { useThree } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { usePlotStore } from '../state/plotStore'
import { fitTopView } from './fit'
import { WalkRig } from './WalkRig'

/** Orbit view. Leaving it for walk mode saves where it was; coming back from walk mode restores that. */
function OrbitRig() {
  const camera = useRef<PerspectiveCameraImpl>(null)
  const controls = useRef<OrbitControlsImpl>(null)

  useLayoutEffect(() => {
    const pose = usePlotStore.getState().takeOrbitPose()
    if (pose !== null && camera.current !== null && controls.current !== null) {
      camera.current.position.set(...pose.position)
      controls.current.target.set(...pose.target)
      controls.current.update()
    }
    return () => {
      const cam = camera.current
      const ctl = controls.current
      if (usePlotStore.getState().view !== 'walk' || cam === null || ctl === null) return
      usePlotStore.getState().saveOrbitPose({
        position: [cam.position.x, cam.position.y, cam.position.z],
        target: [ctl.target.x, ctl.target.y, ctl.target.z]
      })
    }
  }, [])

  return (
    <>
      <PerspectiveCamera ref={camera} makeDefault position={[14, 12, 14]} fov={50} near={0.1} far={500} />
      <OrbitControls ref={controls} makeDefault maxPolarAngle={Math.PI / 2 - 0.02} minDistance={1} maxDistance={120} />
    </>
  )
}
/** Straight-down orthographic view, framed on the plot when entered. Left- or right-drag pans. */
function TopRig() {
  const size = useThree((s) => s.size)
  // Fit once on entering top view; panning and zooming are the user's afterwards.
  const fit = useMemo(() => fitTopView(usePlotStore.getState().boundary, size.width, size.height), [])
  const { x, z } = fit.centre

  return (
    <>
      {/* 40 m up stays inside the fog start (60 m). The tiny z offset keeps "up" defined looking straight down: north (−z) at the top. */}
      <OrthographicCamera makeDefault position={[x, 40, z + 0.001]} zoom={fit.zoom} near={0.1} far={500} />
      <OrbitControls
        makeDefault
        target={[x, 0, z]}
        enableRotate={false}
        screenSpacePanning
        mouseButtons={{ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
      />
    </>
  )
}

export function CameraRig() {
  const view = usePlotStore((s) => s.view)
  if (view === 'walk') return <WalkRig key="walk" />
  return view === 'top' ? <TopRig key="top" /> : <OrbitRig key="orbit" />
}
