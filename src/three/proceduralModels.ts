import * as THREE from 'three';
import { TOKEN_SPECS } from '../game/boardData';
import type { SpaceKind, TokenId } from '../game/types';
import { createContactShadowTexture, createThimbleBumpTexture } from './proceduralTextures';

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedThimbleBump: THREE.CanvasTexture | null = null;

function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function addContactShadow(group: THREE.Group, radius: number): void {
  const mat = new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.008;
  group.add(disc);
}

function makeMetalMaterial(
  tokenId: TokenId,
  roughnessOffset = 0,
  tintHex?: number,
): THREE.MeshStandardMaterial {
  const spec = TOKEN_SPECS.find((s) => s.id === tokenId) ?? TOKEN_SPECS[0];
  return new THREE.MeshStandardMaterial({
    color: tintHex ?? spec.metalHex,
    metalness: spec.metalness,
    roughness: THREE.MathUtils.clamp(spec.roughness + roughnessOffset, 0.1, 0.85),
    envMapIntensity: 1.25,
  });
}

function enableShadows(group: THREE.Group): void {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (!(m.material instanceof THREE.MeshBasicMaterial)) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    }
  });
}

/**
 * Builds one of the 6 iconic multi-part metallic 3D tokens.
 * Bottom-center pivot at y = 0 so every token rests flush on the board.
 */
