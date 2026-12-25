import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MOUSE, type OrthographicCamera as OrthographicCameraImpl, type PerspectiveCamera as PerspectiveCameraImpl } from 'three'
import { useThree } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { usePlotStore } from '../state/plotStore'
import { useProjectStore } from '../project/project'
import { fitTopView } from './fit'
import { WalkRig } from './WalkRig'

/**
 * Orbit view. Leaving it for walk mode saves where it was; coming back from walk mode restores that.
 * The controls are given this rig's own camera and mount only once it exists: left to drei, they would
 * first be built for whatever camera was the default (the walk camera, on the way back), and the
 * restored pose would go into controls that are thrown away a moment later.
 */
function OrbitRig() {
  const [camera, setCamera] = useState<PerspectiveCameraImpl | null>(null)
  const controls = useRef<OrbitControlsImpl>(null)

  useLayoutEffect(() => {
    const ctl = controls.current
    if (camera === null || ctl === null) return
    const pose = usePlotStore.getState().takeOrbitPose()
    if (pose !== null) {
      camera.position.set(...pose.position)
      ctl.target.set(...pose.target)
      ctl.update()
    }
    return () => {
      if (usePlotStore.getState().view !== 'walk') return
      usePlotStore.getState().saveOrbitPose({
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [ctl.target.x, ctl.target.y, ctl.target.z]
      })
    }
  }, [camera])

  return (
    <>
      <PerspectiveCamera ref={setCamera} makeDefault position={[14, 12, 14]} fov={50} near={0.1} far={500} />
      {camera !== null && (
        <OrbitControls
          ref={controls}
          camera={camera}
          makeDefault
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1}
          maxDistance={120}
        />
      )}
    </>
  )
}
/** Straight-down orthographic view, framed on the plot when entered. Left- or right-drag pans. */
function TopRig() {
  const size = useThree((s) => s.size)
  const camera = useRef<OrthographicCameraImpl>(null)
  // Fit once on entering top view; panning and zooming are the user's afterwards.
  const fit = useMemo(() => fitTopView(usePlotStore.getState().boundary, size.width, size.height), [])
  const { x, z } = fit.centre
  const lastFit = useRef(fit.zoom)
  // When the window changes size, keep the same part of the garden in view: scale the zoom as the fit would.
  useLayoutEffect(() => {
    const next = fitTopView(usePlotStore.getState().boundary, size.width, size.height).zoom
    if (camera.current !== null && next !== lastFit.current) {
      camera.current.zoom *= next / lastFit.current
      camera.current.updateProjectionMatrix()
    }
    lastFit.current = next
  }, [size.width, size.height])

  return (
    <>
      {/* 40 m up stays inside the fog start (60 m). The tiny z offset keeps "up" defined looking straight down: north (−z) at the top. */}
      <OrthographicCamera ref={camera} makeDefault position={[x, 40, z + 0.001]} zoom={fit.zoom} near={0.1} far={500} />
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
  // Another garden starts from the usual view of it, not wherever the last one was left.
  const opened = useProjectStore((s) => s.opened)
  if (view === 'walk') return <WalkRig key="walk" />
  return view === 'top' ? <TopRig key={`top-${opened}`} /> : <OrbitRig key={`orbit-${opened}`} />
}
