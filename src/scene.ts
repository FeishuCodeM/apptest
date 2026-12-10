import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Game, vectors, type Point } from "./game";
import { createDemo, updateDemo } from "./demo";

export const themes = [
  {
    name: "赛博霓虹",
    en: "Cyber neon",
    color: "#57ffda",
    secondary: "#b66bff",
    food: "#ff528f",
    grid: "#16383e",
  },
  {
    name: "熔岩黑曜",
    en: "Lava obsidian",
    color: "#ff9b43",
    secondary: "#f7d773",
    food: "#ff435b",
    grid: "#483024",
  },
  {
    name: "极光翡翠",
    en: "Aurora emerald",
    color: "#65f8a5",
    secondary: "#73beff",
    food: "#b8a0ff",
    grid: "#163b3b",
  },
];
type Spark = {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  color: THREE.Color;
};
const world = (p: Point) => new THREE.Vector3(p.x - 9.5, 0.5, p.y - 9.5);

export class Arena {
  demo = createDemo();
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(43, 1, 0.1, 180);
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  board = new THREE.Group();
  snake: THREE.InstancedMesh;
  sparksMesh: THREE.InstancedMesh;
  head = new THREE.Group();
  food = new THREE.Group();
  pickupGroups: THREE.Group[] = [];
  snakeMat = new THREE.MeshStandardMaterial({
    color: "#57ffda",
    emissive: "#57ffda",
    emissiveIntensity: 0.85,
    metalness: 0.5,
    roughness: 0.25,
  });
  headMat = this.snakeMat.clone();
  edgeMat = new THREE.MeshBasicMaterial({ color: "#57ffda" });
  gridMat = new THREE.LineBasicMaterial({
    color: "#16383e",
    transparent: true,
    opacity: 0.65,
  });
  foodMat = new THREE.MeshStandardMaterial({
    color: "#ff528f",
    emissive: "#ff528f",
    emissiveIntensity: 2.5,
    metalness: 0.4,
    roughness: 0.1,
  });
  secondaryMat = new THREE.MeshBasicMaterial({ color: "#b66bff" });
  headLight = new THREE.PointLight("#57ffda", 6, 10, 2);
  foodLight = new THREE.PointLight("#ff528f", 22, 10, 2);
  rings: THREE.Mesh[] = [];
  sparks: Spark[] = [];
  dummy = new THREE.Object3D();
  target = new THREE.Vector3();
  theme = 0;
  view = 0;
  shake = 0;
  width = 1;
  height = 1;
  resizeObserver: ResizeObserver;
  box = new THREE.BoxGeometry(0.77, 0.64, 0.77);
  particleGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  pickupGeo = new THREE.IcosahedronGeometry(0.48, 0);
  constructor(public host: HTMLDivElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor("#070b16", 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(24, 29, 31);
    this.camera.lookAt(0, 0, 0);
    this.scene.fog = new THREE.FogExp2("#070b16", 0.014);
    this.scene.add(new THREE.AmbientLight("#a6c6e8", 1.8));
    const fill = new THREE.DirectionalLight("#9bb5ff", 3);
    fill.position.set(3, 16, 5);
    this.scene.add(fill);
    this.scene.add(this.board, this.headLight, this.foodLight);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(20.7, 0.55, 20.7),
      new THREE.MeshStandardMaterial({
        color: "#101727",
        metalness: 0.65,
        roughness: 0.4,
      }),
    );
    base.position.y = -0.43;
    this.board.add(base);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshStandardMaterial({
        color: "#091720",
        metalness: 0.6,
        roughness: 0.45,
      }),
    );
    face.rotation.x = -Math.PI / 2;
    face.position.y = -0.14;
    this.board.add(face);
    const points: number[] = [];
    for (let i = 0; i <= 20; i++) {
      const n = i - 10;
      points.push(n, -0.125, -10, n, -0.125, 10, -10, -0.125, n, 10, -0.125, n);
    }
    const grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute(points, 3),
      ),
      this.gridMat,
    );
    this.board.add(grid);
    for (const x of [-10.15, 10.15]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.1, 20.4),
        this.edgeMat,
      );
      rail.position.set(x, -0.05, 0);
      this.board.add(rail);
    }
    for (const z of [-10.15, 10.15]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(20.4, 0.1, 0.045),
        this.edgeMat,
      );
      rail.position.set(0, -0.05, z);
      this.board.add(rail);
    }
    for (const x of [-10.3, 10.3])
      for (const z of [-10.3, 10.3]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.8, 0.16),
          this.secondaryMat,
        );
        pillar.position.set(x, 0.1, z);
        this.board.add(pillar);
      }
    // Layered undercarriage gives the floating arena a clean architectural silhouette.
    const under = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(20.85, 0.6, 20.85)),
      new THREE.LineBasicMaterial({ color: "#34435c" }),
    );
    under.position.y = -0.8;
    this.board.add(under);
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(2, 0.035, 0.035),
        this.secondaryMat,
      );
      bar.position.set(-7 + i * 4.6, -0.85, 10.45);
      this.board.add(bar);
    }
    this.snake = new THREE.InstancedMesh(this.box, this.snakeMat, 400);
    this.snake.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.snake.frustumCulled = false;
    this.scene.add(this.snake);
    const headMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.7, 0.84),
      this.headMat,
    );
    this.head.add(headMesh);
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#06151b" });
    for (const z of [-0.24, 0.24]) {
      const eye = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.16, 0.12),
        eyeMat,
      );
      eye.position.set(0.427, 0.15, z);
      this.head.add(eye);
    }
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.055, 0.9),
      new THREE.MeshBasicMaterial({ color: "#c7fff0" }),
    );
    visor.position.y = -0.15;
    this.head.add(visor);
    this.scene.add(this.head);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48),
      this.foodMat,
    );
    this.food.add(core);
    const cage = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.7),
      new THREE.MeshBasicMaterial({
        color: "#ff528f",
        wireframe: true,
        transparent: true,
        opacity: 0.3,
      }),
    );
    this.food.add(cage);
    this.scene.add(this.food);
    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: "#a0bfff",
        emissive: "#a0bfff",
        emissiveIntensity: 1.5,
        metalness: 0.4,
        roughness: 0.3,
      });
      group.add(new THREE.Mesh(this.pickupGeo, mat));
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.025, 6, 36),
        mat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.4;
      group.add(ring);
      this.scene.add(group);
      this.pickupGroups.push(group);
    }
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#57ffda",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.1;
      ring.userData.life = 0;
      this.scene.add(ring);
      this.rings.push(ring);
    }
    const stars = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      stars[i * 3] = (Math.random() - 0.5) * 100;
      stars[i * 3 + 1] = Math.random() * 25 - 8;
      stars[i * 3 + 2] = (Math.random() - 0.5) * 100;
    }
    this.scene.add(
      new THREE.Points(
        new THREE.BufferGeometry().setAttribute(
          "position",
          new THREE.BufferAttribute(stars, 3),
        ),
        new THREE.PointsMaterial({
          color: "#75b4c4",
          size: 0.055,
          transparent: true,
          opacity: 0.5,
        }),
      ),
    );
    this.sparksMesh = new THREE.InstancedMesh(
      this.particleGeo,
      new THREE.MeshBasicMaterial({ color: "white" }),
      360,
    );
    this.sparksMesh.frustumCulled = false;
    this.scene.add(this.sparksMesh);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(800, 600), 0.4, 0.4, 1.1),
    );
    this.composer.addPass(new OutputPass());
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }
  resize() {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    this.camera.aspect = this.width / Math.max(this.height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.composer.setSize(this.width, this.height);
  }
  setTheme(index: number) {
    this.theme = index;
    const t = themes[index];
    this.snakeMat.color.set(t.color);
    this.snakeMat.emissive.set(t.color);
    this.headMat.color.set(t.color).multiplyScalar(0.45);
    this.headMat.emissive.set(t.color);
    this.edgeMat.color.set(t.color);
    this.secondaryMat.color.set(t.secondary);
    this.gridMat.color.set(t.grid);
    this.foodMat.color.set(t.food);
    this.foodMat.emissive.set(t.food);
    this.headLight.color.set(t.color);
    this.foodLight.color.set(t.food);
    (
      this.food.children[1] as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial
      >
    ).material.color.set(t.food);
  }
  burst(p: Point, death = false) {
    const color = new THREE.Color(
        death ? themes[this.theme].color : themes[this.theme].food,
      ),
      origin = world(p);
    for (let i = 0; i < (death ? 90 : 28); i++)
      this.sparks.push({
        p: origin.clone(),
        v: new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          Math.random() * 5 + 0.4,
          (Math.random() - 0.5) * 8,
        ),
        life: 1,
        max: 1,
        color,
      });
    this.sparks = this.sparks.slice(-360);
    this.shake = death ? 0.32 : 0.09;
    const ring = this.rings.find((r) => r.userData.life <= 0) ?? this.rings[0];
    ring.position.set(origin.x, -0.1, origin.z);
    ring.userData.life = 1;
    (ring.material as THREE.MeshBasicMaterial).color.copy(color);
  }
  resetEffects() {
    this.sparks = [];
    this.sparksMesh.count = 0;
    this.shake = 0;
    for (const ring of this.rings) {
      ring.userData.life = 0;
      (ring.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  }
  render(game: Game, dt: number, time: number) {
    const demo = game.phase === "menu";
    if (demo) {
      updateDemo(this.demo, dt);
      game = this.demo;
      for (const event of game.events.splice(0))
        if (event.type === "eat") this.burst(event.point);
    }
    const body = game.snake;
    const alpha = Math.min(1, game.accumulator / game.interval);
    this.snake.count = Math.max(0, body.length - 1);
    for (let i = 1; i < body.length; i++) {
      const prev = game.previous[i] ?? body[i];
      const pos = world(body[i]);
      if (Math.abs(prev.x - body[i].x) < 2 && Math.abs(prev.y - body[i].y) < 2)
        pos.lerpVectors(world(prev), pos, alpha);
      pos.y = 0.45 + Math.sin(time * 3 - i * 0.4) * 0.025;
      this.dummy.position.copy(pos);
      this.dummy.scale.setScalar(1 - (i / body.length) * 0.23);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.snake.setMatrixAt(i - 1, this.dummy.matrix);
    }
    this.snake.instanceMatrix.needsUpdate = true;
    const hp = world(body[0]),
      prev = game.previous[0];
    if (
      prev &&
      Math.abs(prev.x - body[0].x) < 2 &&
      Math.abs(prev.y - body[0].y) < 2
    )
      hp.lerpVectors(world(prev), hp, alpha);
    this.head.position.copy(hp);
    const v = vectors[game.dir];
    const angle = Math.atan2(-v.y, v.x);
    let diff = angle - this.head.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.head.rotation.y += diff * Math.min(1, dt * 18);
    this.snakeMat.emissiveIntensity =
      0.65 +
      Math.sin(time * 3) * 0.12 +
      (game.combo - 1) * 0.15 +
      (game.effects.shield > 0 ? 0.4 : 0);
    this.headMat.emissiveIntensity =
      0.3 + Math.sin(time * 3) * 0.06 + (game.combo - 1) * 0.07;
    this.headLight.position.copy(hp).add(new THREE.Vector3(0, 1.2, 0));
    const food = game.food;
    this.food.position.copy(world(food));
    this.food.position.y = 0.8 + Math.sin(time * 3) * 0.15;
    this.food.rotation.y = time;
    this.food.rotation.z = Math.sin(time) * 0.2;
    this.foodLight.position
      .copy(this.food.position)
      .add(new THREE.Vector3(0, 1, 0));
    this.pickupGroups.forEach((group, i) => {
      const item = game.pickups[i];
      group.visible = !!item && !demo;
      if (item) {
        group.position.copy(world(item));
        group.position.y = 0.7 + Math.sin(time * 3 + i) * 0.15;
        group.rotation.y = -time;
        const color = {
          shield: "#78aeff",
          slow: "#af8aff",
          magnet: "#61e5dd",
          gold: "#ffc95b",
        }[item.kind];
        (
          group.children[0] as THREE.Mesh<
            THREE.BufferGeometry,
            THREE.MeshStandardMaterial
          >
        ).material.color.set(color);
        (
          group.children[0] as THREE.Mesh<
            THREE.BufferGeometry,
            THREE.MeshStandardMaterial
          >
        ).material.emissive.set(color);
        group.children[1].scale.setScalar(
          Math.max(
            0.15,
            (item.expires - game.elapsed) / (item.kind === "gold" ? 8 : 12),
          ),
        );
      }
    });
    if (game.turbo && Math.random() < 0.7) {
      const tail = world(body[body.length - 1]);
      this.sparks.push({
        p: tail,
        v: new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          Math.random() * 2,
          (Math.random() - 0.5) * 2,
        ),
        life: 0.45,
        max: 0.45,
        color: new THREE.Color(themes[this.theme].secondary),
      });
    }
    this.sparks = this.sparks.filter((s) => s.life > 0).slice(-360);
    this.sparksMesh.count = this.sparks.length;
    this.sparks.forEach((s, i) => {
      s.life -= dt;
      s.v.y -= dt * 5;
      s.p.addScaledVector(s.v, dt);
      this.dummy.position.copy(s.p);
      this.dummy.scale.setScalar(Math.max(0, s.life / s.max) * 1.8);
      this.dummy.rotation.set(time, time, 0);
      this.dummy.updateMatrix();
      this.sparksMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparksMesh.setColorAt(i, s.color);
    });
    this.sparksMesh.instanceMatrix.needsUpdate = true;
    if (this.sparksMesh.instanceColor)
      this.sparksMesh.instanceColor.needsUpdate = true;
    this.rings.forEach((r) => {
      r.userData.life = Math.max(0, r.userData.life - dt);
      r.scale.setScalar(1 + (1 - r.userData.life) * 7);
      (r.material as THREE.MeshBasicMaterial).opacity = r.userData.life * 0.4;
    });
    const cp = new THREE.Vector3();
    let look = new THREE.Vector3(0, 0, 0);
    const aspect = this.width / Math.max(this.height, 1);
    const narrow = window.innerWidth < 600 || aspect < 0.85;
    const framing = Math.max(1, 0.85 / aspect);
    if (this.view === 1 && !demo) {
      look.copy(hp).add(new THREE.Vector3(v.x * 2.5, 0, v.y * 2.5));
      if (narrow) {
        // Keep the whole arena legible in a short portrait gameplay canvas.
        look
          .copy(hp)
          .multiplyScalar(0.35)
          .add(new THREE.Vector3(v.x * 1.5, 0, v.y * 1.5));
        cp.copy(look).add(
          new THREE.Vector3(-v.x * 23, 25, -v.y * 23).multiplyScalar(framing),
        );
      } else {
        cp.copy(hp).add(
          new THREE.Vector3(-v.x * 10, 11, -v.y * 10).multiplyScalar(framing),
        );
      }
    } else if (this.view === 2) cp.set(0, (narrow ? 43 : 35) * framing, 0);
    else
      cp.set(
        narrow ? 27 : 25,
        narrow ? 37 : 29,
        narrow ? 34 : 30,
      ).multiplyScalar(framing);
    const wrapped =
      prev &&
      (Math.abs(prev.x - body[0].x) > 1 || Math.abs(prev.y - body[0].y) > 1);
    if (this.view === 1 && !demo && (wrapped || game.elapsed < game.interval)) {
      // A portal is a discontinuity, not a long flight across the board.
      this.camera.position.copy(cp);
      this.target.copy(look);
    } else {
      this.camera.position.lerp(cp, 1 - Math.exp(-dt * 3.5));
      this.target.lerp(look, 1 - Math.exp(-dt * 5));
    }
    this.shake = Math.max(0, this.shake - dt);
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeZ = (Math.random() - 0.5) * this.shake;
    if (this.view === 2) {
      // Fixed north and a vertical sightline avoid lookAt's zenith singularity.
      this.camera.up.set(0, 0, -1);
      this.camera.position.x += shakeX;
      this.camera.position.z += shakeZ;
      this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z);
    } else {
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(
        this.target.x + shakeX,
        this.target.y,
        this.target.z + shakeZ,
      );
    }
    if (this.view === 1 && narrow && !demo) {
      // Damped turns cut across the camera's orbit. Fit the projected arena
      // after damping so intermediate angles cannot clip the near rim.
      const corner = new THREE.Vector3();
      for (let pass = 0; pass < 3; pass++) {
        this.camera.updateMatrixWorld();
        let overflow = 1;
        for (const x of [-11, 11])
          for (const y of [-0.5, 1])
            for (const z of [-11, 11]) {
              corner.set(x, y, z).project(this.camera);
              overflow = Math.max(
                overflow,
                Math.abs(corner.x) / 0.92,
                Math.abs(corner.y) / 0.92,
              );
            }
        if (overflow <= 1) break;
        this.camera.position
          .sub(this.target)
          .multiplyScalar(overflow * 1.02)
          .add(this.target);
        this.camera.lookAt(
          this.target.x + shakeX,
          this.target.y,
          this.target.z + shakeZ,
        );
      }
    }
    this.edgeMat.transparent = game.mode === "portal";
    this.edgeMat.opacity =
      game.mode === "portal" ? 0.45 + Math.sin(time * 3) * 0.25 : 1;
    this.composer.render();
    if (this.view === 2) {
      this.camera.position.x -= shakeX;
      this.camera.position.z -= shakeZ;
    }
  }
  dispose() {
    this.resizeObserver.disconnect();
    const geos = new Set<THREE.BufferGeometry>(),
      mats = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      if (
        o instanceof THREE.Mesh ||
        o instanceof THREE.LineSegments ||
        o instanceof THREE.Points
      ) {
        geos.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          mats.add(m);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    this.composer.passes.forEach((p) => p.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
