import {
  Color3,
  DynamicTexture,
  PBRMaterial,
  Scene,
  Texture,
} from '@babylonjs/core';

export interface FlyerMaterials {
  muslinWing: PBRMaterial;
  muslinControl: PBRMaterial;
  spruce: PBRMaterial;
  ash: PBRMaterial;
  darkWood: PBRMaterial;
  weatheredShed: PBRMaterial;
  shedRoof: PBRMaterial;
  propSilverSpruce: PBRMaterial;
  propHubSpruce: PBRMaterial;
  wireSteel: PBRMaterial;
  ironDark: PBRMaterial;
  railSteel: PBRMaterial;
  aluminum: PBRMaterial;
  brass: PBRMaterial;
  copper: PBRMaterial;
  rubberHose: PBRMaterial;
  sand: PBRMaterial;
  footprint: PBRMaterial;
  orvilleSuit: PBRMaterial;
  wilburSuit: PBRMaterial;
  shirtWhite: PBRMaterial;
  tieDark: PBRMaterial;
  capTweed: PBRMaterial;
  skin: PBRMaterial;
  skinWilbur: PBRMaterial;
  hairDark: PBRMaterial;
  leatherBoot: PBRMaterial;
  mahogany: PBRMaterial;
  bellowsBlack: PBRMaterial;
  lensGlass: PBRMaterial;
  skyDome: PBRMaterial;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createMuslinTexture(scene: Scene, withRibs: boolean): DynamicTexture {
  const size = 512;
  const tex = new DynamicTexture(`muslin_${withRibs ? 'wing' : 'ctrl'}`, size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(withRibs ? 1903 : 1904);

  // Warm unbleached off-white "Pride of the West" muslin
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven linen grain
  for (let y = 0; y < size; y += 2) {
    const shade = 224 + Math.floor((rand() - 0.5) * 14);
    ctx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 22}, 0.22)`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 2) {
    const shade = 220 + Math.floor((rand() - 0.5) * 14);
    ctx.fillStyle = `rgba(${shade}, ${shade - 7}, ${shade - 20}, 0.16)`;
    ctx.fillRect(x, 0, 1, size);
  }

  // Subtle canvas mottling
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 24;
    const dark = rand() > 0.5;
    ctx.fillStyle = dark ? 'rgba(170,152,126,0.045)' : 'rgba(255,250,238,0.05)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (withRibs) {
    // Visible spruce ribs under translucent muslin (8 ribs per UV tile)
    const ribs = 8;
    const step = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const rx = i * step;
      // Soft rib shadow hollow on either side
      const grad = ctx.createLinearGradient(rx - 14, 0, rx + 14, 0);
      grad.addColorStop(0, 'rgba(130, 112, 85, 0)');
      grad.addColorStop(0.35, 'rgba(128, 108, 78, 0.14)');
      grad.addColorStop(0.5, 'rgba(182, 158, 122, 0.26)'); // warm wood hint
      grad.addColorStop(0.65, 'rgba(128, 108, 78, 0.14)');
      grad.addColorStop(1, 'rgba(130, 112, 85, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(rx - 14, 0, 28, size);

      // Subtle center rib pocket seam line
      ctx.fillStyle = 'rgba(145, 120, 86, 0.34)';
      ctx.fillRect(rx - 1, 0, 2, size);

      // Tiny stitch dashes along rib cap
      ctx.fillStyle = 'rgba(105, 88, 66, 0.24)';
      for (let sy = 8; sy < size; sy += 18) {
        ctx.fillRect(rx - 0.5, sy, 1, 5);
      }
    }

    // Subtle front and rear spar shadows
    const frontGrad = ctx.createLinearGradient(0, size * 0.04, 0, size * 0.16);
    frontGrad.addColorStop(0, 'rgba(132, 108, 76, 0.22)');
    frontGrad.addColorStop(1, 'rgba(132, 108, 76, 0)');
    ctx.fillStyle = frontGrad;
    ctx.fillRect(0, size * 0.04, size, size * 0.12);

    const rearGrad = ctx.createLinearGradient(0, size * 0.65, 0, size * 0.78);
    rearGrad.addColorStop(0, 'rgba(132, 108, 76, 0)');
    rearGrad.addColorStop(0.5, 'rgba(132, 108, 76, 0.18)');
    rearGrad.addColorStop(1, 'rgba(132, 108, 76, 0)');
    ctx.fillStyle = rearGrad;
    ctx.fillRect(0, size * 0.65, size, size * 0.13);
  } else {
    // Control surface seams & rib lines
    for (let i = 0; i < 6; i++) {
      const rx = (i + 0.5) * (size / 6);
      ctx.fillStyle = 'rgba(130, 110, 82, 0.24)';
      ctx.fillRect(rx - 1.5, 0, 3, size);
    }
  }

  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.update();
  return tex;
}

function createWoodTexture(
  scene: Scene,
  name: string,
  baseHex: string,
  grainHex: string,
  seed: number,
  vertical = true,
  boards = 0,
): DynamicTexture {
  const size = 512;
  const tex = new DynamicTexture(name, size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Organic wood grain lines
  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 160; i++) {
    const pos = rand() * size;
    ctx.globalAlpha = 0.08 + rand() * 0.2;
    ctx.lineWidth = 0.8 + rand() * 2.2;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(pos, 0);
      for (let y = 0; y <= size; y += 64) {
        ctx.lineTo(pos + Math.sin(y * 0.015 + i) * 3.5 + (rand() - 0.5) * 1.5, y);
      }
    } else {
      ctx.moveTo(0, pos);
      for (let x = 0; x <= size; x += 64) {
        ctx.lineTo(x, pos + Math.sin(x * 0.015 + i) * 3.5 + (rand() - 0.5) * 1.5);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (boards > 0) {
    const bw = size / boards;
    for (let b = 0; b < boards; b++) {
      const bx = b * bw;
      // Subtle board-to-board color variation
      const tone = (rand() - 0.5) * 28;
      ctx.fillStyle = tone > 0 ? `rgba(215,205,190,${tone / 255})` : `rgba(50,45,38,${-tone / 255})`;
      ctx.fillRect(bx, 0, bw, size);
      // Plank seam
      ctx.fillStyle = 'rgba(32, 26, 20, 0.55)';
      ctx.fillRect(bx, 0, 2.5, size);
      // Batten highlight
      ctx.fillStyle = 'rgba(180, 168, 150, 0.14)';
      ctx.fillRect(bx + 2.5, 0, 2, size);
    }
  }

  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.update();
  return tex;
}

function createSilverPropTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('prop_silver_spruce', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(8801);

  ctx.fillStyle = '#c4c7c9';
  ctx.fillRect(0, 0, size, size);

  // Faint laminated spruce grain showing subtly through silver aluminum paint
  for (let i = 0; i < 60; i++) {
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(155, 148, 138, 0.18)' : 'rgba(230, 232, 235, 0.18)';
    ctx.fillRect(0, y, size, 1 + rand() * 2);
  }
  // Lamination bands along blade chord
  for (let l = 1; l < 4; l++) {
    ctx.fillStyle = 'rgba(110, 102, 92, 0.18)';
    ctx.fillRect(0, (l * size) / 4, size, 1.5);
  }

  tex.update();
  return tex;
}

function createSandTexture(scene: Scene): DynamicTexture {
  const size = 1024;
  const tex = new DynamicTexture('kill_devil_sand', size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(12171903);

  // Pale cool-beige December Outer Banks sand
  ctx.fillStyle = '#cfc5b2';
  ctx.fillRect(0, 0, size, size);

  // Wind ripples (horizontal soft waves across sand)
  for (let y = 0; y < size; y += 2) {
    const w = Math.sin(y * 0.22 + Math.sin(y * 0.04) * 1.4);
    if (w > 0) {
      ctx.fillStyle = `rgba(232, 224, 208, ${w * 0.16})`;
    } else {
      ctx.fillStyle = `rgba(148, 136, 118, ${-w * 0.15})`;
    }
    ctx.fillRect(0, y, size, 2);
  }

  // Fine sand grain speckle
  for (let i = 0; i < 24000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const light = rand() > 0.48;
    ctx.fillStyle = light ? 'rgba(244, 238, 226, 0.22)' : 'rgba(135, 122, 104, 0.20)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 36;
  tex.vScale = 36;
  tex.update();
  return tex;
}

function createOvercastSkyTexture(scene: Scene): DynamicTexture {
  const w = 1024;
  const h = 512;
  const tex = new DynamicTexture('december_overcast_sky', { width: w, height: h }, scene, false);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(1035);

  // Vertical gradient: cool overcast zenith -> pale misty winter horizon -> sandy ground bounce
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#7c8791');
  grad.addColorStop(0.28, '#9aa5ae');
  grad.addColorStop(0.46, '#b8bfc4');
  grad.addColorStop(0.51, '#cacbc8');
  grad.addColorStop(0.56, '#b8b0a1');
  grad.addColorStop(1.0, '#a69d8f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Layered soft December stratus/cumulus clouds
  for (let i = 0; i < 160; i++) {
    const cx = rand() * w;
    const cy = 20 + rand() * (h * 0.44);
    const rx = 45 + rand() * 130;
    const ry = 10 + rand() * 28;
    const isLight = rand() > 0.45;
    const g = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, rx);
    if (isLight) {
      g.addColorStop(0, 'rgba(232, 236, 240, 0.24)');
      g.addColorStop(1, 'rgba(232, 236, 240, 0)');
    } else {
      g.addColorStop(0, 'rgba(98, 108, 118, 0.22)');
      g.addColorStop(1, 'rgba(98, 108, 118, 0)');
    }
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle diffused bright break for the low 10:35 a.m. winter sun
  const sunGlow = ctx.createRadialGradient(w * 0.28, h * 0.34, 8, w * 0.28, h * 0.34, 150);
  sunGlow.addColorStop(0, 'rgba(250, 247, 240, 0.42)');
  sunGlow.addColorStop(0.5, 'rgba(230, 232, 234, 0.14)');
  sunGlow.addColorStop(1, 'rgba(220, 224, 228, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h * 0.55);

  tex.update();
  return tex;
}

function createWoolTexture(scene: Scene, name: string, baseHex: string, seed: number): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture(name, size, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const rand = seededRand(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 1);
  }
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 3;
  tex.vScale = 3;
  tex.update();
  return tex;
}

export function createFlyerMaterials(scene: Scene): FlyerMaterials {
  const textures: DynamicTexture[] = [];
  const materials: PBRMaterial[] = [];

  const track = <T extends PBRMaterial>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = (t: DynamicTexture): DynamicTexture => {
    textures.push(t);
    return t;
  };

  // Off-white muslin wing fabric (visible ribs, translucent cotton feel)
  const muslinWingTex = trackTex(createMuslinTexture(scene, true));
  const muslinWing = track(new PBRMaterial('mat_muslin_wing', scene));
  muslinWing.albedoTexture = muslinWingTex;
  muslinWing.metallic = 0.0;
  muslinWing.roughness = 0.9;
  muslinWing.backFaceCulling = false;
  muslinWing.twoSidedLighting = true;
  muslinWing.subSurface.isTranslucencyEnabled = true;
  muslinWing.subSurface.translucencyIntensity = 0.22;
  muslinWing.subSurface.tintColor = new Color3(0.95, 0.88, 0.72);

  // Control surfaces muslin (elevator + rudders)
  const muslinCtrlTex = trackTex(createMuslinTexture(scene, false));
  const muslinControl = track(new PBRMaterial('mat_muslin_control', scene));
  muslinControl.albedoTexture = muslinCtrlTex;
  muslinControl.metallic = 0.0;
  muslinControl.roughness = 0.9;
  muslinControl.backFaceCulling = false;
  muslinControl.twoSidedLighting = true;
  muslinControl.subSurface.isTranslucencyEnabled = true;
  muslinControl.subSurface.translucencyIntensity = 0.18;

  // Varnished spruce (struts, spars, outriggers)
  const spruceTex = trackTex(createWoodTexture(scene, 'tex_spruce', '#b78955', '#765128', 11));
  const spruce = track(new PBRMaterial('mat_spruce', scene));
  spruce.albedoTexture = spruceTex;
  spruce.metallic = 0.0;
  spruce.roughness = 0.52;

  // Ash (curved skids, hip cradle, levers)
  const ashTex = trackTex(createWoodTexture(scene, 'tex_ash', '#9d7649', '#614322', 22));
  const ash = track(new PBRMaterial('mat_ash', scene));
  ash.albedoTexture = ashTex;
  ash.metallic = 0.0;
  ash.roughness = 0.58;

  // Dark aged timber (rail ties, bench, coil box)
  const darkWoodTex = trackTex(createWoodTexture(scene, 'tex_dark_wood', '#6e5842', '#3f3021', 33));
  const darkWood = track(new PBRMaterial('mat_dark_wood', scene));
  darkWood.albedoTexture = darkWoodTex;
  darkWood.metallic = 0.0;
  darkWood.roughness = 0.82;

  // Weathered board-and-batten camp shed siding
  const shedTex = trackTex(createWoodTexture(scene, 'tex_shed', '#7c7163', '#4b4339', 44, true, 8));
  shedTex.uScale = 2;
  shedTex.vScale = 1;
  const weatheredShed = track(new PBRMaterial('mat_weathered_shed', scene));
  weatheredShed.albedoTexture = shedTex;
  weatheredShed.metallic = 0.0;
  weatheredShed.roughness = 0.92;

  // Tar-paper / weathered shingle shed roof
  const roofTex = trackTex(createWoodTexture(scene, 'tex_roof', '#4c4741', '#2c2925', 55, false, 6));
  const shedRoof = track(new PBRMaterial('mat_shed_roof', scene));
  shedRoof.albedoTexture = roofTex;
  shedRoof.metallic = 0.0;
  shedRoof.roughness = 0.95;

  // Silver-painted laminated spruce propellers
  const propTex = trackTex(createSilverPropTexture(scene));
  const propSilverSpruce = track(new PBRMaterial('mat_prop_silver', scene));
  propSilverSpruce.albedoTexture = propTex;
  propSilverSpruce.metallic = 0.42;
  propSilverSpruce.roughness = 0.46;
  propSilverSpruce.backFaceCulling = false;

  const propHubSpruce = track(new PBRMaterial('mat_prop_hub', scene));
  propHubSpruce.albedoTexture = spruceTex;
  propHubSpruce.metallic = 0.0;
  propHubSpruce.roughness = 0.48;

  // Steel bracing wires (piano wire)
  const wireSteel = track(new PBRMaterial('mat_wire_steel', scene));
  wireSteel.albedoColor = new Color3(0.26, 0.27, 0.29);
  wireSteel.metallic = 0.85;
  wireSteel.roughness = 0.36;

  // Oiled dark iron (chains, sprockets, flywheel, ferrules, shovel blade)
  const ironDark = track(new PBRMaterial('mat_iron_dark', scene));
  ironDark.albedoColor = new Color3(0.18, 0.18, 0.19);
  ironDark.metallic = 0.82;
  ironDark.roughness = 0.42;

  // Brushed iron rail strap
  const railSteel = track(new PBRMaterial('mat_rail_steel', scene));
  railSteel.albedoColor = new Color3(0.56, 0.56, 0.58);
  railSteel.metallic = 0.88;
  railSteel.roughness = 0.32;

  // Cast aluminum engine crankcase
  const aluminum = track(new PBRMaterial('mat_aluminum', scene));
  aluminum.albedoColor = new Color3(0.68, 0.69, 0.68);
  aluminum.metallic = 0.78;
  aluminum.roughness = 0.38;

  // Aged brass (radiator tanks, manifolds, camera fittings)
  const brass = track(new PBRMaterial('mat_brass', scene));
  brass.albedoColor = new Color3(0.74, 0.58, 0.28);
  brass.metallic = 0.85;
  brass.roughness = 0.34;

  // Aged copper (fuel tank, cooling lines, water jackets)
  const copper = track(new PBRMaterial('mat_copper', scene));
  copper.albedoColor = new Color3(0.72, 0.41, 0.26);
  copper.metallic = 0.82;
  copper.roughness = 0.38;

  // Rubber coolant hoses
  const rubberHose = track(new PBRMaterial('mat_rubber', scene));
  rubberHose.albedoColor = new Color3(0.14, 0.14, 0.14);
  rubberHose.metallic = 0.0;
  rubberHose.roughness = 0.86;

  // Pale Outer Banks sand
  const sandTex = trackTex(createSandTexture(scene));
  const sand = track(new PBRMaterial('mat_sand', scene));
  sand.albedoTexture = sandTex;
  sand.metallic = 0.0;
  sand.roughness = 0.96;

  // Subtle recessed footprint shadow tint
  const footprint = track(new PBRMaterial('mat_footprint', scene));
  footprint.albedoColor = new Color3(0.56, 0.51, 0.44);
  footprint.alpha = 0.38;
  footprint.metallic = 0.0;
  footprint.roughness = 0.98;
  footprint.zOffset = -2;

  // Dark 1903 wool suiting
  const orvilleSuitTex = trackTex(createWoolTexture(scene, 'tex_orville_suit', '#2b2d30', 701));
  const orvilleSuit = track(new PBRMaterial('mat_orville_suit', scene));
  orvilleSuit.albedoTexture = orvilleSuitTex;
  orvilleSuit.metallic = 0.0;
  orvilleSuit.roughness = 0.9;

  const wilburSuitTex = trackTex(createWoolTexture(scene, 'tex_wilbur_suit', '#32302d', 702));
  const wilburSuit = track(new PBRMaterial('mat_wilbur_suit', scene));
  wilburSuit.albedoTexture = wilburSuitTex;
  wilburSuit.metallic = 0.0;
  wilburSuit.roughness = 0.91;

  const shirtWhite = track(new PBRMaterial('mat_shirt_white', scene));
  shirtWhite.albedoColor = new Color3(0.92, 0.91, 0.88);
  shirtWhite.metallic = 0.0;
  shirtWhite.roughness = 0.85;

  const tieDark = track(new PBRMaterial('mat_tie_dark', scene));
  tieDark.albedoColor = new Color3(0.16, 0.14, 0.16);
  tieDark.metallic = 0.0;
  tieDark.roughness = 0.65;

  const capTweedTex = trackTex(createWoolTexture(scene, 'tex_cap_tweed', '#3b3733', 709));
  const capTweed = track(new PBRMaterial('mat_cap_tweed', scene));
  capTweed.albedoTexture = capTweedTex;
  capTweed.metallic = 0.0;
  capTweed.roughness = 0.92;

  const skin = track(new PBRMaterial('mat_skin_orville', scene));
  skin.albedoColor = new Color3(0.82, 0.64, 0.53);
  skin.metallic = 0.0;
  skin.roughness = 0.72;

  const skinWilbur = track(new PBRMaterial('mat_skin_wilbur', scene));
  skinWilbur.albedoColor = new Color3(0.79, 0.62, 0.51);
  skinWilbur.metallic = 0.0;
  skinWilbur.roughness = 0.74;

  const hairDark = track(new PBRMaterial('mat_hair_dark', scene));
  hairDark.albedoColor = new Color3(0.17, 0.13, 0.1);
  hairDark.metallic = 0.0;
  hairDark.roughness = 0.82;

  const leatherBoot = track(new PBRMaterial('mat_leather_boot', scene));
  leatherBoot.albedoColor = new Color3(0.18, 0.14, 0.11);
  leatherBoot.metallic = 0.05;
  leatherBoot.roughness = 0.55;

  // Korona V mahogany camera wood
  const mahoganyTex = trackTex(createWoodTexture(scene, 'tex_mahogany', '#5c2c1f', '#31130b', 99));
  const mahogany = track(new PBRMaterial('mat_mahogany', scene));
  mahogany.albedoTexture = mahoganyTex;
  mahogany.metallic = 0.0;
  mahogany.roughness = 0.42;

  const bellowsBlack = track(new PBRMaterial('mat_bellows', scene));
  bellowsBlack.albedoColor = new Color3(0.12, 0.11, 0.11);
  bellowsBlack.metallic = 0.0;
  bellowsBlack.roughness = 0.88;

  const lensGlass = track(new PBRMaterial('mat_lens_glass', scene));
  lensGlass.albedoColor = new Color3(0.12, 0.16, 0.22);
  lensGlass.metallic = 0.2;
  lensGlass.roughness = 0.08;

  // Overcast December sky dome
  const skyTex = trackTex(createOvercastSkyTexture(scene));
  const skyDome = track(new PBRMaterial('mat_overcast_sky', scene));
  skyDome.emissiveTexture = skyTex;
  skyDome.disableLighting = true;
  skyDome.backFaceCulling = false;
  skyDome.fogEnabled = false;

  return {
    muslinWing,
    muslinControl,
    spruce,
    ash,
    darkWood,
    weatheredShed,
    shedRoof,
    propSilverSpruce,
    propHubSpruce,
    wireSteel,
    ironDark,
    railSteel,
    aluminum,
    brass,
    copper,
    rubberHose,
    sand,
    footprint,
    orvilleSuit,
    wilburSuit,
    shirtWhite,
    tieDark,
    capTweed,
    skin,
    skinWilbur,
    hairDark,
    leatherBoot,
    mahogany,
    bellowsBlack,
    lensGlass,
    skyDome,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
