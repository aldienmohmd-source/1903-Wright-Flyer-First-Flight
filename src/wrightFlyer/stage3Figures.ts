import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { FlyerMaterials } from './materials';
import { SPECS, wingSurfaceY } from './specs';
import { createCurvedTube, createStrutBetween } from './geoHelpers';

export interface Stage3Refs {
  orvilleRoot: TransformNode;
  wilburRoot: TransformNode;
  wilburLimbs: {
    leftLeg: TransformNode;
    rightLeg: TransformNode;
    leftArm: TransformNode;
    rightArm: TransformNode;
    torso: TransformNode;
  };
  setVisible: (v: boolean) => void;
}

/**
 * Builds a detailed sculpted 1903 head with jaw, nose, ears, eyes, hair, optional moustache, and flat cap.
 * Local orientation: +X = forward (face direction), +Y = up (top of head), +Z = character's right.
 */
function buildSculptedHead(
  name: string,
  skinMat: PBRMaterial,
  materials: FlyerMaterials,
  hasMoustache: boolean,
  isLean: boolean,
  scene: Scene,
  parent: TransformNode,
  cast: (m: Mesh) => void,
): TransformNode {
  const head = new TransformNode(`${name}_Head`, scene);
  head.parent = parent;

  const widthScale = isLean ? 0.88 : 0.96;

  // Cranium + tapered jaw (two layered sculpted forms for natural skull silhouette)
  const cranium = MeshBuilder.CreateSphere(
    `${name}_Cranium`,
    { diameterX: 0.21, diameterY: 0.24, diameterZ: 0.175 * widthScale, segments: 18 },
    scene,
  );
  cranium.position.set(0, 0.015, 0);
  cranium.material = skinMat;
  cranium.parent = head;
  cast(cranium);

  const jaw = MeshBuilder.CreateSphere(
    `${name}_Jaw`,
    { diameterX: 0.145, diameterY: 0.135, diameterZ: 0.13 * widthScale, segments: 14 },
    scene,
  );
  jaw.position.set(0.032, -0.055, 0);
  jaw.rotation.z = -0.18;
  jaw.material = skinMat;
  jaw.parent = head;
  cast(jaw);

  // Subtle nose bridge + tip
  const nose = MeshBuilder.CreateBox(
    `${name}_Nose`,
    { width: 0.042, height: 0.056, depth: 0.024 },
    scene,
  );
  nose.position.set(0.103, -0.008, 0);
  nose.rotation.z = -0.22;
  nose.material = skinMat;
  nose.parent = head;

  // Brow ridge
  const brow = MeshBuilder.CreateBox(
    `${name}_Brow`,
    { width: 0.026, height: 0.018, depth: 0.095 * widthScale },
    scene,
  );
  brow.position.set(0.088, 0.034, 0);
  brow.material = skinMat;
  brow.parent = head;

  // Eyes + eyebrows
  const eyeMat = new PBRMaterial(`${name}_EyeMat`, scene);
  eyeMat.albedoColor = new Color3(0.12, 0.11, 0.1);
  eyeMat.roughness = 0.2;
  for (const side of [-1, 1]) {
    const ear = MeshBuilder.CreateSphere(
      `${name}_Ear_${side}`,
      { diameterX: 0.038, diameterY: 0.058, diameterZ: 0.018, segments: 8 },
      scene,
    );
    ear.position.set(-0.006, 0.0, side * 0.085 * widthScale);
    ear.material = skinMat;
    ear.parent = head;

    const eye = MeshBuilder.CreateSphere(`${name}_Eye_${side}`, { diameter: 0.016, segments: 8 }, scene);
    eye.position.set(0.092, 0.016, side * 0.031 * widthScale);
    eye.material = eyeMat;
    eye.parent = head;

    const eyebrow = MeshBuilder.CreateBox(
      `${name}_Eyebrow_${side}`,
      { width: 0.016, height: 0.007, depth: 0.032 },
      scene,
    );
    eyebrow.position.set(0.094, 0.033, side * 0.031 * widthScale);
    eyebrow.rotation.x = side * 0.08;
    eyebrow.material = materials.hairDark;
    eyebrow.parent = head;
  }

  // Hair around temples & nape below cap
  const hairBack = MeshBuilder.CreateSphere(
    `${name}_HairBack`,
    { diameterX: 0.18, diameterY: 0.145, diameterZ: 0.172 * widthScale, segments: 12 },
    scene,
  );
  hairBack.position.set(-0.028, 0.01, 0);
  hairBack.material = materials.hairDark;
  hairBack.parent = head;

  // Orville's distinctive trimmed 1903 dark moustache
  if (hasMoustache) {
    const mPts = [
      new Vector3(0.095, -0.056, -0.042),
      new Vector3(0.11, -0.047, -0.02),
      new Vector3(0.114, -0.044, 0),
      new Vector3(0.11, -0.047, 0.02),
      new Vector3(0.095, -0.056, 0.042),
    ];
    const moustache = createCurvedTube(`${name}_Moustache`, mPts, 0.011, materials.hairDark, scene, head, 8);
    cast(moustache);
  }

  // Subtle mouth line
  const mouth = MeshBuilder.CreateBox(`${name}_Mouth`, { width: 0.01, height: 0.005, depth: 0.042 }, scene);
  mouth.position.set(0.095, -0.068, 0);
  mouth.material = materials.hairDark;
  mouth.parent = head;

  // Flat Tweed Driving / Newsboy Cap (crown + curved visor brim)
  const capGroup = new TransformNode(`${name}_FlatCap`, scene);
  capGroup.position.set(-0.005, 0.09, 0);
  capGroup.rotation.z = -0.08;
  capGroup.parent = head;

  const crown = MeshBuilder.CreateSphere(
    `${name}_CapCrown`,
    { diameterX: 0.255, diameterY: 0.082, diameterZ: 0.215, segments: 16 },
    scene,
  );
  crown.position.set(0.005, 0.012, 0);
  crown.material = materials.capTweed;
  crown.parent = capGroup;
  cast(crown);

  // Cap visor brim curving down over forehead
  const visor = MeshBuilder.CreateCylinder(
    `${name}_CapVisor`,
    { height: 0.014, diameter: 0.165, tessellation: 14 },
    scene,
  );
  visor.scaling.set(1.1, 1, 0.96);
  visor.position.set(0.098, -0.018, 0);
  visor.rotation.z = -0.14;
  visor.material = materials.capTweed;
  visor.parent = capGroup;
  cast(visor);

  return head;
}