export function createTokenMesh(tokenId: TokenId, playerColorHex: string): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = makeMetalMaterial(tokenId, 0);
  const accentMat = makeMetalMaterial(tokenId, 0.28, 0x3b332c);
  const brightTrimMat = makeMetalMaterial(tokenId, -0.08, 0xf2d99b);
  const TOKEN_SCALE = 1.15;

  // Subtle player-colored base plinth ring so owners are instantly identifiable
  const plinthRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32 * TOKEN_SCALE, 0.35 * TOKEN_SCALE, 0.06, 24),
    new THREE.MeshStandardMaterial({
      color: playerColorHex,
      roughness: 0.38,
      metalness: 0.35,
    }),
  );
  plinthRing.position.y = 0.03;
  root.add(plinthRing);

  // Glowing colored base halo ring so every token's player ownership pops from overview
  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.415 * TOKEN_SCALE, 0.034, 12, 32),
    new THREE.MeshStandardMaterial({
      color: playerColorHex,
      emissive: playerColorHex,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.15,
    }),
  );
  glowRing.name = 'playerGlowRing';
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.028;
  root.add(glowRing);

  const model = new THREE.Group();
  model.position.y = 0.06;
  model.scale.setScalar(TOKEN_SCALE);
  root.add(model);

  if (tokenId === 'tophat') {
    // 1. Curved Victorian brim (LatheGeometry)
    const brimPoints = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.22, 0.02),
      new THREE.Vector2(0.36, 0.06),
      new THREE.Vector2(0.41, 0.11),
      new THREE.Vector2(0.38, 0.125),
      new THREE.Vector2(0.21, 0.075),
    ];
    const brim = new THREE.Mesh(new THREE.LatheGeometry(brimPoints, 28), bodyMat);
    model.add(brim);

    // 2. Tapered tall crown
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.195, 0.44, 28),
      bodyMat,
    );
    crown.position.y = 0.27;
    model.add(crown);

    // 3. Satin hatband (roughness contrast)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.199, 0.09, 28),
      accentMat,
    );
    band.position.y = 0.12;
    model.add(band);

    // 4. Front brass buckle
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.04), brightTrimMat);
    buckle.position.set(0, 0.12, 0.202);
    model.add(buckle);

    // 5. Crown top rim torus
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.016, 10, 28), brightTrimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 0.49;
    model.add(topRim);
  } else if (tokenId === 'dog') {
    // Scottie Dog composite (9 parts)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.44), bodyMat);
    torso.position.set(0, 0.22, 0);
    model.add(torso);

    // Rounded chest & hindquarters
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), bodyMat);
    chest.position.set(0, 0.23, 0.19);
    model.add(chest);

    // 4 sturdy legs
    const legGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.16, 12);
    const legOffsets: [number, number][] = [
      [-0.08, 0.14],
      [0.08, 0.14],
      [-0.08, -0.15],
      [0.08, -0.15],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, bodyMat);
      leg.position.set(lx, 0.08, lz);
      model.add(leg);
    }

    // Neck + head + classic boxy Scottie snout
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.17, 0.19), bodyMat);
    head.position.set(0, 0.39, 0.22);
    model.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.19), bodyMat);
    snout.position.set(0, 0.37, 0.36);
    model.add(snout);

    // Pointy upright ears
    const earGeo = new THREE.ConeGeometry(0.042, 0.12, 8);
    for (const ex of [-0.055, 0.055]) {
      const ear = new THREE.Mesh(earGeo, bodyMat);
      ear.position.set(ex, 0.52, 0.2);
      model.add(ear);
    }

    // Proud upright tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.17, 10), bodyMat);
    tail.position.set(0, 0.38, -0.22);
    tail.rotation.x = -0.3;
    model.add(tail);

    // Collar trim
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.02, 10, 20), brightTrimMat);
    collar.rotation.x = Math.PI / 2.4;
    collar.position.set(0, 0.31, 0.2);
    model.add(collar);
  } else if (tokenId === 'racecar') {
    // Classic 1930s Grand Prix Racecar (10 parts)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.62), bodyMat);
    chassis.position.set(0, 0.14, 0);
    model.add(chassis);

    // Tapered nose cone
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.22, 16), bodyMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.14, 0.39);
    model.add(nose);

    // Radiator grille
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 16), accentMat);
    grille.rotation.x = Math.PI / 2;
    grille.position.set(0, 0.14, 0.5);
    model.add(grille);

    // Rear tail cowl & headrest
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 16), bodyMat);
    tailCone.rotation.x = -Math.PI / 2;
    tailCone.position.set(0, 0.16, -0.38);
    model.add(tailCone);

    const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), brightTrimMat);
    headrest.position.set(0, 0.24, -0.14);
    model.add(headrest);

    // Steering wheel
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), accentMat);
    wheel.position.set(0, 0.25, 0.05);
    wheel.rotation.x = -0.35;
    model.add(wheel);

    // 4 wheels (dark matte tires + metallic rims)
    const tireGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.07, 18);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.076, 14);
    rimGeo.rotateZ(Math.PI / 2);
    const wheelCoords: [number, number][] = [
      [-0.17, 0.22],
      [0.17, 0.22],
      [-0.17, -0.2],
      [0.17, -0.2],
    ];
    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(tireGeo, accentMat);
      tire.position.set(wx, 0.105, wz);
      model.add(tire);
      const rim = new THREE.Mesh(rimGeo, brightTrimMat);
      rim.position.set(wx, 0.105, wz);
      model.add(rim);
    }

    // Side exhaust pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 10), brightTrimMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.14, 0.12, -0.02);
    model.add(exhaust);
  } else if (tokenId === 'battleship') {
    // Naval Dreadnought Battleship (9 parts)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, 0.44);
    hullShape.quadraticCurveTo(0.16, 0.24, 0.15, -0.36);
    hullShape.lineTo(0.1, -0.44);
    hullShape.lineTo(-0.1, -0.44);
    hullShape.lineTo(-0.15, -0.36);
    hullShape.quadraticCurveTo(-0.16, 0.24, 0, 0.44);

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    hullGeo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, bodyMat);
    hull.position.y = 0.14;
    model.add(hull);

    // Superstructure bridge tiers
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.28), bodyMat);
    tier1.position.set(0, 0.2, -0.02);
    model.add(tier1);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.14), brightTrimMat);
    bridge.position.set(0, 0.3, 0.03);
    model.add(bridge);

    // Twin smokestacks
    const stackGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.17, 12);
    for (const sz of [-0.08, 0.06]) {
      const stack = new THREE.Mesh(stackGeo, accentMat);
      stack.position.set(0, 0.33, sz);
      model.add(stack);
    }

    // Forward & aft turrets with twin barrels
    const addTurret = (z: number, dir: number) => {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.06, 12), bodyMat);
      turret.position.set(0, 0.18, z);
      model.add(turret);
      for (const bx of [-0.018, 0.018]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), brightTrimMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.19, z + dir * 0.08);
        model.add(barrel);
      }
    };
    addTurret(0.22, 1);
    addTurret(-0.24, -1);

    // Mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.22, 8), brightTrimMat);
    mast.position.set(0, 0.44, 0.03);
    model.add(mast);
  } else if (tokenId === 'thimble') {
    if (!sharedThimbleBump) sharedThimbleBump = createThimbleBumpTexture();
    const thimbleMat = makeMetalMaterial(tokenId, 0);
    thimbleMat.bumpMap = sharedThimbleBump;
    thimbleMat.bumpScale = 0.018;

    const profile = [
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.26, 0.03),
      new THREE.Vector2(0.22, 0.06),
      new THREE.Vector2(0.21, 0.16),
      new THREE.Vector2(0.185, 0.36),
      new THREE.Vector2(0.15, 0.44),
      new THREE.Vector2(0.08, 0.48),
      new THREE.Vector2(0.0, 0.49),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), thimbleMat);
    model.add(body);

    // Rolled lip torus
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.025, 10, 28), brightTrimMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.025;
    model.add(lip);

    // Decorative filigree band
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.014, 8, 28), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.1;
    model.add(band);
  } else {
    // Classic Work Boot (7 parts)
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.48), accentMat);
    sole.position.set(0, 0.028, 0.04);
    model.add(sole);

    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.075, 0.17), accentMat);
    heel.position.set(0, 0.038, -0.14);
    model.add(heel);

    // Toe box + vamp
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), bodyMat);
    toe.scale.set(0.95, 0.78, 1.25);
    toe.position.set(0, 0.12, 0.16);
    model.add(toe);

    const vamp = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.15, 0.25), bodyMat);
    vamp.position.set(0, 0.13, -0.02);
    model.add(vamp);

    // Tall ankle shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.36, 20), bodyMat);
    shaft.position.set(0, 0.34, -0.09);
    shaft.rotation.x = -0.08;
    model.add(shaft);

    // Rolled cuff
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.02, 10, 20), brightTrimMat);
    cuff.rotation.x = Math.PI / 2 - 0.08;
    cuff.position.set(0, 0.51, -0.1);
    model.add(cuff);

    // Lace eyelet studs
    const studGeo = new THREE.SphereGeometry(0.016, 8, 8);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-0.045, 0.045]) {
        const stud = new THREE.Mesh(studGeo, brightTrimMat);
        stud.position.set(sx, 0.24 + i * 0.068, 0.015 - i * 0.008);
        model.add(stud);
      }
    }
  }

  addContactShadow(root, 0.42);
  enableShadows(root);
  return root;
}

