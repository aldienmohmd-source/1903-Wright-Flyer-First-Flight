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
import { RAIL_TOP_Y, SPECS } from './specs';
import { createStrutBetween } from './geoHelpers';

export interface Stage4Refs {
  root: TransformNode;
  launchTruck: TransformNode;
  launchRail: TransformNode;
  ground: Mesh;
}

/**
 * Generates expansive Kill Devil Hills sand terrain:
 * strictly flat across the launch & landing corridor, with gentle distant Outer Banks dunes.
 */
function createSandTerrain(materials: FlyerMaterials, scene: Scene, parent: TransformNode): Mesh {
  const size = 280;
  const segs = 90;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segs; iz++) {
    const vz = iz / segs;
    const z = (vz - 0.5) * size;
    for (let ix = 0; ix <= segs; ix++) {
      const vx = ix / segs;
      const x = (vx - 0.5) * size;

      // Distance from the flat launch/flight corridor (X in [-36, +44], Z in [-20, +16])
      const dx = Math.max(0, Math.abs(x - 4) - 38);
      const dz = Math.max(0, Math.abs(z + 2) - 18);
      const distOut = Math.sqrt(dx * dx + dz * dz);
      const fade = Math.min(1, distOut / 34);
      const smooth = fade * fade * (3 - 2 * fade);

      // Gentle rolling coastal sand dunes far from the launch rail
      const dune =
        (Math.sin(x * 0.045 + z * 0.025) * 1.4 +
          Math.cos(x * 0.028 - z * 0.055) * 1.1 +
          Math.sin(x * 0.09 + z * 0.07) * 0.35 +
          1.2) *
        smooth;

      positions.push(x, dune, z);
      uvs.push(vx, vz);
    }
  }

  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * (segs + 1) + ix;
      const b = a + 1;
      const c = (iz + 1) * (segs + 1) + ix;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;

  const mesh = new Mesh('KillDevilHills_Sand', scene);
  vd.applyToMesh(mesh);
  mesh.material = materials.sand;
  mesh.receiveShadows = true;
  mesh.parent = parent;
  return mesh;
}

/**
 * Builds one weathered wooden 1903 Wright camp shed (board-and-batten + pitched tar-paper roof).
 */
