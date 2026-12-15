import * as THREE from "./vendor/three/three.module.js";

const materials = new Map();
const colors = {
  stone: 0x45566c, shadow: 0x29354b, ice: 0x61b8e4, snow: 0xe9f7fe,
  vermilion: 0xe44c32, amber: 0xffb640, blue: 0x2592b6, teal: 0x2a967d,
  canvas: 0xf3dba7, metal: 0xa2c8d3, violet: 0x6868a5,
};
const box = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.SphereGeometry(0.5, 10, 7);
const rock = new THREE.DodecahedronGeometry(0.5);
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const tentRoof = new THREE.CylinderGeometry(0.57, 0.57, 1, 3);
tentRoof.rotateY(Math.PI / 6);
tentRoof.rotateX(Math.PI / 2);
const up = new THREE.Vector3(0, 1, 0);

function material(color) {
  if (!materials.has(color)) {
    materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }));
  }
  return materials.get(color);
}

function piece(parent, geometry, color, position, size = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material(color));
  mesh.position.set(...position);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

function rod(parent, start, end, diameter, color) {
  const direction = new THREE.Vector3(...end).sub(new THREE.Vector3(...start));
  const middle = start.map((value, i) => (value + end[i]) / 2);
  const object = piece(parent, cylinder, color, middle, [diameter, direction.length(), diameter]);
  object.quaternion.setFromUnitVectors(up, direction.normalize());
  return object;
}

function cluster(parent, x, z, turn = 0, scale = 1) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = turn;
  group.scale.setScalar(scale);
  parent.add(group);
  return group;
}

function dome(parent, x, z, turn, color, scale = 1) {
  const tent = cluster(parent, x, z, turn, scale);
  piece(tent, ball, color, [0, 0.13, 0], [1.32, 0.94, 1.18]);
  piece(tent, box, colors.shadow, [0, 0.19, 0.46], [0.36, 0.38, 0.12]);
  rod(tent, [-0.62, 0.09, 0], [0.62, 0.09, 0], 0.05, colors.canvas);
  return tent;
}

function shelter(parent, x, z, turn, color) {
  const group = cluster(parent, x, z, turn);
  piece(group, tentRoof, color, [0, 0.25, 0], [1.35, 0.94, 1.08]);
  piece(group, box, colors.shadow, [0, 0.14, 0.47], [0.29, 0.33, 0.09]);
  return group;
}

function flags(parent, x, z, span, height = 0.98) {
  rod(parent, [x, 0, z], [x, height, z], 0.053, colors.stone);
  rod(parent, [x + span, 0, z], [x + span, height * 0.8, z], 0.053, colors.stone);
  rod(parent, [x, height, z], [x + span, height * 0.8, z], 0.025, colors.canvas);
  [colors.blue, colors.snow, colors.vermilion, colors.teal, colors.amber].forEach((color, i) => {
    const t = (i + 1) / 6;
    const pennant = piece(parent, box, color, [x + span * t, height * (1 - 0.2 * t) - 0.13, z],
      [span * 0.12, 0.25, 0.048]);
    pennant.rotation.z = (i % 3 - 1) * 0.2;
  });
}

function cairn(parent, x, z, color = colors.stone) {
  [0.73, 0.53, 0.36, 0.24].forEach((scale, i) => {
    const shape = piece(parent, rock, i === 3 ? colors.snow : color, [x + (i % 2) * 0.045, 0.11 + i * 0.15, z],
      [scale, scale * 0.56, scale * 0.82]);
    shape.rotation.y = i * 1.8;
  });
}

function crate(parent, x, z, size = 0.55) {
  piece(parent, box, colors.canvas, [x, size * 0.35, z], [size, size * 0.7, size * 0.7]);
  for (const shift of [-0.26, 0.26]) {
    piece(parent, box, colors.stone, [x + size * shift, size * 0.37, z], [size * 0.09, size * 0.75, size * 0.74]);
  }
}

