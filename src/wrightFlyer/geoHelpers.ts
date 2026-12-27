import {
  Material,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  TransformNode,
  Vector3,
} from '@babylonjs/core';

/**
 * Creates a cylinder/rod connecting exact 3D points `a` and `b`.
 */
export function createStrutBetween(
  name: string,
  a: Vector3,
  b: Vector3,
  radiusX: number,
  radiusZ: number,
  material: Material,
  scene: Scene,
  parent: TransformNode,
  tessellation = 10,
): Mesh {
  const dir = b.subtract(a);
  const len = dir.length();
  const mesh = MeshBuilder.CreateCylinder(
    name,
    { height: Math.max(0.001, len), diameter: radiusX * 2, tessellation },
    scene,
  );
  mesh.scaling.z = radiusZ / radiusX;
  mesh.position = a.add(b).scale(0.5);

  const up = Vector3.Up();
  const nDir = dir.normalize();
  const dot = Vector3.Dot(up, nDir);
  if (Math.abs(dot + 1) < 1e-5) {
    mesh.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), Math.PI);
  } else if (Math.abs(dot - 1) > 1e-5) {
    const axis = Vector3.Cross(up, nDir).normalize();
    mesh.rotationQuaternion = Quaternion.RotationAxis(axis, Math.acos(Math.max(-1, Math.min(1, dot))));
  }

  mesh.material = material;
  mesh.parent = parent;
  return mesh;
}

/**
 * Creates a smooth rounded tube following an array of 3D points.
 */
export function createCurvedTube(
  name: string,
  points: Vector3[],
  radius: number,
  material: Material,
  scene: Scene,
  parent: TransformNode,
  tessellation = 10,
  cap = Mesh.CAP_ALL,
): Mesh {
  const mesh = MeshBuilder.CreateTube(
    name,
    { path: points, radius, tessellation, cap, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  mesh.material = material;
  mesh.parent = parent;
  return mesh;
}

/**
 * Creates a rectangular beam oriented along `a -> b`.
 */
export function createBeamBetween(
  name: string,
  a: Vector3,
  b: Vector3,
  width: number,
  depth: number,
  material: Material,
  scene: Scene,
  parent: TransformNode,
): Mesh {
  const dir = b.subtract(a);
  const len = dir.length();
  const box = MeshBuilder.CreateBox(name, { width, height: Math.max(0.001, len), depth }, scene);
  box.position = a.add(b).scale(0.5);

  const up = Vector3.Up();
  const nDir = dir.normalize();
  const dot = Vector3.Dot(up, nDir);
  if (Math.abs(dot + 1) < 1e-5) {
    box.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), Math.PI);
  } else if (Math.abs(dot - 1) > 1e-5) {
    const axis = Vector3.Cross(up, nDir).normalize();
    box.rotationQuaternion = Quaternion.RotationAxis(axis, Math.acos(Math.max(-1, Math.min(1, dot))));
  }
  box.material = material;
  box.parent = parent;
  return box;
}
