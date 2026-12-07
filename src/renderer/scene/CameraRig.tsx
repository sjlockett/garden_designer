import { useMemo } from 'react'
import { MOUSE } from 'three'
import { useThree } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { usePlotStore } from '../state/plotStore'
import { fitTopView } from './fit'

function OrbitRig() {
  return (
    <>
      <PerspectiveCamera makeDefault position={[14, 12, 14]} fov={50} near={0.1} far={500} />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.02} minDistance={1} maxDistance={120} />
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
  return view === 'top' ? <TopRig key="top" /> : <OrbitRig key="orbit" />
}
