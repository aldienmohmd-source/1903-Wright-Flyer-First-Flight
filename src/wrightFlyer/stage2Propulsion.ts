import {
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
  VertexData,
} from '@babylonjs/core';
import { FlyerMaterials } from './materials';
import { SPECS, airfoilHalfThickness, wingSurfaceY } from './specs';
import { createBeamBetween, createCurvedTube, createStrutBetween } from './geoHelpers';

export interface Stage2Refs {
  root: TransformNode;
  leftPropeller: TransformNode;
  rightPropeller: TransformNode;
  flywheel: TransformNode;
  elevatorLeverHandlePos: Vector3;
}

/**
 * Generates a single lofted, twisted airfoil propeller blade along +Y (from r = 0.08 to R = 1.295).
 * `twistDir`: +1 for right prop, -1 for left prop (opposite rotation, both push air toward -X).
 */
function createTwistedPropBlade(
  name: string,
  twistDir: 1 | -1,
  materials: FlyerMaterials,
  scene: Scene,
  parent: TransformNode,
): Mesh {
  const rStart = 0.07;
  const rEnd = SPECS.propRadius; // 1.295 m -> 2.59 m total diameter
  const radialSegs = 22;
  const halfChordSegs = 8;
  const ringCount = halfChordSegs * 2 + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const t = ir / radialSegs;
    const r = rStart + (rEnd - rStart) * t;

    // Historical Wright blade chord: narrow near hub (~9 cm), widens smoothly to ~19 cm near 75-90% span, gently rounded tip
    const chord =
      t > 0.88
        ? SPECS.propMaxChord * Math.sqrt(Math.max(0.06, 1 - Math.pow((t - 0.88) / 0.12, 2)))
        : 0.085 + (SPECS.propMaxChord - 0.085) * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.56);

    // Thickness decreases smoothly from hub shank (4.2 cm) to blade tip (0.9 cm)
    const maxThick = 0.042 * (1 - 0.78 * Math.pow(t, 0.7));

    // Pitch twist: steep near hub (~52°), shallower at tip (~18°)
    const pitchRad = ((52 - 34 * Math.pow(t, 0.85)) * Math.PI) / 180 * twistDir;
    const cosP = Math.cos(pitchRad);
    const sinP = Math.sin(pitchRad);

    for (let ic = 0; ic < ringCount; ic++) {
      let u: number;
      let isUpper: boolean;
      if (ic <= halfChordSegs) {
        u = 1 - ic / halfChordSegs;
        isUpper = true;
      } else {
        u = (ic - halfChordSegs) / halfChordSegs;
        isUpper = false;
      }

      // Local blade coordinates before pitch twist:
      // c along blade chord, n normal to chord (camber + thickness)
      const c = (0.5 - u) * chord;
      const camber = 0.065 * chord * Math.sin(Math.PI * u) * twistDir;
      const ht = airfoilHalfThickness(u, maxThick);
      const n = camber + (isUpper ? ht : -ht);

      // Rotate blade cross-section in X-Z plane (prop rotates around X axis, blades extend along ±Y)
      const x = n * cosP + c * sinP;
      const z = c * cosP - n * sinP;
      positions.push(x, r, z);
      uvs.push(u, t);
    }
  }

  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ic = 0; ic < ringCount - 1; ic++) {
      const a = ir * ringCount + ic;
      const b = a + 1;
      const c = (ir + 1) * ringCount + ic;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Cap blade tip
  const tipBase = radialSegs * ringCount;
  for (let k = 0; k < halfChordSegs; k++) {
    const t0 = tipBase + k;
    const t1 = tipBase + k + 1;
    const b0 = tipBase + (ringCount - 1 - k);
    const b1 = tipBase + (ringCount - 2 - k);
    indices.push(t0, b0, t1);
    indices.push(t1, b0, b1);
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;

  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  mesh.material = materials.propSilverSpruce;
  mesh.parent = parent;
  return mesh;
}

/**
 * Creates a toothed sprocket wheel aligned to rotate around the X axis.
 */
function createSprocket(
  name: string,
  radius: number,
  thickness: number,
  teeth: number,
  position: Vector3,
  materials: FlyerMaterials,
  scene: Scene,
  parent: TransformNode,
): TransformNode {
  const node = new TransformNode(name, scene);
  node.position.copyFrom(position);
  node.parent = parent;

  const rim = MeshBuilder.CreateCylinder(
    `${name}_rim`,
    { height: thickness, diameter: radius * 2, tessellation: 24 },
    scene,
  );
  rim.rotation.z = Math.PI * 0.5;
  rim.material = materials.ironDark;
  rim.parent = node;

  const hub = MeshBuilder.CreateCylinder(
    `${name}_hub`,
    { height: thickness * 1.9, diameter: Math.max(0.05, radius * 0.36), tessellation: 14 },
    scene,
  );
  hub.rotation.z = Math.PI * 0.5;
  hub.material = materials.ironDark;
  hub.parent = node;

  // Spokes for larger sprockets
  if (radius > 0.1) {
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      createStrutBetween(
        `${name}_spoke_${s}`,
        Vector3.Zero(),
        new Vector3(0, Math.cos(a) * (radius - 0.015), Math.sin(a) * (radius - 0.015)),
        0.008,
        0.008,
        materials.ironDark,
        scene,
        node,
        6,
      );
    }
  }

  // Individual sprocket teeth around circumference (Y-Z plane)
  const toothSize = Math.min(0.016, (2 * Math.PI * radius) / (teeth * 2.1));
  for (let t = 0; t < teeth; t++) {
    const a = (t * 2 * Math.PI) / teeth;
    const tooth = MeshBuilder.CreateBox(
      `${name}_t_${t}`,
      { width: thickness * 0.72, height: toothSize * 1.2, depth: toothSize * 0.9 },
      scene,
    );
    tooth.position.set(0, Math.cos(a) * (radius + toothSize * 0.35), Math.sin(a) * (radius + toothSize * 0.35));
    tooth.rotation.x = -a;
    tooth.material = materials.ironDark;
    tooth.parent = node;
  }

  return node;
}

