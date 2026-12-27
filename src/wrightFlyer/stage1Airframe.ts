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
import {
  SPECS,
  airfoilCamberY,
  airfoilHalfThickness,
  wingDroopAtZ,
  wingSurfaceY,
} from './specs';
import { createBeamBetween, createCurvedTube, createStrutBetween } from './geoHelpers';

export interface Stage1Refs {
  root: TransformNode;
  upperWing: TransformNode;
  lowerWing: TransformNode;
  elevatorPivot: TransformNode;
  rudderPivot: TransformNode;
  elevatorAreaM2: number;
  rudderAreaM2: number;
}

/**
 * Builds a real double-surfaced cambered airfoil mesh with spanwise anhedral droop
 * and subtle 3D muslin rib scalloping between spruce ribs.
 */
function createAirfoilSurfaceMesh(
  name: string,
  zMin: number,
  zMax: number,
  chord: number,
  leadX: number,
  baseY: number,
  camberRatio: number,
  maxThickness: number,
  applyDroop: boolean,
  applyRibScallop: boolean,
  spanSegs: number,
  halfChordSegs: number,
  material: Mesh['material'],
  scene: Scene,
  parent: TransformNode,
): Mesh {
  // Profile runs from trailing edge (upper) -> leading edge -> trailing edge (lower)
  const ringCount = halfChordSegs * 2 + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= spanSegs; iz++) {
    const tz = iz / spanSegs;
    const z = zMin + (zMax - zMin) * tz;
    const droop = applyDroop ? wingDroopAtZ(z) : 0;

    // Subtle fabric tension dip between ribs (0 at rib cap, -3.5 mm mid-bay)
    let ribDip = 0;
    if (applyRibScallop) {
      const ribPhase = ((z - zMin) / SPECS.ribSpacing) % 1;
      const distFromRib = Math.sin(Math.PI * Math.max(0, Math.min(1, ribPhase)));
      ribDip = -0.0038 * distFromRib * distFromRib;
    }

    // Subtle slight taper right at extreme tip corners for realistic rounded tip feel
    const tipDist = Math.min(z - zMin, zMax - z);
    const tipRound = tipDist < 0.08 ? 0.94 + 0.06 * (tipDist / 0.08) : 1.0;

    for (let ic = 0; ic < ringCount; ic++) {
      let uChord: number;
      let isTop: boolean;
      if (ic <= halfChordSegs) {
        // Trailing edge (1) -> Leading edge (0) along TOP surface
        uChord = 1 - ic / halfChordSegs;
        isTop = true;
      } else {
        // Leading edge (0) -> Trailing edge (1) along BOTTOM surface
        uChord = (ic - halfChordSegs) / halfChordSegs;
        isTop = false;
      }

      // Slightly round the planform corners of the wingtips
      const cornerShrink =
        tipDist < 0.22
          ? 0.09 * Math.pow(1 - tipDist / 0.22, 2) * (Math.pow(uChord - 0.5, 2) * 4)
          : 0;
      const xLocal = leadX - (uChord * chord) * (1 - cornerShrink) - cornerShrink * chord * 0.5;
      const camber = airfoilCamberY(uChord, chord, camberRatio);
      const halfT = airfoilHalfThickness(uChord, maxThickness) * tipRound;
      const yOffset = isTop ? halfT + ribDip : -halfT + ribDip * 0.35;
      const y = baseY + camber + droop + yOffset;

      positions.push(xLocal, y, z);

      // UV: u maps cleanly to rib spacing (8 ribs per texture tile)
      const uvU = applyRibScallop ? (z - zMin) / (SPECS.ribSpacing * 8) : tz;
      const uvV = uChord;
      uvs.push(uvU, uvV);
    }
  }

  for (let iz = 0; iz < spanSegs; iz++) {
    for (let ic = 0; ic < ringCount - 1; ic++) {
      const a = iz * ringCount + ic;
      const b = a + 1;
      const c = (iz + 1) * ringCount + ic;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap both ends (left & right wingtip chords)
  const buildCap = (iz: number, flip: boolean) => {
    const baseIdx = iz * ringCount;
    for (let k = 0; k < halfChordSegs; k++) {
      const top0 = baseIdx + k;
      const top1 = baseIdx + k + 1;
      const bot0 = baseIdx + (ringCount - 1 - k);
      const bot1 = baseIdx + (ringCount - 2 - k);
      if (flip) {
        indices.push(top0, top1, bot0);
        indices.push(top1, bot1, bot0);
      } else {
        indices.push(top0, bot0, top1);
        indices.push(top1, bot0, bot1);
      }
    }
  };
  buildCap(0, false);
  buildCap(spanSegs, true);

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);

  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;

  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  mesh.material = material;
  mesh.parent = parent;
  return mesh;
}

