/**
 * Exact historical dimensions for the 1903 Wright Flyer.
 * Coordinate system: Right-Handed (scene.useRightHandedSystem = true)
 * 1 unit = 1 metre.
 * +X = flight direction (forward / nose)
 * +Y = up
 * +Z = pilot's right (starboard)
 */

export const SPECS = {
  // Main wings (biplane, no sweep, no stagger)
  wingspan: 12.29,
  wingRightTipZ: 6.195, // +10 cm longer (rounds to +6.20 m)
  wingLeftTipZ: -6.095, // (rounds to -6.10 m) -> span = 12.290 m exact
  wingChord: 1.98,
  wingLeadX: 0.99,
  wingTrailX: -0.99,
  wingGap: 1.88,
  wingCamberRatio: 1 / 20, // 0.099 m max camber
  wingTipDroop: 0.25, // 25 cm droop at tips
  wingThicknessCenter: 0.048,
  ribSpacing: 0.305, // ~12 inches

  // Overall airframe envelope (local Y = 0 is skid bottom)
  overallLength: 6.43,
  overallHeight: 2.82,
  lowerWingBaseY: 0.785,
  upperWingBaseY: 0.785 + 1.88, // 2.665 m (with 0.099 m camber + thickness -> 2.82 m peak)

  // Resting/photo pose height above sand (Y = 0)
  photoSkidHeightY: 0.6,

  // Front double horizontal elevator (total area 4.6 m²)
  elevatorSpan: 3.66,
  elevatorChord: 0.628, // 2 * 3.66 * 0.628 = 4.597 m² ≈ 4.6 m²
  elevatorLeadX: 3.55, // front-most point of aircraft
  elevatorGap: 0.68,
  elevatorLowerY: 1.15,

  // Rear twin vertical rudders (total area 1.9 m²)
  rudderHeight: 1.83,
  rudderChord: 0.52, // 2 * 1.83 * 0.52 = 1.903 m² ≈ 1.9 m²
  rudderTrailX: -2.88, // 3.55 - (-2.88) = 6.43 m exact overall length
  rudderSpacingZ: 0.38, // Z = ±0.19 m
  rudderBottomY: 0.81,

  // Skids
  skidHalfTrackZ: 0.64,
  skidRearX: -1.18,
  skidFrontTipX: 3.45,

  // Strut stations (10 stations = 9 bays; pilot left of center, engine right of center)
  strutStationsZ: [-6.095, -4.6, -3.12, -1.72, -0.76, 0.76, 1.72, 3.12, 4.64, 6.195],

  // Propulsion
  propDiameter: 2.59,
  propRadius: 1.295,
  propMaxChord: 0.19, // ~19 cm blade width
  propHubX: -1.44,
  propHubY: 1.725, // centered between lower and upper wings
  propHalfSpanZ: 1.68,

  // Engine (4-cylinder horizontal, right of center)
  engineZ: 0.44,
  engineX: 0.1,
  engineDriveSprocketX: -0.58,
  engineDriveSprocketY: 1.06,
  engineDriveSprocketZ: 0.24,

  // Pilot position (left of center, prone)
  pilotZ: -0.38,

  // People heights
  orvilleHeight: 1.75,
  wilburHeight: 1.78,

  // Launch rail (single monorail)
  railLength: 18.3,
  railStartX: -18.3,
  railEndX: 0.0,
  railWoodHeight: 0.095, // 2x4 on edge
  railWoodWidth: 0.045,
  railTieHeight: 0.04,
  railMetalThickness: 0.008,

  // Take-off animation targets
  flightDistance: 36.6, // 120 ft
  flightDuration: 12.0, // 12 s
} as const;

export const RAIL_TOP_Y =
  SPECS.railTieHeight + SPECS.railWoodHeight + SPECS.railMetalThickness;

/**
 * Parabolic anhedral droop from center (Z = 0) to wingtips (dy = -0.25 m).
 */
export function wingDroopAtZ(z: number): number {
  const maxZ = z >= 0 ? SPECS.wingRightTipZ : Math.abs(SPECS.wingLeftTipZ);
  const t = Math.min(1, Math.abs(z) / maxZ);
  return -SPECS.wingTipDroop * (0.28 * t + 0.72 * t * t);
}

/**
 * Historical Wright 1903 airfoil camber curve.
 * u = 0 at leading edge (+X), u = 1 at trailing edge (-X).
 * Peaks at 1/20 of chord (~0.099 m) around u ≈ 0.34.
 */
export function airfoilCamberY(
  u: number,
  chord: number = SPECS.wingChord,
  ratio: number = SPECS.wingCamberRatio,
): number {
  const clamped = Math.max(0, Math.min(1, u));
  // Smooth asymmetric Wright-style curve peaking slightly forward of mid-chord
  const peakShape = Math.sin(Math.PI * Math.pow(clamped, 0.76));
  return chord * ratio * peakShape;
}

/**
 * Airfoil thickness distribution (double-surfaced muslin over spruce ribs).
 * Returns half-thickness at chord fraction u (0..1).
 */
export function airfoilHalfThickness(
  u: number,
  maxThickness: number = SPECS.wingThicknessCenter,
): number {
  const c = Math.max(0, Math.min(1, u));
  // Rounded leading edge tapering cleanly to a thin stitched trailing edge
  const shape = 1.48 * Math.sqrt(Math.max(0.0001, c)) * Math.pow(1 - c, 0.62) + 0.06 * (1 - c);
  return maxThickness * 0.5 * Math.min(1, shape);
}

/**
 * Upper surface Y (in WrightFlyer local coordinates) at chord X and span Z.
 */
export function wingSurfaceY(isUpper: boolean, x: number, z: number, surface: 'top' | 'bottom' | 'mid' = 'mid'): number {
  const base = isUpper ? SPECS.upperWingBaseY : SPECS.lowerWingBaseY;
  const u = (SPECS.wingLeadX - x) / SPECS.wingChord;
  const camber = airfoilCamberY(u);
  const droop = wingDroopAtZ(z);
  const ht = airfoilHalfThickness(u, isUpper ? 0.056 : 0.048);
  const offset = surface === 'top' ? ht : surface === 'bottom' ? -ht : 0;
  return base + camber + droop + offset;
}

export interface DimensionRow {
  part: string;
  stage: 1 | 2 | 3 | 4;
  measured: string;
  target: string;
  delta: string;
  ok: boolean;
}