/**
 * Builds a sculpted hand (palm + thumb + 4 curled or open fingers).
 */
function buildSculptedHand(
  name: string,
  skinMat: PBRMaterial,
  side: 1 | -1,
  gripping: boolean,
  scene: Scene,
  parent: TransformNode,
): TransformNode {
  const hand = new TransformNode(`${name}_Hand`, scene);
  hand.parent = parent;

  const palm = MeshBuilder.CreateBox(`${name}_Palm`, { width: 0.085, height: 0.032, depth: 0.072 }, scene);
  palm.position.set(0.04, 0, 0);
  palm.material = skinMat;
  palm.parent = hand;

  // 4 fingers
  for (let f = 0; f < 4; f++) {
    const fz = -0.025 + f * 0.017;
    const fLen = f === 1 || f === 2 ? 0.068 : f === 0 ? 0.06 : 0.052;
    const finger = MeshBuilder.CreateCylinder(`${name}_F_${f}`, { height: fLen, diameter: 0.013, tessellation: 6 }, scene);
    if (gripping) {
      finger.rotation.z = Math.PI * 0.18;
      finger.position.set(0.09, -0.024, fz);
    } else {
      finger.rotation.z = Math.PI * 0.52;
      finger.position.set(0.082 + fLen * 0.35, -0.004, fz);
    }
    finger.material = skinMat;
    finger.parent = hand;
  }

  // Thumb
  const thumb = MeshBuilder.CreateCylinder(`${name}_Thumb`, { height: 0.05, diameter: 0.015, tessellation: 6 }, scene);
  thumb.position.set(0.035, gripping ? -0.018 : -0.002, -side * 0.045);
  thumb.rotation.x = side * (gripping ? 0.65 : 1.05);
  thumb.rotation.z = Math.PI * 0.38;
  thumb.material = skinMat;
  thumb.parent = hand;

  return hand;
}