function buildCampShed(
  name: string,
  widthX: number,
  depthZ: number,
  wallH: number,
  ridgeExtraH: number,
  position: Vector3,
  rotY: number,
  isHangar: boolean,
  materials: FlyerMaterials,
  scene: Scene,
  parent: TransformNode,
  cast: (m: Mesh) => void,
): TransformNode {
  const shed = new TransformNode(name, scene);
  shed.position.copyFrom(position);
  shed.rotation.y = rotY;
  shed.parent = parent;

  // Main timber walls box
  const body = MeshBuilder.CreateBox(`${name}_Walls`, { width: widthX, height: wallH, depth: depthZ }, scene);
  body.position.set(0, wallH * 0.5, 0);
  body.material = materials.weatheredShed;
  body.parent = shed;
  cast(body);

  // Gable triangles (front & back along X)
  for (const sx of [-widthX * 0.5, widthX * 0.5]) {
    const gable = new Mesh(`${name}_Gable_${sx > 0 ? 'F' : 'R'}`, scene);
    const vd = new VertexData();
    const x0 = sx;
    const y0 = wallH;
    const y1 = wallH + ridgeExtraH;
    const hz = depthZ * 0.5;
    vd.positions = [x0, y0, -hz, x0, y0, hz, x0, y1, 0];
    vd.indices = sx > 0 ? [0, 2, 1] : [0, 1, 2];
    vd.uvs = [0, 0, 1, 0, 0.5, 1];
    const normals: number[] = [];
    VertexData.ComputeNormals(vd.positions, vd.indices, normals);
    vd.normals = normals;
    vd.applyToMesh(gable);
    gable.material = materials.weatheredShed;
    gable.parent = shed;
    cast(gable);
  }

  // Pitched tar-paper roof slopes (two slabs overhanging slightly)
  const slopeLen = Math.sqrt(Math.pow(depthZ * 0.5 + 0.28, 2) + Math.pow(ridgeExtraH, 2));
  const pitchAngle = Math.atan2(ridgeExtraH, depthZ * 0.5 + 0.28);
  for (const side of [-1, 1]) {
    const roof = MeshBuilder.CreateBox(
      `${name}_Roof_${side}`,
      { width: widthX + 0.5, height: 0.08, depth: slopeLen },
      scene,
    );
    roof.position.set(0, wallH + ridgeExtraH * 0.5, side * (depthZ * 0.25 + 0.08));
    roof.rotation.x = side * pitchAngle;
    roof.material = materials.shedRoof;
    roof.parent = shed;
    cast(roof);
  }

  // Door & window framing trim
  if (isHangar) {
    // Large double hinged hangar doors facing +X (toward launch site)
    const door = MeshBuilder.CreateBox(`${name}_HangarDoor`, { width: 0.08, height: wallH * 0.88, depth: depthZ * 0.68 }, scene);
    door.position.set(widthX * 0.5 + 0.02, wallH * 0.44, 0);
    door.material = materials.darkWood;
    door.parent = shed;
    // Center seam
    const seam = MeshBuilder.CreateBox(`${name}_DoorSeam`, { width: 0.1, height: wallH * 0.88, depth: 0.05 }, scene);
    seam.position.set(widthX * 0.5 + 0.03, wallH * 0.44, 0);
    seam.material = materials.ironDark;
    seam.parent = shed;
  } else {
    // Single door + two small windows on living quarters shed
    const door = MeshBuilder.CreateBox(`${name}_Door`, { width: 0.08, height: 1.95, depth: 0.92 }, scene);
    door.position.set(widthX * 0.5 + 0.02, 0.975, -0.8);
    door.material = materials.darkWood;
    door.parent = shed;
    for (const wz of [1.1, -2.1]) {
      const win = MeshBuilder.CreateBox(`${name}_Window_${wz}`, { width: 0.09, height: 0.72, depth: 0.66 }, scene);
      win.position.set(widthX * 0.5 + 0.02, 1.48, wz);
      win.material = materials.bellowsBlack;
      win.parent = shed;
    }
    // Small stovepipe chimney
    const pipe = MeshBuilder.CreateCylinder(`${name}_Chimney`, { height: 1.1, diameter: 0.18, tessellation: 10 }, scene);
    pipe.position.set(-1.2, wallH + ridgeExtraH + 0.28, 0.8);
    pipe.material = materials.ironDark;
    pipe.parent = shed;
    cast(pipe);
  }

  return shed;
}