/**
 * Floating overhead downward chevron/arrow hovering above the active player's token.
 */
export function createActiveIndicatorMesh(): THREE.Group {
  const group = new THREE.Group();

  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf4cf72,
    emissive: 0xd49c32,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.45,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x20150e,
    roughness: 0.5,
    metalness: 0.35,
  });

  // Inverted diamond/arrow tip pointing cleanly down at the active token
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), coneMat);
  tip.name = 'indicatorAccent';
  tip.rotation.x = Math.PI;
  tip.position.y = 0;
  group.add(tip);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 4), coneMat);
  cap.name = 'indicatorCap';
  cap.position.y = 0.28;
  group.add(cap);

  // Dark espresso contrast bezel around waist so indicator pops against cream linen tiles
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 8, 24), rimMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.2;
  group.add(bezel);

  // Glowing halo collar around the arrow
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0.85,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.024, 8, 24), haloMat);
  halo.name = 'indicatorHalo';
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.2;
  group.add(halo);

  return group;
}

export const DIE_SIZE = 0.56;
export const HALF_DIE = DIE_SIZE / 2;

/**
 * Outward local face normals for standard Western die (opposite faces sum to 7):
 * 1 (+Y) <-> 6 (-Y), 2 (+Z) <-> 5 (-Z), 3 (+X) <-> 4 (-X)
 */
