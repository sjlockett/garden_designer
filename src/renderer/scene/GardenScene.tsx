import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import { LineHandles } from './LineHandles'
import { LinesMesh } from './LinesMesh'
import { PondHandles } from './PondHandles'
import { PondsMesh } from './PondsMesh'
import { isDrawing, usePlotStore } from '../state/plotStore'
import { lightPosition, useLightStore } from '../state/lightStore'
import { AreaHandles } from './AreaHandles'
import { AreasMesh } from './AreasMesh'
import { CameraRig } from './CameraRig'
import { GapLines, ItemSizes } from './Dimensions'
import { DrawOutlineTool } from './DrawOutlineTool'
import { TerraceHandles } from './TerraceHandles'
import { TerrainGround } from './TerrainGround'
import { WallsAndSteps } from './WallsAndSteps'
import { HouseMesh } from './HouseMesh'
import { CameraProbe } from './CameraProbe'
import { TestProbe } from './TestProbe'
import { PlantsMesh } from './PlantsMesh'
import { SpeciesMesh } from './SpeciesMesh'
import { ItemsMesh } from './ItemsMesh'
import { MeasureTool } from './MeasureTool'
import { PlaceTool } from './PlaceTool'
import { CatalogueDrop } from './CatalogueDrop'
import { RotateRing } from './RotateRing'
import { useObjectDrag } from './useObjectDrag'
import type { ObjectOverride } from './objectInteraction'

/** Plants and items, with press-and-drag to move them, the rotate ring on a selected item, and the place tool. */
function Objects() {
  const mode = usePlotStore((s) => s.mode)
  const view = usePlotStore((s) => s.view)
  const { onObjectPointerDown, override: dragOverride } = useObjectDrag()
  const [ringOverride, setRingOverride] = useState<ObjectOverride | null>(null)
  const override = dragOverride ?? ringOverride
  return (
    <>
      <PlantsMesh onObjectPointerDown={onObjectPointerDown} override={override} />
      <SpeciesMesh onObjectPointerDown={onObjectPointerDown} override={override} />
      <ItemsMesh onObjectPointerDown={onObjectPointerDown} override={override} />
      {mode === 'select' && view !== 'walk' && <RotateRing override={override} onPreview={setRingOverride} />}
      {mode === 'select' && view !== 'walk' && (dragOverride ? <GapLines override={dragOverride} /> : <ItemSizes override={ringOverride} />)}
      {mode === 'place' && view !== 'walk' && <PlaceTool />}
      {view !== 'walk' && <CatalogueDrop />}
    </>
  )
}

/** The light from above and its shadows, from where the Plot tab's sliders put it. */
function MainLight() {
  const light = useLightStore()
  return (
    <directionalLight
      position={lightPosition(light)}
      intensity={2}
      castShadow
      shadow-normalBias={0.02}
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-30}
      shadow-camera-right={30}
      shadow-camera-top={30}
      shadow-camera-bottom={-30}
    />
  )
}

export function GardenScene() {
  const mode = usePlotStore((s) => s.mode)
  const view = usePlotStore((s) => s.view)

  return (
    <Canvas shadows data-testid="garden-canvas">
      <color attach="background" args={['#a9cfe8']} />
      <fog attach="fog" args={['#a9cfe8', 60, 160]} />
      <hemisphereLight args={['#dfefff', '#4a6b3a', 0.6]} />
      <MainLight />

      <TerrainGround />
      <WallsAndSteps />
      <AreasMesh />
      <PondsMesh />
      <LinesMesh />
      <HouseMesh />
      <Objects />

      {/* 1 m grid with 5 m sections; 1 scene unit = 1 m. */}
      {view === 'top' && (
        <Grid
          position={[0, 0.002, 0]}
          infiniteGrid
          cellSize={1}
          sectionSize={5}
          cellThickness={0.6}
          cellColor="#5d8848"
          sectionThickness={1.1}
          sectionColor="#3f6b2c"
          fadeDistance={50}
          fadeStrength={1.5}
        />
      )}

      {isDrawing(mode) && <DrawOutlineTool />}
      {mode === 'measure' && view !== 'walk' && <MeasureTool />}
      {mode === 'select' && view !== 'walk' && <TerraceHandles />}
      {mode === 'select' && view !== 'walk' && <AreaHandles />}
      {mode === 'select' && view !== 'walk' && <LineHandles />}
      {mode === 'select' && view !== 'walk' && <PondHandles />}

      <CameraRig />
      <CameraProbe />
      <TestProbe />
    </Canvas>
  )
}
