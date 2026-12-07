import { Canvas } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'
import { usePlotStore } from '../state/plotStore'
import { DrawPlotTool } from './DrawPlotTool'
import { PlotGround } from './PlotGround'

export function GardenScene() {
  const mode = usePlotStore((s) => s.mode)

  return (
    <Canvas shadows camera={{ position: [14, 12, 14], fov: 50, near: 0.1, far: 500 }} data-testid="garden-canvas">
      <color attach="background" args={['#a9cfe8']} />
      <fog attach="fog" args={['#a9cfe8', 60, 160]} />
      <hemisphereLight args={['#dfefff', '#4a6b3a', 0.6]} />
      <directionalLight
        position={[15, 25, 10]}
        intensity={2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />

      <PlotGround />

      {/* 1 m grid with 5 m sections; 1 scene unit = 1 m. */}
      <Grid
        position={[0, 0.002, 0]}
        infiniteGrid
        cellSize={1}
        sectionSize={5}
        cellThickness={0.8}
        cellColor="#4d7d36"
        sectionThickness={1.4}
        sectionColor="#2f5520"
        fadeDistance={80}
      />

      {mode === 'draw-plot' && <DrawPlotTool />}

      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.02} minDistance={1} maxDistance={120} />
    </Canvas>
  )
}
