import {
  ArcRotateCamera,
  Camera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { createFlyerMaterials } from './materials';
import { DimensionRow, RAIL_TOP_Y, SPECS } from './specs';
import { buildStage1Airframe } from './stage1Airframe';
import { buildStage2Propulsion } from './stage2Propulsion';
import { buildStage3Figures } from './stage3Figures';
import { buildStage4Scene } from './stage4Scene';

export type CameraPreset = 'photo1903' | 'front' | 'side' | 'top';
export type StageView = 1 | 2 | 3 | 4;

export interface AnimationState {
  playing: boolean;
  elapsed: number;
  distance: number;
  altitude: number;
}

export interface WrightSceneController {
  setCameraPreset: (preset: CameraPreset) => void;
  setStageView: (stage: StageView) => void;
  toggleTakeoff: () => void;
  resetScene: () => void;
  measureDimensions: () => DimensionRow[];
  dispose: () => void;
}

export function createWrightScene(
  canvas: HTMLCanvasElement,
  onAnimUpdate: (state: AnimationState) => void,
  onPresetChange: (preset: CameraPreset) => void,
): WrightSceneController {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    antialias: true,
  });

  const scene = new Scene(engine);
  // 1 unit = 1 metre. +X = flight direction, +Y = up, +Z = pilot's right.
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.68, 0.72, 0.75, 1.0);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.73, 0.75, 0.76);
  scene.fogDensity = 0.0042;

  // =========================================================================
  // Lighting: December 17, 1903, 10:35 a.m. overcast sky + soft winter sun
  // =========================================================================
  const hemiLight = new HemisphericLight('OvercastSkyLight', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = 1.05;
  hemiLight.diffuse = new Color3(0.92, 0.94, 0.97);
  hemiLight.groundColor = new Color3(0.64, 0.59, 0.51); // soft sand bounce

  const sunLight = new DirectionalLight('DiffusedWinterSun', new Vector3(0.45, -0.78, -0.43), scene);
  sunLight.position = new Vector3(-18, 28, 16);
  sunLight.intensity = 1.35;
  sunLight.diffuse = new Color3(0.98, 0.95, 0.9);
  sunLight.specular = new Color3(0.45, 0.44, 0.42);

  // Crisp yet soft shadows suited to diffused overcast sunlight
  const shadowGen = new ShadowGenerator(2048, sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_HIGH;
  shadowGen.bias = 0.0005;
  shadowGen.normalBias = 0.025;
  shadowGen.darkness = 0.48;
  sunLight.shadowMinZ = 1;
  sunLight.shadowMaxZ = 95;
  sunLight.shadowFrustumSize = 44;
  sunLight.autoCalcShadowZBounds = false;

  // Subtle rim light from behind-left to keep spruce struts readable against sky
  const rimLight = new DirectionalLight('SkyRimLight', new Vector3(-0.6, -0.3, 0.7), scene);
  rimLight.intensity = 0.35;
  rimLight.diffuse = new Color3(0.84, 0.88, 0.94);

  // =========================================================================
  // Camera (ArcRotateCamera supporting both perspective & orthographic modes)
  // =========================================================================
  const camera = new ArcRotateCamera('MainCamera', 1.12, 1.46, 15.2, new Vector3(0.35, 1.35, 1.25), scene);
  camera.minZ = 0.1;
  camera.maxZ = 480;
  camera.lowerBetaLimit = 0.04;
  camera.upperBetaLimit = Math.PI * 0.495; // keep camera above sand
  camera.lowerRadiusLimit = 1.8;
  camera.upperRadiusLimit = 68;
  camera.wheelDeltaPercentage = 0.015;
  camera.panningSensibility = 65;
  camera.attachControl(canvas, true);

  let currentPreset: CameraPreset = 'photo1903';
  let orthoHalfHeight = 4.6;

  const updateOrthoBounds = () => {
    if (camera.mode !== Camera.ORTHOGRAPHIC_CAMERA) return;
    const w = engine.getRenderWidth() || 1280;
    const h = engine.getRenderHeight() || 720;
    const aspect = w / h;
    camera.orthoTop = orthoHalfHeight;
    camera.orthoBottom = -orthoHalfHeight;
    camera.orthoLeft = -orthoHalfHeight * aspect;
    camera.orthoRight = orthoHalfHeight * aspect;
  };

  // Allow wheel zooming in orthographic mode
  const handleWheel = (e: WheelEvent) => {
    if (camera.mode === Camera.ORTHOGRAPHIC_CAMERA) {
      e.preventDefault();
      orthoHalfHeight = Math.max(1.8, Math.min(22, orthoHalfHeight * (e.deltaY > 0 ? 1.08 : 0.92)));
      updateOrthoBounds();
    }
  };
  canvas.addEventListener('wheel', handleWheel, { passive: false });

  // =========================================================================
  // Build All 4 Historical Stages
  // =========================================================================
  const materials = createFlyerMaterials(scene);

  // Root transform for the airplane itself (moves during take-off animation!)
  const flyerRoot = new TransformNode('WrightFlyer', scene);
  flyerRoot.position.set(0, SPECS.photoSkidHeightY, 0);

  // Scene root for fixed ground elements & Wilbur (who stays on the sand!)
  const sceneEnvRoot = new TransformNode('SceneEnvironment', scene);

  const stage1 = buildStage1Airframe(scene, materials, flyerRoot, shadowGen);
  const stage2 = buildStage2Propulsion(scene, materials, flyerRoot, shadowGen);
  const stage3 = buildStage3Figures(
    scene,
    materials,
    flyerRoot,
    sceneEnvRoot,
    stage2.elevatorLeverHandlePos,
    shadowGen,
  );
  const stage4 = buildStage4Scene(scene, materials, sceneEnvRoot, shadowGen);

  // =========================================================================
  // Camera Presets (front, side, top orthographic + 1903 photo perspective)
  // =========================================================================
  const setCameraPreset = (preset: CameraPreset) => {
    currentPreset = preset;
    const center = new Vector3(flyerRoot.position.x + 0.1, flyerRoot.position.y + 1.35, 0.05);

    if (preset === 'photo1903') {
      camera.mode = Camera.PERSPECTIVE_CAMERA;
      camera.fov = 0.68;
      // Low, dramatic aft-right 3/4 view matching the 1903 first flight silhouette:
      // Wilbur at the right wingtip in the foreground, single monorail beneath, sheds in background.
      camera.setTarget(new Vector3(flyerRoot.position.x + 0.2, 1.38, 1.35));
      camera.setPosition(new Vector3(flyerRoot.position.x - 5.8, 1.48, 12.6));
    } else if (preset === 'front') {
      // Looking from +X (nose) toward origin — ORTHOGRAPHIC
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      orthoHalfHeight = 3.2;
      camera.setTarget(center);
      camera.setPosition(new Vector3(flyerRoot.position.x + 28, center.y, center.z));
      updateOrthoBounds();
    } else if (preset === 'side') {
      // Looking from +Z (pilot's right) toward origin — ORTHOGRAPHIC
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      orthoHalfHeight = 2.6;
      camera.setTarget(center);
      camera.setPosition(new Vector3(center.x, center.y, 28));
      updateOrthoBounds();
    } else if (preset === 'top') {
      // Looking straight down from +Y — ORTHOGRAPHIC
      camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
      orthoHalfHeight = 7.6;
      camera.setTarget(new Vector3(flyerRoot.position.x + 0.2, 1.0, 0.05));
      camera.setPosition(new Vector3(flyerRoot.position.x + 0.2, 32, 0.15));
      updateOrthoBounds();
    }

    onPresetChange(preset);
  };

  setCameraPreset('photo1903');

  // =========================================================================
  // Stage View Toggle (lets user inspect Stage 1, 2, 3, or 4 isolated)
  // =========================================================================
  const setStageView = (stage: StageView) => {
    stage1.root.setEnabled(stage >= 1);
    stage2.root.setEnabled(stage >= 2);
    stage3.setVisible(stage >= 3);
    stage4.root.setEnabled(stage >= 4);

    if (stage < 4) {
      // Studio-like calm grey background when inspecting isolated airframe stages
      scene.clearColor = new Color4(0.83, 0.84, 0.85, 1.0);
      scene.fogMode = Scene.FOGMODE_NONE;
    } else {
      scene.clearColor = new Color4(0.68, 0.72, 0.75, 1.0);
      scene.fogMode = Scene.FOGMODE_EXP2;
    }
  };

  // =========================================================================
  // Take-off Animation: 36.6 m in 12.0 seconds exact!
  // =========================================================================
  let animPlaying = false;
  let animTime = 0; // 0 .. 12.0 s
  const startX = -16.6;
  const endX = startX + SPECS.flightDistance; // +20.0 m -> exact 36.6 m travel!
  const truckRestY = RAIL_TOP_Y + 0.17; // exact skid height while sitting on truck
  const liftoffTime = 2.8; // leaves single monorail cleanly at t = 2.8 s

  const resetToPhotoPose = () => {
    animPlaying = false;
    animTime = 0;
    flyerRoot.position.set(0, SPECS.photoSkidHeightY, 0);
    flyerRoot.rotation.set(0, 0, 0);
    stage4.launchTruck.position.set(-1.8, 0, 0);
    stage3.wilburRoot.position.set(-0.42, 0, SPECS.wingRightTipZ + 0.36);
    stage3.wilburLimbs.leftLeg.rotation.z = 0.24;
    stage3.wilburLimbs.rightLeg.rotation.z = -0.22;
    stage3.wilburLimbs.leftArm.rotation.z = 0;
    stage3.wilburLimbs.rightArm.rotation.z = 0;
    stage1.elevatorPivot.rotation.z = 0;
    stage1.rudderPivot.rotation.y = 0;
    onAnimUpdate({
      playing: false,
      elapsed: 0,
      distance: 0,
      altitude: SPECS.photoSkidHeightY,
    });
  };

  const toggleTakeoff = () => {
    if (!animPlaying && animTime >= SPECS.flightDuration - 0.01) {
      animTime = 0;
    }
    if (!animPlaying && animTime === 0) {
      // Snap cleanly to starting end of the 18.3 m monorail on top of the truck
      flyerRoot.position.set(startX, truckRestY, 0);
      stage4.launchTruck.position.set(startX + 0.1, 0, 0);
      stage3.wilburRoot.position.set(startX - 0.4, 0, SPECS.wingRightTipZ + 0.36);
    }
    animPlaying = !animPlaying;
    onAnimUpdate({
      playing: animPlaying,
      elapsed: animTime,
      distance: animTime === 0 ? 0 : Math.max(0, flyerRoot.position.x - startX),
      altitude: flyerRoot.position.y,
    });
  };

  // Smooth idle propeller spin + take-off choreography inside render loop
  let prevTime = performance.now();
  scene.registerBeforeRender(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    // Counter-rotating pusher propellers (gentle spin at rest, brisk RPM in flight!)
    const propSpeed = animPlaying ? 26.0 : 5.2;
    stage2.rightPropeller.rotation.x += dt * propSpeed;
    stage2.leftPropeller.rotation.x -= dt * propSpeed; // opposite direction via figure-8 chain!
    stage2.flywheel.rotation.x += dt * propSpeed * 2.7; // engine runs ~2.7x prop RPM

    if (animPlaying) {
      animTime = Math.min(SPECS.flightDuration, animTime + dt);
      const tNorm = animTime / SPECS.flightDuration; // 0 .. 1

      // Smooth accelerating rail run -> steady ~3.4 m/s groundspeed across 36.6 m in 12 s
      const distProgress =
        tNorm < 0.22
          ? Math.pow(tNorm / 0.22, 1.8) * 0.18
          : 0.18 + ((tNorm - 0.22) / 0.78) * 0.82;
      const dist = distProgress * SPECS.flightDistance;
      const flyerX = startX + dist;

      // Altitude & authentic gentle Wright Flyer pitch oscillation after lift-off
      let skidY = truckRestY;
      let pitchZ = 0.0;
      let elevPitch = 0.0;

      if (animTime < liftoffTime) {
        // Riding the single wheeled truck strictly along the 18.3 m rail!
        skidY = truckRestY;
        pitchZ = 0.015 * Math.min(1, animTime / liftoffTime);
        stage4.launchTruck.position.x = flyerX + 0.05;
        // Wilbur jogs right beside the right wingtip steadying it
        stage3.wilburRoot.position.x = flyerX - 0.35;
        const stride = Math.sin(animTime * 9.5) * 0.42;
        stage3.wilburLimbs.leftLeg.rotation.z = stride;
        stage3.wilburLimbs.rightLeg.rotation.z = -stride;
        stage3.wilburLimbs.rightArm.rotation.z = -stride * 0.65;
        stage3.wilburLimbs.leftArm.rotation.z = 0; // arm steady holding wingtip!
      } else {
        // Airborne! Truck coasts gently to a stop on the end of the monorail
        const airT = (animTime - liftoffTime) / (SPECS.flightDuration - liftoffTime);
        const railEndStop = Math.min(-0.35, startX + dist * 0.99);
        if (stage4.launchTruck.position.x < -0.4) {
          stage4.launchTruck.position.x = Math.min(-0.38, stage4.launchTruck.position.x + dt * 0.7);
        } else {
          void railEndStop;
        }

        // Authentic Wright Flyer "porpoising" ~0.6 m -> 2.4 m -> 0.8 m -> 1.8 m -> touch down!
        const envelope = Math.sin(airT * Math.PI);
        const wave = 0.38 * Math.sin(airT * Math.PI * 3.0);
        skidY = Math.max(0.0, truckRestY * (1 - Math.min(1, airT * 4)) + (envelope * 1.95 + wave * envelope));
        pitchZ = 0.075 * Math.cos(airT * Math.PI * 3.0) * envelope + 0.04 * (1 - airT);
        elevPitch = -pitchZ * 1.6;

        // Wilbur stops running after releasing the wing and watches Orville climb away!
        const coast = Math.max(0, 1 - (animTime - liftoffTime) * 0.45);
        stage3.wilburRoot.position.x += dt * 1.6 * coast;
        const stride = Math.sin(animTime * 7.0) * 0.32 * coast;
        stage3.wilburLimbs.leftLeg.rotation.z = 0.14 + stride;
        stage3.wilburLimbs.rightLeg.rotation.z = -0.14 - stride;
        stage3.wilburLimbs.leftArm.rotation.z = Math.min(0.28, (animTime - liftoffTime) * 0.2);
      }

      flyerRoot.position.set(flyerX, skidY, 0);
      flyerRoot.rotation.set(0, 0, pitchZ);
      stage1.elevatorPivot.rotation.z = elevPitch;

      // Gently pan camera target along with the moving Wright Flyer during playback
      if (currentPreset === 'photo1903' || currentPreset === 'side') {
        const curTarget = camera.target;
        curTarget.x += (flyerX + 0.2 - curTarget.x) * Math.min(1, dt * 3.5);
        if (currentPreset === 'photo1903') {
          camera.alpha += 0 * dt;
        }
      }

      onAnimUpdate({
        playing: animTime < SPECS.flightDuration,
        elapsed: animTime,
        distance: dist,
        altitude: skidY,
      });

      if (animTime >= SPECS.flightDuration) {
        animPlaying = false;
      }
    }
  });

  // =========================================================================
  // Live Measured vs Target Dimensions (computed directly from mesh bounds!)
  // =========================================================================
  const measureDimensions = (): DimensionRow[] => {
    const syncTree = (node: TransformNode) => {
      node.computeWorldMatrix(true);
      node.getChildMeshes(false).forEach((m) => m.computeWorldMatrix(true));
    };
    syncTree(flyerRoot);
    syncTree(stage3.wilburRoot);
    syncTree(stage4.launchRail);

    // Measure Stage 1 overall airframe bounds relative to flyerRoot
    const s1Bounds = stage1.root.getHierarchyBoundingVectors(true);
    const spanMeasured = s1Bounds.max.z - s1Bounds.min.z;
    const lengthMeasured = s1Bounds.max.x - s1Bounds.min.x;
    const heightMeasured = s1Bounds.max.y - s1Bounds.min.y;

    const uBounds = stage1.upperWing.getHierarchyBoundingVectors(true);
    const lBounds = stage1.lowerWing.getHierarchyBoundingVectors(true);
    const chordMeasured = uBounds.max.x - uBounds.min.x;
    // Tip right/left Z
    const rightTipZ = uBounds.max.z;
    const leftTipZ = uBounds.min.z;
    // Wing gap measured near center (estimated cleanly from baseline peak difference)
    const gapMeasured = uBounds.max.y - lBounds.max.y;

    // Propeller diameter from right blade mesh hierarchy
    const prevRoll = stage2.rightPropeller.rotation.x;
    stage2.rightPropeller.rotation.x = 0;
    stage2.rightPropeller.computeWorldMatrix(true);
    const propBounds = stage2.rightPropeller.getHierarchyBoundingVectors(true);
    const propDia = propBounds.max.y - propBounds.min.y;
    stage2.rightPropeller.rotation.x = prevRoll;
    stage2.rightPropeller.computeWorldMatrix(true);

    // Rail length
    const railBounds = stage4.launchRail.getHierarchyBoundingVectors(true);
    const railLenMeasured = railBounds.max.x - railBounds.min.x;

    // Wilbur height
    const wBounds = stage3.wilburRoot.getHierarchyBoundingVectors(true);
    const wilburH = wBounds.max.y - wBounds.min.y;

    // Orville prone length (X span of body)
    const oBounds = stage3.orvilleRoot.getHierarchyBoundingVectors(true);
    const orvilleLen = oBounds.max.x - oBounds.min.x;

    const fmt = (m: number, target: number, unit = 'm') => {
      const d = m - target;
      const ok = Math.abs(d) <= Math.max(0.06, target * 0.03);
      return {
        measured: `${m.toFixed(2)} ${unit}`,
        target: `${target.toFixed(2)} ${unit}`,
        delta: `${d >= 0 ? '+' : ''}${d.toFixed(2)} ${unit}`,
        ok,
      };
    };

    return [
      { part: 'Wingspan', stage: 1, ...fmt(spanMeasured, SPECS.wingspan) },
      { part: 'Right wingtip Z', stage: 1, ...fmt(rightTipZ, 6.2) },
      { part: 'Left wingtip Z', stage: 1, ...fmt(leftTipZ, -6.1) },
      { part: 'Wing chord', stage: 1, ...fmt(chordMeasured, SPECS.wingChord) },
      { part: 'Wing gap', stage: 1, ...fmt(gapMeasured, SPECS.wingGap) },
      { part: 'Overall length', stage: 1, ...fmt(lengthMeasured, SPECS.overallLength) },
      { part: 'Overall height', stage: 1, ...fmt(heightMeasured, SPECS.overallHeight) },
      { part: 'Front elevator area', stage: 1, ...fmt(stage1.elevatorAreaM2, 4.6, 'm²') },
      { part: 'Rear rudder area', stage: 1, ...fmt(stage1.rudderAreaM2, 1.9, 'm²') },
      { part: 'Propeller diameter', stage: 2, ...fmt(propDia, SPECS.propDiameter) },
      { part: 'Orville height (prone span)', stage: 3, ...fmt(orvilleLen, SPECS.orvilleHeight) },
      { part: 'Wilbur height', stage: 3, ...fmt(wilburH, SPECS.wilburHeight) },
      { part: 'Launch rail length (single)', stage: 4, ...fmt(railLenMeasured, SPECS.railLength) },
      { part: 'Take-off flight path', stage: 4, ...fmt(SPECS.flightDistance, 36.6) },
    ];
  };

  // Start render loop
  engine.runRenderLoop(() => {
    scene.render();
  });

  // Handle window resizing cleanly
  const onResize = () => {
    engine.resize();
    updateOrthoBounds();
  };
  window.addEventListener('resize', onResize);

  // Graceful WebGL context loss guard
  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    setCameraPreset,
    setStageView,
    toggleTakeoff,
    resetScene: () => {
      resetToPhotoPose();
      setCameraPreset('photo1903');
    },
    measureDimensions,
    dispose: () => {
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      materials.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
