import * as THREE from "./vendor/three/three.module.js";
import { createClimber, createLandmark } from "./expedition-models.js";

const base = 4800;
const metersPerUnit = 200;
const toWorld = (meters) => (meters - base) / metersPerUnit;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const overviewPoint = new THREE.Vector3(0, 8, 1);
const followOffset = new THREE.Vector3(0, 0.94, 0);
const followZoom = 4.65;
const ease = (delta, milliseconds) => 1 - Math.exp(-delta / milliseconds);

export async function loadElevation(grid) {
  const response = await fetch("./assets/everest-elevation.u16");
  if (!response.ok) throw new Error("Elevation data returned " + response.status);
  const buffer = await response.arrayBuffer();
  const { west, east, north, south, columns, rows } = grid;
  if (buffer.byteLength !== columns * rows * 2) throw new Error("Invalid Everest elevation grid");
  const source = new DataView(buffer);
  const values = Uint16Array.from({ length: columns * rows }, (_, i) => source.getUint16(i * 2, true));
  const latitude = THREE.MathUtils.degToRad((north + south) / 2);
  const width = (east - west) * 111320 * Math.cos(latitude) / metersPerUnit;
  const depth = (north - south) * 111132 / metersPerUnit;
  return { ...grid, values, width, depth };
}

function noise(x, z) {
  return Math.sin(x * 0.63 + z * 0.38) * 0.48 +
    Math.sin(x * 1.15 - z * 0.95) * 0.32 + Math.sin(x * 2.9 + z * 2.15) * 0.2;
}

function worldPosition(point, grid) {
  return new THREE.Vector2(
    ((point.lon - grid.west) / (grid.east - grid.west) - 0.5) * grid.width,
    ((grid.north - point.lat) / (grid.north - grid.south) - 0.5) * grid.depth,
  );
}

function elevationAt(x, z, grid) {
  const { columns, rows, values, width, depth } = grid;
  const u = clamp(x / width + 0.5, 0, 1) * (columns - 1);
  const v = clamp(z / depth + 0.5, 0, 1) * (rows - 1);
  const left = Math.floor(u);
  const top = Math.floor(v);
  const right = Math.min(left + 1, columns - 1);
  const bottom = Math.min(top + 1, rows - 1);
  return lerp(
    lerp(values[top * columns + left], values[top * columns + right], u - left),
    lerp(values[bottom * columns + left], values[bottom * columns + right], u - left),
    v - top,
  );
}

function mountain({ columns, rows, values, width, depth }) {
  const grid = new THREE.PlaneGeometry(width, depth, columns - 1, rows - 1);
  grid.rotateX(-Math.PI / 2);
  const points = grid.attributes.position;
  for (let i = 0; i < points.count; i++) points.setY(i, toWorld(values[i]));
  const geometry = grid.toNonIndexed();
  grid.dispose();
  geometry.computeVertexNormals();
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const point = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const rock = new THREE.Color(0x67737f);
  const ice = new THREE.Color(0xe4eff4);
  const valley = new THREE.Color(0x48515b);
  const tone = new THREE.Color();
  for (let i = 0; i < point.count; i += 3) {
    const x = point.getX(i);
    const y = point.getY(i);
    const z = point.getZ(i);
    const powder = clamp((y - 5) / 12 + (normals.getY(i) - 0.78) * 1.8 + noise(x * 1.4, z) * 0.2, 0, 1);
    tone.copy(rock).lerp(ice, powder);
    tone.lerp(valley, clamp((5 - y) * 0.15, 0, 0.62)).multiplyScalar(0.95 + noise(x, z * 2) * 0.17);
    for (let j = 0; j < 3; j++) tone.toArray(colors, (i + j) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
}

function createFront(type) {
  const storm = type === "storm";
  const tint = new THREE.Color(storm ? 0x7d91b7 : 0xc5dded);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { tint: { value: tint }, time: { value: 0 }, opacity: { value: storm ? 0.36 : 0.18 } },
    vertexShader: `
      varying vec2 cloudUv;
      void main() {
        cloudUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 cloudUv;
      uniform vec3 tint;
      uniform float time;
      uniform float opacity;
      void main() {
        vec2 p = (cloudUv - 0.5) * 2.0;
        float edge = 1.0 - smoothstep(0.35, 1.0, length(p));
        float strands = 0.56 + 0.17 * sin(p.x * 11.0 + p.y * 17.0 - time * 1.7)
          + 0.13 * sin(p.y * 31.0 - p.x * 7.0 + time)
          + 0.08 * sin(p.x * 35.0 + p.y * 24.0 - time);
        gl_FragColor = vec4(tint, edge * strands * opacity);
        #include <colorspace_fragment>
      }`,
  });
  const volume = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(storm ? 34 : 29, storm ? 27 : 21);
  const slices = Array.from({ length: 5 }, (_, i) => {
    const layer = new THREE.Mesh(geometry, material);
    layer.rotation.x = -Math.PI / 2;
    layer.rotation.z = i * 0.4;
    volume.add(layer);
    return layer;
  });

  const count = storm ? 410 : 165;
  const points = new Float32Array(count * 3);
  const flakes = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
  flakes.setAttribute("position", attribute);
  const particles = new THREE.Points(flakes, new THREE.PointsMaterial({
    color: storm ? 0xf2f9ff : 0xe7f5ff,
    size: storm ? 0.15 : 0.11,
    transparent: true,
    opacity: storm ? 0.74 : 0.56,
    depthWrite: false,
  }));
  particles.frustumCulled = false;
  volume.add(particles);
  volume.visible = false;
  return { type, volume, material, slices, count, points, attribute };
}