export function buildStage4Scene(
  scene: Scene,
  materials: FlyerMaterials,
  parent: TransformNode,
  shadowGen: ShadowGenerator,
): Stage4Refs {
  const root = new TransformNode('Stage4_SceneAndRail', scene);
  root.parent = parent;

  const cast = (mesh: Mesh) => {
    shadowGen.addShadowCaster(mesh);
    mesh.receiveShadows = true;
  };

  // =========================================================================
  // 1. Overcast December Sky Dome
  // =========================================================================
  const sky = MeshBuilder.CreateSphere('OvercastSky', { diameter: 340, segments: 28, sideOrientation: Mesh.BACKSIDE }, scene);
  sky.material = materials.skyDome;
  sky.parent = root;
  sky.isPickable = false;

  // =========================================================================
  // 2. Flat Pale Kill Devil Hills Sand
  // =========================================================================
  const ground = createSandTerrain(materials, scene, root);

  // =========================================================================
  // 3. Footprints (subtle recessed dark bootprint impressions in the sand)
  // =========================================================================
  const fpGroup = new TransformNode('Footprints', scene);
  fpGroup.parent = root;

  const addFootprint = (x: number, z: number, rotY: number) => {
    const fp = MeshBuilder.CreateDisc(`FP_${x.toFixed(1)}_${z.toFixed(1)}`, { radius: 0.13, tessellation: 10 }, scene);
    fp.scaling.set(1.25, 0.56, 1);
    fp.rotation.x = Math.PI * 0.5;
    fp.rotation.y = rotY;
    fp.position.set(x, 0.004, z);
    fp.material = materials.footprint;
    fp.parent = fpGroup;
    fp.isPickable = false;
  };

  // Wilbur's jogging footprints along the right wingtip corridor (Z ≈ +6.55)
  for (let i = 0; i < 20; i++) {
    const fx = -16.0 + i * 0.85;
    const fz = SPECS.wingRightTipZ + 0.36 + (i % 2 === 0 ? -0.14 : 0.14);
    addFootprint(fx, fz, 0.04 * ((i % 3) - 1));
  }
  // Tracks near launch rail ties, bench, and camera tripod
  for (let i = 0; i < 14; i++) {
    addFootprint(-17.5 + i * 1.1, -1.0 + (i % 2 === 0 ? -0.2 : 0.2), 0.1);
  }
  for (let i = 0; i < 8; i++) {
    addFootprint(-15.5 + i * 0.6, 5.2 + (i % 2 === 0 ? 0.18 : -0.18), -0.3);
  }
  for (let i = 0; i < 6; i++) {
    addFootprint(-5.5 + i * 0.55, 8.8 + (i % 2 === 0 ? -0.16 : 0.16), 0.4);
  }

  // =========================================================================
  // 4. SINGLE Launch Rail (18.3 m long, wooden 2x4 on edge + metal strip!)
  //    Strictly ONE rail — NOT a two-rail train track.
  // =========================================================================
  const railGroup = new TransformNode('LaunchRail', scene);
  railGroup.parent = root;

  const railLen = SPECS.railLength; // 18.3 m exact
  const railCenterX = (SPECS.railStartX + SPECS.railEndX) * 0.5;

  // Four 15-ft (4.575 m) wooden 2x4 planks laid end-to-end on edge
  const plankCount = 4;
  const plankLen = railLen / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const px = SPECS.railStartX + plankLen * (p + 0.5);
    const plank = MeshBuilder.CreateBox(
      `LaunchRail_2x4_${p + 1}`,
      {
        width: plankLen - 0.008,
        height: SPECS.railWoodHeight,
        depth: SPECS.railWoodWidth,
      },
      scene,
    );
    plank.position.set(px, SPECS.railTieHeight + SPECS.railWoodHeight * 0.5, 0);
    plank.material = materials.ash;
    plank.parent = railGroup;
    cast(plank);
  }

  // Continuous brushed iron strap strip on top of the single wooden rail
  const metalStrip = MeshBuilder.CreateBox(
    'LaunchRail_MetalStrip',
    {
      width: railLen,
      height: SPECS.railMetalThickness,
      depth: SPECS.railWoodWidth + 0.004,
    },
    scene,
  );
  metalStrip.position.set(railCenterX, SPECS.railTieHeight + SPECS.railWoodHeight + SPECS.railMetalThickness * 0.5, 0);
  metalStrip.material = materials.railSteel;
  metalStrip.parent = railGroup;
  metalStrip.receiveShadows = true;

  // Short wooden cross-ties & wedges beneath the single rail (every ~1.5 m)
  const tieCount = 13;
  for (let i = 0; i < tieCount; i++) {
    const tx = SPECS.railStartX + (railLen * i) / (tieCount - 1);
    const tie = MeshBuilder.CreateBox(
      `LaunchRail_Tie_${i}`,
      { width: 0.14, height: SPECS.railTieHeight, depth: 0.54 },
      scene,
    );
    tie.position.set(tx, SPECS.railTieHeight * 0.5, 0);
    tie.material = materials.darkWood;
    tie.parent = railGroup;
    cast(tie);
  }

  // =========================================================================
  // 5. Small Wheeled Launch Truck (rides on the single rail; stays behind!)
  // =========================================================================
  const truckGroup = new TransformNode('LaunchTruck', scene);
  truckGroup.parent = root;
  truckGroup.position.set(-1.8, 0, 0); // sits on the rail right behind the airborne Flyer

  const rollerR = 0.068;
  const rollerCenterY = RAIL_TOP_Y + rollerR;

  // Two inline bicycle-hub flanged iron rollers running strictly along Z = 0
  for (const rx of [-0.36, 0.36]) {
    const wheel = MeshBuilder.CreateCylinder(
      `Truck_Roller_${rx > 0 ? 'F' : 'R'}`,
      { height: 0.036, diameter: rollerR * 2, tessellation: 18 },
      scene,
    );
    wheel.rotation.x = Math.PI * 0.5;
    wheel.position.set(rx, rollerCenterY, 0);
    wheel.material = materials.ironDark;
    wheel.parent = truckGroup;
    cast(wheel);

    // Side flanges straddling the 4.5 cm metal strip
    for (const fz of [-0.025, 0.025]) {
      const flange = MeshBuilder.CreateCylinder(
        `Truck_Flange_${rx > 0 ? 'F' : 'R'}_${fz > 0 ? 'R' : 'L'}`,
        { height: 0.008, diameter: (rollerR + 0.018) * 2, tessellation: 18 },
        scene,
      );
      flange.rotation.x = Math.PI * 0.5;
      flange.position.set(rx, rollerCenterY, fz);
      flange.material = materials.railSteel;
      flange.parent = truckGroup;
    }
  }

  // Low longitudinal runner carrying the two roller axles
  const truckSpine = MeshBuilder.CreateBox('Truck_Spine', { width: 0.92, height: 0.048, depth: 0.085 }, scene);
  truckSpine.position.set(0, rollerCenterY + 0.045, 0);
  truckSpine.material = materials.darkWood;
  truckSpine.parent = truckGroup;
  cast(truckSpine);

  // Wooden cross-plank supporting both aircraft skids (Z = ±0.64 m)
  const crossPlank = MeshBuilder.CreateBox('Truck_CrossPlank', { width: 0.24, height: 0.055, depth: 1.56 }, scene);
  crossPlank.position.set(0, rollerCenterY + 0.095, 0);
  crossPlank.material = materials.ash;
  crossPlank.parent = truckGroup;
  cast(crossPlank);

  // Small iron guide cleats at skid width
  for (const sz of [-SPECS.skidHalfTrackZ, SPECS.skidHalfTrackZ]) {
    const cleat = MeshBuilder.CreateBox(`Truck_Cleat_${sz > 0 ? 'R' : 'L'}`, { width: 0.16, height: 0.032, depth: 0.06 }, scene);
    cleat.position.set(0, rollerCenterY + 0.135, sz);
    cleat.material = materials.ironDark;
    cleat.parent = truckGroup;
  }

  // =========================================================================
  // 6. Small Wooden Bench (wing rest), Coil Box, and Shovel
  // =========================================================================
  const benchGroup = new TransformNode('WingRestBench', scene);
  benchGroup.parent = root;
  benchGroup.position.set(-15.6, 0, 5.8);
  benchGroup.rotation.y = 0.08;

  const benchTop = MeshBuilder.CreateBox('Bench_Top', { width: 1.15, height: 0.045, depth: 0.34 }, scene);
  benchTop.position.set(0, 0.56, 0);
  benchTop.material = materials.darkWood;
  benchTop.parent = benchGroup;
  cast(benchTop);
  for (const lx of [-0.46, 0.46]) {
    for (const lz of [-0.12, 0.12]) {
      const leg = MeshBuilder.CreateBox(`Bench_Leg_${lx}_${lz}`, { width: 0.055, height: 0.56, depth: 0.055 }, scene);
      leg.position.set(lx, 0.28, lz);
      leg.material = materials.darkWood;
      leg.parent = benchGroup;
      cast(leg);
    }
  }

  // Ignition Coil / Dry-Cell Battery Box near the start of the rail
  const coilGroup = new TransformNode('CoilBox', scene);
  coilGroup.parent = root;
  coilGroup.position.set(-13.8, 0, 2.2);
  coilGroup.rotation.y = -0.35;

  const cBox = MeshBuilder.CreateBox('CoilBox_Body', { width: 0.36, height: 0.28, depth: 0.24 }, scene);
  cBox.position.set(0, 0.14, 0);
  cBox.material = materials.darkWood;
  cBox.parent = coilGroup;
  cast(cBox);
  for (const bx of [-0.09, 0.09]) {
    const post = MeshBuilder.CreateCylinder(`CoilBox_Post_${bx}`, { height: 0.04, diameter: 0.02, tessellation: 8 }, scene);
    post.position.set(bx, 0.3, 0.04);
    post.material = materials.brass;
    post.parent = coilGroup;
  }

  // Shovel stuck slightly upright in the sand near the launch bench
  const shovelGroup = new TransformNode('Shovel', scene);
  shovelGroup.parent = root;
  shovelGroup.position.set(-14.6, 0, 4.1);
  shovelGroup.rotation.set(0.18, 0.4, -0.22);

  const blade = MeshBuilder.CreateBox('Shovel_Blade', { width: 0.23, height: 0.29, depth: 0.015 }, scene);
  blade.position.set(0, 0.13, 0);
  blade.material = materials.ironDark;
  blade.parent = shovelGroup;
  cast(blade);
  const handle = createStrutBetween('Shovel_Handle', new Vector3(0, 0.24, 0), new Vector3(0, 1.24, 0), 0.018, 0.018, materials.ash, scene, shovelGroup, 8);
  cast(handle);
  const gripD = createStrutBetween('Shovel_DHandle', new Vector3(-0.06, 1.25, 0), new Vector3(0.06, 1.25, 0), 0.015, 0.015, materials.ash, scene, shovelGroup, 8);
  cast(gripD);

  // =========================================================================
  // 7. Two Wooden Camp Sheds (~30 m away from the launch point!)
  // =========================================================================
  buildCampShed(
    'CampShed_Hangar',
    13.4, // ~44 ft long
    4.9,  // ~16 ft wide
    2.75,
    1.1,
    new Vector3(-28.5, 0, -10.5),
    0.16,
    true,
    materials,
    scene,
    root,
    cast,
  );
  buildCampShed(
    'CampShed_Quarters',
    13.4,
    4.9,
    2.65,
    1.05,
    new Vector3(-26.0, 0, -2.2),
    0.1,
    false,
    materials,
    scene,
    root,
    cast,
  );

  // =========================================================================
  // 8. Korona V 5x7 Box Camera on a Wooden Tripod
  // =========================================================================
  const camGroup = new TransformNode('TripodCamera', scene);
  camGroup.parent = root;
  camGroup.position.set(-6.2, 0, 9.2);
  camGroup.lookAt(new Vector3(0.5, 1.35, 0.2));

  const tripodHeadY = 1.26;
  // 3 splayed wooden tripod legs
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3 + 0.4;
    const foot = new Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
    const leg = createStrutBetween(
      `Tripod_Leg_${i}`,
      foot,
      new Vector3(0, tripodHeadY, 0),
      0.019,
      0.014,
      materials.ash,
      scene,
      camGroup,
      8,
    );
    cast(leg);
  }
  const tHead = MeshBuilder.CreateCylinder('Tripod_Head', { height: 0.045, diameter: 0.14, tessellation: 14 }, scene);
  tHead.position.set(0, tripodHeadY, 0);
  tHead.material = materials.brass;
  tHead.parent = camGroup;

  // Mahogany box camera rear body + tapered black leather bellows + brass lens
  const camRear = MeshBuilder.CreateBox('Camera_BodyRear', { width: 0.26, height: 0.22, depth: 0.09 }, scene);
  camRear.position.set(0, tripodHeadY + 0.135, -0.1);
  camRear.material = materials.mahogany;
  camRear.parent = camGroup;
  cast(camRear);

  const bellows = MeshBuilder.CreateBox('Camera_Bellows', { width: 0.19, height: 0.17, depth: 0.22 }, scene);
  bellows.position.set(0, tripodHeadY + 0.13, 0.03);
  bellows.material = materials.bellowsBlack;
  bellows.parent = camGroup;
  cast(bellows);

  const lensBoard = MeshBuilder.CreateBox('Camera_FrontStandard', { width: 0.15, height: 0.17, depth: 0.025 }, scene);
  lensBoard.position.set(0, tripodHeadY + 0.13, 0.15);
  lensBoard.material = materials.mahogany;
  lensBoard.parent = camGroup;

  const lensBarrel = MeshBuilder.CreateCylinder('Camera_BrassLens', { height: 0.055, diameter: 0.058, tessellation: 16 }, scene);
  lensBarrel.rotation.x = Math.PI * 0.5;
  lensBarrel.position.set(0, tripodHeadY + 0.13, 0.185);
  lensBarrel.material = materials.brass;
  lensBarrel.parent = camGroup;

  const glass = MeshBuilder.CreateCylinder('Camera_LensGlass', { height: 0.01, diameter: 0.044, tessellation: 14 }, scene);
  glass.rotation.x = Math.PI * 0.5;
  glass.position.set(0, tripodHeadY + 0.13, 0.212);
  glass.material = materials.lensGlass;
  glass.parent = camGroup;

  // NOTE: Intentionally NO FLAG per explicit accuracy instructions!

  return {
    root,
    launchTruck: truckGroup,
    launchRail: railGroup,
    ground,
  };
}
