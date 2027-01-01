/**
 * The island in 3D (backend plan V6, guide 05 §3): the one three-dimensional thing in the
 * app. Loaded only on its page, by `Island3D`; the only file that imports `three`.
 *
 * It draws `terrainOf` and nothing else. One mesh is the whole island, painted by what the
 * ground is, so places run into each other; what stands on it is instanced. The camera
 * goes round, the light stays with the island, and a frame is drawn only when something
 * moved: a still island costs nothing.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Terrain, type Thing, WATER_Y, clearOf } from "@/lib/island";

const PAINT = {
  grass: "#a5d163",
  grassDeep: "#86bb4b",
  meadow: "#b9dd78",
  wood: "#4f8f4a",
  mist: "#cfdfd2",
  sand: "#f7e3ae",
  bed: "#4aa9c4",
  rock: "#a39387",
  rockDeep: "#83736a",
  snow: "#ffffff",
  water: "#5bbcd8",
  soil: "#b07a45",
  soilDeep: "#7a4c2a",
  cloud: "#ffffff",
} as const;
const FLOWERS = [
  "#f27a6e",
  "#6c58ae",
  "#f9cb46",
  "#6c58ae",
  "#f27a6e",
  "#ffffff",
];
const RINGS = 120;
const SPOKES = 240;
const THICK = 0.75;
/** The camera's height over the island, in radians, and its lens. */
const ELEVATION = 0.66;
const LENS = 26;
const AROUND = 5.35;
const FRAME_MS = 1000 / 30;

export interface IslandView {
  /** Turn by an angle, slowly; at once when nothing should move. */
  turn(by: number): void;
  /** Follow a finger, in radians. */
  drag(by: number): void;
  /** Raise the flag at a place and bring it to the front; null takes it down. */
  show(spot: { x: number; y: number; z: number } | null): void;
  resize(width: number, height: number): void;
  /** Off screen or in a hidden tab: nothing is drawn. */
  pause(paused: boolean): void;
  dispose(): void;
}

export interface IslandViewOptions {
  terrain: Terrain;
  evening: boolean;
  /** False: every change is immediate and nothing sways. */
  moving: boolean;
  beads: readonly { x: number; y: number; z: number }[];
}