/**
 * Builds a vertical flat-cambered fabric rudder panel with thin wooden frame edges.
 */
function createRudderPanel(
  name: string,
  zPos: number,
  materials: FlyerMaterials,
  scene: Scene,
  parent: TransformNode,
): Mesh {
  const leadX = SPECS.rudderTrailX + SPECS.rudderChord;
  const botY = SPECS.rudderBottomY;
  const topY = botY + SPECS.rudderHeight;
  const centerY = (botY + topY) * 0.5;
  const centerX = (leadX + SPECS.rudderTrailX) * 0.5;

  const panel = MeshBuilder.CreateBox(
    name,
    {
      width: SPECS.rudderChord - 0.02,
      height: SPECS.rudderHeight - 0.02,
      depth: 0.022,
    },
    scene,
  );
  panel.position.set(centerX, centerY, zPos);
  panel.material = materials.muslinControl;
  panel.parent = parent;

  // Frame perimeter spars (spruce)
  const r = 0.014;
  createStrutBetween(`${name}_lead`, new Vector3(leadX, botY, zPos), new Vector3(leadX, topY, zPos), r, r, materials.spruce, scene, parent, 8);
  createStrutBetween(`${name}_trail`, new Vector3(SPECS.rudderTrailX, botY, zPos), new Vector3(SPECS.rudderTrailX, topY, zPos), r, r, materials.spruce, scene, parent, 8);
  createStrutBetween(`${name}_top`, new Vector3(SPECS.rudderTrailX, topY, zPos), new Vector3(leadX, topY, zPos), r, r, materials.spruce, scene, parent, 8);
  createStrutBetween(`${name}_bot`, new Vector3(SPECS.rudderTrailX, botY, zPos), new Vector3(leadX, botY, zPos), r, r, materials.spruce, scene, parent, 8);

  // Horizontal internal rib battens
  for (let i = 1; i <= 4; i++) {
    const ry = botY + (SPECS.rudderHeight * i) / 5;
    createStrutBetween(
      `${name}_rib_${i}`,
      new Vector3(SPECS.rudderTrailX, ry, zPos),
      new Vector3(leadX, ry, zPos),
      0.008,
      0.014,
      materials.spruce,
      scene,
      parent,
      6,
    );
  }

  return panel;
}