export const DIE_FACE_NORMALS: Record<number, [number, number, number]> = {
  1: [0, 1, 0],
  2: [0, 0, 1],
  3: [1, 0, 0],
  4: [-1, 0, 0],
  5: [0, 0, -1],
  6: [0, -1, 0],
};

/**
 * Exact target Euler rotations so each face value (1..6) points straight UP (+Y).
 */
export const DIE_FACE_ROTATIONS: Record<number, THREE.Euler> = {
  1: new THREE.Euler(0, 0, 0),
  2: new THREE.Euler(-Math.PI / 2, 0, 0),
  3: new THREE.Euler(0, 0, Math.PI / 2),
  4: new THREE.Euler(0, 0, -Math.PI / 2),
  5: new THREE.Euler(Math.PI / 2, 0, 0),
  6: new THREE.Euler(Math.PI, 0, 0),
};

export function createDieMesh(): THREE.Group {
  const group = new THREE.Group();
  const size = DIE_SIZE;
  const bevel = 0.052;
  const cornerR = 0.04;
  // Shape spans ±(HALF_DIE - bevel) so bevelSize expands X/Y to exact ±HALF_DIE
  const shapeHalf = HALF_DIE - bevel - cornerR;

  const shape = new THREE.Shape();
  shape.moveTo(-shapeHalf, -shapeHalf - cornerR);
  shape.lineTo(shapeHalf, -shapeHalf - cornerR);
  shape.quadraticCurveTo(shapeHalf + cornerR, -shapeHalf - cornerR, shapeHalf + cornerR, -shapeHalf);
  shape.lineTo(shapeHalf + cornerR, shapeHalf);
  shape.quadraticCurveTo(shapeHalf + cornerR, shapeHalf + cornerR, shapeHalf, shapeHalf + cornerR);
  shape.lineTo(-shapeHalf, shapeHalf + cornerR);
  shape.quadraticCurveTo(-shapeHalf - cornerR, shapeHalf + cornerR, -shapeHalf - cornerR, shapeHalf);
  shape.lineTo(-shapeHalf - cornerR, -shapeHalf);
  shape.quadraticCurveTo(-shapeHalf - cornerR, -shapeHalf - cornerR, -shapeHalf, -shapeHalf - cornerR);

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: size - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
  });
  extrudeGeo.center();
  extrudeGeo.computeBoundingBox();
  if (extrudeGeo.boundingBox) {
    const bbSize = new THREE.Vector3();
    extrudeGeo.boundingBox.getSize(bbSize);
    if (bbSize.x > 0 && bbSize.y > 0 && bbSize.z > 0) {
      extrudeGeo.scale(size / bbSize.x, size / bbSize.y, size / bbSize.z);
    }
  }

  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xf8f1e0,
    roughness: 0.24,
    metalness: 0.04,
  });
  const body = new THREE.Mesh(extrudeGeo, ivoryMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const pipMat = new THREE.MeshStandardMaterial({
    color: 0x16100c,
    roughness: 0.42,
    metalness: 0.08,
  });
  const redPipMat = new THREE.MeshStandardMaterial({
    color: 0xa61c1c,
    roughness: 0.36,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcab895,
    roughness: 0.5,
    metalness: 0.05,
  });

  const stdPipGeo = new THREE.CylinderGeometry(0.049, 0.053, 0.014, 18);
  const acePipGeo = new THREE.CylinderGeometry(0.066, 0.07, 0.015, 22);
  const stdRimGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.008, 18);
  const aceRimGeo = new THREE.CylinderGeometry(0.076, 0.076, 0.009, 22);

  // Place pip center cleanly outside each of the 6 exact cube faces (±HALF_DIE)
  const pipOffset = HALF_DIE + 0.003;
  const rimOffset = HALF_DIE + 0.001;
  const s = 0.132;

  const pipCoords: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-s, -s],
      [s, s],
    ],
    3: [
      [-s, -s],
      [0, 0],
      [s, s],
    ],
    4: [
      [-s, -s],
      [s, -s],
      [-s, s],
      [s, s],
    ],
    5: [
      [-s, -s],
      [s, -s],
      [0, 0],
      [-s, s],
      [s, s],
    ],
    6: [
      [-s, -s],
      [s, -s],
      [-s, 0],
      [s, 0],
      [-s, s],
      [s, s],
    ],
  };

  const faceSpecs: { value: number; rot: THREE.Euler }[] = [
    { value: 1, rot: new THREE.Euler(0, 0, 0) },
    { value: 6, rot: new THREE.Euler(Math.PI, 0, 0) },
    { value: 2, rot: new THREE.Euler(Math.PI / 2, 0, 0) },
    { value: 5, rot: new THREE.Euler(-Math.PI / 2, 0, 0) },
    { value: 3, rot: new THREE.Euler(0, 0, -Math.PI / 2) },
    { value: 4, rot: new THREE.Euler(0, 0, Math.PI / 2) },
  ];

  for (const { value, rot } of faceSpecs) {
    const normal = DIE_FACE_NORMALS[value];
    const faceGroup = new THREE.Group();
    faceGroup.position.set(normal[0] * pipOffset, normal[1] * pipOffset, normal[2] * pipOffset);
    faceGroup.rotation.copy(rot);

    const rimGroup = new THREE.Group();
    rimGroup.position.set(normal[0] * rimOffset, normal[1] * rimOffset, normal[2] * rimOffset);
    rimGroup.rotation.copy(rot);

    const isAce = value === 1;
    const mat = isAce ? redPipMat : pipMat;
    const geo = isAce ? acePipGeo : stdPipGeo;
    const rGeo = isAce ? aceRimGeo : stdRimGeo;

    for (const [px, pz] of pipCoords[value]) {
      const rim = new THREE.Mesh(rGeo, rimMat);
      rim.position.set(px, 0, pz);
      rimGroup.add(rim);

      const pip = new THREE.Mesh(geo, mat);
      pip.position.set(px, 0, pz);
      faceGroup.add(pip);
    }
    group.add(rimGroup);
    group.add(faceGroup);
  }

  return group;
}