export function buildStage2Propulsion(
  scene: Scene,
  materials: FlyerMaterials,
  parent: TransformNode,
  shadowGen: ShadowGenerator,
): Stage2Refs {
  const root = new TransformNode('Stage2_PropulsionAndControls', scene);
  root.parent = parent;

  const cast = (mesh: Mesh) => {
    shadowGen.addShadowCaster(mesh);
    mesh.receiveShadows = true;
  };

  // =========================================================================
  // 1. 4-Cylinder Horizontal Water-Cooled Engine (lower wing, RIGHT of center)
  // =========================================================================
  const engineGroup = new TransformNode('Engine', scene);
  engineGroup.parent = root;

  const ex = SPECS.engineX;
  const ez = SPECS.engineZ;
  const frontSparX = SPECS.wingLeadX - 0.14;
  const rearSparX = SPECS.wingLeadX - 1.38;

  // Two stout ash mounting rails resting across the lower wing spars
  for (const offsetZ of [-0.19, 0.22]) {
    const railZ = ez + offsetZ;
    const railFrontY = wingSurfaceY(false, frontSparX - 0.08, railZ, 'top') + 0.025;
    const railRearY = wingSurfaceY(false, rearSparX + 0.15, railZ, 'top') + 0.025;
    const rail = createBeamBetween(
      `Engine_MountRail_${offsetZ}`,
      new Vector3(rearSparX + 0.12, railRearY, railZ),
      new Vector3(frontSparX - 0.05, railFrontY, railZ),
      0.045,
      0.055,
      materials.ash,
      scene,
      engineGroup,
    );
    cast(rail);
  }

  const baseY = wingSurfaceY(false, ex, ez, 'top') + 0.11;

  // Cast-aluminum crankcase (longitudinal along X)
  const crankcase = MeshBuilder.CreateBox(
    'Engine_Crankcase',
    { width: 0.62, height: 0.19, depth: 0.22 },
    scene,
  );
  crankcase.position.set(ex, baseY + 0.06, ez - 0.06);
  crankcase.material = materials.aluminum;
  crankcase.parent = engineGroup;
  cast(crankcase);

  // Rounded lower sump cover
  const sump = MeshBuilder.CreateCylinder(
    'Engine_CrankcaseSump',
    { height: 0.6, diameter: 0.17, tessellation: 14 },
    scene,
  );
  sump.rotation.z = Math.PI * 0.5;
  sump.position.set(ex, baseY + 0.03, ez - 0.06);
  sump.material = materials.aluminum;
  sump.parent = engineGroup;

  // 4 horizontal water-cooled cylinders extending toward pilot's right (+Z)
  for (let i = 0; i < 4; i++) {
    const cx = ex + 0.21 - i * 0.14;
    const cy = baseY + 0.08;

    const cyl = MeshBuilder.CreateCylinder(
      `Engine_Cylinder_${i + 1}`,
      { height: 0.24, diameter: 0.115, tessellation: 16 },
      scene,
    );
    cyl.rotation.x = Math.PI * 0.5;
    cyl.position.set(cx, cy, ez + 0.15);
    cyl.material = materials.ironDark;
    cyl.parent = engineGroup;
    cast(cyl);

    // Copper/brass water jacket sleeve around cylinder
    const jacket = MeshBuilder.CreateCylinder(
      `Engine_WaterJacket_${i + 1}`,
      { height: 0.15, diameter: 0.128, tessellation: 16 },
      scene,
    );
    jacket.rotation.x = Math.PI * 0.5;
    jacket.position.set(cx, cy, ez + 0.13);
    jacket.material = materials.aluminum;
    jacket.parent = engineGroup;

    // Cylinder head cap & rocker valve pair
    const head = MeshBuilder.CreateCylinder(
      `Engine_Head_${i + 1}`,
      { height: 0.035, diameter: 0.122, tessellation: 14 },
      scene,
    );
    head.rotation.x = Math.PI * 0.5;
    head.position.set(cx, cy, ez + 0.275);
    head.material = materials.ironDark;
    head.parent = engineGroup;

    // Brass valve stem & spark plug
    const valve = MeshBuilder.CreateCylinder(
      `Engine_Valve_${i + 1}`,
      { height: 0.055, diameter: 0.02, tessellation: 8 },
      scene,
    );
    valve.rotation.x = Math.PI * 0.5;
    valve.position.set(cx, cy + 0.032, ez + 0.305);
    valve.material = materials.brass;
    valve.parent = engineGroup;
  }

  // Brass intake manifold pipe connecting all 4 cylinders along the top-right
  createStrutBetween(
    'Engine_IntakeManifold',
    new Vector3(ex - 0.24, baseY + 0.17, ez + 0.23),
    new Vector3(ex + 0.24, baseY + 0.17, ez + 0.23),
    0.016,
    0.016,
    materials.brass,
    scene,
    engineGroup,
    10,
  );
  // Magneto box on top of crankcase
  const magneto = MeshBuilder.CreateBox(
    'Engine_Magneto',
    { width: 0.15, height: 0.11, depth: 0.11 },
    scene,
  );
  magneto.position.set(ex + 0.16, baseY + 0.2, ez - 0.06);
  magneto.material = materials.ironDark;
  magneto.parent = engineGroup;
  cast(magneto);

  // Exhaust manifold side stubs
  for (let i = 0; i < 4; i++) {
    const cx = ex + 0.21 - i * 0.14;
    createStrutBetween(
      `Engine_ExhaustStub_${i + 1}`,
      new Vector3(cx, baseY + 0.12, ez + 0.24),
      new Vector3(cx, baseY + 0.17, ez + 0.24),
      0.012,
      0.012,
      materials.ironDark,
      scene,
      engineGroup,
      8,
    );
  }

  // Crankshaft extension aft to flywheel & drive sprockets
  const shaftX0 = ex - 0.31;
  const shaftX1 = SPECS.engineDriveSprocketX - 0.08;
  createStrutBetween(
    'Engine_Crankshaft',
    new Vector3(shaftX0, baseY + 0.06, ez - 0.06),
    new Vector3(shaftX1, SPECS.engineDriveSprocketY, SPECS.engineDriveSprocketZ),
    0.02,
    0.02,
    materials.ironDark,
    scene,
    engineGroup,
    10,
  );

  // Cast-iron spoked flywheel at rear of engine
  const flywheel = new TransformNode('Engine_Flywheel', scene);
  flywheel.position.set(ex - 0.38, baseY + 0.06, ez - 0.06);
  flywheel.parent = engineGroup;
  const fwRim = MeshBuilder.CreateTorus(
    'Flywheel_Rim',
    { diameter: 0.36, thickness: 0.046, tessellation: 28 },
    scene,
  );
  fwRim.rotation.z = Math.PI * 0.5;
  fwRim.material = materials.ironDark;
  fwRim.parent = flywheel;
  cast(fwRim);
  for (let s = 0; s < 5; s++) {
    const a = (s * 2 * Math.PI) / 5;
    createStrutBetween(
      `Flywheel_Spoke_${s}`,
      Vector3.Zero(),
      new Vector3(0, Math.cos(a) * 0.17, Math.sin(a) * 0.17),
      0.011,
      0.011,
      materials.ironDark,
      scene,
      flywheel,
      8,
    );
  }

  // =========================================================================
  // 2. Tall Thin Radiator (on front center-right strut, Z = +0.76)
  // =========================================================================
  const radGroup = new TransformNode('Radiator', scene);
  radGroup.parent = root;
  const radZ = 0.76;
  const radX = frontSparX - 0.04;
  const radBotY = wingSurfaceY(false, radX, radZ, 'top') + 0.05;
  const radTopY = wingSurfaceY(true, radX, radZ, 'bottom') - 0.14;
  const radH = radTopY - radBotY;
  const radW = 0.28; // thin width along Z facing the airflow

  // Header tanks (top & bottom brass)
  const topTank = MeshBuilder.CreateBox('Rad_TopTank', { width: 0.042, height: 0.07, depth: radW }, scene);
  topTank.position.set(radX, radTopY - 0.035, radZ - 0.08);
  topTank.material = materials.brass;
  topTank.parent = radGroup;
  cast(topTank);

  const botTank = MeshBuilder.CreateBox('Rad_BotTank', { width: 0.042, height: 0.06, depth: radW }, scene);
  botTank.position.set(radX, radBotY + 0.03, radZ - 0.08);
  botTank.material = materials.brass;
  botTank.parent = radGroup;
  cast(botTank);

  // Vertical flattened copper/brass cooling tubes
  const tubeCount = 14;
  for (let i = 0; i < tubeCount; i++) {
    const tz = radZ - 0.08 - radW * 0.45 + (i / (tubeCount - 1)) * radW * 0.9;
    const tube = MeshBuilder.CreateBox(
      `Rad_Tube_${i}`,
      { width: 0.034, height: radH - 0.11, depth: 0.008 },
      scene,
    );
    tube.position.set(radX, (radBotY + radTopY) * 0.5, tz);
    tube.material = i % 2 === 0 ? materials.copper : materials.brass;
    tube.parent = radGroup;
  }

  // Side brackets clamping radiator to the front strut
  for (const by of [radBotY + 0.12, radTopY - 0.14]) {
    createStrutBetween(
      `Rad_Bracket_${by.toFixed(2)}`,
      new Vector3(frontSparX, by, radZ),
      new Vector3(radX, by, radZ - 0.2),
      0.008,
      0.008,
      materials.ironDark,
      scene,
      radGroup,
      6,
    );
  }

  // Coolant hoses connecting radiator top & bottom to engine
  createCurvedTube(
    'Coolant_Hose_Upper',
    [
      new Vector3(radX, radTopY - 0.03, radZ - 0.12),
      new Vector3(radX - 0.18, radTopY - 0.35, radZ - 0.14),
      new Vector3(ex + 0.2, baseY + 0.22, ez + 0.16),
      new Vector3(ex + 0.12, baseY + 0.15, ez + 0.15),
    ],
    0.013,
    materials.rubberHose,
    scene,
    radGroup,
    8,
  );
  createCurvedTube(
    'Coolant_Hose_Lower',
    [
      new Vector3(radX, radBotY + 0.03, radZ - 0.12),
      new Vector3(radX - 0.24, radBotY + 0.02, ez + 0.14),
      new Vector3(ex + 0.22, baseY + 0.07, ez + 0.14),
    ],
    0.013,
    materials.rubberHose,
    scene,
    radGroup,
    8,
  );

  // =========================================================================
  // 3. Small Fuel Tank (mounted high on front strut above engine)
  // =========================================================================
  const fuelGroup = new TransformNode('FuelTank', scene);
  fuelGroup.parent = root;
  const ftX = frontSparX - 0.07;
  const ftY = wingSurfaceY(true, frontSparX, 0.76, 'bottom') - 0.34;
  const ftZ = 0.76;

  const tankBody = MeshBuilder.CreateCylinder(
    'FuelTank_Body',
    { height: 0.36, diameter: 0.12, tessellation: 18 },
    scene,
  );
  tankBody.position.set(ftX, ftY, ftZ + 0.02);
  tankBody.material = materials.copper;
  tankBody.parent = fuelGroup;
  cast(tankBody);

  // Filler cap on top
  const cap = MeshBuilder.CreateCylinder(
    'FuelTank_Cap',
    { height: 0.028, diameter: 0.038, tessellation: 10 },
    scene,
  );
  cap.position.set(ftX, ftY + 0.19, ftZ + 0.02);
  cap.material = materials.brass;
  cap.parent = fuelGroup;

  // Straps holding tank to front strut
  for (const sy of [-0.1, 0.1]) {
    const strap = MeshBuilder.CreateTorus(
      `FuelTank_Strap_${sy}`,
      { diameter: 0.124, thickness: 0.01, tessellation: 18 },
      scene,
    );
    strap.position.set(ftX, ftY + sy, ftZ + 0.02);
    strap.material = materials.ironDark;
    strap.parent = fuelGroup;
  }

  // Gravity-feed copper fuel line down to engine intake
  createCurvedTube(
    'FuelTank_FeedLine',
    [
      new Vector3(ftX, ftY - 0.18, ftZ + 0.02),
      new Vector3(ftX - 0.12, ftY - 0.65, ez + 0.25),
      new Vector3(ex + 0.22, baseY + 0.25, ez + 0.24),
      new Vector3(ex + 0.22, baseY + 0.17, ez + 0.23),
    ],
    0.0055,
    materials.copper,
    scene,
    fuelGroup,
    6,
  );

  // =========================================================================
  // 4. Two Counter-Rotating Pusher Propellers (2.59 m dia, 19 cm chord)
  // =========================================================================
  const buildPropAssembly = (
    name: string,
    zPos: number,
    twistDir: 1 | -1,
    initialRoll: number,
  ): TransformNode => {
    const mountGroup = new TransformNode(`${name}_Mount`, scene);
    mountGroup.parent = root;

    const hubCenter = new Vector3(SPECS.propHubX, SPECS.propHubY, zPos);
    const strutZ = zPos > 0 ? 1.72 : -1.72;

    // Steel tubular A-frame outriggers bolted to rear strut top & bottom
    const upperRear = new Vector3(rearSparX, wingSurfaceY(true, rearSparX, strutZ, 'bottom') - 0.08, strutZ);
    const lowerRear = new Vector3(rearSparX, wingSurfaceY(false, rearSparX, strutZ, 'top') + 0.08, strutZ);
    const bearPt = new Vector3(SPECS.propHubX + 0.14, SPECS.propHubY, zPos);

    cast(createStrutBetween(`${name}_Frame_Upper`, upperRear, bearPt, 0.017, 0.017, materials.ironDark, scene, mountGroup, 10));
    cast(createStrutBetween(`${name}_Frame_Lower`, lowerRear, bearPt, 0.017, 0.017, materials.ironDark, scene, mountGroup, 10));
    // Horizontal cross-stay to inner rear bay for stiffness
    const innerZ = zPos > 0 ? 0.76 : -0.76;
    cast(
      createStrutBetween(
        `${name}_Frame_SideStay`,
        new Vector3(rearSparX, SPECS.propHubY, innerZ),
        bearPt,
        0.014,
        0.014,
        materials.ironDark,
        scene,
        mountGroup,
        8,
      ),
    );

    // Steel bearing sleeve & shaft
    createStrutBetween(
      `${name}_ShaftSleeve`,
      new Vector3(SPECS.propHubX + 0.28, SPECS.propHubY, zPos),
      new Vector3(SPECS.propHubX - 0.04, SPECS.propHubY, zPos),
      0.026,
      0.026,
      materials.ironDark,
      scene,
      mountGroup,
      12,
    );

    // Rotating hub + 2 twisted lofted airfoil blades
    const propPivot = new TransformNode(name, scene);
    propPivot.position.copyFrom(hubCenter);
    propPivot.rotation.x = initialRoll;
    propPivot.parent = mountGroup;

    // Laminated spruce hub boss & iron flange
    const hubBoss = MeshBuilder.CreateCylinder(
      `${name}_HubWood`,
      { height: 0.085, diameter: 0.17, tessellation: 18 },
      scene,
    );
    hubBoss.rotation.z = Math.PI * 0.5;
    hubBoss.material = materials.propHubSpruce;
    hubBoss.parent = propPivot;
    cast(hubBoss);

    const hubFlange = MeshBuilder.CreateCylinder(
      `${name}_HubFlange`,
      { height: 0.105, diameter: 0.1, tessellation: 16 },
      scene,
    );
    hubFlange.rotation.z = Math.PI * 0.5;
    hubFlange.material = materials.ironDark;
    hubFlange.parent = propPivot;

    // Blade 1 (+Y) and Blade 2 (-Y rotated 180° around X)
    const b1 = createTwistedPropBlade(`${name}_Blade_A`, twistDir, materials, scene, propPivot);
    const b2Pivot = new TransformNode(`${name}_Blade_B_Pivot`, scene);
    b2Pivot.rotation.x = Math.PI;
    b2Pivot.parent = propPivot;
    const b2 = createTwistedPropBlade(`${name}_Blade_B`, twistDir, materials, scene, b2Pivot);
    cast(b1);
    cast(b2);

    return propPivot;
  };

  // Start at slightly asymmetric dramatic angles like the 1903 photo
  const rightPropeller = buildPropAssembly('RightPropeller', SPECS.propHalfSpanZ, 1, 0.52);
  const leftPropeller = buildPropAssembly('LeftPropeller', -SPECS.propHalfSpanZ, -1, -0.35);

  // =========================================================================
  // 5. Chain-and-Sprocket Drive (LEFT chain crossed in a FIGURE-8!)
  // =========================================================================
  const chainGroup = new TransformNode('ChainDrive', scene);
  chainGroup.parent = root;

  const drvX = SPECS.engineDriveSprocketX;
  const drvY = SPECS.engineDriveSprocketY;
  const drvZ = SPECS.engineDriveSprocketZ;
  const propSprX = SPECS.propHubX + 0.18;
  const propSprY = SPECS.propHubY;
  const rSmall = 0.068;
  const rLarge = 0.185; // ~2.7:1 reduction ratio matching Wright 8:23 sprockets

  // Small twin drive sprockets on engine shaft
  createSprocket('Sprocket_Drive_Right', rSmall, 0.018, 10, new Vector3(drvX, drvY, drvZ + 0.03), materials, scene, chainGroup);
  createSprocket('Sprocket_Drive_Left', rSmall, 0.018, 10, new Vector3(drvX - 0.05, drvY, drvZ - 0.03), materials, scene, chainGroup);

  // Large driven sprockets on both propeller shafts
  createSprocket('Sprocket_Prop_Right', rLarge, 0.02, 24, new Vector3(propSprX, propSprY, SPECS.propHalfSpanZ), materials, scene, chainGroup);
  createSprocket('Sprocket_Prop_Left', rLarge, 0.02, 24, new Vector3(propSprX, propSprY, -SPECS.propHalfSpanZ), materials, scene, chainGroup);

  // Helper to build a continuous roller chain loop along tangent vectors
  const buildChainRun = (
    group: TransformNode,
    tag: string,
    a: Vector3,
    b: Vector3,
    withGuideTube: boolean,
  ) => {
    const segLen = 0.048;
    const dist = Vector3.Distance(a, b);
    // Steel guide tube enveloping middle 72% of run (leaving sprocket ends exposed)
    if (withGuideTube) {
      const t0 = Vector3.Lerp(a, b, 0.14);
      const t1 = Vector3.Lerp(a, b, 0.86);
      cast(createStrutBetween(`${tag}_GuideTube`, t0, t1, 0.014, 0.014, materials.ironDark, scene, group, 8));
    }
    // Exposed roller chain links along entire run (visible near sprockets and crossing)
    const count = Math.floor(dist / segLen);
    for (let i = 0; i <= count; i++) {
      const p0 = Vector3.Lerp(a, b, i / (count + 1));
      const p1 = Vector3.Lerp(a, b, Math.min(1, (i + 0.65) / (count + 1)));
      if (withGuideTube && i / count > 0.15 && i / count < 0.85) continue;
      createStrutBetween(`${tag}_L_${i}`, p0, p1, 0.008, 0.012, materials.ironDark, scene, group, 5);
    }
  };

  // --- RIGHT CHAIN (Straight open loop) ---
  const straightChain = new TransformNode('StraightChain', scene);
  straightChain.parent = chainGroup;
  const rSrc = new Vector3(drvX, drvY, drvZ + 0.03);
  const rDst = new Vector3(propSprX, propSprY, SPECS.propHalfSpanZ);
  const rDirYZ = new Vector3(0, rDst.y - rSrc.y, rDst.z - rSrc.z).normalize();
  const rPerp = new Vector3(0, rDirYZ.z, -rDirYZ.y); // perpendicular in Y-Z plane
  buildChainRun(straightChain, 'RightChain_Top', rSrc.add(rPerp.scale(rSmall)), rDst.add(rPerp.scale(rLarge)), true);
  buildChainRun(straightChain, 'RightChain_Bot', rSrc.add(rPerp.scale(-rSmall)), rDst.add(rPerp.scale(-rLarge)), true);

  // --- LEFT CHAIN (TRUE FIGURE-8 CROSS so left propeller counter-rotates!) ---
  const crossedChain = new TransformNode('CrossedChainFigure8', scene);
  crossedChain.parent = chainGroup;
  const lSrc = new Vector3(drvX - 0.05, drvY, drvZ - 0.03);
  const lDst = new Vector3(propSprX, propSprY, -SPECS.propHalfSpanZ);
  const lDirYZ = new Vector3(0, lDst.y - lSrc.y, lDst.z - lSrc.z).normalize();
  const lPerp = new Vector3(0, -lDirYZ.z, lDirYZ.y);

  // Upper drive tangent crosses to LOWER prop tangent; Lower drive crosses to UPPER prop!
  // Slight offset in X (1.8 cm) prevents tube interpenetration at the dramatic X-crossing point.
  const crossOff = new Vector3(0.018, 0, 0);
  const c1A = lSrc.add(lPerp.scale(rSmall)).add(crossOff);
  const c1B = lDst.add(lPerp.scale(-rLarge)).add(crossOff);
  const c2A = lSrc.add(lPerp.scale(-rSmall)).subtract(crossOff);
  const c2B = lDst.add(lPerp.scale(rLarge)).subtract(crossOff);

  buildChainRun(crossedChain, 'LeftChain8_UpperToLower', c1A, c1B, true);
  buildChainRun(crossedChain, 'LeftChain8_LowerToUpper', c2A, c2B, true);

  // Visible steel crossing clamp at the exact Figure-8 intersection
  const midCross = c1A.add(c1B).scale(0.5);
  const clamp = MeshBuilder.CreateBox('Figure8_CrossingClamp', { width: 0.055, height: 0.048, depth: 0.06 }, scene);
  clamp.position.copyFrom(midCross);
  clamp.material = materials.brass;
  clamp.parent = crossedChain;

  // Exposed chain links right around the figure-8 crossing so the X-cross reads clearly
  for (const [label, p0, p1] of [
    ['X1', Vector3.Lerp(c1A, c1B, 0.42), Vector3.Lerp(c1A, c1B, 0.58)],
    ['X2', Vector3.Lerp(c2A, c2B, 0.42), Vector3.Lerp(c2A, c2B, 0.58)],
  ] as const) {
    createStrutBetween(`Figure8_Exposed_${label}`, p0, p1, 0.011, 0.011, materials.ironDark, scene, crossedChain, 6);
  }

  // =========================================================================
  // 6. Pilot Controls: Hip Cradle (wing-warping) & Left-Hand Elevator Lever
  // =========================================================================
  const cradleGroup = new TransformNode('HipCradle', scene);
  cradleGroup.parent = root;
  const pZ = SPECS.pilotZ; // -0.38 m
  const cradleX = -0.14;
  const wingTopCradleY = wingSurfaceY(false, cradleX, pZ, 'top') + 0.015;

  // Twin lateral greased wooden slide rails under the cradle
  for (const rx of [cradleX - 0.14, cradleX + 0.14]) {
    const rail = createBeamBetween(
      `Cradle_SlideRail_${rx.toFixed(2)}`,
      new Vector3(rx, wingTopCradleY, pZ - 0.34),
      new Vector3(rx, wingTopCradleY, pZ + 0.34),
      0.025,
      0.02,
      materials.darkWood,
      scene,
      cradleGroup,
    );
    cast(rail);
  }

  // Curved ash U-frame gripping pilot's hips
  const cradlePts: Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI; // semicircle opening upward
    cradlePts.push(new Vector3(cradleX, wingTopCradleY + 0.18 - Math.sin(a) * 0.16, pZ + Math.cos(a) * 0.21));
  }
  const cradleBar = createCurvedTube('HipCradle_UFrame', cradlePts, 0.018, materials.ash, scene, cradleGroup, 8);
  cast(cradleBar);

  // Wing-warping control wires running laterally out from cradle toward both wingtips
  for (const side of ['left', 'right'] as const) {
    const tipZ = side === 'left' ? -4.6 : 4.64;
    createStrutBetween(
      `Wire_Warping_${side}`,
      new Vector3(cradleX, wingTopCradleY + 0.04, pZ + (side === 'left' ? -0.18 : 0.18)),
      new Vector3(rearSparX, wingSurfaceY(true, rearSparX, tipZ, 'bottom') - 0.05, tipZ),
      0.0024,
      0.0024,
      materials.wireSteel,
      scene,
      cradleGroup,
      5,
    );
  }

  // Elevator control lever (LEFT of pilot, Z = -0.74)
  const elevCtrlGroup = new TransformNode('ElevatorControl', scene);
  elevCtrlGroup.parent = root;
  const leverZ = -0.74;
  const leverPivotPos = new Vector3(frontSparX - 0.22, wingSurfaceY(false, frontSparX - 0.22, leverZ, 'top') + 0.03, leverZ);
  const leverHandlePos = new Vector3(frontSparX - 0.18, leverPivotPos.y + 0.3, leverZ);

  cast(createStrutBetween('Elevator_Lever', leverPivotPos, leverHandlePos, 0.015, 0.015, materials.ash, scene, elevCtrlGroup, 8));
  // Dark grip sleeve at top of elevator lever
  const grip = MeshBuilder.CreateCylinder('Elevator_LeverGrip', { height: 0.11, diameter: 0.036, tessellation: 10 }, scene);
  grip.position.copyFrom(leverHandlePos);
  grip.material = materials.ironDark;
  grip.parent = elevCtrlGroup;

  // Torque tube linking lever to centerline bellcrank pushrod
  createStrutBetween(
    'Elevator_TorqueTube',
    new Vector3(leverPivotPos.x, leverPivotPos.y + 0.02, leverZ),
    new Vector3(leverPivotPos.x, leverPivotPos.y + 0.02, 0),
    0.011,
    0.011,
    materials.ironDark,
    scene,
    elevCtrlGroup,
    8,
  );
  // Pushrod running forward to front elevator bellcrank
  const elevCenterX = SPECS.elevatorLeadX - SPECS.elevatorChord * 0.5;
  createStrutBetween(
    'Elevator_Pushrod',
    new Vector3(leverPivotPos.x, leverPivotPos.y + 0.02, 0),
    new Vector3(elevCenterX + 0.04, SPECS.elevatorLowerY - 0.16, 0),
    0.008,
    0.008,
    materials.ash,
    scene,
    elevCtrlGroup,
    6,
  );

  return {
    root,
    leftPropeller,
    rightPropeller,
    flywheel,
    elevatorLeverHandlePos: leverHandlePos,
  };
}