/** Throws when the browser has no WebGL: the caller draws the flat island instead. */
export function createIslandView(
  canvas: HTMLCanvasElement,
  { terrain, evening, moving, beads }: IslandViewOptions
): IslandView {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(LENS, 1, 1, 80);

  scene.add(
    new HemisphereLight(
      evening ? "#b9cde0" : "#ffffff",
      evening ? "#4d6a4a" : "#b8cf98",
      evening ? 1.35 : 2.1
    )
  );
  const sun = new DirectionalLight(
    evening ? "#ffe7cc" : "#fff4dc",
    evening ? 1.5 : 2.2
  );
  sun.position.set(-7, 10, -3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, {
    left: -6.5,
    right: 6.5,
    top: 6.5,
    bottom: -6.5,
    near: 1,
    far: 26,
  });
  scene.add(sun);

  scene.add(groundMesh(terrain));
  scene.add(waterMesh(terrain));
  scene.add(shadowUnder(terrain, evening));
  const things = {
    ...terrain,
    trees: clearOf(terrain.trees, beads, 0.34),
    clouds: clearOf(terrain.clouds, beads, 0.4),
  };
  for (const mesh of growing(things, evening)) scene.add(mesh);
  if (beads.length > 0) scene.add(...pathMeshes(beads));
  const boats = terrain.boats.map(boat);
  for (const b of boats) scene.add(b);
  const flag = flagMesh();
  flag.visible = false;
  scene.add(flag);
  // what casts a shadow never moves, the flag apart: one shadow is enough for all frames
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  let angle = 0.32;
  let target = angle;
  let paused = false;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let gone = false;

  function draw() {
    const at = angle + (moving ? 0.07 * Math.sin(clock / 7) : 0);
    const far = camera.userData.far as number;
    camera.position.set(
      Math.sin(at) * Math.cos(ELEVATION) * far,
      Math.sin(ELEVATION) * far,
      Math.cos(at) * Math.cos(ELEVATION) * far
    );
    camera.lookAt(0, camera.userData.look as number, 0);
    flag.rotation.y = at; // always its broad side
    boats.forEach((b, k) => {
      b.position.y = WATER_Y + (moving ? 0.012 * Math.sin(clock * 1.1 + k) : 0);
      b.rotation.z = moving ? 0.035 * Math.sin(clock * 0.8 + k) : 0;
    });
    renderer.render(scene, camera);
  }
  function tick(now: number) {
    frame = 0;
    if (paused || gone) return;
    if (now - last >= FRAME_MS) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      clock += dt;
      angle += (target - angle) * (1 - Math.exp(-dt * 2.6));
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  /** Draw soon: in the loop when things move, once when they do not. */
  function wake() {
    if (gone || paused) return;
    if (moving) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      angle = target;
      draw();
    }
  }

  return {
    turn(by) {
      target += by;
      wake();
    },
    drag(by) {
      target += by;
      angle = target;
      wake();
    },
    show(spot) {
      flag.visible = spot !== null;
      if (spot) {
        flag.position.set(spot.x, spot.y, spot.z);
        // the shorter way round, to have the place in front
        const front = Math.atan2(spot.x, spot.z);
        const round = Math.PI * 2;
        const by =
          ((((front - target) % round) + round * 1.5) % round) - Math.PI;
        // a place in the middle is seen from anywhere
        if (Math.hypot(spot.x, spot.z) > 1) target += by;
      }
      renderer.shadowMap.needsUpdate = true;
      wake();
    },
    resize(width, height) {
      if (width < 2 || height < 2) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const v = Math.tan((LENS * Math.PI) / 360);
      const h = v * camera.aspect;
      const tall = AROUND * Math.sin(ELEVATION) + 0.85;
      camera.userData.far =
        Math.max(AROUND / h, tall / v) + AROUND * Math.cos(ELEVATION) * 0.36;
      camera.userData.look = -0.32;
      camera.updateProjectionMatrix();
      if (!moving || paused) draw();
      wake();
    },
    pause(now) {
      paused = now;
      if (!paused) wake();
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        (o.geometry as BufferGeometry).dispose();
        for (const m of [o.material].flat() as Material[]) {
          (m as MeshBasicMaterial).map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
    },
  };
}

/** The island itself: rings of ground out to the rim, then the soil under it. */
function groundMesh(terrain: Terrain): Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const c = new Color();
  const paint = Object.fromEntries(
    Object.entries(PAINT).map(([k, v]) => [k, new Color(v)])
  ) as Record<keyof typeof PAINT, Color>;
  const peak = highest(terrain);

  for (let r = 0; r <= RINGS; r += 1)
    for (let s = 0; s < SPOKES; s += 1) {
      const a = (s / SPOKES) * Math.PI * 2;
      const far = terrain.rim(a) * (r / RINGS);
      const x = Math.cos(a) * far;
      const z = Math.sin(a) * far;
      const y = terrain.height(x, z);
      positions.push(x, y, z);
      const patch = 0.5 + 0.5 * Math.sin(x * 1.7 + 1) * Math.sin(z * 1.9);
      c.copy(paint.grass).lerp(paint.grassDeep, patch * 0.45);
      c.lerp(paint.meadow, terrain.share("meadow", x, z) * 0.8);
      c.lerp(paint.wood, terrain.share("wood", x, z) * 0.85);
      c.lerp(paint.mist, terrain.share("mist", x, z) * 0.9);
      const rock = terrain.share("mountain", x, z);
      if (rock > 0.02) {
        const worn = 0.5 + 0.5 * Math.sin(x * 9 + y * 5) * Math.sin(z * 8);
        const stone = paint.rock.clone().lerp(paint.rockDeep, worn * 0.7);
        // the snow line is ragged, and only a real peak has snow
        const line = 0.6 + 0.09 * Math.sin(Math.atan2(z, x) * 14 + x * 6);
        if (peak > 0.9 && y > peak * line) stone.copy(paint.snow);
        c.lerp(stone, Math.min(1, Math.max(0, (rock - 0.25) * 2.4)));
      }
      const shore = terrain.shore(x, z);
      if (shore > 0) {
        const sand = Math.min(1, shore / 0.1);
        c.lerp(paint.sand, sand);
        if (y < WATER_Y) c.copy(paint.bed);
      }
      colors.push(c.r, c.g, c.b);
    }
  // the side: a lip of grass, soil, darker soil
  const side: [number, number, Color][] = [
    [1.004, -0.1, paint.grassDeep],
    [1.0, -0.14, paint.soil],
    [0.985, -0.42, paint.soil],
    [0.94, -THICK, paint.soilDeep],
    [0.5, -THICK - 0.12, paint.soilDeep],
  ];
  for (const [out, y, color] of side)
    for (let s = 0; s < SPOKES; s += 1) {
      const a = (s / SPOKES) * Math.PI * 2;
      const far = terrain.rim(a) * out;
      positions.push(Math.cos(a) * far, y, Math.sin(a) * far);
      colors.push(color.r, color.g, color.b);
    }
  for (let r = 0; r < RINGS + side.length; r += 1)
    for (let s = 0; s < SPOKES; s += 1) {
      const n = (s + 1) % SPOKES;
      const [p, q] = [r * SPOKES, (r + 1) * SPOKES];
      index.push(p + s, p + n, q + s, p + n, q + n, q + s);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new Mesh(
    geometry,
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function highest(terrain: Terrain): number {
  let top = 0;
  for (let x = -5; x <= 5; x += 0.2)
    for (let z = -terrain.halfDepth; z <= terrain.halfDepth; z += 0.2)
      top = Math.max(top, terrain.height(x, z));
  return top;
}

/** Water under all of the ground: it shows where the ground goes below it. */
function waterMesh(terrain: Terrain): Mesh {
  const positions = [0, WATER_Y, 0];
  const index: number[] = [];
  for (let s = 0; s < SPOKES; s += 1) {
    const a = (s / SPOKES) * Math.PI * 2;
    const far = terrain.rim(a) * 0.97;
    positions.push(Math.cos(a) * far, WATER_Y, Math.sin(a) * far);
    index.push(0, ((s + 1) % SPOKES) + 1, s + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new Mesh(
    geometry,
    new MeshLambertMaterial({ color: PAINT.water })
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** A soft shadow on whatever the page is, so the island rests and does not hang. */
function shadowUnder(terrain: Terrain, evening: boolean): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  if (g) {
    const blot = g.createRadialGradient(64, 64, 20, 64, 64, 64);
    blot.addColorStop(0, `rgba(3,30,26,${evening ? 0.6 : 0.42})`);
    blot.addColorStop(0.7, `rgba(3,30,26,${evening ? 0.4 : 0.26})`);
    blot.addColorStop(1, "rgba(3,30,26,0)");
    g.fillStyle = blot;
    g.fillRect(0, 0, 128, 128);
  }
  const mesh = new Mesh(
    new PlaneGeometry(12.6, terrain.halfDepth * 2 * 1.24),
    new MeshBasicMaterial({
      map: new CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -THICK - 0.3;
  mesh.renderOrder = -1;
  return mesh;
}

/** A shape in one colour, to be merged with others into one. */
function part(
  geometry: BufferGeometry,
  color: string,
  y: number
): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.translate(0, y, 0);
  plain.deleteAttribute("uv");
  const c = new Color(color);
  const n = plain.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  for (let k = 0; k < n; k += 1) c.toArray(colors, k * 3);
  plain.setAttribute("color", new BufferAttribute(colors, 3));
  return plain;
}

/** Many of one shape, each where its `Thing` says. */
function crowd(
  shape: BufferGeometry,
  things: readonly Thing[],
  place: (o: Object3D, t: Thing) => void,
  color?: (t: Thing) => Color
): InstancedMesh {
  const mesh = new InstancedMesh(
    shape,
    new MeshLambertMaterial({ vertexColors: shape.hasAttribute("color") }),
    things.length
  );
  const o = new Object3D();
  things.forEach((t, k) => {
    o.position.set(t.x, t.y, t.z);
    o.rotation.set(0, t.turn, 0);
    o.scale.setScalar(t.s);
    place(o, t);
    o.updateMatrix();
    mesh.setMatrixAt(k, o.matrix);
    if (color) mesh.setColorAt(k, color(t));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function growing(terrain: Terrain, evening: boolean): InstancedMesh[] {
  const out: InstancedMesh[] = [];
  const shade = (t: Thing) => new Color().setScalar(0.82 + 0.36 * t.tone);
  if (terrain.trees.length > 0)
    out.push(
      crowd(
        mergeGeometries([
          part(new CylinderGeometry(0.035, 0.045, 0.14, 6), "#7a4c2a", 0.05),
          part(new ConeGeometry(0.21, 0.34, 9), "#1c7060", 0.26),
          part(new ConeGeometry(0.165, 0.3, 9), "#23806d", 0.44),
          part(new ConeGeometry(0.11, 0.24, 9), "#2c8f7a", 0.61),
        ]),
        terrain.trees,
        () => {},
        shade
      )
    );
  if (terrain.bushes.length > 0)
    out.push(
      crowd(
        mergeGeometries([
          part(new CylinderGeometry(0.035, 0.045, 0.16, 6), "#7a4c2a", 0.06),
          part(new IcosahedronGeometry(0.19, 3), "#6aa43a", 0.29),
        ]),
        terrain.bushes,
        () => {},
        shade
      )
    );
  if (terrain.flowers.length > 0)
    out.push(
      crowd(
        new IcosahedronGeometry(0.05, 1),
        terrain.flowers,
        (o, t) => {
          o.position.y = t.y + 0.05;
        },
        (t) =>
          new Color(
            FLOWERS[Math.floor(t.tone * FLOWERS.length) % FLOWERS.length]
          )
      )
    );
  if (terrain.rocks.length > 0)
    out.push(
      crowd(
        new IcosahedronGeometry(0.13, 0),
        terrain.rocks,
        (o, t) => {
          o.scale.set(t.s, t.s * 0.7, t.s);
        },
        () => new Color(PAINT.rock)
      )
    );
  if (terrain.clouds.length > 0) {
    const mist = crowd(
      new IcosahedronGeometry(0.44, 3),
      terrain.clouds,
      (o, t) => {
        o.position.y = Math.max(0, t.y) + 0.05 + 0.05 * t.tone;
        o.scale.set(t.s, t.s * 0.36, t.s);
      },
      () => new Color(PAINT.cloud)
    );
    mist.castShadow = false;
    mist.receiveShadow = false;
    // its own light: mist has no hard side
    (mist.material as MeshLambertMaterial).emissive.set(
      evening ? "#74868a" : "#33443f"
    );
    out.push(mist);
  }
  return out;
}

function pathMeshes(
  beads: IslandViewOptions["beads"]
): (Mesh | InstancedMesh)[] {
  const things = beads.map((b) => ({ ...b, s: 1, turn: 0, tone: 0 }));
  const path = crowd(new IcosahedronGeometry(0.075, 2), things, () => {});
  const end = new Mesh(
    new IcosahedronGeometry(0.15, 3),
    new MeshLambertMaterial({ color: "#f27a6e" })
  );
  const last = beads[beads.length - 1];
  end.position.set(last.x, last.y + 0.05, last.z);
  end.castShadow = true;
  return [path, end];
}

/** A small sail on the lake. */
function boat(at: Thing): Group {
  const group = new Group();
  const hull = new Mesh(
    new CylinderGeometry(0.2, 0.13, 0.11, 16),
    new MeshLambertMaterial({ color: "#f27a6e" })
  );
  hull.scale.set(1, 1, 0.5);
  hull.position.y = 0.05;
  const mast = new Mesh(
    new BoxGeometry(0.025, 0.5, 0.025),
    new MeshLambertMaterial({ color: "#17302c" })
  );
  mast.position.y = 0.33;
  const sail = new BufferGeometry();
  sail.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([
        0.03, 0.57, 0, 0.03, 0.13, 0, 0.25, 0.15, 0, -0.03, 0.5, 0, -0.17, 0.15,
        0, -0.03, 0.13, 0,
      ]),
      3
    )
  );
  sail.computeVertexNormals();
  const cloth = new Mesh(
    sail,
    new MeshLambertMaterial({ color: "#ffffff", side: DoubleSide })
  );
  group.add(hull, mast, cloth);
  group.position.set(at.x, at.y, at.z);
  group.rotation.y = at.turn;
  group.scale.setScalar(1.15);
  return group;
}

/** The flag that says "here", on a pole tall enough to stand over the trees. */
function flagMesh(): Group {
  const group = new Group();
  const pole = new Mesh(
    new CylinderGeometry(0.035, 0.035, 1.25, 8),
    new MeshLambertMaterial({ color: "#17302c" })
  );
  pole.position.y = 0.62;
  const cloth = new BufferGeometry();
  cloth.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([0, 1.25, 0, 0, 0.8, 0, 0.6, 1.02, 0]),
      3
    )
  );
  cloth.computeVertexNormals();
  const flag = new Mesh(
    cloth,
    new MeshBasicMaterial({ color: "#fbd460", side: DoubleSide })
  );
  pole.castShadow = true;
  flag.castShadow = true;
  group.add(pole, flag);
  return group;
}