const landmarks = {
  base(group) {
    dome(group, -1.04, 0.05, -0.5, colors.amber, 1.25);
    dome(group, 0.25, 0.61, 0.23, colors.vermilion, 1.05);
    shelter(group, 1.24, -0.5, -0.13, colors.blue);
    flags(group, -1.3, -0.76, 2.45, 1.2);
  },
  icefall(group) {
    [[-1.08, -0.32, 1.44], [-0.88, 0.56, 1.1], [0.82, -0.55, 1.58], [1.14, 0.56, 0.92]].forEach(([x, z, height], i) => {
      const serac = piece(group, rock, i % 2 ? colors.snow : colors.ice, [x, height * 0.37, z], [0.87, height, 0.91]);
      serac.rotation.set(0.2 + i * 0.17, i * 1.63, (i - 1.4) * 0.17);
    });
    const deck = cluster(group, -0.05, 0, -0.16);
    for (const x of [-0.95, 0.95]) piece(deck, box, colors.vermilion, [x, 0.33, 0], [0.09, 0.11, 0.93]);
    for (const z of [-0.38, 0.38]) piece(deck, box, colors.metal, [0, 0.33, z], [1.96, 0.08, 0.08]);
    for (let i = -4; i <= 4; i++) piece(deck, box, colors.canvas, [i * 0.186, 0.36, 0], [0.07, 0.05, 0.81]);
  },
  glacierCamp(group) {
    dome(group, -0.56, 0.14, -0.32, colors.amber);
    dome(group, 0.61, -0.49, 0.33, colors.teal, 0.78);
    [[-0.8, -0.65], [-0.24, -0.69], [0.32, -0.61], [0.86, -0.51]].forEach(([x, z]) => {
      piece(group, box, colors.snow, [x, 0.24, z], [0.54, 0.44, 0.29]);
    });
  },
  cwm(group) {
    shelter(group, -0.76, -0.22, 0.45, colors.amber);
    shelter(group, 0.48, -0.3, 0.35, colors.blue);
    crate(group, 0.85, 0.66, 0.72);
    crate(group, 0.03, 0.69, 0.46);
    flags(group, -1.06, 0.94, 1.73, 0.96);
  },
  lhotse(group) {
    const ledge = piece(group, rock, colors.ice, [0, 0.03, 0], [2.14, 0.59, 1.33]);
    ledge.rotation.y = 0.54;
    dome(group, -0.44, 0.05, 0.7, colors.vermilion, 0.74).position.y = 0.21;
    dome(group, 0.44, -0.12, 0.6, colors.vermilion, 0.69).position.y = 0.21;
    rod(group, [-1.03, 0.8, 0.4], [1.02, 0.48, 0.46], 0.045, colors.amber);
    for (const x of [-1.03, 1.02]) rod(group, [x, 0.08, 0.43], [x, x < 0 ? 0.8 : 0.48, 0.43], 0.055, colors.stone);
  },
  southCol(group) {
    dome(group, -0.7, -0.06, -0.2, colors.amber, 0.94);
    shelter(group, 0.65, -0.46, 0.25, colors.violet);
    for (let i = 0; i < 3; i++) {
      const bottle = piece(group, cylinder, colors.teal, [-0.15 + i * 0.24, 0.27, 0.68], [0.18, 0.54, 0.18]);
      bottle.rotation.z = -0.13;
      piece(group, cylinder, colors.metal, [-0.11 + i * 0.24, 0.57, 0.68], [0.085, 0.1, 0.085]);
    }
    cairn(group, -1.03, 0.63);
  },
  balcony(group) {
    for (const [x, z] of [[-0.46, 0.35], [0.49, 0.31], [0.02, -0.47]]) {
      rod(group, [x, 0.03, z], [0, 1.15, 0], 0.065, colors.metal);
    }
    rod(group, [0, 0, 0], [0, 1.63, 0], 0.078, colors.stone);
    const panel = piece(group, box, colors.blue, [0.22, 0.76, 0.19], [0.58, 0.06, 0.41]);
    panel.rotation.x = -0.42;
    rod(group, [-0.37, 1.34, 0], [0.36, 1.34, 0], 0.055, colors.metal);
    for (const x of [-0.27, 0.29]) piece(group, ball, colors.vermilion, [x, 1.46, 0], [0.21, 0.18, 0.21]);
  },
  southSummit(group) {
    const cornice = piece(group, rock, colors.snow, [0, 0.12, 0], [1.18, 0.68, 0.74]);
    cornice.rotation.z = -0.27;
    cairn(group, 0.07, -0.1, colors.violet);
  },
  hillary(group) {
    for (let i = 0; i < 3; i++) {
      const slab = piece(group, rock, i === 2 ? colors.ice : colors.shadow, [i * 0.24 - 0.3, 0.18 + i * 0.11, 0],
        [0.63, 0.42, 0.61]);
      slab.rotation.set(0.2, i * 0.8, -0.3);
    }
    rod(group, [0.03, 0.29, 0.34], [0.19, 0.81, 0.22], 0.042, colors.vermilion);
  },
  summit(group) {
    cairn(group, 0, 0);
    flags(group, -0.42, 0.07, 0.98, 1.43);
    piece(group, ball, colors.amber, [-0.42, 1.5, 0.07], [0.15, 0.15, 0.15]);
  },
};