export class MountainView {
  constructor(canvas, grid, waypoints, reducedMotion) {
    const context = canvas.getContext("webgl2", { alpha: false, antialias: true });
    if (!context) throw new Error("WebGL 2 unavailable");
    this.renderer = new THREE.WebGLRenderer({ canvas, context });
    this.renderer.setClearColor(0x152637);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, 1, 0.2, 210);
    this.pivot = overviewPoint.clone();
    this.freePivot = overviewPoint.clone();
    this.cameraTarget = new THREE.Vector3();
    this.viewZoom = 1;
    this.travelDirection = 1;
    this.walkPhase = 0;
    this.walkWeight = 0;
    this.orbit = new THREE.Spherical();
    this.screenPoint = new THREE.Vector3();
    this.grid = grid;
    this.waypoints = waypoints;
    this.anchors = waypoints.map((point) => worldPosition(point, grid));
    this.reducedMotion = reducedMotion;
    this.teamPoint = 0;
    this.targetPoint = 0;
    this.teamVisible = false;
    this.reset();

    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x304355, 2.0);
    const sun = new THREE.DirectionalLight(0xffe6c6, 3.3);
    sun.position.set(-14, 34, 20);
    const rim = new THREE.DirectionalLight(0x89bcef, 1.25);
    rim.position.set(14, 12, -28);
    this.scene.add(hemi, sun, rim, mountain(grid));

    const routeSegments = (waypoints.length - 1) * 32;
    const route = Array.from({ length: routeSegments + 1 }, (_, i) =>
      this.routePoint(i / 32).add(new THREE.Vector3(0, 0.105, 0)));
    const trace = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route), routeSegments, 0.043, 5, false);
    this.scene.add(new THREE.Mesh(trace, new THREE.MeshBasicMaterial({ color: 0xffc88e })));

    const pinGeometry = new THREE.SphereGeometry(0.19, 12, 8);
    const pinMaterial = new THREE.MeshBasicMaterial({ color: 0xffce96 });
    this.landmarks = waypoints.map(({ model, offset: [dx, dz] }, i) => {
      const pin = new THREE.Mesh(pinGeometry, pinMaterial);
      pin.position.copy(this.routePoint(i));
      pin.position.y += 0.23;
      this.scene.add(pin);

      const prop = createLandmark(model);
      const x = pin.position.x + dx;
      const z = pin.position.z + dz;
      prop.position.set(x, toWorld(elevationAt(x, z, grid)) + 0.12, z);
      prop.rotation.y = Math.PI * (i % 3 - 1) / 5;
      prop.scale.setScalar(i >= 7 ? 0.83 : 1.07);
      this.scene.add(prop);
      return prop;
    });

    this.team = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xff9b58, depthTest: false, depthWrite: false });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), markerMaterial);
    rod.position.y = 1.65;
    rod.renderOrder = 20;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), markerMaterial);
    bead.position.y = 1.9;
    bead.renderOrder = 20;
    this.team.add(rod, bead);
    this.climbers = [
      createClimber(0xf7703d, 0x25445f),
      createClimber(0xefbd36, 0x3c7b81),
    ];
    this.team.add(...this.climbers.map(({ root }) => root));
    this.team.visible = false;
    this.scene.add(this.team);
    this.fronts = ["snow", "storm", "snow"].map(createFront);
    this.scene.add(...this.fronts.map(({ volume }) => volume));
  }

  routePoint(point) {
    const lower = this.anchors[Math.floor(point)];
    const upper = this.anchors[Math.ceil(point)];
    const x = lerp(lower.x, upper.x, point % 1);
    const z = lerp(lower.y, upper.y, point % 1);
    return new THREE.Vector3(x, toWorld(elevationAt(x, z, this.grid)), z);
  }

  resize(width, height) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    if (this.width === width && this.height === height && this.ratio === ratio) return;
    this.width = width;
    this.height = height;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  reset() {
    this.azimuth = -0.62;
    this.inclination = 0.94;
    this.viewInclination ??= this.inclination;
    this.zoom = 1;
    this.following = false;
    this.freePivot.copy(overviewPoint);
  }

  rotate(dx, dy) {
    if (!dx && !dy) return;
    if (this.following) {
      this.following = false;
      this.freePivot.copy(this.pivot);
      this.zoom = this.viewZoom;
      this.inclination = this.viewInclination;
    }
    this.azimuth -= dx * 0.007;
    this.inclination = clamp(this.inclination - dy * 0.006, 0.33, 1.43);
    this.viewInclination = this.inclination;
  }

  magnify(factor) {
    this.zoom = clamp(this.zoom * factor, 0.78, 6);
  }

  focusWaypoint(index) {
    this.following = false;
    this.freePivot.copy(this.landmarks[index].position);
    this.freePivot.y += 0.8;
    this.zoom = 3.18;
  }

  followTeam() {
    if (!this.teamVisible) return;
    this.following = true;
    this.zoom = followZoom;
    this.inclination = 0.82;
  }

  setState(state, bands) {
    const started = Boolean(state) && !this.teamVisible;
    this.teamVisible = Boolean(state);
    const nextPoint = state?.point ?? 0;
    if (nextPoint !== this.targetPoint) this.travelDirection = Math.sign(nextPoint - this.targetPoint);
    this.targetPoint = nextPoint;
    this.team.visible = this.teamVisible;
    if (started || !state) {
      this.teamPoint = nextPoint;
      this.travelDirection = 1;
      this.walkPhase = 0;
      this.walkWeight = 0;
    }
    if (started) this.followTeam();
    if (!state) this.reset();

    this.fronts.forEach((front, i) => {
      const band = bands?.[i];
      if (!band) {
        front.volume.visible = false;
        return;
      }
      front.targetMin = toWorld(band.min);
      front.targetMax = toWorld(band.max);
      if (!front.volume.visible) {
        front.min = front.targetMin;
        front.max = front.targetMax;
      }
      front.volume.visible = true;
    });
  }

  project(point, width, height) {
    this.screenPoint.copy(point).project(this.camera);
    const { x, y, z } = this.screenPoint;
    return { x: (x * 0.5 + 0.5) * width, y: (0.5 - y * 0.5) * height, inside: z > -1 && z < 1 };
  }

  updateClimbers(time, delta, still) {
    const remaining = this.targetPoint - this.teamPoint;
    const walking = !still && Math.abs(remaining) > 0.005;
    const previousPosition = this.team.position;
    this.teamPoint = walking ? lerp(this.teamPoint, this.targetPoint, ease(delta, 146)) : this.targetPoint;
    const position = this.routePoint(this.teamPoint);
    position.y += 0.16;
    if (walking) this.walkPhase += previousPosition.distanceTo(position) * 5.1;
    previousPosition.copy(position);

    const last = this.waypoints.length - 1;
    const behind = this.routePoint(clamp(this.teamPoint - 0.035 * this.travelDirection, 0, last));
    const ahead = this.routePoint(clamp(this.teamPoint + 0.035 * this.travelDirection, 0, last));
    const yaw = Math.atan2(ahead.x - behind.x, ahead.z - behind.z);
    this.walkWeight = still ? 0 : lerp(this.walkWeight, Number(walking), ease(delta, 105));
    this.climbers.forEach(({ root, animate }, i) => {
      const across = i === 0 ? 0.44 : -0.44;
      const x = across * Math.cos(yaw);
      const z = across * -Math.sin(yaw);
      const ground = toWorld(elevationAt(position.x + x, position.z + z, this.grid));
      root.position.set(x, ground - position.y + 0.16, z);
      root.rotation.y = yaw;
      animate(this.walkPhase + i * 1.8, this.walkWeight, still ? 0 : Math.sin(time / 420 + i * 1.35));
    });
  }

  updateCamera(delta, still) {
    const blend = still ? 1 : ease(delta, this.following ? 160 : 105);
    if (this.following) this.cameraTarget.copy(this.team.position).add(followOffset);
    else this.cameraTarget.copy(this.freePivot);
    this.pivot.lerp(this.cameraTarget, blend);
    this.viewZoom = lerp(this.viewZoom, this.zoom, blend);
    const distance = (this.camera.aspect < 1.32 ? 75 : 63) / this.viewZoom;
    this.viewInclination = lerp(this.viewInclination, this.inclination, blend);
    this.orbit.set(distance, this.viewInclination, this.azimuth);
    this.camera.position.setFromSpherical(this.orbit).add(this.pivot);
    this.camera.lookAt(this.pivot);
    this.camera.updateMatrixWorld();
  }

  render(time, delta) {
    if (!this.width) return;
    const still = this.reducedMotion.matches;
    const blend = still ? 1 : Math.min(1, delta / 138);
    if (this.teamVisible) this.updateClimbers(time, delta, still);
    this.updateCamera(delta, still);

    for (const front of this.fronts) {
      if (!front.volume.visible) continue;
      front.min = lerp(front.min, front.targetMin, blend);
      front.max = lerp(front.max, front.targetMax, blend);
      const phase = still ? 0 : time / 1000;
      const middle = (front.min + front.max) / 2;
      const radius = front.type === "storm" ? 16.8 : 13.8;
      const altitude = middle * metersPerUnit + base;
      const rank = this.waypoints.findIndex((point) => point.elevation >= altitude);
      const upper = rank < 0 ? this.waypoints.length - 1 : rank;
      const lower = Math.max(0, upper - 1);
      const low = this.waypoints[lower].elevation;
      const high = this.waypoints[upper].elevation;
      const t = high === low ? 0 : clamp((altitude - low) / (high - low), 0, 1);
      const x = lerp(this.anchors[lower].x, this.anchors[upper].x, t);
      const z = lerp(this.anchors[lower].y, this.anchors[upper].y, t);
      front.volume.position.set(x, middle, z);
      front.material.uniforms.time.value = phase;
      const thickness = front.max - front.min;
      front.slices.forEach((slice, index) => {
        slice.position.y = (index / 4 - 0.5) * thickness;
        slice.position.x = Math.sin(phase * 0.41 + index) * 2;
      });
      const velocity = front.type === "storm" ? 0.41 : 0.15;
      for (let i = 0; i < front.count; i++) {
        const ring = Math.sqrt((i * 0.61803398875) % 1);
        const angle = i * 2.39996323;
        const altitude = ((i * 0.7236068 - phase * 0.44) % 1 + 1) % 1;
        const drift = ((i * 0.41421356 + phase * velocity) % 1) * 2 - 1;
        front.points[i * 3] = (Math.cos(angle) * ring * 0.64 + drift * 0.36) * radius;
        front.points[i * 3 + 1] = (altitude - 0.5) * thickness;
        front.points[i * 3 + 2] = Math.sin(angle) * ring * radius * 0.72;
      }
      front.attribute.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  groupLabel(width, height) {
    if (!this.teamVisible) return null;
    this.pivotLabel ??= new THREE.Vector3();
    return this.project(this.pivotLabel.copy(this.team.position).add(this.labelOffset ??= new THREE.Vector3(0, 2.32, 0)), width, height);
  }

  waypointLabels(width, height) {
    return this.landmarks.map((model) => {
      const point = model.position.clone();
      point.y += 0.78;
      return this.project(point, width, height);
    });
  }
}