export function buildStage1Airframe(
  scene: Scene,
  materials: FlyerMaterials,
  parent: TransformNode,
  shadowGen: ShadowGenerator,
): Stage1Refs {
  const root = new TransformNode('Stage1_FrameAndWings', scene);
  root.parent = parent;

  const cast = (mesh: Mesh) => {
    shadowGen.addShadowCaster(mesh);
    mesh.receiveShadows = true;
  };

  // 1. Upper & Lower Main Wings (biplane, no sweep, no stagger)
  const upperWing = new TransformNode('UpperWing', scene);
  upperWing.parent = root;
  const upperMesh = createAirfoilSurfaceMesh(
    'UpperWing_MuslinAirfoil',
    SPECS.wingLeftTipZ,
    SPECS.wingRightTipZ,
    SPECS.wingChord,
    SPECS.wingLeadX,
    SPECS.upperWingBaseY,
    SPECS.wingCamberRatio,
    0.056,
    true,
    true,
    84,
    20,
    materials.muslinWing,
    scene,
    upperWing,
  );
  cast(upperMesh);

  const lowerWing = new TransformNode('LowerWing', scene);
  lowerWing.parent = root;
  const lowerMesh = createAirfoilSurfaceMesh(
    'LowerWing_MuslinAirfoil',
    SPECS.wingLeftTipZ,
    SPECS.wingRightTipZ,
    SPECS.wingChord,
    SPECS.wingLeadX,
    SPECS.lowerWingBaseY,
    SPECS.wingCamberRatio,
    0.048,
    true,
    true,
    84,
    20,
    materials.muslinWing,
    scene,
    lowerWing,
  );
  cast(lowerMesh);

  // Curved wingtip ash bows & leading edge trim
  for (const isUpper of [true, false]) {
    const parentWing = isUpper ? upperWing : lowerWing;
    const tag = isUpper ? 'Upper' : 'Lower';
    for (const side of ['left', 'right'] as const) {
      const tipZ = side === 'left' ? SPECS.wingLeftTipZ : SPECS.wingRightTipZ;
      const bowPts: Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const x = SPECS.wingLeadX - u * SPECS.wingChord;
        bowPts.push(new Vector3(x, wingSurfaceY(isUpper, x, tipZ, 'mid'), tipZ));
      }
      const bow = createCurvedTube(`${tag}Wing_TipBow_${side}`, bowPts, 0.017, materials.ash, scene, parentWing, 8);
      cast(bow);
    }

    // Subtle exposed spruce leading edge nose strip
    const lePts: Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const z = SPECS.wingLeftTipZ + (SPECS.wingRightTipZ - SPECS.wingLeftTipZ) * (i / 28);
      lePts.push(new Vector3(SPECS.wingLeadX, wingSurfaceY(isUpper, SPECS.wingLeadX, z, 'mid'), z));
    }
    const le = createCurvedTube(`${tag}Wing_LeadingSpar`, lePts, 0.016, materials.spruce, scene, parentWing, 8);
    cast(le);
  }

  // 2. Interplane Struts (rounded airfoil-ish spruce uprights with iron sockets)
  const strutsGroup = new TransformNode('InterplaneStruts', scene);
  strutsGroup.parent = root;

  const frontSparX = SPECS.wingLeadX - 0.14;
  const rearSparX = SPECS.wingLeadX - 1.38;

  for (let i = 0; i < SPECS.strutStationsZ.length; i++) {
    const z = SPECS.strutStationsZ[i];
    const isOuter = i === 0 || i === SPECS.strutStationsZ.length - 1;
    const rx = isOuter ? 0.022 : 0.028; // slightly deeper fore-and-aft (streamlined)
    const rz = isOuter ? 0.014 : 0.017;

    for (const [label, sx] of [
      ['Front', frontSparX],
      ['Rear', rearSparX],
    ] as const) {
      const pBot = new Vector3(sx, wingSurfaceY(false, sx, z, 'top') - 0.01, z);
      const pTop = new Vector3(sx, wingSurfaceY(true, sx, z, 'bottom') + 0.01, z);
      const strut = createStrutBetween(`Strut_${label}_${i}`, pBot, pTop, rx, rz, materials.spruce, scene, strutsGroup, 10);
      cast(strut);

      // Small dark iron socket ferrules at bottom & top of each strut
      for (const [endLabel, py] of [
        ['B', pBot.y + 0.025],
        ['T', pTop.y - 0.025],
      ] as const) {
        const ferrule = MeshBuilder.CreateCylinder(
          `Ferrule_${label}_${i}_${endLabel}`,
          { height: 0.05, diameter: rx * 2.15, tessellation: 10 },
          scene,
        );
        ferrule.scaling.z = rz / rx;
        ferrule.position.set(sx, py, z);
        ferrule.material = materials.ironDark;
        ferrule.parent = strutsGroup;
      }
    }
  }

  // 3. Wing Bracing Wires (diagonal X-cables in every bay)
  const wiresGroup = new TransformNode('WingBracingWires', scene);
  wiresGroup.parent = root;
  const wireR = 0.0028;

  for (let i = 0; i < SPECS.strutStationsZ.length - 1; i++) {
    const z0 = SPECS.strutStationsZ[i];
    const z1 = SPECS.strutStationsZ[i + 1];
    const isCenterBay = z0 < 0 && z1 > 0;

    // Front bay cross-bracing (leave lower-front center bay open where pilot lies!)
    if (!isCenterBay) {
      const fB0 = new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z0, 'top'), z0);
      const fT0 = new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z0, 'bottom'), z0);
      const fB1 = new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z1, 'top'), z1);
      const fT1 = new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z1, 'bottom'), z1);
      createStrutBetween(`Wire_Front_${i}_A`, fB0, fT1, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
      createStrutBetween(`Wire_Front_${i}_B`, fT0, fB1, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
    } else {
      // Partial upper corner knee stays in center bay (historical detail)
      const fT0 = new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z0, 'bottom'), z0);
      const fB0 = new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z0, 'top') + 0.55, z0);
      const fT1 = new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z1, 'bottom'), z1);
      const fB1 = new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z1, 'top') + 0.55, z1);
      createStrutBetween('Wire_CenterStay_L', fB0, new Vector3(frontSparX, fT0.y, z0 + 0.42), wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
      createStrutBetween('Wire_CenterStay_R', fB1, new Vector3(frontSparX, fT1.y, z1 - 0.42), wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
    }

    // Rear bay cross-bracing (skip center bay slightly for engine/warping clarity, keep subtle rear truss)
    const rB0 = new Vector3(rearSparX, wingSurfaceY(false, rearSparX, z0, 'top'), z0);
    const rT0 = new Vector3(rearSparX, wingSurfaceY(true, rearSparX, z0, 'bottom'), z0);
    const rB1 = new Vector3(rearSparX, wingSurfaceY(false, rearSparX, z1, 'top'), z1);
    const rT1 = new Vector3(rearSparX, wingSurfaceY(true, rearSparX, z1, 'bottom'), z1);
    createStrutBetween(`Wire_Rear_${i}_A`, rB0, rT1, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
    createStrutBetween(`Wire_Rear_${i}_B`, rT0, rB1, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
  }

  // Drag bracing wires between front & rear struts at each station
  for (let i = 0; i < SPECS.strutStationsZ.length; i++) {
    const z = SPECS.strutStationsZ[i];
    if (Math.abs(z) < 0.8) continue; // Keep center bay clear for Orville & engine
    const fB = new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z, 'top'), z);
    const fT = new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z, 'bottom'), z);
    const rB = new Vector3(rearSparX, wingSurfaceY(false, rearSparX, z, 'top'), z);
    const rT = new Vector3(rearSparX, wingSurfaceY(true, rearSparX, z, 'bottom'), z);
    createStrutBetween(`Wire_Drag_${i}_A`, fB, rT, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
    createStrutBetween(`Wire_Drag_${i}_B`, fT, rB, wireR, wireR, materials.wireSteel, scene, wiresGroup, 5);
  }

  // 4. Two Curved Wooden Skids (ash) — NO wheels!
  const skidsGroup = new TransformNode('Skids', scene);
  skidsGroup.parent = root;

  const skidProfile = (x: number): number => {
    if (x <= 0.65) return 0.025; // flat runner bottom (skid thickness 0.05 -> bottom touches y = 0.0 exact)
    const t = Math.min(1, (x - 0.65) / (SPECS.skidFrontTipX - 0.65));
    return 0.025 + 1.56 * Math.pow(t, 2.05);
  };

  for (const side of ['left', 'right'] as const) {
    const z = side === 'left' ? -SPECS.skidHalfTrackZ : SPECS.skidHalfTrackZ;
    const pts: Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const x = SPECS.skidRearX + (SPECS.skidFrontTipX - SPECS.skidRearX) * (i / steps);
      pts.push(new Vector3(x, skidProfile(x), z));
    }
    const runner = createCurvedTube(`Skid_Runner_${side}`, pts, 0.025, materials.ash, scene, skidsGroup, 8);
    cast(runner);

    // Three upright/angled struts connecting each skid to lower wing spars
    const rearAttachX = -0.82;
    const midAttachX = 0.06;
    const frontAttachX = frontSparX;
    const rearBottom = new Vector3(rearAttachX, skidProfile(rearAttachX), z);
    const midBottom = new Vector3(midAttachX, skidProfile(midAttachX), z);
    const frontBottom = new Vector3(0.85, skidProfile(0.85), z);

    const s1 = createStrutBetween(
      `Skid_Strut_Rear_${side}`,
      rearBottom,
      new Vector3(rearSparX, wingSurfaceY(false, rearSparX, z, 'bottom'), z),
      0.022,
      0.017,
      materials.ash,
      scene,
      skidsGroup,
      8,
    );
    const s2 = createStrutBetween(
      `Skid_Strut_Mid_${side}`,
      midBottom,
      new Vector3(midAttachX, wingSurfaceY(false, midAttachX, z, 'bottom'), z),
      0.022,
      0.017,
      materials.ash,
      scene,
      skidsGroup,
      8,
    );
    const s3 = createStrutBetween(
      `Skid_Strut_Front_${side}`,
      frontBottom,
      new Vector3(frontAttachX, wingSurfaceY(false, frontAttachX, z, 'bottom'), z),
      0.022,
      0.017,
      materials.ash,
      scene,
      skidsGroup,
      8,
    );
    // Diagonal brace from rear bottom forward to mid top
    const s4 = createStrutBetween(
      `Skid_Brace_${side}`,
      new Vector3(-0.35, skidProfile(-0.35), z),
      new Vector3(frontAttachX, wingSurfaceY(false, frontAttachX, z, 'bottom'), z),
      0.018,
      0.014,
      materials.ash,
      scene,
      skidsGroup,
      8,
    );
    cast(s1);
    cast(s2);
    cast(s3);
    cast(s4);

    // Skid-to-elevator upper truss boom
    const upperBoom = createStrutBetween(
      `ElevatorOutrigger_Upper_${side}`,
      new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z, 'bottom'), z),
      new Vector3(SPECS.skidFrontTipX - 0.12, SPECS.elevatorLowerY + SPECS.elevatorGap, z),
      0.02,
      0.016,
      materials.spruce,
      scene,
      skidsGroup,
      8,
    );
    // Lower forward diagonal tie from lower wing front spar to skid curve
    const midBoom = createStrutBetween(
      `ElevatorOutrigger_Mid_${side}`,
      new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z, 'mid'), z),
      new Vector3(2.85, skidProfile(2.85), z),
      0.017,
      0.014,
      materials.spruce,
      scene,
      skidsGroup,
      8,
    );
    cast(upperBoom);
    cast(midBoom);

    // Wire cross-bracing along forward outrigger bay
    createStrutBetween(
      `Wire_Outrigger_Front_${side}_A`,
      new Vector3(frontSparX, wingSurfaceY(true, frontSparX, z, 'bottom'), z),
      new Vector3(2.85, skidProfile(2.85), z),
      wireR,
      wireR,
      materials.wireSteel,
      scene,
      wiresGroup,
      5,
    );
    createStrutBetween(
      `Wire_Outrigger_Front_${side}_B`,
      new Vector3(frontSparX, wingSurfaceY(false, frontSparX, z, 'mid'), z),
      new Vector3(SPECS.skidFrontTipX - 0.12, SPECS.elevatorLowerY + SPECS.elevatorGap, z),
      wireR,
      wireR,
      materials.wireSteel,
      scene,
      wiresGroup,
      5,
    );
  }

  // Horizontal crossbars connecting left & right skids
  for (const bx of [-0.6, 0.25, 0.95, 2.55, 3.22]) {
    const by = skidProfile(bx);
    const cross = createStrutBetween(
      `Skid_Crossbar_${bx}`,
      new Vector3(bx, by, -SPECS.skidHalfTrackZ),
      new Vector3(bx, by, SPECS.skidHalfTrackZ),
      0.02,
      0.016,
      materials.ash,
      scene,
      skidsGroup,
      8,
    );
    cast(cross);
  }

  // Front Elevator Outriggers vertical cross-struts (supporting double elevator frame)
  const elevOutriggers = new TransformNode('ElevatorOutriggers', scene);
  elevOutriggers.parent = root;
  const elevCenterX = SPECS.elevatorLeadX - SPECS.elevatorChord * 0.5;

  for (const side of ['left', 'right'] as const) {
    const z = side === 'left' ? -SPECS.skidHalfTrackZ : SPECS.skidHalfTrackZ;
    const pBot = new Vector3(elevCenterX, SPECS.elevatorLowerY - 0.04, z);
    const pTop = new Vector3(elevCenterX, SPECS.elevatorLowerY + SPECS.elevatorGap + 0.04, z);
    const post = createStrutBetween(`Elevator_Post_${side}`, pBot, pTop, 0.02, 0.016, materials.spruce, scene, elevOutriggers, 8);
    cast(post);
  }

  // Diagonal X-wire between elevator front posts
  createStrutBetween(
    'Wire_Elevator_Cross_A',
    new Vector3(elevCenterX, SPECS.elevatorLowerY, -SPECS.skidHalfTrackZ),
    new Vector3(elevCenterX, SPECS.elevatorLowerY + SPECS.elevatorGap, SPECS.skidHalfTrackZ),
    wireR,
    wireR,
    materials.wireSteel,
    scene,
    wiresGroup,
    5,
  );
  createStrutBetween(
    'Wire_Elevator_Cross_B',
    new Vector3(elevCenterX, SPECS.elevatorLowerY + SPECS.elevatorGap, -SPECS.skidHalfTrackZ),
    new Vector3(elevCenterX, SPECS.elevatorLowerY, SPECS.skidHalfTrackZ),
    wireR,
    wireR,
    materials.wireSteel,
    scene,
    wiresGroup,
    5,
  );

  // 5. FRONT: Double Horizontal Elevator (total area = 4.6 m²)
  const elevatorPivot = new TransformNode('FrontElevator', scene);
  elevatorPivot.position.set(elevCenterX, SPECS.elevatorLowerY + SPECS.elevatorGap * 0.5, 0);
  elevatorPivot.parent = root;

  const halfElevGap = SPECS.elevatorGap * 0.5;
  const elevUpper = createAirfoilSurfaceMesh(
    'FrontElevator_Upper',
    -SPECS.elevatorSpan * 0.5,
    SPECS.elevatorSpan * 0.5,
    SPECS.elevatorChord,
    SPECS.elevatorChord * 0.5,
    halfElevGap,
    0.032,
    0.022,
    false,
    false,
    24,
    10,
    materials.muslinControl,
    scene,
    elevatorPivot,
  );
  const elevLower = createAirfoilSurfaceMesh(
    'FrontElevator_Lower',
    -SPECS.elevatorSpan * 0.5,
    SPECS.elevatorSpan * 0.5,
    SPECS.elevatorChord,
    SPECS.elevatorChord * 0.5,
    -halfElevGap,
    0.032,
    0.022,
    false,
    false,
    24,
    10,
    materials.muslinControl,
    scene,
    elevatorPivot,
  );
  cast(elevUpper);
  cast(elevLower);

  // Interplane elevator struts (4 pairs across the 3.66 m span)
  for (const ez of [-1.72, -0.64, 0.64, 1.72]) {
    const s = createStrutBetween(
      `Elevator_Strut_${ez}`,
      new Vector3(0.06, -halfElevGap, ez),
      new Vector3(0.06, halfElevGap, ez),
      0.012,
      0.01,
      materials.spruce,
      scene,
      elevatorPivot,
      6,
    );
    const sRear = createStrutBetween(
      `Elevator_Strut_Rear_${ez}`,
      new Vector3(-0.18, -halfElevGap, ez),
      new Vector3(-0.18, halfElevGap, ez),
      0.012,
      0.01,
      materials.spruce,
      scene,
      elevatorPivot,
      6,
    );
    cast(s);
    cast(sRear);
  }

  // Outer bay elevator wires
  for (const [za, zb] of [
    [-1.72, -0.64],
    [0.64, 1.72],
  ]) {
    createStrutBetween(
      `Wire_Elev_${za}_A`,
      new Vector3(0.06, -halfElevGap, za),
      new Vector3(0.06, halfElevGap, zb),
      0.0022,
      0.0022,
      materials.wireSteel,
      scene,
      elevatorPivot,
      5,
    );
    createStrutBetween(
      `Wire_Elev_${za}_B`,
      new Vector3(0.06, halfElevGap, za),
      new Vector3(0.06, -halfElevGap, zb),
      0.0022,
      0.0022,
      materials.wireSteel,
      scene,
      elevatorPivot,
      5,
    );
  }

  // Central elevator bellcrank arm (connected to Stage 2 pushrod)
  const crank = createBeamBetween(
    'Elevator_Bellcrank',
    new Vector3(0.04, -halfElevGap - 0.16, 0),
    new Vector3(0.04, -halfElevGap + 0.04, 0),
    0.032,
    0.02,
    materials.ash,
    scene,
    elevatorPivot,
  );
  cast(crank);

  // 6. REAR: Twin Vertical Rudders & Outrigger Booms (total area = 1.9 m²)
  const rudderOutriggers = new TransformNode('RudderOutriggers', scene);
  rudderOutriggers.parent = root;

  const rudderLeadX = SPECS.rudderTrailX + SPECS.rudderChord;
  const rPivotX = rudderLeadX - 0.14;
  const rBotY = SPECS.rudderBottomY;
  const rTopY = rBotY + SPECS.rudderHeight;
  const rHalfZ = SPECS.rudderSpacingZ * 0.5;

  for (const side of ['left', 'right'] as const) {
    const zWing = side === 'left' ? -0.76 : 0.76;
    const zRudder = side === 'left' ? -rHalfZ : rHalfZ;

    // Upper & lower tapered spruce outrigger booms from rear center struts to rudder frame
    const upperBoom = createStrutBetween(
      `Rudder_Boom_Upper_${side}`,
      new Vector3(rearSparX, wingSurfaceY(true, rearSparX, zWing, 'bottom'), zWing),
      new Vector3(rPivotX, rTopY - 0.04, zRudder),
      0.02,
      0.017,
      materials.spruce,
      scene,
      rudderOutriggers,
      8,
    );
    const lowerBoom = createStrutBetween(
      `Rudder_Boom_Lower_${side}`,
      new Vector3(rearSparX, wingSurfaceY(false, rearSparX, zWing, 'top'), zWing),
      new Vector3(rPivotX, rBotY + 0.04, zRudder),
      0.02,
      0.017,
      materials.spruce,
      scene,
      rudderOutriggers,
      8,
    );
    // Diagonal side wires stabilizing aft boom
    createStrutBetween(
      `Wire_RudderBoom_${side}_A`,
      new Vector3(rearSparX, wingSurfaceY(true, rearSparX, zWing, 'bottom'), zWing),
      new Vector3(rPivotX, rBotY + 0.04, zRudder),
      wireR,
      wireR,
      materials.wireSteel,
      scene,
      wiresGroup,
      5,
    );
    createStrutBetween(
      `Wire_RudderBoom_${side}_B`,
      new Vector3(rearSparX, wingSurfaceY(false, rearSparX, zWing, 'top'), zWing),
      new Vector3(rPivotX, rTopY - 0.04, zRudder),
      wireR,
      wireR,
      materials.wireSteel,
      scene,
      wiresGroup,
      5,
    );
    cast(upperBoom);
    cast(lowerBoom);
  }

  // Horizontal spacer bars between twin rudder pivots
  createStrutBetween(
    'Rudder_Spacer_Top',
    new Vector3(rPivotX, rTopY, -rHalfZ),
    new Vector3(rPivotX, rTopY, rHalfZ),
    0.014,
    0.014,
    materials.spruce,
    scene,
    rudderOutriggers,
    8,
  );
  createStrutBetween(
    'Rudder_Spacer_Bot',
    new Vector3(rPivotX, rBotY, -rHalfZ),
    new Vector3(rPivotX, rBotY, rHalfZ),
    0.014,
    0.014,
    materials.spruce,
    scene,
    rudderOutriggers,
    8,
  );

  const rudderPivot = new TransformNode('RearRudders', scene);
  rudderPivot.parent = root;
  const rLeft = createRudderPanel('RearRudder_Left', -rHalfZ, materials, scene, rudderPivot);
  const rRight = createRudderPanel('RearRudder_Right', rHalfZ, materials, scene, rudderPivot);
  cast(rLeft);
  cast(rRight);

  // Horizontal tie bars linking the two moving rudder blades
  for (const ty of [rBotY + 0.06, rTopY - 0.06]) {
    createStrutBetween(
      `Rudder_Tie_${ty.toFixed(2)}`,
      new Vector3(SPECS.rudderTrailX + 0.08, ty, -rHalfZ),
      new Vector3(SPECS.rudderTrailX + 0.08, ty, rHalfZ),
      0.01,
      0.01,
      materials.spruce,
      scene,
      rudderPivot,
      6,
    );
  }

  return {
    root,
    upperWing,
    lowerWing,
    elevatorPivot,
    rudderPivot,
    elevatorAreaM2: 2 * SPECS.elevatorSpan * SPECS.elevatorChord,
    rudderAreaM2: 2 * SPECS.rudderHeight * SPECS.rudderChord,
  };
}