export function createLandmark(kind) {
  const model = new THREE.Group();
  landmarks[kind](model);
  return model;
}

export function createClimber(jacketColor, packColor) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  piece(body, ball, jacketColor, [0, 0.81, 0], [0.65, 0.84, 0.47]);
  piece(body, box, packColor, [0, 0.83, -0.3], [0.48, 0.57, 0.34]);
  const roll = piece(body, cylinder, colors.canvas, [0, 1.12, -0.28], [0.15, 0.49, 0.15]);
  roll.rotation.z = Math.PI / 2;
  piece(body, ball, jacketColor, [0, 1.35, 0.01], [0.51, 0.51, 0.47]);
  piece(body, ball, colors.canvas, [0, 1.32, 0.17], [0.35, 0.31, 0.24]);
  piece(body, box, colors.shadow, [0, 1.36, 0.29], [0.34, 0.095, 0.05]);
  piece(body, box, colors.ice, [0.04, 1.37, 0.316], [0.18, 0.044, 0.014]);

  const legs = [];
  const arms = [];
  for (const side of [-1, 1]) {
    const leg = cluster(body, side * 0.15, 0);
    leg.position.y = 0.53;
    piece(leg, cylinder, colors.stone, [0, -0.205, 0], [0.19, 0.44, 0.19]);
    piece(leg, box, colors.shadow, [0, -0.448, 0.07], [0.23, 0.14, 0.33]);
    legs.push(leg);

    const arm = cluster(body, side * 0.31, 0.01);
    arm.position.y = 1;
    rod(arm, [0, 0, 0], [side * 0.13, -0.31, 0.23], 0.18, jacketColor);
    piece(arm, ball, colors.shadow, [side * 0.13, -0.31, 0.23], [0.15, 0.15, 0.15]);
    rod(arm, [side * 0.13, -0.25, 0.27], [side * 0.19, -0.99, 0.37], 0.026, colors.metal);
    arms.push(arm);
  }

  return {
    root,
    animate(phase, weight, breath) {
      const swing = Math.sin(phase) * 0.63 * weight;
      const lift = Math.abs(Math.sin(phase)) * weight;
      body.position.y = lift * 0.09 + breath * (1 - weight) * 0.022;
      body.rotation.x = weight * 0.09 + breath * (1 - weight) * 0.015;
      body.rotation.z = swing * 0.09;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.83;
      arms[1].rotation.x = swing * 0.83;
    },
  };
}