function makeOwnerColorMaterials(ownerColorHex: string, mortgaged = false) {
  const base = new THREE.Color(ownerColorHex);
  if (mortgaged) {
    base.lerp(new THREE.Color(0x4b443e), 0.72);
  }
  const wallColor = base.clone().lerp(new THREE.Color(0xffffff), mortgaged ? 0.06 : 0.14);
  const roofColor = base.clone().lerp(new THREE.Color(0x160e09), mortgaged ? 0.42 : 0.34);

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    emissive: base,
    emissiveIntensity: mortgaged ? 0.05 : 0.24,
    roughness: mortgaged ? 0.72 : 0.36,
    metalness: 0.14,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    emissive: base,
    emissiveIntensity: mortgaged ? 0.04 : 0.16,
    roughness: mortgaged ? 0.75 : 0.44,
    metalness: 0.14,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x221710,
    roughness: 0.52,
    metalness: 0.28,
  });
  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: mortgaged ? 0x9b9282 : 0xf7ecd0,
    roughness: 0.42,
    metalness: 0.08,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: mortgaged ? 0x7b6c52 : 0xe0b95e,
    roughness: 0.24,
    metalness: 0.85,
  });

  return { base, wallMat, roofMat, darkBaseMat, creamTrimMat, goldTrimMat };
}

