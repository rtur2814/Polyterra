import * as THREE from 'three';
import { TRIBES } from '../game/data';
import { City, ImprovementType, TribeId, UnitType } from '../game/types';

// Shared material cache to minimize WebGL shader switches
const stdMatCache = new Map<string, THREE.MeshStandardMaterial>();

export function getMat(
  color: number,
  roughness = 0.78,
  metalness = 0.04,
  flatShading = true,
  emissive = 0x000000,
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}_${flatShading}_${emissive}`;
  let mat = stdMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      flatShading,
      emissive,
    });
    stdMatCache.set(key, mat);
  }
  return mat;
}

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  taperCyl6: new THREE.CylinderGeometry(0.32, 0.52, 1, 6),
  cone4: new THREE.ConeGeometry(0.5, 1, 4),
  cone6: new THREE.ConeGeometry(0.5, 1, 6),
  prism: new THREE.CylinderGeometry(0.5, 0.5, 1, 3), // Gable pitched roof prism!
  octa: new THREE.OctahedronGeometry(0.5, 0),
  dodeca: new THREE.DodecahedronGeometry(0.5, 0),
  ring: new THREE.RingGeometry(0.38, 0.5, 16),
};

// Shared unlit jet-black BackSide material for crisp unit silhouette outlines
const UNIT_OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x05070c,
  side: THREE.BackSide,
  toneMapped: false,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});

function addPart(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/**
 * Adds a unit sub-mesh paired with an inverted-hull (BackSide) black outline shell
 * using constant world-space padding so every limb, weapon, sail, and hull gets an
 * even, crisp silhouette outline that stands out clearly against every terrain and city.
 */
function addUnitPart(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  castShadow = true,
  outline = true,
  outlinePad = 0.064,
): THREE.Mesh {
  const mesh = addPart(group, geometry, material, pos, scale, rot, castShadow);
  if (outline && geometry !== GEO.ring) {
    const ox = scale[0] + Math.min(outlinePad, Math.max(scale[0] * 1.15, 0.038));
    const oy = scale[1] + Math.min(outlinePad, Math.max(scale[1] * 1.15, 0.038));
    const oz = scale[2] + Math.min(outlinePad, Math.max(scale[2] * 1.15, 0.038));
    const outlineMesh = new THREE.Mesh(geometry, UNIT_OUTLINE_MAT);
    outlineMesh.position.set(pos[0], pos[1], pos[2]);
    outlineMesh.scale.set(ox, oy, oz);
    outlineMesh.rotation.set(rot[0], rot[1], rot[2]);
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    group.add(outlineMesh);
  }
  return mesh;
}

/**
 * Adds a charming half-timbered medieval house with pitched gable roof (cover-art style)
 */
function addMedievalHouse(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  roofMat: THREE.Material,
  rotate90 = false,
): void {
  const plasterMat = getMat(0xf7f2e4, 0.84, 0.02);
  const timberMat = getMat(0x6e4422, 0.88, 0.03);
  const windowGlow = getMat(0xfef08a, 0.3, 0.05, true, 0xea8c18);
  const stoneMat = getMat(0xb6c0ca, 0.84, 0.04);

  const sub = new THREE.Group();
  sub.position.set(x, y, z);
  if (rotate90) sub.rotation.y = Math.PI / 2;

  // Stone foundation plinth
  addPart(sub, GEO.box, stoneMat, [0, h * 0.16, 0], [w * 1.03, h * 0.32, d * 1.03]);
  // Cream plaster upper wall
  addPart(sub, GEO.box, plasterMat, [0, h * 0.62, 0], [w, h * 0.68, d]);
  // Timber corner beams + mid beam
  addPart(sub, GEO.box, timberMat, [0, h * 0.34, 0], [w * 1.04, h * 0.08, d * 1.04]);
  addPart(sub, GEO.box, timberMat, [-w * 0.48, h * 0.62, d * 0.48], [w * 0.1, h * 0.68, d * 0.1]);
  addPart(sub, GEO.box, timberMat, [w * 0.48, h * 0.62, d * 0.48], [w * 0.1, h * 0.68, d * 0.1]);

  // Crisp pitched gable roof (triangular prism laid horizontally)
  addPart(
    sub,
    GEO.prism,
    roofMat,
    [0, h + h * 0.28, 0],
    [d * 1.24, w * 1.12, h * 0.96],
    [0, Math.PI / 2, Math.PI / 2],
  );
  // Roof ridge timber cap
  addPart(sub, GEO.box, timberMat, [0, h + h * 0.52, 0], [w * 1.14, h * 0.09, d * 0.12]);

  // Warm glowing window + wood door
  addPart(sub, GEO.box, windowGlow, [w * 0.2, h * 0.64, d * 0.515], [w * 0.22, h * 0.24, 0.015]);
  addPart(sub, GEO.box, timberMat, [-w * 0.18, h * 0.28, d * 0.515], [w * 0.22, h * 0.44, 0.018]);

  group.add(sub);
}

/**
 * Composite procedural low-poly 3D Unit models (bottom-center pivot y=0)
 * Styled to match the warm, charming storybook diorama look of Polyterra's tech-menu cover art,
 * with crisp black inverted-hull outlines so every unit type pops cleanly during gameplay.
 */
export function buildUnitModel(
  type: UnitType,
  tribeId: TribeId,
  isVeteran = false,
): THREE.Group {
  const group = new THREE.Group();
  const tribe = TRIBES[tribeId];

  const primaryMat = getMat(tribe.primaryColor, 0.5, 0.1);
  const secondaryMat = getMat(tribe.secondaryColor, 0.72, 0.04);
  const skinMat = getMat(0xf6cfa8, 0.78, 0.02);
  const steelMat = getMat(0xdce5ee, 0.24, 0.76);
  const darkSteelMat = getMat(0x475569, 0.36, 0.68);
  const woodMat = getMat(0xa16635, 0.84, 0.04);
  const darkWoodMat = getMat(0x6b4120, 0.88, 0.03);
  const goldMat = getMat(0xfacc15, 0.26, 0.78);
  const horseMat = getMat(0xa96f42, 0.76, 0.04);
  const creamSailMat = getMat(0xfcfaf2, 0.76, 0.02);
  const eyeMat = getMat(0x1e293b, 0.4, 0.1);

  const part = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    pos: [number, number, number],
    scale: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    castShadow = true,
    outline = true,
  ) =>
    addUnitPart(
      group,
      geometry,
      material,
      pos,
      scale,
      rot,
      castShadow,
      outline,
      type === 'giant' ? 0.068 : 0.064,
    );

  // Clean tribe-colored diorama plinth disc with crisp black rim (omitted for boats which have white foam wake)
  if (type !== 'boat' && type !== 'battleship') {
    const plinthDiameter = type === 'giant' ? 0.76 : 0.52;
    addPart(
      group,
      GEO.cyl8,
      getMat(tribe.primaryColor, 0.62, 0.08),
      [0, 0.025, 0],
      [plinthDiameter, 0.05, plinthDiameter],
      [0, 0, 0],
      false,
    );
    const plinthOutline = new THREE.Mesh(GEO.cyl8, UNIT_OUTLINE_MAT);
    plinthOutline.position.set(0, 0.024, 0);
    plinthOutline.scale.set(plinthDiameter + 0.072, 0.056, plinthDiameter + 0.072);
    plinthOutline.castShadow = false;
    plinthOutline.receiveShadow = false;
    group.add(plinthOutline);
  }

  if (type === 'warrior') {
    part(GEO.box, darkSteelMat, [-0.07, 0.14, 0], [0.09, 0.2, 0.1]);
    part(GEO.box, darkSteelMat, [0.07, 0.14, 0], [0.09, 0.2, 0.1]);
    part(GEO.box, primaryMat, [0, 0.34, 0], [0.25, 0.24, 0.18]);
    part(GEO.box, skinMat, [0, 0.54, 0], [0.19, 0.17, 0.19]);
    part(GEO.box, steelMat, [0, 0.63, 0], [0.22, 0.09, 0.22]);
    part(GEO.box, primaryMat, [0, 0.71, 0], [0.06, 0.1, 0.23]);
    part(GEO.box, secondaryMat, [-0.19, 0.34, 0.06], [0.05, 0.25, 0.23]);
    part(GEO.box, primaryMat, [-0.21, 0.34, 0.06], [0.03, 0.13, 0.13], [0, 0, 0], true, false);
    part(GEO.box, steelMat, [0.19, 0.45, 0.08], [0.045, 0.35, 0.06], [0.25, 0, 0]);
    part(GEO.box, goldMat, [0.19, 0.29, 0.05], [0.13, 0.045, 0.06]);
  } else if (type === 'rider') {
    part(GEO.box, horseMat, [0, 0.28, 0], [0.23, 0.18, 0.44]);
    part(GEO.box, horseMat, [0, 0.42, 0.2], [0.14, 0.19, 0.16], [0.35, 0, 0]);
    part(GEO.box, horseMat, [0, 0.49, 0.3], [0.12, 0.11, 0.19], [0.15, 0, 0]);
    part(GEO.box, darkWoodMat, [-0.08, 0.12, 0.14], [0.06, 0.2, 0.06]);
    part(GEO.box, darkWoodMat, [0.08, 0.12, 0.14], [0.06, 0.2, 0.06]);
    part(GEO.box, darkWoodMat, [-0.08, 0.12, -0.14], [0.06, 0.2, 0.06]);
    part(GEO.box, darkWoodMat, [0.08, 0.12, -0.14], [0.06, 0.2, 0.06]);
    part(GEO.box, primaryMat, [0, 0.48, -0.02], [0.2, 0.22, 0.16]);
    part(GEO.box, skinMat, [0, 0.65, -0.02], [0.16, 0.15, 0.16]);
    part(GEO.cone4, primaryMat, [0, 0.78, -0.02], [0.22, 0.16, 0.22]);
    part(GEO.cyl6, woodMat, [0.15, 0.56, 0.18], [0.035, 0.62, 0.035], [1.15, 0, 0]);
    part(GEO.cone4, steelMat, [0.15, 0.69, 0.46], [0.075, 0.14, 0.075], [1.15, 0, 0]);
  } else if (type === 'archer') {
    part(GEO.box, darkSteelMat, [-0.06, 0.14, 0], [0.08, 0.2, 0.09]);
    part(GEO.box, darkSteelMat, [0.06, 0.14, 0], [0.08, 0.2, 0.09]);
    part(GEO.box, primaryMat, [0, 0.34, 0], [0.22, 0.24, 0.16]);
    part(GEO.box, skinMat, [0, 0.53, 0], [0.18, 0.16, 0.18]);
    part(GEO.cone6, primaryMat, [0, 0.67, -0.02], [0.25, 0.18, 0.25], [-0.2, 0, 0]);
    part(GEO.cyl6, woodMat, [-0.08, 0.38, -0.12], [0.08, 0.24, 0.08], [0.15, 0, 0.25]);
    part(GEO.box, woodMat, [0.18, 0.44, 0.12], [0.04, 0.36, 0.04], [0, 0, 0.2]);
    part(GEO.box, woodMat, [0.18, 0.26, 0.12], [0.04, 0.18, 0.04], [0, 0, -0.45]);
    part(GEO.box, secondaryMat, [0.14, 0.42, 0.06], [0.02, 0.42, 0.02], [0, 0, 0], true, false);
  } else if (type === 'defender') {
    part(GEO.box, darkSteelMat, [-0.08, 0.14, 0], [0.1, 0.2, 0.11]);
    part(GEO.box, darkSteelMat, [0.08, 0.14, 0], [0.1, 0.2, 0.11]);
    part(GEO.box, steelMat, [0, 0.36, 0], [0.28, 0.28, 0.22]);
    part(GEO.box, primaryMat, [0, 0.36, 0.11], [0.18, 0.2, 0.04], [0, 0, 0], true, false);
    part(GEO.box, steelMat, [0, 0.58, 0], [0.22, 0.2, 0.22]);
    part(GEO.box, primaryMat, [0, 0.72, 0], [0.07, 0.12, 0.25]);
    part(GEO.box, steelMat, [0, 0.36, 0.22], [0.39, 0.48, 0.06]);
    part(GEO.box, primaryMat, [0, 0.36, 0.25], [0.27, 0.36, 0.03], [0, 0, 0], true, false);
    part(GEO.box, goldMat, [0, 0.36, 0.27], [0.09, 0.09, 0.03], [0, 0, 0], true, false);
  } else if (type === 'swordsman') {
    part(GEO.box, darkSteelMat, [-0.08, 0.15, 0], [0.1, 0.22, 0.11]);
    part(GEO.box, darkSteelMat, [0.08, 0.15, 0], [0.1, 0.22, 0.11]);
    part(GEO.box, steelMat, [0, 0.37, 0], [0.28, 0.28, 0.22]);
    part(GEO.box, primaryMat, [-0.19, 0.46, 0], [0.12, 0.11, 0.2]);
    part(GEO.box, primaryMat, [0.19, 0.46, 0], [0.12, 0.11, 0.2]);
    part(GEO.box, steelMat, [0, 0.59, 0], [0.21, 0.2, 0.21]);
    part(GEO.box, goldMat, [0, 0.6, 0.11], [0.16, 0.05, 0.03], [0, 0, 0], true, false);
    part(GEO.box, steelMat, [0.23, 0.54, 0.1], [0.06, 0.52, 0.08], [0.2, 0, -0.15]);
    part(GEO.box, goldMat, [0.21, 0.31, 0.06], [0.18, 0.05, 0.07]);
  } else if (type === 'catapult') {
    part(GEO.box, woodMat, [0, 0.16, 0], [0.44, 0.1, 0.54]);
    part(GEO.box, woodMat, [-0.18, 0.34, 0.04], [0.07, 0.34, 0.08]);
    part(GEO.box, woodMat, [0.18, 0.34, 0.04], [0.07, 0.34, 0.08]);
    part(GEO.box, primaryMat, [0, 0.48, 0.04], [0.42, 0.08, 0.09]);
    const wPos: [number, number, number][] = [
      [-0.25, 0.14, 0.18],
      [0.25, 0.14, 0.18],
      [-0.25, 0.14, -0.18],
      [0.25, 0.14, -0.18],
    ];
    for (const p of wPos) {
      part(GEO.cyl8, darkWoodMat, p, [0.18, 0.06, 0.18], [0, 0, Math.PI / 2]);
    }
    part(GEO.box, woodMat, [0, 0.38, -0.08], [0.07, 0.52, 0.07], [-0.85, 0, 0]);
    part(GEO.dodeca, getMat(0x94a3b8, 0.88, 0.05), [0, 0.56, -0.26], [0.19, 0.19, 0.19]);
  } else if (type === 'knight') {
    part(GEO.box, steelMat, [0, 0.3, 0], [0.26, 0.22, 0.48]);
    part(GEO.box, primaryMat, [0, 0.28, 0], [0.28, 0.14, 0.34]);
    part(GEO.box, steelMat, [0, 0.45, 0.22], [0.16, 0.2, 0.18], [0.3, 0, 0]);
    part(GEO.box, darkSteelMat, [-0.1, 0.12, 0.16], [0.07, 0.22, 0.07]);
    part(GEO.box, darkSteelMat, [0.1, 0.12, 0.16], [0.07, 0.22, 0.07]);
    part(GEO.box, darkSteelMat, [-0.1, 0.12, -0.16], [0.07, 0.22, 0.07]);
    part(GEO.box, darkSteelMat, [0.1, 0.12, -0.16], [0.07, 0.22, 0.07]);
    part(GEO.box, steelMat, [0, 0.54, -0.02], [0.22, 0.24, 0.18]);
    part(GEO.box, steelMat, [0, 0.72, -0.02], [0.17, 0.17, 0.17]);
    part(GEO.box, primaryMat, [0, 0.85, -0.06], [0.07, 0.14, 0.24]);
    part(GEO.cone6, goldMat, [0.18, 0.58, 0.28], [0.08, 0.65, 0.08], [1.3, 0, 0]);
  } else if (type === 'boat') {
    // Cover-art miniature wooden sailboat with twin billowing cream sails & glowing foam ring
    part(
      GEO.ring,
      getMat(0xe8fbff, 0.25, 0.02, true, 0x38bdf8),
      [0, 0.02, 0],
      [1.04, 1.04, 1],
      [-Math.PI / 2, 0, 0],
      false,
      false,
    );
    part(GEO.box, woodMat, [0, 0.11, 0], [0.34, 0.13, 0.56]);
    part(GEO.box, darkWoodMat, [0, 0.18, 0], [0.28, 0.04, 0.48], [0, 0, 0], true, false);
    part(GEO.cone4, woodMat, [0, 0.13, 0.35], [0.32, 0.24, 0.2], [Math.PI / 2, Math.PI / 4, 0]);
    part(GEO.cone4, woodMat, [0, 0.13, -0.33], [0.28, 0.16, 0.18], [-Math.PI / 2, Math.PI / 4, 0]);
    part(GEO.cyl6, darkWoodMat, [0, 0.46, 0.02], [0.036, 0.66, 0.036]);
    // Main triangular sail + jib sail
    part(GEO.cone4, creamSailMat, [0, 0.49, 0.08], [0.48, 0.56, 0.055], [0.08, 0, 0]);
    part(GEO.cone4, creamSailMat, [0, 0.38, 0.24], [0.26, 0.34, 0.04], [0.24, 0, 0]);
    part(GEO.box, primaryMat, [0, 0.44, 0.11], [0.24, 0.08, 0.025], [0, 0, 0], true, false);
    part(GEO.box, primaryMat, [0.09, 0.79, 0.02], [0.18, 0.065, 0.022]);
  } else if (type === 'battleship') {
    part(
      GEO.ring,
      getMat(0xe8fbff, 0.25, 0.02, true, 0x38bdf8),
      [0, 0.02, 0],
      [1.24, 1.24, 1],
      [-Math.PI / 2, 0, 0],
      false,
      false,
    );
    part(GEO.box, darkWoodMat, [0, 0.15, 0], [0.48, 0.18, 0.74]);
    part(GEO.box, primaryMat, [0, 0.24, -0.14], [0.4, 0.14, 0.32]);
    part(GEO.cone4, darkWoodMat, [0, 0.15, 0.45], [0.46, 0.3, 0.26], [Math.PI / 2, Math.PI / 4, 0]);
    part(GEO.cyl6, woodMat, [0, 0.56, 0.12], [0.045, 0.76, 0.045]);
    part(GEO.cone4, creamSailMat, [0, 0.58, 0.18], [0.58, 0.62, 0.065], [0.08, 0, 0]);
    part(GEO.box, primaryMat, [0, 0.52, 0.21], [0.34, 0.11, 0.028], [0, 0, 0], true, false);
    part(GEO.cyl6, woodMat, [0, 0.48, -0.18], [0.038, 0.54, 0.038]);
    part(GEO.cone4, secondaryMat, [0, 0.5, -0.13], [0.42, 0.44, 0.05], [0.08, 0, 0]);
    part(GEO.box, goldMat, [0.09, 0.91, 0.12], [0.22, 0.09, 0.03]);
    part(GEO.cyl6, darkSteelMat, [-0.27, 0.22, 0.12], [0.06, 0.16, 0.06], [0, 0, Math.PI / 2]);
    part(GEO.cyl6, darkSteelMat, [0.27, 0.22, 0.12], [0.06, 0.16, 0.06], [0, 0, Math.PI / 2]);
  } else if (type === 'giant') {
    // Iconic Cover-Art Mossy Stone Colossus Giant!
    const stoneLight = getMat(0xaebbc6, 0.78, 0.06);
    const stoneWarm = getMat(0xd3c2a4, 0.8, 0.04);
    const mossMat = getMat(0x7ac930, 0.82, 0.02);
    const terracottaMat = getMat(0xd08156, 0.74, 0.05);
    const slateStone = getMat(0x7e8e9c, 0.84, 0.06);

    // Chunky articulated legs with moss & terracotta armor facets
    part(GEO.box, stoneLight, [-0.18, 0.24, 0], [0.25, 0.42, 0.27]);
    part(GEO.box, stoneLight, [0.18, 0.24, 0], [0.25, 0.42, 0.27]);
    part(GEO.box, mossMat, [-0.18, 0.34, 0.14], [0.2, 0.14, 0.045], [0, 0, 0], true, false);
    part(GEO.box, terracottaMat, [0.18, 0.26, 0.14], [0.2, 0.15, 0.045], [0, 0, 0], true, false);
    part(GEO.box, slateStone, [-0.18, 0.06, 0.04], [0.27, 0.1, 0.34]);
    part(GEO.box, slateStone, [0.18, 0.06, 0.04], [0.27, 0.1, 0.34]);

    // Massive faceted golem torso with stone belly plate, mossy shoulder patch & tribe sash
    part(GEO.box, stoneLight, [0, 0.65, 0], [0.6, 0.5, 0.4]);
    part(GEO.box, stoneWarm, [0, 0.7, 0.19], [0.36, 0.28, 0.06], [0, 0, 0], true, false);
    part(GEO.box, terracottaMat, [0, 0.53, 0.19], [0.26, 0.14, 0.05], [0, 0, 0], true, false);
    part(GEO.box, primaryMat, [0, 0.44, 0], [0.62, 0.1, 0.42]);
    part(GEO.box, mossMat, [0.21, 0.8, 0.17], [0.2, 0.18, 0.09]);

    // Huge mossy boulder shoulders & massive blocky arms + stone fists
    part(GEO.box, stoneLight, [-0.44, 0.78, 0], [0.28, 0.28, 0.3]);
    part(GEO.box, mossMat, [-0.44, 0.9, 0.02], [0.26, 0.09, 0.26]);
    part(GEO.box, terracottaMat, [-0.46, 0.72, 0.14], [0.2, 0.14, 0.06], [0, 0, 0], true, false);
    part(GEO.box, stoneLight, [0.44, 0.78, 0], [0.28, 0.28, 0.3]);
    part(GEO.box, mossMat, [0.44, 0.9, 0.02], [0.26, 0.09, 0.26]);
    part(GEO.box, terracottaMat, [0.46, 0.68, 0.1], [0.22, 0.15, 0.18]);
    part(GEO.box, stoneWarm, [-0.47, 0.46, 0.05], [0.23, 0.36, 0.24]);
    part(GEO.box, stoneWarm, [0.47, 0.46, 0.05], [0.23, 0.36, 0.24]);
    part(GEO.box, slateStone, [-0.47, 0.24, 0.08], [0.24, 0.15, 0.24]);
    part(GEO.box, slateStone, [0.47, 0.24, 0.08], [0.24, 0.15, 0.24]);

    // Friendly iconic rounded-block golem head with mossy crown & carved smile
    part(GEO.box, stoneWarm, [0, 1.07, 0.02], [0.38, 0.3, 0.32]);
    part(GEO.box, mossMat, [-0.07, 1.23, 0.02], [0.22, 0.08, 0.26]);
    part(GEO.box, mossMat, [0.12, 1.21, -0.04], [0.14, 0.06, 0.18]);
    part(GEO.box, eyeMat, [-0.08, 1.1, 0.19], [0.052, 0.052, 0.022], [0, 0, 0], false, false);
    part(GEO.box, eyeMat, [0.08, 1.1, 0.19], [0.052, 0.052, 0.022], [0, 0, 0], false, false);
    part(GEO.box, eyeMat, [0, 1.01, 0.19], [0.16, 0.028, 0.022], [0, 0, 0], false, false);
  }

  if (isVeteran) {
    part(
      GEO.octa,
      goldMat,
      [0, type === 'giant' ? 1.44 : 0.98, 0],
      [0.14, 0.14, 0.14],
    );
  }

  return group;
}

/**
 * Adds a dark-timber snow-roofed alpine log cabin (Reference Panel 3 - Nordmark)
 */
function addAlpineCabin(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rotate90 = false,
): void {
  const logMat = getMat(0x5b3c25, 0.88, 0.03);
  const darkLogMat = getMat(0x3f2818, 0.9, 0.03);
  const snowRoofMat = getMat(0xf8fbff, 0.62, 0.04);
  const stoneMat = getMat(0x9aa9b8, 0.85, 0.04);
  const windowGlow = getMat(0xfef08a, 0.25, 0.04, true, 0xf59e0b);

  const sub = new THREE.Group();
  sub.position.set(x, y, z);
  if (rotate90) sub.rotation.y = Math.PI / 2;

  // Stone snow-plinth + dark log cabin body
  addPart(sub, GEO.box, stoneMat, [0, h * 0.14, 0], [w * 1.04, h * 0.28, d * 1.04]);
  addPart(sub, GEO.box, logMat, [0, h * 0.62, 0], [w, h * 0.72, d]);
  // Horizontal log beam accents
  addPart(sub, GEO.box, darkLogMat, [0, h * 0.44, 0], [w * 1.04, h * 0.08, d * 1.04]);
  addPart(sub, GEO.box, darkLogMat, [0, h * 0.78, 0], [w * 1.04, h * 0.08, d * 1.04]);

  // Thick snow-blanketed gable roof overhanging dark eaves
  addPart(
    sub,
    GEO.prism,
    darkLogMat,
    [0, h + h * 0.22, 0],
    [d * 1.24, w * 1.12, h * 0.88],
    [0, Math.PI / 2, Math.PI / 2],
  );
  addPart(
    sub,
    GEO.prism,
    snowRoofMat,
    [0, h + h * 0.29, 0],
    [d * 1.26, w * 1.14, h * 0.92],
    [0, Math.PI / 2, Math.PI / 2],
  );
  // Stone chimney with snow cap
  addPart(sub, GEO.box, stoneMat, [w * 0.28, h + h * 0.44, -d * 0.18], [w * 0.2, h * 0.44, d * 0.2]);
  addPart(sub, GEO.box, snowRoofMat, [w * 0.28, h + h * 0.67, -d * 0.18], [w * 0.24, h * 0.07, d * 0.24]);
  // Warm amber glowing windows
  addPart(sub, GEO.box, windowGlow, [-w * 0.2, h * 0.6, d * 0.515], [w * 0.2, h * 0.22, 0.016]);
  addPart(sub, GEO.box, windowGlow, [w * 0.2, h * 0.6, d * 0.515], [w * 0.2, h * 0.22, 0.016]);

  group.add(sub);
}

/**
 * Adds a vermilion Torii gate (Reference Panel 4 - Kuroshima)
 */
function addToriiGate(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  rotY = 0,
): void {
  const vermilionMat = getMat(0xdc2626, 0.52, 0.08);
  const darkCapMat = getMat(0x27272a, 0.65, 0.12);
  const goldMat = getMat(0xfacc15, 0.25, 0.8);

  const sub = new THREE.Group();
  sub.position.set(x, y, z);
  sub.rotation.y = rotY;
  sub.scale.setScalar(scale);

  addPart(sub, GEO.cyl6, vermilionMat, [-0.12, 0.17, 0], [0.045, 0.34, 0.045]);
  addPart(sub, GEO.cyl6, vermilionMat, [0.12, 0.17, 0], [0.045, 0.34, 0.045]);
  addPart(sub, GEO.box, vermilionMat, [0, 0.27, 0], [0.3, 0.036, 0.04]);
  addPart(sub, GEO.box, vermilionMat, [0, 0.34, 0], [0.38, 0.042, 0.055]);
  addPart(sub, GEO.box, darkCapMat, [0, 0.37, 0], [0.42, 0.025, 0.065]);
  addPart(sub, GEO.box, goldMat, [0, 0.305, 0.01], [0.06, 0.05, 0.03]);

  group.add(sub);
}

/**
 * Adds a tiered Japanese sakura pavilion/pagoda cottage (Reference Panel 4 - Kuroshima)
 */
function addPagodaHouse(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tiers = 1,
): void {
  const shojiMat = getMat(0xfdf8ec, 0.82, 0.02);
  const darkWoodMat = getMat(0x4a2c1d, 0.86, 0.04);
  const crimsonMat = getMat(0xc9242b, 0.52, 0.08);
  const lanternMat = getMat(0xfef08a, 0.2, 0.05, true, 0xf59e0b);

  const sub = new THREE.Group();
  sub.position.set(x, y, z);

  let curY = 0;
  for (let t = 0; t < tiers; t++) {
    const shrink = Math.pow(0.76, t);
    const tw = w * shrink;
    const td = d * shrink;
    const th = h * (t === 0 ? 1.0 : 0.78);

    addPart(sub, GEO.box, darkWoodMat, [0, curY + th * 0.14, 0], [tw * 1.05, th * 0.28, td * 1.05]);
    addPart(sub, GEO.box, shojiMat, [0, curY + th * 0.56, 0], [tw, th * 0.66, td]);
    // Curved wide crimson pagoda roof eaves
    addPart(
      sub,
      GEO.cone4,
      crimsonMat,
      [0, curY + th + th * 0.24, 0],
      [tw * 1.72, th * 0.64, td * 1.72],
      [0, Math.PI / 4, 0],
    );
    if (t === 0) {
      addPart(sub, GEO.box, lanternMat, [-tw * 0.36, curY + th * 0.55, td * 0.54], [0.045, 0.065, 0.045]);
      addPart(sub, GEO.box, lanternMat, [tw * 0.36, curY + th * 0.55, td * 0.54], [0.045, 0.065, 0.045]);
    }
    curY += th + th * 0.26;
  }

  group.add(sub);
}

/**
 * Adds a sandstone domed desert dwelling (Reference Panel 6 / Desert Canyon - Aurelian)
 */
function addDesertBuilding(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  domeColor: number,
): void {
  const sandWallMat = getMat(0xf1d6a2, 0.84, 0.02);
  const sandTrimMat = getMat(0xdcb472, 0.86, 0.03);
  const domeMat = getMat(domeColor, 0.5, 0.12);
  const archDarkMat = getMat(0x52341c, 0.88, 0.04);

  const sub = new THREE.Group();
  sub.position.set(x, y, z);

  addPart(sub, GEO.box, sandWallMat, [0, h * 0.5, 0], [w, h, d]);
  addPart(sub, GEO.box, sandTrimMat, [0, h + 0.02, 0], [w * 1.08, 0.045, d * 1.08]);
  // Faceted desert dome
  addPart(sub, GEO.dodeca, domeMat, [0, h + w * 0.26, 0], [w * 0.78, w * 0.66, d * 0.78]);
  // Recessed dark desert doorway arch
  addPart(sub, GEO.box, archDarkMat, [0, h * 0.32, d * 0.51], [w * 0.3, h * 0.52, 0.02]);

  group.add(sub);
}

/**
 * Adds a golden Capital Crown & Royal Banner Finial so every team's default Capital is unmistakably grand
 */
function addCapitalCrownSpire(
  group: THREE.Group,
  x: number,
  topY: number,
  z: number,
  bannerMat: THREE.Material,
  isCapital: boolean,
): void {
  const goldMat = getMat(0xfacc15, 0.22, 0.84, true, 0x713f12);
  const poleH = isCapital ? 0.34 : 0.22;

  addPart(group, GEO.cyl6, goldMat, [x, topY + poleH * 0.5, z], [0.028, poleH, 0.028]);
  addPart(
    group,
    GEO.box,
    bannerMat,
    [x + (isCapital ? 0.11 : 0.085), topY + poleH * 0.74, z],
    [isCapital ? 0.23 : 0.17, isCapital ? 0.11 : 0.085, 0.024],
  );

  if (isCapital) {
    // Gleaming 3-point royal crown crest atop the Capital spire
    addPart(group, GEO.cyl8, goldMat, [x, topY + 0.04, z], [0.16, 0.055, 0.16]);
    addPart(group, GEO.octa, goldMat, [x, topY + poleH + 0.08, z], [0.11, 0.13, 0.11]);
    addPart(group, GEO.box, goldMat, [x + 0.11, topY + poleH * 0.74, z + 0.015], [0.07, 0.07, 0.01]);
  }
}

/**
 * Biome- and Tribe-Specific Villages, Cities, and Capitals matching the 6 reference diorama panels.
 * All layouts tuck main structures toward (-X, -Z) and keep the camera-facing (+X, +Z) plaza open for units!
 */
export function buildCityModel(city: City | null, biome: TribeId): THREE.Group {
  const group = new THREE.Group();
  const styleTribe: TribeId = city ? city.founderTribe ?? biome : biome;
  const tribe = TRIBES[styleTribe];
  const roofMat = getMat(tribe.roofColor, 0.52, 0.1);
  const bannerMat = getMat(tribe.primaryColor, 0.42, 0.12);
  const goldMat = getMat(0xfacc15, 0.24, 0.82, true, 0x5c370a);
  const windowGlow = getMat(0xfef08a, 0.25, 0.05, true, 0xea8c18);

  // =========================================================================
  // 1. NEUTRAL VILLAGES (Biome-authentic miniature hamlets)
  // =========================================================================
  if (!city) {
    if (styleTribe === 'nordmark') {
      // Panel 3: Snow-blanketed timber cabins & wooden fence posts
      const snowYard = getMat(0xeef6fc, 0.72, 0.03);
      const fenceMat = getMat(0x5b3c25, 0.88, 0.03);
      addPart(group, GEO.box, snowYard, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addAlpineCabin(group, -0.2, 0.045, -0.2, 0.27, 0.21, 0.22, false);
      addAlpineCabin(group, 0.16, 0.045, -0.2, 0.23, 0.18, 0.2, true);
      addAlpineCabin(group, -0.22, 0.045, 0.14, 0.22, 0.17, 0.19, false);
      addPart(group, GEO.box, fenceMat, [-0.36, 0.08, -0.02], [0.03, 0.08, 0.36]);
    } else if (styleTribe === 'kuroshima') {
      // Panel 4: Cream stone terrace, crimson-eave sakura huts & mini vermilion Torii
      const sandYard = getMat(0xe8d9b5, 0.86, 0.02);
      addPart(group, GEO.box, sandYard, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addPagodaHouse(group, -0.18, 0.045, -0.18, 0.26, 0.2, 0.24, 1);
      addPagodaHouse(group, 0.16, 0.045, -0.2, 0.21, 0.17, 0.2, 1);
      addToriiGate(group, -0.18, 0.045, 0.16, 0.62, Math.PI * 0.25);
    } else if (styleTribe === 'ferro') {
      // Panel 5: Dark basalt flagstones, stone forge-huts with glowing emerald portal & iron fence
      const basaltPad = getMat(0x3a4654, 0.88, 0.08);
      const stoneDark = getMat(0x526070, 0.84, 0.12);
      const ironMat = getMat(0x272f3a, 0.42, 0.62);
      const emeraldGlow = getMat(0x34d399, 0.2, 0.1, true, 0x059669);
      addPart(group, GEO.box, basaltPad, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addPart(group, GEO.box, stoneDark, [-0.18, 0.16, -0.18], [0.28, 0.24, 0.26]);
      addPart(group, GEO.cone4, ironMat, [-0.18, 0.36, -0.18], [0.34, 0.18, 0.32], [0, Math.PI / 4, 0]);
      addPart(group, GEO.box, emeraldGlow, [-0.18, 0.13, -0.04], [0.1, 0.14, 0.02]);
      addPart(group, GEO.box, stoneDark, [0.16, 0.13, -0.2], [0.22, 0.18, 0.22]);
      addPart(group, GEO.cone4, ironMat, [0.16, 0.29, -0.2], [0.26, 0.15, 0.26], [0, Math.PI / 4, 0]);
      addPart(group, GEO.box, ironMat, [-0.36, 0.11, 0.02], [0.03, 0.14, 0.56]);
    } else if (styleTribe === 'aurelian') {
      // Panel 6 / Desert: Golden sandstone courtyard & domed adobe dwellings
      const sandPad = getMat(0xe5c485, 0.86, 0.02);
      addPart(group, GEO.box, sandPad, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addDesertBuilding(group, -0.2, 0.045, -0.18, 0.26, 0.2, 0.24, 0xd96b27);
      addDesertBuilding(group, 0.16, 0.045, -0.2, 0.21, 0.17, 0.2, 0xe89b32);
      addDesertBuilding(group, -0.2, 0.045, 0.14, 0.2, 0.16, 0.2, 0xd96b27);
    } else if (styleTribe === 'thalassa') {
      // Panel 2: Stepped white-stone coastal shrine & glowing turquoise fountain
      const marbleMat = getMat(0xeef4f8, 0.74, 0.05);
      const aquaGlow = getMat(0x22d3ee, 0.2, 0.25, true, 0x0891b2);
      addPart(group, GEO.box, marbleMat, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addPart(group, GEO.box, marbleMat, [-0.14, 0.08, -0.14], [0.46, 0.07, 0.46]);
      addPart(group, GEO.cyl6, marbleMat, [-0.26, 0.22, -0.24], [0.07, 0.24, 0.07]);
      addPart(group, GEO.cyl6, marbleMat, [-0.02, 0.22, -0.24], [0.07, 0.24, 0.07]);
      addPart(group, GEO.box, goldMat, [-0.14, 0.35, -0.24], [0.34, 0.06, 0.09]);
      addPart(group, GEO.octa, aquaGlow, [-0.14, 0.22, -0.18], [0.14, 0.16, 0.14]);
      addPart(group, GEO.box, marbleMat, [0.18, 0.12, -0.18], [0.22, 0.16, 0.2]);
      addPart(group, GEO.cone4, getMat(0x0ea5e9, 0.5, 0.1), [0.18, 0.27, -0.18], [0.28, 0.14, 0.26], [0, Math.PI / 4, 0]);
    } else {
      // Panel 1 (Solari): Sunlit timber garden pavilion & white picket fence
      const cobbleMat = getMat(0xd9d4c7, 0.88, 0.02);
      const timberMat = getMat(0x9a6432, 0.84, 0.03);
      const slateMat = getMat(0x3b5978, 0.7, 0.08);
      const picketMat = getMat(0xf8fafc, 0.78, 0.02);
      addPart(group, GEO.box, cobbleMat, [0, 0.024, 0], [0.78, 0.048, 0.78], [0, 0, 0], false);
      addMedievalHouse(group, -0.2, 0.045, -0.2, 0.25, 0.2, 0.22, slateMat, false);
      // Mini timber gazebo pavilion (Panel 1 hero detail!)
      addPart(group, GEO.box, timberMat, [0.14, 0.07, -0.18], [0.24, 0.04, 0.24]);
      for (const [gx, gz] of [
        [0.05, -0.27],
        [0.23, -0.27],
        [0.05, -0.09],
        [0.23, -0.09],
      ]) {
        addPart(group, GEO.box, timberMat, [gx, 0.16, gz], [0.03, 0.16, 0.03]);
      }
      addPart(group, GEO.cone4, slateMat, [0.14, 0.29, -0.18], [0.34, 0.13, 0.34], [0, Math.PI / 4, 0]);
      addPart(group, GEO.box, picketMat, [-0.36, 0.09, 0.05], [0.025, 0.1, 0.42]);
    }
    return group;
  }

  // =========================================================================
  // 2. OWNED CITIES & CAPITALS (6 Distinct Tribe Architectures)
  // =========================================================================
  const lvl = city.level;
  const capBonus = city.isCapital ? 0.14 : 0;

  if (styleTribe === 'nordmark') {
    // PANEL 3: Snowy Alpine Dark-Timber Great Lodge & Log Cabins
    const snowBase = getMat(0xe8f3fc, 0.72, 0.04);
    const stoneFound = getMat(0x8899ab, 0.85, 0.05);
    const logMat = getMat(0x5b3c25, 0.88, 0.03);
    const snowRoofMat = getMat(0xf8fbff, 0.6, 0.04);

    addPart(group, GEO.box, stoneFound, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, snowBase, [0, 0.075, 0], [0.82, 0.022, 0.82], [0, 0, 0], false);
    if (city.isCapital) {
      addPart(group, GEO.box, goldMat, [0, 0.088, 0], [0.72, 0.012, 0.72], [0, 0, 0], false);
      addPart(group, GEO.box, snowBase, [0, 0.095, 0], [0.64, 0.012, 0.64], [0, 0, 0], false);
    }

    // Main Two-Story Nordic Great Lodge (back-left)
    const lodgeH = Math.min(0.68, 0.3 + lvl * 0.07 + capBonus);
    addAlpineCabin(group, -0.14, 0.085, -0.14, 0.42, lodgeH, 0.34, false);
    addCapitalCrownSpire(
      group,
      -0.14,
      0.085 + lodgeH + lodgeH * 0.56,
      -0.14,
      bannerMat,
      city.isCapital,
    );

    // Flanking snow-roofed log cabins
    addAlpineCabin(group, 0.2, 0.085, -0.18, 0.24, 0.22 + lvl * 0.025, 0.22, true);
    if (lvl >= 2 || city.isCapital) {
      addAlpineCabin(group, -0.24, 0.085, 0.2, 0.22, 0.2, 0.2, false);
    }
    if (lvl >= 3) {
      addAlpineCabin(group, 0.16, 0.085, -0.34, 0.2, 0.18, 0.18, false);
    }

    // Timber-and-Snow Fortified Palisade Wall (if walled)
    if (city.hasWall) {
      const wH = 0.21;
      addPart(group, GEO.box, logMat, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, logMat, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, logMat, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, logMat, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);
      addPart(group, GEO.box, snowRoofMat, [0, 0.08 + wH + 0.02, -0.44], [0.9, 0.04, 0.1]);
      addPart(group, GEO.box, snowRoofMat, [-0.44, 0.08 + wH + 0.02, 0], [0.1, 0.04, 0.9]);
      for (const [cx, cz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ]) {
        addPart(group, GEO.box, logMat, [cx, 0.24, cz], [0.17, 0.34, 0.17]);
        addPart(group, GEO.cone4, snowRoofMat, [cx, 0.5, cz], [0.24, 0.2, 0.24], [0, Math.PI / 4, 0]);
      }
    }
  } else if (styleTribe === 'kuroshima') {
    // PANEL 4: Sakura Sanctuary — Tiered Vermilion Pagoda, Torii Gate & Glowing Lanterns
    const stoneBase = getMat(0x8e8375, 0.86, 0.03);
    const sandCourt = getMat(0xe8d9b5, 0.84, 0.02);
    const crimsonMat = getMat(0xc9242b, 0.5, 0.08);
    const shojiMat = getMat(0xfdf8ec, 0.82, 0.02);

    addPart(group, GEO.box, stoneBase, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, sandCourt, [0, 0.075, 0], [0.82, 0.022, 0.82], [0, 0, 0], false);
    if (city.isCapital) {
      addPart(group, GEO.box, crimsonMat, [0, 0.088, 0], [0.7, 0.012, 0.7], [0, 0, 0], false);
      addPart(group, GEO.box, sandCourt, [0, 0.095, 0], [0.62, 0.012, 0.62], [0, 0, 0], false);
    }

    // Soaring Tiered Japanese Pagoda (back-left)
    const tiers = Math.min(4, (city.isCapital ? 3 : 2) + Math.floor((lvl - 1) / 2));
    const baseH = 0.22;
    addPagodaHouse(group, -0.14, 0.085, -0.14, 0.38, baseH, 0.36, tiers);
    const topY = 0.085 + tiers * 0.23 + 0.08;
    addCapitalCrownSpire(group, -0.14, topY, -0.14, bannerMat, city.isCapital);

    // Iconic Vermilion Torii Gate framing the courtyard approach
    addToriiGate(group, 0.18, 0.085, -0.02, city.isCapital ? 0.86 : 0.74, -Math.PI * 0.25);

    // Side Tea-House Pavilions
    addPagodaHouse(group, 0.18, 0.085, -0.24, 0.22, 0.18, 0.2, 1);
    if (lvl >= 2) {
      addPagodaHouse(group, -0.24, 0.085, 0.18, 0.2, 0.17, 0.2, 1);
    }

    // White-Plaster & Crimson-Tiled Castle Wall (if walled)
    if (city.hasWall) {
      const wH = 0.2;
      addPart(group, GEO.box, shojiMat, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, shojiMat, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, shojiMat, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, shojiMat, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);
      addPart(group, GEO.box, crimsonMat, [0, 0.08 + wH + 0.02, -0.44], [0.92, 0.045, 0.12]);
      addPart(group, GEO.box, crimsonMat, [-0.44, 0.08 + wH + 0.02, 0], [0.12, 0.045, 0.92]);
      for (const [cx, cz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ]) {
        addPart(group, GEO.box, shojiMat, [cx, 0.24, cz], [0.17, 0.34, 0.17]);
        addPart(group, GEO.cone4, crimsonMat, [cx, 0.48, cz], [0.28, 0.18, 0.28], [0, Math.PI / 4, 0]);
      }
    }
  } else if (styleTribe === 'ferro') {
    // PANEL 5: Dark Basalt Highlands & Gothic Iron Forge Citadel with Luminous Emerald Portal
    const basaltDark = getMat(0x2d3744, 0.88, 0.12);
    const slateWall = getMat(0x526070, 0.82, 0.14);
    const slateTrim = getMat(0x738294, 0.78, 0.18);
    const ironSpire = getMat(0x272f3a, 0.35, 0.72);
    const emeraldGlow = getMat(0x34d399, 0.18, 0.1, true, 0x059669);
    const emberGlow = getMat(0xfb923c, 0.22, 0.08, true, 0xea580c);

    addPart(group, GEO.box, basaltDark, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, getMat(0x3f4c5c, 0.86, 0.08), [0, 0.075, 0], [0.82, 0.022, 0.82], [0, 0, 0], false);
    if (city.isCapital) {
      addPart(group, GEO.box, goldMat, [0, 0.088, 0], [0.7, 0.012, 0.7], [0, 0, 0], false);
      addPart(group, GEO.box, basaltDark, [0, 0.095, 0], [0.62, 0.012, 0.62], [0, 0, 0], false);
    }

    // Main Gothic Basalt Keep with Luminous Emerald Forge Portal (Panel 5!)
    const keepH = Math.min(0.82, 0.3 + lvl * 0.09 + capBonus);
    addPart(group, GEO.box, slateWall, [-0.14, 0.08 + keepH / 2, -0.14], [0.35, keepH, 0.33]);
    addPart(group, GEO.box, slateTrim, [-0.14, 0.08 + keepH + 0.03, -0.14], [0.39, 0.06, 0.37]);
    // Tall pointed gothic iron spire
    addPart(
      group,
      GEO.cone4,
      ironSpire,
      [-0.14, 0.08 + keepH + 0.25, -0.14],
      [0.4, 0.42, 0.38],
      [0, Math.PI / 4, 0],
    );
    // Glowing emerald forge doorway + amber slit windows
    addPart(group, GEO.box, emeraldGlow, [-0.14, 0.18, 0.035], [0.13, 0.18, 0.025]);
    addPart(group, GEO.box, emberGlow, [-0.22, 0.14 + keepH * 0.65, 0.032], [0.05, 0.11, 0.02]);
    addPart(group, GEO.box, emberGlow, [-0.06, 0.14 + keepH * 0.65, 0.032], [0.05, 0.11, 0.02]);

    addCapitalCrownSpire(
      group,
      -0.14,
      0.08 + keepH + 0.45,
      -0.14,
      bannerMat,
      city.isCapital,
    );

    // Flanking Gothic Smithy Hall & Iron Furnace Chimney
    addPart(group, GEO.box, slateWall, [0.18, 0.2, -0.16], [0.26, 0.24, 0.24]);
    addPart(group, GEO.cone4, ironSpire, [0.18, 0.4, -0.16], [0.32, 0.18, 0.3], [0, Math.PI / 4, 0]);
    addPart(group, GEO.box, emberGlow, [0.18, 0.16, -0.03], [0.1, 0.1, 0.02]);
    if (lvl >= 2) {
      addPart(group, GEO.box, slateWall, [-0.24, 0.18, 0.18], [0.22, 0.2, 0.2]);
      addPart(group, GEO.cone4, ironSpire, [-0.24, 0.35, 0.18], [0.26, 0.16, 0.26], [0, Math.PI / 4, 0]);
    }

    // Wrought-iron rear fence posts (signature detail of Panel 5!)
    for (const p of [-0.36, -0.18, 0, 0.18, 0.36]) {
      addPart(group, GEO.box, ironSpire, [p, 0.16, -0.43], [0.03, 0.18, 0.03]);
      addPart(group, GEO.box, ironSpire, [-0.43, 0.16, p], [0.03, 0.18, 0.03]);
    }
    addPart(group, GEO.box, ironSpire, [0, 0.2, -0.43], [0.84, 0.025, 0.025]);
    addPart(group, GEO.box, ironSpire, [-0.43, 0.2, 0], [0.025, 0.025, 0.84]);

    if (city.hasWall) {
      const wH = 0.22;
      addPart(group, GEO.box, slateWall, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, slateWall, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, slateWall, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, slateWall, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);
      for (const [cx, cz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ]) {
        addPart(group, GEO.box, slateWall, [cx, 0.26, cz], [0.17, 0.36, 0.17]);
        addPart(group, GEO.cone4, ironSpire, [cx, 0.54, cz], [0.22, 0.24, 0.22], [0, Math.PI / 4, 0]);
      }
    }
  } else if (styleTribe === 'aurelian') {
    // PANEL 6 / DESERT CANYON: Golden Sandstone & Terracotta Domed Sun Palace
    const sandStoneDark = getMat(0xc49556, 0.86, 0.03);
    const sandCourt = getMat(0xf0d6a2, 0.84, 0.02);
    const terracotta = getMat(0xd96b27, 0.54, 0.1);
    const sandWall = getMat(0xf4dcac, 0.82, 0.02);

    addPart(group, GEO.box, sandStoneDark, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, sandCourt, [0, 0.075, 0], [0.82, 0.022, 0.82], [0, 0, 0], false);
    if (city.isCapital) {
      addPart(group, GEO.box, terracotta, [0, 0.088, 0], [0.7, 0.012, 0.7], [0, 0, 0], false);
      addPart(group, GEO.box, sandCourt, [0, 0.095, 0], [0.62, 0.012, 0.62], [0, 0, 0], false);
    }

    // Main Sun Palace Keep with Grand Dome (Golden Dome for Capital!)
    const palH = Math.min(0.68, 0.28 + lvl * 0.08 + capBonus);
    addDesertBuilding(
      group,
      -0.14,
      0.085,
      -0.14,
      0.38,
      palH,
      0.36,
      city.isCapital ? 0xf59e0b : 0xd96b27,
    );
    addCapitalCrownSpire(
      group,
      -0.14,
      0.085 + palH + 0.24,
      -0.14,
      bannerMat,
      city.isCapital,
    );

    // Slender Desert Minaret Spire beside the Palace
    addPart(group, GEO.cyl8, sandWall, [0.16, 0.085 + palH * 0.58, -0.26], [0.11, palH * 1.16, 0.11]);
    addPart(group, GEO.cone6, terracotta, [0.16, 0.085 + palH * 1.24, -0.26], [0.14, 0.16, 0.14]);

    // Surrounding Domed Adobe Villas
    addDesertBuilding(group, 0.2, 0.085, -0.06, 0.22, 0.2, 0.2, 0xd96b27);
    if (lvl >= 2) {
      addDesertBuilding(group, -0.24, 0.085, 0.18, 0.22, 0.19, 0.2, 0xe89b32);
    }

    if (city.hasWall) {
      const wH = 0.21;
      addPart(group, GEO.box, sandWall, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, sandWall, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, sandWall, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, sandWall, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);
      for (const [cx, cz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ]) {
        addPart(group, GEO.box, sandWall, [cx, 0.24, cz], [0.17, 0.34, 0.17]);
        addPart(group, GEO.dodeca, terracotta, [cx, 0.45, cz], [0.18, 0.15, 0.18]);
      }
    }
  } else if (styleTribe === 'thalassa') {
    // PANEL 2: Mystic Emerald Coastal Temple — Stepped White Stone, Marble Pillars & Glowing Aqua-Gold Portal!
    const marbleMat = getMat(0xf1f5f9, 0.72, 0.06);
    const stoneStepMat = getMat(0xcbd5e1, 0.8, 0.04);
    const aquaGlow = getMat(0x22d3ee, 0.16, 0.22, true, 0x0891b2);
    const seaRoof = getMat(0x0284c7, 0.44, 0.14);

    addPart(group, GEO.box, stoneStepMat, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, marbleMat, [0, 0.075, 0], [0.82, 0.025, 0.82], [0, 0, 0], false);
    // Stepped Temple Terrace rising toward back-left (Panel 2!)
    addPart(group, GEO.box, stoneStepMat, [-0.12, 0.12, -0.12], [0.58, 0.08, 0.58]);
    addPart(group, GEO.box, marbleMat, [-0.14, 0.19, -0.14], [0.46, 0.08, 0.46]);
    if (city.isCapital) {
      addPart(group, GEO.box, goldMat, [-0.14, 0.235, -0.14], [0.44, 0.015, 0.44]);
    }

    // Grand Radiant Aqua-Gold Portal Sanctuary Arch (Hero of Panel 2!)
    const archH = Math.min(0.62, 0.34 + lvl * 0.055 + capBonus);
    addPart(group, GEO.cyl8, marbleMat, [-0.28, 0.23 + archH * 0.5, -0.18], [0.09, archH, 0.09]);
    addPart(group, GEO.cyl8, marbleMat, [0.0, 0.23 + archH * 0.5, -0.18], [0.09, archH, 0.09]);
    addPart(group, GEO.box, goldMat, [-0.14, 0.23 + archH + 0.04, -0.18], [0.44, 0.08, 0.14]);
    addPart(group, GEO.cone6, seaRoof, [-0.14, 0.23 + archH + 0.19, -0.18], [0.38, 0.22, 0.22]);
    // Luminous spinning-look aqua portal crystal inside the arch
    addPart(group, GEO.octa, aquaGlow, [-0.14, 0.23 + archH * 0.5, -0.18], [0.22, archH * 0.72, 0.1]);

    addCapitalCrownSpire(
      group,
      -0.14,
      0.23 + archH + 0.29,
      -0.18,
      bannerMat,
      city.isCapital,
    );

    // Flanking White-Marble Coastal Sanctuaries
    addPart(group, GEO.box, marbleMat, [0.2, 0.19, -0.18], [0.22, 0.22, 0.2]);
    addPart(group, GEO.cone4, seaRoof, [0.2, 0.37, -0.18], [0.28, 0.15, 0.26], [0, Math.PI / 4, 0]);
    if (lvl >= 2) {
      addPart(group, GEO.box, marbleMat, [-0.24, 0.18, 0.18], [0.2, 0.2, 0.2]);
      addPart(group, GEO.cone4, seaRoof, [-0.24, 0.34, 0.18], [0.26, 0.14, 0.26], [0, Math.PI / 4, 0]);
    }

    if (city.hasWall) {
      const wH = 0.2;
      addPart(group, GEO.box, marbleMat, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, marbleMat, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, marbleMat, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, marbleMat, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);
      for (const [cx, cz] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ]) {
        addPart(group, GEO.cyl8, marbleMat, [cx, 0.25, cz], [0.16, 0.34, 0.16]);
        addPart(group, GEO.cone6, seaRoof, [cx, 0.48, cz], [0.22, 0.18, 0.22]);
      }
    }
  } else {
    // PANEL 1 (Solari): Sunlit Timber Pavilion Villa, Classical Stone Keep & White Fence Courtyard
    const stoneWallMat = getMat(0xd5dde6, 0.78, 0.04);
    const stoneTrimMat = getMat(0xeef2f6, 0.76, 0.04);
    const stoneDarkMat = getMat(0x9aa8b6, 0.84, 0.05);
    const cobbleMat = getMat(0xe0dacb, 0.88, 0.02);
    const woodMat = getMat(0x8c582b, 0.84, 0.03);

    addPart(group, GEO.box, stoneDarkMat, [0, 0.035, 0], [0.92, 0.07, 0.92], [0, 0, 0], false);
    addPart(group, GEO.box, cobbleMat, [0, 0.074, 0], [0.82, 0.02, 0.82], [0, 0, 0], false);
    if (city.isCapital) {
      addPart(group, GEO.box, goldMat, [0, 0.086, 0], [0.7, 0.012, 0.7], [0, 0, 0], false);
      addPart(group, GEO.box, cobbleMat, [0, 0.094, 0], [0.62, 0.012, 0.62], [0, 0, 0], false);
    }

    const keepH = Math.min(0.8, 0.28 + lvl * 0.085 + capBonus);
    addPart(group, GEO.box, stoneWallMat, [-0.14, 0.08 + keepH / 2, -0.14], [0.34, keepH, 0.32]);
    for (const [mx, mz] of [
      [-0.27, -0.26],
      [-0.14, -0.26],
      [-0.01, -0.26],
      [-0.27, -0.01],
      [-0.01, -0.01],
    ]) {
      addPart(group, GEO.box, stoneTrimMat, [mx, 0.08 + keepH + 0.03, mz], [0.06, 0.06, 0.06]);
    }

    addPart(
      group,
      GEO.cone4,
      roofMat,
      [-0.14, 0.08 + keepH + 0.22, -0.14],
      [0.42, 0.38, 0.4],
      [0, Math.PI / 4, 0],
    );
    addPart(group, GEO.box, windowGlow, [-0.21, 0.12 + keepH * 0.62, 0.025], [0.055, 0.09, 0.018]);
    addPart(group, GEO.box, windowGlow, [-0.07, 0.12 + keepH * 0.62, 0.025], [0.055, 0.09, 0.018]);
    addPart(group, GEO.box, woodMat, [-0.14, 0.16, 0.026], [0.1, 0.15, 0.02]);

    addCapitalCrownSpire(
      group,
      -0.14,
      0.08 + keepH + 0.4,
      -0.14,
      bannerMat,
      city.isCapital,
    );

    // Sunlit Half-Timbered Hall + Garden Gazebo Pavilion (Panel 1)
    addMedievalHouse(
      group,
      0.16,
      0.08,
      -0.14,
      0.26,
      Math.min(0.4, 0.22 + lvl * 0.03),
      0.24,
      roofMat,
      false,
    );
    const houseSlots: [number, number, boolean][] = [
      [-0.24, 0.18, false],
      [0.18, -0.32, true],
      [-0.3, -0.3, true],
    ];
    const houseCount = Math.min(3, lvl);
    for (let i = 0; i < houseCount; i++) {
      const [hx, hz, rot] = houseSlots[i];
      const h = 0.15 + ((i + lvl) % 2) * 0.05;
      addMedievalHouse(group, hx, 0.08, hz, 0.2, h, 0.18, roofMat, rot);
    }

    if (city.hasWall) {
      const wH = 0.21;
      addPart(group, GEO.box, stoneWallMat, [0, 0.08 + wH / 2, -0.44], [0.88, wH, 0.08]);
      addPart(group, GEO.box, stoneWallMat, [-0.44, 0.08 + wH / 2, 0], [0.08, wH, 0.88]);
      addPart(group, GEO.box, stoneWallMat, [-0.14, 0.08 + wH / 2, 0.44], [0.6, wH, 0.08]);
      addPart(group, GEO.box, stoneWallMat, [0.44, 0.08 + wH / 2, -0.14], [0.08, wH, 0.6]);

      for (const m of [-0.24, -0.08, 0.08, 0.24]) {
        addPart(group, GEO.box, stoneTrimMat, [m, 0.08 + wH + 0.025, -0.44], [0.07, 0.055, 0.09]);
        addPart(group, GEO.box, stoneTrimMat, [-0.44, 0.08 + wH + 0.025, m], [0.09, 0.055, 0.07]);
      }
      for (const m of [-0.26, -0.1, 0.06]) {
        addPart(group, GEO.box, stoneTrimMat, [m, 0.08 + wH + 0.025, 0.44], [0.07, 0.055, 0.09]);
        addPart(group, GEO.box, stoneTrimMat, [0.44, 0.08 + wH + 0.025, m], [0.09, 0.055, 0.07]);
      }
      addPart(group, GEO.box, stoneTrimMat, [0.18, 0.21, 0.44], [0.1, 0.26, 0.1]);
      addPart(group, GEO.box, stoneTrimMat, [0.44, 0.21, 0.18], [0.1, 0.26, 0.1]);
      addPart(group, GEO.box, bannerMat, [0.18, 0.21, 0.495], [0.055, 0.14, 0.02]);
      addPart(group, GEO.box, bannerMat, [0.495, 0.21, 0.18], [0.02, 0.14, 0.055]);

      const corners: [number, number][] = [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
      ];
      for (let i = 0; i < corners.length; i++) {
        const [cx, cz] = corners[i];
        addPart(group, GEO.box, stoneWallMat, [cx, 0.26, cz], [0.17, 0.36, 0.17]);
        addPart(group, GEO.box, stoneTrimMat, [cx, 0.44, cz], [0.2, 0.05, 0.2]);
        addPart(group, GEO.cone4, roofMat, [cx, 0.56, cz], [0.23, 0.22, 0.23], [0, Math.PI / 4, 0]);
        if (i < 2) {
          addPart(group, GEO.cyl6, goldMat, [cx, 0.72, cz], [0.02, 0.13, 0.02]);
          addPart(group, GEO.box, bannerMat, [cx + 0.06, 0.76, cz], [0.12, 0.055, 0.02]);
        }
      }
    }
  }

  return group;
}

/**
 * Rich miniature tabletop models for tile improvements matching the cover art
 */
export function buildImprovementModel(type: ImprovementType): THREE.Group {
  const group = new THREE.Group();
  const woodMat = getMat(0x9a6234, 0.85, 0.04);
  const darkWoodMat = getMat(0x6b4121, 0.88, 0.03);
  const stoneMat = getMat(0xc3cdd8, 0.82, 0.05);
  const cobbleMat = getMat(0xd9d4c7, 0.88, 0.02);
  const soilMat = getMat(0x8c5b32, 0.92, 0.02);
  const goldWheatMat = getMat(0xffd414, 0.68, 0.05);
  const wheatWarmMat = getMat(0xf59e0b, 0.72, 0.05);
  const veggieGreenMat = getMat(0x3ad12c, 0.76, 0.02);
  const creamMat = getMat(0xfdfaf0, 0.74, 0.03);
  const roofRedMat = getMat(0xef3636, 0.54, 0.08);
  const roofBlueMat = getMat(0x2563ff, 0.52, 0.08);
  const glowMat = getMat(0xff6b14, 0.3, 0.1, true, 0xea580c);
  const marbleMat = getMat(0xf8fafc, 0.64, 0.06);
  const goldMat = getMat(0xfacc15, 0.24, 0.82, true, 0x713f12);
  const emeraldMat = getMat(0x10b981, 0.42, 0.18, true, 0x065f46);
  const sapphireMat = getMat(0x38bdf8, 0.25, 0.4, true, 0x0369a1);
  const royalVioletMat = getMat(0x8b5cf6, 0.44, 0.16, true, 0x4c1d95);

  if (type === 'farm') {
    // Cover-art patchwork farm: furrowed soil, lush golden wheat rows, green garden & timber fences
    addPart(group, GEO.box, soilMat, [0, 0.025, 0], [0.88, 0.05, 0.88], [0, 0, 0], false);
    for (let i = -1; i <= 0; i++) {
      addPart(
        group,
        GEO.box,
        i === 0 ? goldWheatMat : wheatWarmMat,
        [-0.22 + i * 0.16, 0.11, 0],
        [0.14, 0.16, 0.74],
      );
    }
    // Lush green vegetable crop rows on right half
    for (let r = -1; r <= 1; r++) {
      for (let c = 0; c <= 1; c++) {
        addPart(
          group,
          GEO.dodeca,
          veggieGreenMat,
          [0.16 + c * 0.18, 0.09, r * 0.24],
          [0.15, 0.12, 0.15],
        );
      }
    }
    // Timber corner posts & side rails
    addPart(group, GEO.box, woodMat, [-0.42, 0.09, -0.4], [0.055, 0.15, 0.055]);
    addPart(group, GEO.box, woodMat, [0.42, 0.09, -0.4], [0.055, 0.15, 0.055]);
    addPart(group, GEO.box, woodMat, [-0.42, 0.09, 0.4], [0.055, 0.15, 0.055]);
    addPart(group, GEO.box, woodMat, [0.42, 0.09, 0.4], [0.055, 0.15, 0.055]);
    addPart(group, GEO.box, darkWoodMat, [0, 0.11, -0.4], [0.84, 0.035, 0.03]);
    addPart(group, GEO.box, darkWoodMat, [0, 0.11, 0.4], [0.84, 0.035, 0.03]);
  } else if (type === 'mine') {
    addPart(group, GEO.box, woodMat, [-0.18, 0.22, 0.18], [0.08, 0.36, 0.08]);
    addPart(group, GEO.box, woodMat, [0.18, 0.22, 0.18], [0.08, 0.36, 0.08]);
    addPart(group, GEO.box, woodMat, [0, 0.4, 0.18], [0.48, 0.08, 0.1]);
    addPart(group, GEO.box, getMat(0x1e293b, 0.9, 0.05), [0, 0.2, 0.14], [0.28, 0.3, 0.08]);
    addPart(group, GEO.box, stoneMat, [0.02, 0.1, 0.34], [0.22, 0.14, 0.24]);
    addPart(group, GEO.octa, getMat(0x22d3ee, 0.18, 0.75), [0.02, 0.21, 0.34], [0.15, 0.15, 0.15]);
  } else if (type === 'lumber_hut') {
    addMedievalHouse(group, -0.06, 0.02, -0.04, 0.38, 0.26, 0.32, woodMat, false);
    addPart(group, GEO.cyl6, darkWoodMat, [0.28, 0.07, 0.16], [0.09, 0.28, 0.09], [Math.PI / 2, 0, 0]);
    addPart(group, GEO.cyl6, woodMat, [0.35, 0.07, 0.16], [0.09, 0.28, 0.09], [Math.PI / 2, 0, 0]);
    addPart(group, GEO.cyl6, woodMat, [0.31, 0.14, 0.16], [0.09, 0.28, 0.09], [Math.PI / 2, 0, 0]);
  } else if (type === 'port') {
    addPart(group, GEO.box, woodMat, [0, 0.16, 0], [0.78, 0.07, 0.6]);
    const pilings: [number, number][] = [
      [-0.32, -0.24],
      [0.32, -0.24],
      [-0.32, 0.24],
      [0.32, 0.24],
    ];
    for (const [px, pz] of pilings) {
      addPart(group, GEO.cyl6, darkWoodMat, [px, 0.05, pz], [0.075, 0.26, 0.075]);
    }
    addMedievalHouse(group, -0.15, 0.19, -0.08, 0.28, 0.18, 0.24, roofBlueMat, false);
    addPart(group, GEO.box, darkWoodMat, [0.24, 0.35, 0.08], [0.055, 0.38, 0.055]);
    addPart(group, GEO.box, woodMat, [0.14, 0.49, 0.08], [0.28, 0.05, 0.05]);
  } else if (type === 'windmill') {
    // Cover-art Tapered Timber & Stone Windmill with rotating cream lattice cloth sails!
    addPart(group, GEO.taperCyl6, stoneMat, [0, 0.15, 0], [0.44, 0.3, 0.44]);
    addPart(group, GEO.taperCyl6, creamMat, [0, 0.44, 0], [0.36, 0.36, 0.36]);
    addPart(group, GEO.cone6, woodMat, [0, 0.72, 0], [0.34, 0.24, 0.34]);
    addPart(group, GEO.box, darkWoodMat, [0, 0.12, 0.2], [0.1, 0.16, 0.04]);
    const blades = new THREE.Group();
    blades.name = 'windmill_blades';
    blades.position.set(0, 0.56, 0.18);
    addPart(blades, GEO.cyl6, darkWoodMat, [0, 0, -0.02], [0.08, 0.08, 0.08], [Math.PI / 2, 0, 0]);
    addPart(blades, GEO.box, darkWoodMat, [0, 0, 0], [0.045, 0.78, 0.03]);
    addPart(blades, GEO.box, darkWoodMat, [0, 0, 0], [0.78, 0.045, 0.03]);
    // 4 cream cloth sail panels
    addPart(blades, GEO.box, creamMat, [0.065, 0.22, 0.01], [0.11, 0.28, 0.015]);
    addPart(blades, GEO.box, creamMat, [-0.065, -0.22, 0.01], [0.11, 0.28, 0.015]);
    addPart(blades, GEO.box, creamMat, [-0.22, 0.065, 0.01], [0.28, 0.11, 0.015]);
    addPart(blades, GEO.box, creamMat, [0.22, -0.065, 0.01], [0.28, 0.11, 0.015]);
    group.add(blades);
  } else if (type === 'sawmill') {
    addMedievalHouse(group, -0.04, 0.02, 0, 0.48, 0.3, 0.36, roofRedMat, false);
    addPart(group, GEO.cyl8, stoneMat, [0.3, 0.18, 0], [0.26, 0.06, 0.26], [0, 0, Math.PI / 2]);
  } else if (type === 'forge') {
    addPart(group, GEO.box, stoneMat, [0, 0.2, 0], [0.54, 0.36, 0.48]);
    addPart(group, GEO.box, stoneMat, [-0.15, 0.5, -0.1], [0.18, 0.34, 0.18]);
    addPart(group, GEO.box, glowMat, [0, 0.16, 0.245], [0.24, 0.18, 0.05]);
    addPart(group, GEO.box, getMat(0x334155, 0.28, 0.8), [0.24, 0.12, 0.26], [0.14, 0.14, 0.1]);
  } else if (type === 'market') {
    addPart(group, GEO.box, cobbleMat, [0, 0.025, 0], [0.84, 0.05, 0.84], [0, 0, 0], false);
    addPart(group, GEO.box, woodMat, [-0.2, 0.13, -0.1], [0.3, 0.18, 0.24]);
    addPart(group, GEO.box, roofRedMat, [-0.2, 0.29, -0.1], [0.36, 0.08, 0.3]);
    addPart(group, GEO.box, woodMat, [0.2, 0.13, 0.14], [0.3, 0.18, 0.24]);
    addPart(group, GEO.box, roofBlueMat, [0.2, 0.29, 0.14], [0.36, 0.08, 0.3]);
  } else if (type === 'landmark_network') {
    // Grand Network Monument: Stepped Marble Plaza + Crossed Golden Triumphal Arches + Floating Star Obelisk
    addPart(group, GEO.box, marbleMat, [0, 0.04, 0], [0.88, 0.08, 0.88], [0, 0, 0], false);
    addPart(group, GEO.box, goldMat, [0, 0.09, 0], [0.68, 0.04, 0.68], [0, 0, 0], false);
    for (const [px, pz] of [
      [-0.24, -0.24],
      [0.24, -0.24],
      [-0.24, 0.24],
      [0.24, 0.24],
    ]) {
      addPart(group, GEO.box, marbleMat, [px, 0.3, pz], [0.13, 0.42, 0.13]);
    }
    addPart(group, GEO.box, marbleMat, [0, 0.52, 0], [0.64, 0.1, 0.64]);
    addPart(group, GEO.box, goldMat, [0, 0.59, 0], [0.56, 0.05, 0.56]);
    addPart(group, GEO.taperCyl6, marbleMat, [0, 0.78, 0], [0.22, 0.36, 0.22]);
    const crystal = addPart(group, GEO.octa, goldMat, [0, 1.12, 0], [0.2, 0.26, 0.2]);
    crystal.name = 'landmark_crystal';
  } else if (type === 'landmark_wisdom') {
    // Tower of Wisdom: Alabaster Observatory Tower + Royal Sapphire Dome + Spinning Astrolabe Crystal
    addPart(group, GEO.cyl8, marbleMat, [0, 0.05, 0], [0.84, 0.1, 0.84], [0, 0, 0], false);
    addPart(group, GEO.taperCyl6, marbleMat, [0, 0.38, 0], [0.48, 0.58, 0.48]);
    addPart(group, GEO.cyl8, goldMat, [0, 0.67, 0], [0.46, 0.06, 0.46]);
    addPart(group, GEO.cone6, roofBlueMat, [0, 0.88, 0], [0.42, 0.36, 0.42]);
    const crystal = addPart(group, GEO.octa, sapphireMat, [0, 1.18, 0], [0.2, 0.24, 0.2]);
    crystal.name = 'landmark_crystal';
  } else if (type === 'landmark_citadel') {
    // Emperor's Citadel: Emerald Garden Terrace + Violet & Gold Royal Pavilion
    addPart(group, GEO.box, marbleMat, [0, 0.04, 0], [0.9, 0.08, 0.9], [0, 0, 0], false);
    addPart(group, GEO.box, emeraldMat, [0, 0.09, 0], [0.76, 0.04, 0.76], [0, 0, 0], false);
    addPart(group, GEO.box, marbleMat, [0, 0.24, 0], [0.54, 0.26, 0.54]);
    addPart(group, GEO.box, royalVioletMat, [0, 0.44, 0], [0.46, 0.2, 0.46]);
    for (const [cx, cz] of [
      [-0.3, -0.3],
      [0.3, -0.3],
      [-0.3, 0.3],
      [0.3, 0.3],
    ]) {
      addPart(group, GEO.cyl6, goldMat, [cx, 0.32, cz], [0.09, 0.44, 0.09]);
    }
    addPart(group, GEO.cone4, goldMat, [0, 0.72, 0], [0.52, 0.4, 0.52], [0, Math.PI / 4, 0]);
    const crystal = addPart(group, GEO.octa, royalVioletMat, [0, 1.06, 0], [0.18, 0.22, 0.18]);
    crystal.name = 'landmark_crystal';
  } else if (type === 'landmark_valor') {
    // Gate of Valor: Twin Fortified Bastion Pillars + Crimson Banners + Blazing Eternal Brazier
    addPart(group, GEO.box, stoneMat, [0, 0.04, 0], [0.88, 0.08, 0.88], [0, 0, 0], false);
    addPart(group, GEO.box, marbleMat, [-0.26, 0.38, 0], [0.22, 0.64, 0.28]);
    addPart(group, GEO.box, marbleMat, [0.26, 0.38, 0], [0.22, 0.64, 0.28]);
    addPart(group, GEO.box, goldMat, [0, 0.7, 0], [0.78, 0.12, 0.3]);
    addPart(group, GEO.box, roofRedMat, [-0.26, 0.42, 0.16], [0.12, 0.38, 0.03]);
    addPart(group, GEO.box, roofRedMat, [0.26, 0.42, 0.16], [0.12, 0.38, 0.03]);
    addPart(group, GEO.cyl6, goldMat, [0, 0.18, 0], [0.2, 0.18, 0.2]);
    const crystal = addPart(group, GEO.octa, glowMat, [0, 0.42, 0], [0.18, 0.24, 0.18]);
    crystal.name = 'landmark_crystal';
  } else if (type === 'landmark_eye') {
    // Eye of the World: Compass Marble Shrine + Emerald Inlays + Levitating Golden-Turquoise Beacon Orb
    addPart(group, GEO.cyl8, marbleMat, [0, 0.05, 0], [0.88, 0.1, 0.88], [0, 0, 0], false);
    addPart(group, GEO.box, emeraldMat, [0, 0.11, 0], [0.76, 0.03, 0.14], [0, 0, 0], false);
    addPart(group, GEO.box, emeraldMat, [0, 0.11, 0], [0.14, 0.03, 0.76], [0, 0, 0], false);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      addPart(
        group,
        GEO.cyl6,
        goldMat,
        [Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2],
        [0.065, 0.64, 0.065],
        [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22],
      );
    }
    addPart(group, GEO.cyl8, goldMat, [0, 0.74, 0], [0.32, 0.06, 0.32]);
    const crystal = addPart(group, GEO.dodeca, emeraldMat, [0, 1.0, 0], [0.26, 0.26, 0.26]);
    crystal.name = 'landmark_crystal';
  } else if (type === 'ruins') {
    // Ancient Ruins Shrine: Weathered stepped mossy plinth, twin broken columns & floating arcane crystal
    const ruinStoneMat = getMat(0x9ca3af, 0.88, 0.06);
    const ruinDarkMat = getMat(0x64748b, 0.9, 0.08);
    const mossMat = getMat(0x4d7c0f, 0.84, 0.03);
    const ruinGlowMat = getMat(0xc084fc, 0.18, 0.32, true, 0x9333ea);

    addPart(group, GEO.box, ruinDarkMat, [0, 0.035, 0], [0.8, 0.07, 0.8], [0, 0, 0], false);
    addPart(group, GEO.box, ruinStoneMat, [0, 0.095, 0], [0.62, 0.06, 0.62], [0, 0, 0], false);
    // Moss accents clinging to the weathered stone terrace
    addPart(group, GEO.box, mossMat, [-0.24, 0.08, 0.26], [0.22, 0.04, 0.16], [0, 0.2, 0], false);
    addPart(group, GEO.box, mossMat, [0.24, 0.08, -0.22], [0.18, 0.04, 0.2], [0, -0.15, 0], false);
    // Tall broken pillar (left) + shorter tilted broken column (right)
    addPart(group, GEO.cyl6, ruinStoneMat, [-0.21, 0.3, -0.16], [0.12, 0.38, 0.12]);
    addPart(group, GEO.box, ruinDarkMat, [-0.21, 0.5, -0.16], [0.16, 0.05, 0.16]);
    addPart(group, GEO.cyl6, ruinStoneMat, [0.21, 0.23, -0.16], [0.12, 0.24, 0.12], [0, 0, -0.12]);
    addPart(group, GEO.cyl6, ruinStoneMat, [-0.2, 0.2, 0.18], [0.1, 0.18, 0.1], [0.14, 0, 0.08]);
    // Fallen stone lintel fragment & golden relic ring
    addPart(group, GEO.box, ruinDarkMat, [0.18, 0.15, 0.18], [0.22, 0.08, 0.12], [0, 0.45, 0]);
    addPart(group, GEO.cyl8, goldMat, [0, 0.145, 0], [0.24, 0.04, 0.24]);
    // Floating spinning violet-gold arcane crystal
    const crystal = addPart(group, GEO.octa, ruinGlowMat, [0, 0.46, 0], [0.19, 0.27, 0.19]);
    crystal.name = 'landmark_crystal';
  }

  return group;
}