/**
 * Builds a leather 1903 ankle boot.
 */
function buildBoot(name: string, materials: FlyerMaterials, scene: Scene, parent: TransformNode, cast: (m: Mesh) => void): TransformNode {
  const boot = new TransformNode(name, scene);
  boot.parent = parent;

  const ankle = MeshBuilder.CreateCylinder(`${name}_Ankle`, { height: 0.11, diameter: 0.092, tessellation: 10 }, scene);
  ankle.position.set(0, 0.05, 0);
  ankle.material = materials.leatherBoot;
  ankle.parent = boot;
  cast(ankle);

  const foot = MeshBuilder.CreateBox(`${name}_Foot`, { width: 0.25, height: 0.068, depth: 0.095 }, scene);
  foot.position.set(0.075, 0.026, 0);
  foot.material = materials.leatherBoot;
  foot.parent = boot;
  cast(foot);

  const toe = MeshBuilder.CreateSphere(`${name}_Toe`, { diameterX: 0.09, diameterY: 0.062, diameterZ: 0.094, segments: 10 }, scene);
  toe.position.set(0.195, 0.024, 0);
  toe.material = materials.leatherBoot;
  toe.parent = boot;
  cast(toe);

  return boot;
}

export function buildStage3Figures(
  scene: Scene,
  materials: FlyerMaterials,
  flyerParent: TransformNode,
  groundParent: TransformNode,
  elevatorLeverHandlePos: Vector3,
  shadowGen: ShadowGenerator,
): Stage3Refs {
  const cast = (mesh: Mesh) => {
    shadowGen.addShadowCaster(mesh);
    mesh.receiveShadows = true;
  };

  // =========================================================================
  // 1. ORVILLE WRIGHT (age 32, 1.75 m, moustache, dark suit, collar, tie, cap)
  //    Lies PRONE on stomach on lower wing, left of center (Z = -0.38),
  //    head forward (+X), hips in hip cradle, L hand on elevator lever,
  //    R hand holding strut.
  // =========================================================================
  const orvilleRoot = new TransformNode('OrvilleWright', scene);
  orvilleRoot.parent = flyerParent;

  const pZ = SPECS.pilotZ; // -0.38 m
  const wingBaseY = wingSurfaceY(false, 0.0, pZ, 'top');

  // Hips nestled in the wooden hip cradle (~X = -0.14)
  const oPelvisPos = new Vector3(-0.14, wingBaseY + 0.14, pZ);
  const oChestPos = new Vector3(0.42, wingBaseY + 0.2, pZ);
  const oShoulderY = wingBaseY + 0.24;

  // Pelvis & hips
  const oPelvis = MeshBuilder.CreateSphere(
    'Orville_Pelvis',
    { diameterX: 0.28, diameterY: 0.19, diameterZ: 0.31, segments: 14 },
    scene,
  );
  oPelvis.position.copyFrom(oPelvisPos);
  oPelvis.material = materials.orvilleSuit;
  oPelvis.parent = orvilleRoot;
  cast(oPelvis);

  // Dark wool sack-coat torso (slightly arched upward for forward visibility)
  const oTorso = createStrutBetween(
    'Orville_Torso',
    new Vector3(-0.08, wingBaseY + 0.15, pZ),
    new Vector3(0.46, wingBaseY + 0.24, pZ),
    0.165,
    0.145,
    materials.orvilleSuit,
    scene,
    orvilleRoot,
    14,
  );
  cast(oTorso);

  // Draped coat tail fold along back & hips
  const coatFold = MeshBuilder.CreateBox('Orville_CoatFold', { width: 0.32, height: 0.055, depth: 0.31 }, scene);
  coatFold.position.set(-0.08, wingBaseY + 0.23, pZ);
  coatFold.rotation.z = 0.08;
  coatFold.material = materials.orvilleSuit;
  coatFold.parent = orvilleRoot;
  cast(coatFold);

  // Broad shoulders
  const oShoulders = MeshBuilder.CreateSphere(
    'Orville_Shoulders',
    { diameterX: 0.22, diameterY: 0.18, diameterZ: 0.42, segments: 14 },
    scene,
  );
  oShoulders.position.set(0.44, oShoulderY, pZ);
  oShoulders.material = materials.orvilleSuit;
  oShoulders.parent = orvilleRoot;
  cast(oShoulders);

  // White stiff collar & necktie visible under chin
  const oNeck = MeshBuilder.CreateCylinder('Orville_Neck', { height: 0.11, diameter: 0.115, tessellation: 12 }, scene);
  oNeck.position.set(0.56, wingBaseY + 0.29, pZ);
  oNeck.rotation.z = -1.05;
  oNeck.material = materials.skin;
  oNeck.parent = orvilleRoot;

  const oCollar = MeshBuilder.CreateCylinder('Orville_Collar', { height: 0.042, diameter: 0.128, tessellation: 12 }, scene);
  oCollar.position.set(0.525, wingBaseY + 0.27, pZ);
  oCollar.rotation.z = -1.05;
  oCollar.material = materials.shirtWhite;
  oCollar.parent = orvilleRoot;

  const oTie = MeshBuilder.CreateBox('Orville_Tie', { width: 0.14, height: 0.025, depth: 0.042 }, scene);
  oTie.position.set(0.51, wingBaseY + 0.205, pZ);
  oTie.rotation.z = -0.1;
  oTie.material = materials.tieDark;
  oTie.parent = orvilleRoot;

  // Orville's head facing FORWARD (+X), tilted up looking toward the horizon!
  const oHead = buildSculptedHead('Orville', materials.skin, materials, true, false, scene, orvilleRoot, cast);
  oHead.position.set(0.64, wingBaseY + 0.34, pZ);
  oHead.rotation.z = 0.14; // chin raised slightly looking forward ahead of elevator

  // LEFT ARM reaching forward-left to grip the elevator lever handle!
  const oLShoulder = new Vector3(0.45, oShoulderY - 0.01, pZ - 0.19);
  const oLElbow = new Vector3(0.66, wingBaseY + 0.14, pZ - 0.28);
  const oLWrist = elevatorLeverHandlePos.add(new Vector3(-0.04, 0.0, 0.03));
  cast(createStrutBetween('Orville_LeftUpperArm', oLShoulder, oLElbow, 0.056, 0.056, materials.orvilleSuit, scene, orvilleRoot, 10));
  cast(createStrutBetween('Orville_LeftForearm', oLElbow, oLWrist, 0.045, 0.045, materials.orvilleSuit, scene, orvilleRoot, 10));
  // Subtle sleeve cuff ring
  const lCuff = MeshBuilder.CreateCylinder('Orville_LeftCuff', { height: 0.03, diameter: 0.072, tessellation: 10 }, scene);
  lCuff.position.copyFrom(Vector3.Lerp(oLElbow, oLWrist, 0.92));
  lCuff.rotation.z = Math.PI * 0.4;
  lCuff.material = materials.shirtWhite;
  lCuff.parent = orvilleRoot;

  const oLHand = buildSculptedHand('Orville_Left', materials.skin, -1, true, scene, orvilleRoot);
  oLHand.position.copyFrom(oLWrist);
  oLHand.rotation.y = 0.15;

  // RIGHT ARM reaching forward-right bracing/holding the strut area!
  const oRShoulder = new Vector3(0.45, oShoulderY - 0.01, pZ + 0.19);
  const oRElbow = new Vector3(0.64, wingBaseY + 0.12, pZ + 0.26);
  const oRWrist = new Vector3(0.84, wingBaseY + 0.15, pZ + 0.34);
  // Hand reaches toward forward right inner brace/spar (or add a slender pilot handhold bar near right wing spar!)
  cast(createStrutBetween('Orville_RightUpperArm', oRShoulder, oRElbow, 0.056, 0.056, materials.orvilleSuit, scene, orvilleRoot, 10));
  cast(createStrutBetween('Orville_RightForearm', oRElbow, oRWrist, 0.045, 0.045, materials.orvilleSuit, scene, orvilleRoot, 10));

  const oRHand = buildSculptedHand('Orville_Right', materials.skin, 1, true, scene, orvilleRoot);
  oRHand.position.copyFrom(oRWrist);
  oRHand.rotation.y = -0.25;

  // LEGS stretching aft along the lower wing toward trailing edge (total length ~1.75 m)
  for (const side of ['left', 'right'] as const) {
    const lz = pZ + (side === 'left' ? -0.1 : 0.1);
    const hipPt = new Vector3(-0.18, wingBaseY + 0.12, lz);
    const kneePt = new Vector3(-0.62, wingBaseY + 0.095, lz + (side === 'left' ? -0.02 : 0.02));
    const anklePt = new Vector3(-0.98, wingBaseY + 0.075, lz);
    cast(createStrutBetween(`Orville_Thigh_${side}`, hipPt, kneePt, 0.075, 0.072, materials.orvilleSuit, scene, orvilleRoot, 10));
    cast(createStrutBetween(`Orville_Calf_${side}`, kneePt, anklePt, 0.056, 0.054, materials.orvilleSuit, scene, orvilleRoot, 10));

    // Leather boot angled backward along trailing edge
    const boot = buildBoot(`Orville_Boot_${side}`, materials, scene, orvilleRoot, cast);
    boot.position.copyFrom(anklePt.add(new Vector3(-0.04, 0.0, 0)));
    boot.rotation.z = -Math.PI * 0.45;
  }

  // Subtle crease ring on Orville's suit knees/elbows
  for (const cz of [pZ - 0.12, pZ + 0.12]) {
    const fold = MeshBuilder.CreateTorus(`Orville_KneeFold_${cz}`, { diameter: 0.125, thickness: 0.012, tessellation: 10 }, scene);
    fold.position.set(-0.62, wingBaseY + 0.095, cz);
    fold.rotation.z = Math.PI * 0.5;
    fold.material = materials.orvilleSuit;
    fold.parent = orvilleRoot;
  }

  // =========================================================================
  // 2. WILBUR WRIGHT (age 36, 1.78 m, clean-shaven, lean, dark suit, tie, cap)
  //    On the ground (Y = 0) just off the RIGHT wingtip (Z = +6.55 m),
  //    having JUST let go of the wing!
  // =========================================================================
  const wilburRoot = new TransformNode('WilburWright', scene);
  wilburRoot.parent = groundParent;
  wilburRoot.position.set(-0.42, 0, SPECS.wingRightTipZ + 0.36);

  // Subtle athletic forward lean facing +X (running alongside the right wingtip)
  const wBodyHeight = SPECS.wilburHeight; // 1.78 m
  const wPelvisY = 0.96;

  // Torso pivot
  const wTorso = new TransformNode('Wilbur_TorsoPivot', scene);
  wTorso.position.set(0, wPelvisY, 0);
  wTorso.rotation.z = -0.14; // leaning forward in a sprint/jog
  wTorso.parent = wilburRoot;

  // Lean torso / dark wool coat
  const wCoat = MeshBuilder.CreateCylinder(
    'Wilbur_CoatBody',
    { height: 0.58, diameterTop: 0.35, diameterBottom: 0.3, tessellation: 16 },
    scene,
  );
  wCoat.scaling.set(0.68, 1, 1.08);
  wCoat.position.set(0, 0.28, 0);
  wCoat.material = materials.wilburSuit;
  wCoat.parent = wTorso;
  cast(wCoat);

  // Flaring lower coat skirt / coat-tails fluttering slightly aft in the 21 kt wind!
  const wSkirt = MeshBuilder.CreateCylinder(
    'Wilbur_CoatSkirt',
    { height: 0.26, diameterTop: 0.3, diameterBottom: 0.37, tessellation: 14 },
    scene,
  );
  wSkirt.scaling.set(0.76, 1, 1.08);
  wSkirt.position.set(-0.045, -0.06, 0);
  wSkirt.rotation.z = 0.22; // fluttering slightly backward
  wSkirt.material = materials.wilburSuit;
  wSkirt.parent = wTorso;
  cast(wSkirt);

  // Coat lapels, white shirt front & dark tie
  const wShirt = MeshBuilder.CreateBox('Wilbur_ShirtFront', { width: 0.04, height: 0.21, depth: 0.11 }, scene);
  wShirt.position.set(0.11, 0.44, 0);
  wShirt.material = materials.shirtWhite;
  wShirt.parent = wTorso;

  const wTie = MeshBuilder.CreateBox('Wilbur_Tie', { width: 0.046, height: 0.19, depth: 0.032 }, scene);
  wTie.position.set(0.118, 0.42, 0);
  wTie.material = materials.tieDark;
  wTie.parent = wTorso;

  // White stiff collar
  const wCollar = MeshBuilder.CreateCylinder('Wilbur_Collar', { height: 0.045, diameter: 0.125, tessellation: 12 }, scene);
  wCollar.position.set(0.01, 0.56, 0);
  wCollar.material = materials.shirtWhite;
  wCollar.parent = wTorso;

  // Neck + lean clean-shaven head (total top of head ≈ 1.78 m)
  const wNeck = MeshBuilder.CreateCylinder('Wilbur_Neck', { height: 0.1, diameter: 0.105, tessellation: 12 }, scene);
  wNeck.position.set(0.01, 0.59, 0);
  wNeck.material = materials.skinWilbur;
  wNeck.parent = wTorso;

  const wHead = buildSculptedHead('Wilbur', materials.skinWilbur, materials, false, true, scene, wTorso, cast);
  wHead.position.set(0.025, 0.69, 0);
  wHead.rotation.y = 0.35; // glancing slightly left toward the rising right wingtip!
  wHead.rotation.z = 0.12; // looking gently upward toward the climbing Flyer

  // Shoulders
  const wShoulders = MeshBuilder.CreateSphere(
    'Wilbur_Shoulders',
    { diameterX: 0.2, diameterY: 0.16, diameterZ: 0.41, segments: 12 },
    scene,
  );
  wShoulders.position.set(0, 0.51, 0);
  wShoulders.material = materials.wilburSuit;
  wShoulders.parent = wTorso;
  cast(wShoulders);

  // LEFT ARM: raised upward & inward toward the right wingtip (-Z) — just let go!
  const wLArm = new TransformNode('Wilbur_LeftArm', scene);
  wLArm.position.set(0.02, 0.5, -0.19);
  wLArm.parent = wTorso;
  cast(createStrutBetween('Wilbur_L_Upper', Vector3.Zero(), new Vector3(0.22, 0.04, -0.14), 0.052, 0.052, materials.wilburSuit, scene, wLArm, 10));
  cast(createStrutBetween('Wilbur_L_Fore', new Vector3(0.22, 0.04, -0.14), new Vector3(0.36, 0.24, -0.22), 0.042, 0.042, materials.wilburSuit, scene, wLArm, 10));
  const wLHand = buildSculptedHand('Wilbur_Left', materials.skinWilbur, -1, false, scene, wLArm);
  wLHand.position.set(0.36, 0.24, -0.22);
  wLHand.rotation.set(0.3, 0.4, 0.65); // open palm having just released the lower wingtip

  // RIGHT ARM: swinging naturally back/out for running balance
  const wRArm = new TransformNode('Wilbur_RightArm', scene);
  wRArm.position.set(-0.01, 0.5, 0.19);
  wRArm.parent = wTorso;
  cast(createStrutBetween('Wilbur_R_Upper', Vector3.Zero(), new Vector3(-0.09, -0.24, 0.08), 0.052, 0.052, materials.wilburSuit, scene, wRArm, 10));
  cast(createStrutBetween('Wilbur_R_Fore', new Vector3(-0.09, -0.24, 0.08), new Vector3(0.09, -0.34, 0.12), 0.042, 0.042, materials.wilburSuit, scene, wRArm, 10));
  const wRHand = buildSculptedHand('Wilbur_Right', materials.skinWilbur, 1, false, scene, wRArm);
  wRHand.position.set(0.09, -0.34, 0.12);
  wRHand.rotation.z = -0.3;

  // LEGS (dynamic mid-stride jogging pose on the sand)
  const buildLeg = (side: 'left' | 'right', zOff: number, hipAngle: number, kneeBend: number): TransformNode => {
    const leg = new TransformNode(`Wilbur_${side}Leg`, scene);
    leg.position.set(0, wPelvisY, zOff);
    leg.rotation.z = hipAngle;
    leg.parent = wilburRoot;

    const thighLen = 0.46;
    const calfLen = 0.45;
    const knee = new Vector3(0, -thighLen, 0);
    const ankle = new Vector3(-Math.sin(kneeBend) * calfLen, -thighLen - Math.cos(kneeBend) * calfLen, 0);
    cast(createStrutBetween(`Wilbur_${side}_Thigh`, Vector3.Zero(), knee, 0.072, 0.068, materials.wilburSuit, scene, leg, 10));
    cast(createStrutBetween(`Wilbur_${side}_Calf`, knee, ankle, 0.054, 0.052, materials.wilburSuit, scene, leg, 10));

    const boot = buildBoot(`Wilbur_Boot_${side}`, materials, scene, leg, cast);
    boot.position.copyFrom(ankle.add(new Vector3(0, -0.02, 0)));
    boot.rotation.z = -hipAngle * 0.4 + kneeBend * 0.3;
    return leg;
  };

  // Left foot planted slightly forward, right heel lifting back in mid-stride!
  const wLeftLeg = buildLeg('left', -0.095, 0.24, 0.16);
  const wRightLeg = buildLeg('right', 0.095, -0.22, 0.56);

  // Subtle calibration verify against 1.78 m target
  void wBodyHeight;

  // Subtle dark trouser crease detail
  const waistBand = MeshBuilder.CreateBox('Orville_Waist', { width: 0.02, height: 0.18, depth: 0.28 }, scene);
  waistBand.position.set(-0.08, wingBaseY + 0.15, pZ);
  waistBand.material = materials.orvilleSuit;
  waistBand.parent = orvilleRoot;

  return {
    orvilleRoot,
    wilburRoot,
    wilburLimbs: {
      leftLeg: wLeftLeg,
      rightLeg: wRightLeg,
      leftArm: wLArm,
      rightArm: wRArm,
      torso: wTorso,
    },
    setVisible: (v: boolean) => {
      orvilleRoot.setEnabled(v);
      wilburRoot.setEnabled(v);
    },
  };
}