/**
 * 3D player-colored ownership miniature mounted along a property's outer rim.
 * Displays a miniature matching the property type (house for unimproved street, pennant flag when
 * houses/hotel exist, locomotive for railroad, beacon/water tower for utilities) in the owner's color.
 */
export function createOwnershipMarkerMesh(
  spaceKind: SpaceKind,
  spaceIndex: number,
  ownerColorHex: string,
  mortgaged = false,
  hasBuildings = false,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ownershipMarker';
  const { base, wallMat, roofMat, darkBaseMat, creamTrimMat, goldTrimMat } =
    makeOwnerColorMaterials(ownerColorHex, mortgaged);

  // Dark walnut/espresso contrast pedestal so light player colors (like gold) stand out cleanly
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.28), darkBaseMat);
  plinth.position.y = 0.0225;
  group.add(plinth);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.24), goldTrimMat);
  collar.position.y = 0.055;
  group.add(collar);

  const model = new THREE.Group();
  model.position.y = 0.066;
  group.add(model);

  if (spaceKind === 'railroad') {
    // Player-colored miniature Steam Locomotive facing sideways along the track
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.09), darkBaseMat);
    rail.position.y = 0.009;
    model.add(rail);

    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 14), wallMat);
    boiler.rotation.z = Math.PI / 2;
    boiler.position.set(0.03, 0.1, 0);
    model.add(boiler);

    const boilerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 14), goldTrimMat);
    boilerBand.rotation.z = Math.PI / 2;
    boilerBand.position.set(0.06, 0.1, 0);
    model.add(boilerBand);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.14), wallMat);
    cab.position.set(-0.1, 0.115, 0);
    model.add(cab);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.16), roofMat);
    cabRoof.position.set(-0.1, 0.21, 0);
    model.add(cabRoof);

    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.11, 10), darkBaseMat);
    stack.position.set(0.09, 0.2, 0);
    model.add(stack);

    const stackRim = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.022, 10), goldTrimMat);
    stackRim.position.set(0.09, 0.26, 0);
    model.add(stackRim);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.075, 4), goldTrimMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(0.165, 0.075, 0);
    model.add(nose);
  } else if (spaceKind === 'utility') {
    if (spaceIndex === 12) {
      // Electric Company: player-colored Beacon Lantern Tower
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.18, 12), wallMat);
      tower.position.y = 0.09;
      model.add(tower);

      const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.025, 14), goldTrimMat);
      collarRing.position.y = 0.185;
      model.add(collarRing);

      const orbMat = new THREE.MeshStandardMaterial({
        color: mortgaged ? 0x6f685e : base.clone().lerp(new THREE.Color(0xfff4c2), 0.45),
        emissive: base,
        emissiveIntensity: mortgaged ? 0.08 : 0.78,
        roughness: 0.2,
        metalness: 0.1,
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 14), orbMat);
      orb.position.y = 0.255;
      model.add(orb);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.06, 12), roofMat);
      cap.position.y = 0.345;
      model.add(cap);
    } else {
      // Water Works: player-colored Water Tower
      const legGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.14, 8);
      for (const [lx, lz] of [
        [-0.055, -0.045],
        [0.055, -0.045],
        [-0.055, 0.045],
        [0.055, 0.045],
      ]) {
        const leg = new THREE.Mesh(legGeo, darkBaseMat);
        leg.position.set(lx, 0.07, lz);
        model.add(leg);
      }

      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.13, 16), wallMat);
      tank.position.y = 0.19;
      model.add(tank);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.099, 0.099, 0.02, 16), goldTrimMat);
      band.position.y = 0.19;
      model.add(band);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.085, 16), roofMat);
      roof.position.y = 0.295;
      model.add(roof);
    }
  } else if (hasBuildings) {
    // Improved street (houses/hotel on inner band): crisp Ownership Pennant Flag on outer curb
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.36, 10), goldTrimMat);
    pole.position.set(-0.08, 0.18, 0);
    model.add(pole);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), goldTrimMat);
    finial.position.set(-0.08, 0.37, 0);
    model.add(finial);

    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(0.24, -0.055);
    flagShape.lineTo(0, -0.12);
    flagShape.closePath();
    const flagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.024, bevelEnabled: false });
    flagGeo.translate(0, 0, -0.012);
    const flag = new THREE.Mesh(flagGeo, wallMat);
    flag.position.set(-0.068, 0.34, 0);
    model.add(flag);
  } else {
    // Unimproved owned street: crisp player-colored House Miniature clearly showing owner
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.18), wallMat);
    body.position.y = 0.075;
    model.add(body);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-0.155, 0);
    roofShape.lineTo(0.155, 0);
    roofShape.lineTo(0, 0.115);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.21, bevelEnabled: false });
    roofGeo.center();
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 0.205;
    model.add(roof);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.215), goldTrimMat);
    ridge.position.y = 0.262;
    model.add(ridge);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.085, 0.042), roofMat);
    chimney.position.set(0.065, 0.24, -0.035);
    model.add(chimney);

    // Front & back cream doors so it reads cleanly from both sides of the board
    const doorGeo = new THREE.BoxGeometry(0.05, 0.085, 0.014);
    const frontDoor = new THREE.Mesh(doorGeo, creamTrimMat);
    frontDoor.position.set(0, 0.043, 0.092);
    model.add(frontDoor);

    const backDoor = new THREE.Mesh(doorGeo, creamTrimMat);
    backDoor.position.set(0, 0.043, -0.092);
    model.add(backDoor);
  }

  enableShadows(group);
  return group;
}

