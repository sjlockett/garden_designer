import { Canvas } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'

/** Size of the placeholder lawn, in metres (1 scene unit = 1 m). */
const LAWN_SIZE = 20

export function GardenScene() {
  return (
    <Canvas
      shadows
      camera={{ position: [14, 12, 14], fov: 50, near: 0.1, far: 500 }}
      data-testid="garden-canvas"
    >
      <color attach="background" args={['#a9cfe8']} />
      <fog attach="fog" args={['#a9cfe8', 60, 160]} />
      <hemisphereLight args={['#dfefff', '#4a6b3a', 0.6]} />
      <directionalLight
        position={[15, 25, 10]}
        intensity={2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />

      {/* Placeholder lawn until the plot tool exists (Milestone 1). */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[LAWN_SIZE, LAWN_SIZE]} />
        <meshStandardMaterial color="#6fa84f" />
      </mesh>

      <Grid
        position={[0, 0.002, 0]}
        args={[LAWN_SIZE, LAWN_SIZE]}
        cellSize={1}
        sectionSize={5}
        cellThickness={0.8}
        cellColor="#4d7d36"
        sectionThickness={1.4}
        sectionColor="#2f5520"
        fadeDistance={80}
      />

      {/* 1 m reference cube to show scale. */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#c9a46b" />
      </mesh>

      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.02} minDistance={1} maxDistance={120} />
    </Canvas>
  )
}