export function createHouseMesh(ownerColorHex = '#1e8b4d', mortgaged = false): THREE.Group {
  const group = new THREE.Group();
  const { wallMat, roofMat, darkBaseMat, creamTrimMat, goldTrimMat } =
    makeOwnerColorMaterials(ownerColorHex, mortgaged);

  // Dark contrast plinth so player color pops against the street's own color bar
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.028, 0.25), darkBaseMat);
  foundation.position.y = 0.014;
  group.add(foundation);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.22), wallMat);
  body.position.y = 0.113;
  group.add(body);

  // Pitched roof prism
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.148, 0);
  roofShape.lineTo(0.148, 0);
  roofShape.lineTo(0, 0.12);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.25, bevelEnabled: false });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.255;
  group.add(roof);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.254), goldTrimMat);
  ridge.position.y = 0.315;
  group.add(ridge);

  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.045), roofMat);
  chimney.position.set(0.06, 0.29, -0.04);
  group.add(chimney);

  // Little front & rear doors
  const doorGeo = new THREE.BoxGeometry(0.05, 0.09, 0.015);
  const door = new THREE.Mesh(doorGeo, creamTrimMat);
  door.position.set(0, 0.072, 0.112);
  group.add(door);

  const rearDoor = new THREE.Mesh(doorGeo, creamTrimMat);
  rearDoor.position.set(0, 0.072, -0.112);
  group.add(rearDoor);

  enableShadows(group);
  return group;
}

export function createHotelMesh(ownerColorHex = '#b62323', mortgaged = false): THREE.Group {
  const group = new THREE.Group();
  const { wallMat, roofMat, darkBaseMat, goldTrimMat } =
    makeOwnerColorMaterials(ownerColorHex, mortgaged);
  const windowMat = new THREE.MeshStandardMaterial({
    color: mortgaged ? 0x7b7264 : 0xfae7b8,
    emissive: 0x5c3e10,
    emissiveIntensity: mortgaged ? 0.06 : 0.4,
    roughness: 0.2,
  });

  // Dark foundation skirt framing the hotel against the street's color bar
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.032, 0.39), darkBaseMat);
  foundation.position.y = 0.016;
  group.add(foundation);

  // Main manor block in owner's player color
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.34), wallMat);
  base.position.y = 0.18;
  group.add(base);

  // Upper cornice trim
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.035, 0.38), goldTrimMat);
  cornice.position.y = 0.34;
  group.add(cornice);

  // Pitched manor roof in deeper owner color
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.3, 0);
  roofShape.lineTo(0.3, 0);
  roofShape.lineTo(0.2, 0.14);
  roofShape.lineTo(-0.2, 0.14);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.36, bevelEnabled: false });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 0.42;
  group.add(roof);

  // Golden awning portico
  const portico = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.09), goldTrimMat);
  portico.position.set(0, 0.14, 0.19);
  group.add(portico);

  // Lit manor windows across front & rear faces
  const winGeo = new THREE.BoxGeometry(0.065, 0.075, 0.015);
  for (const wx of [-0.18, 0, 0.18]) {
    const frontWin = new THREE.Mesh(winGeo, windowMat);
    frontWin.position.set(wx, 0.25, 0.172);
    group.add(frontWin);

    const rearWin = new THREE.Mesh(winGeo, windowMat);
    rearWin.position.set(wx, 0.25, -0.172);
    group.add(rearWin);
  }

  // Rooftop spire + player-colored pennant banner
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.2, 8), goldTrimMat);
  spire.position.set(0, 0.58, 0);
  group.add(spire);

  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0.18, -0.04);
  flagShape.lineTo(0, -0.085);
  flagShape.closePath();
  const flagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.02, bevelEnabled: false });
  flagGeo.translate(0, 0, -0.01);
  const flag = new THREE.Mesh(flagGeo, wallMat);
  flag.position.set(0.01, 0.67, 0);
  group.add(flag);

  enableShadows(group);
  return group;
}

/**
 * Tall composite 3D Golden Monument Spire for Tycoon Rush Landmarks (untouchable properties).
 * Clearly taller and more ornate than Hotels so players spot protected Landmarks at a glance.
 */
export function createLandmarkMesh(ownerColorHex = '#d4a84f', mortgaged = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'tycoonLandmark';
  const { base, wallMat, roofMat, darkBaseMat, creamTrimMat, goldTrimMat } =
    makeOwnerColorMaterials(ownerColorHex, mortgaged);

  const brightGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf6d479,
    emissive: 0x9c6e18,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.9,
  });

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: base.clone().lerp(new THREE.Color(0xffd666), 0.55),
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.35,
  });

  // 1. Stepped espresso & cream-marble monument plinth
  const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.042, 0.42), darkBaseMat);
  baseSlab.position.y = 0.021;
  group.add(baseSlab);

  const marbleStep = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.055, 0.36), creamTrimMat);
  marbleStep.position.y = 0.068;
  group.add(marbleStep);

  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.024, 0.38), brightGoldMat);
  goldTrim.position.y = 0.106;
  group.add(goldTrim);

  // 2. Central owner-colored grand sanctuary block
  const sanctuary = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.28), wallMat);
  sanctuary.position.y = 0.275;
  group.add(sanctuary);

  // 3. Four classical golden corner pillars
  const colGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.34, 12);
  const colOffsets: [number, number][] = [
    [-0.22, 0.13],
    [0.22, 0.13],
    [-0.22, -0.13],
    [0.22, -0.13],
  ];
  for (const [cx, cz] of colOffsets) {
    const col = new THREE.Mesh(colGeo, brightGoldMat);
    col.position.set(cx, 0.28, cz);
    group.add(col);
  }

  // 4. Ornate upper cornice & tiered dome
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.045, 0.34), roofMat);
  cornice.position.y = 0.455;
  group.add(cornice);

  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.11, 16), goldTrimMat);
  crownBand.position.y = 0.53;
  group.add(crownBand);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    brightGoldMat,
  );
  dome.position.y = 0.58;
  group.add(dome);

  // 5. Tall obelisk spire + glowing golden crown beacon
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 8), brightGoldMat);
  spire.position.y = 0.89;
  group.add(spire);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 22), brightGoldMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.78;
  group.add(halo);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), beaconMat);
  finial.position.y = 1.1;
  group.add(finial);

  enableShadows(group);
  return group;
}

