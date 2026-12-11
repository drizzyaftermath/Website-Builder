import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

/**
 * The 3D gallery for Showroom 3D. Plain three.js, no React inside.
 * React (Showroom3D.tsx) owns the UI state and calls the methods at the bottom of this class;
 * the engine reports clicks, hovers and loading progress back through callbacks.
 *
 * Room layout (metres): floor at y=0, ceiling at y=ROOM_H, back wall at z=-ROOM_D/2,
 * side walls at x=±ROOM_W/2, and a front wall with an open doorway the camera flies through.
 */

export type EngineSide = { front: string; back?: string };
export type EngineOutfit = { sides: EngineSide[] };

export type EngineCallbacks = {
  onProgress: (p: number) => void;
  onReady: () => void;
  onPick: (index: number | null) => void;
  onHover: (index: number | null, x: number, y: number) => void;
  onFacing: (back: boolean) => void;
};

const ROOM_W = 16;
const ROOM_D = 11;
const ROOM_H = 5;
const BACK_Z = -ROOM_D / 2;
const SIDE_X = ROOM_W / 2;
const RAIL_Y = 2.78;
const BACK_SLOTS = 7;
const SIDE_SLOTS = 4;
const MAX_W = 1.25;
const MAX_H = 1.45;
const PULL = 1.05; // how far a focused garment comes off the rail

const LIGHT_COLOR = 0xfff0dc;

type Slot = {
  pos: THREE.Vector3; // hang point on the rail
  normal: THREE.Vector3; // faces into the room
  ry: number;
  light: THREE.SpotLight;
  beam: THREE.Mesh;
  lamp: THREE.Mesh;
  on: number;
  onTarget: number;
};

type Garment = {
  group: THREE.Group;
  body: THREE.Group;
  frontMesh: THREE.Mesh;
  backMesh: THREE.Mesh;
  hanger: THREE.Group;
  frontMat: THREE.MeshStandardMaterial;
  backMat: THREE.MeshStandardMaterial;
  sides: { front: THREE.Texture; back: THREE.Texture | null }[];
  sideIdx: number;
  slot: number;
  pos: THREE.Vector3;
  ry: number;
  vis: number;
  visTarget: number;
  hover: number;
  focus: number;
  rot: number;
  rotTarget: number | null;
  rotVel: number;
  phase: number;
  h: number;
};

const damp = (cur: number, target: number, speed: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-speed * dt));

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A soft, mottled concrete texture drawn with noise blobs (no image files needed). */
function concreteTexture(base: string, spots: string, size = 512) {
  const tex = canvasTexture(size, size, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, size, size);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * size, y = rnd() * size, r = 2 + rnd() * 40;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, spots.replace("A", (0.02 + rnd() * 0.06).toFixed(3)));
      g.addColorStop(1, spots.replace("A", "0"));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${0.03 + rnd() * 0.05})`;
      c.fillRect(rnd() * size, rnd() * size, 1, 1);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function textTexture(lines: { text: string; font: string; y: number; spacing?: number }[], w: number, h: number) {
  return canvasTexture(w, h, (c) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const l of lines) {
      c.font = l.font;
      if ("letterSpacing" in c && l.spacing) (c as unknown as { letterSpacing: string }).letterSpacing = `${l.spacing}px`;
      c.fillText(l.text, w / 2, l.y);
    }
  });
}

export class GalleryEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();
  private raycaster = new THREE.Raycaster();
  private slots: Slot[] = [];
  private garments: Garment[] = [];
  private keyLight: THREE.SpotLight;
  private disposables: { dispose: () => void }[] = [];
  private raf = 0;
  private ro: ResizeObserver;

  private camPos = new THREE.Vector3(0, 1.75, 15);
  private camLook = new THREE.Vector3(0, 1.7, 0);
  private camSpeed = 1.0;
  private introUntil = 0;
  private pan = 0; // -1..1 in the overview
  private sweep = 0; // time into the post-intro look-around; -1 once the visitor takes over
  private panTarget = 0;
  private parallax = new THREE.Vector2();
  private focused: number | null = null;
  private zoomed = false;
  private hovered: number | null = null;
  private facingBack = false;
  private portrait = false;
  private ready = false;

  private pointer: { id: number; x: number; y: number; lastX: number; moved: boolean; t: number } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    outfits: EngineOutfit[],
    private cb: EngineCallbacks,
    private opts: { reducedMotion: boolean; lowPower: boolean }
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.lowPower, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.lowPower ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = new THREE.Color(0x050505);
    this.scene.fog = new THREE.Fog(0x050505, 14, 30);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
    this.camera.position.copy(this.camPos);

    this.buildRoom();
    this.buildSlots();
    this.keyLight = new THREE.SpotLight(LIGHT_COLOR, 0, 9, 0.42, 0.7, 1.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.radius = 6;
    this.scene.add(this.keyLight, this.keyLight.target);

    this.buildGarments(outfits);

    if (opts.reducedMotion) this.camSpeed = 100;
    this.introUntil = performance.now() + 2600;

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();

    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });

    this.raf = requestAnimationFrame(this.tick);
  }

  /* ---------------- Building the scene ---------------- */

  private track<T extends { dispose: () => void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }

  private buildRoom() {
    const s = this.scene;
    const wallTex = this.track(concreteTexture("#77736c", "rgba(0,0,0,A)"));
    wallTex.repeat.set(3, 1);
    const wallMat = this.track(new THREE.MeshStandardMaterial({ color: 0x6e6b66, map: wallTex, roughness: 0.92 }));
    const ceilMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 1 }));
    const floorTex = this.track(concreteTexture("#6a6762", "rgba(255,255,255,A)"));
    floorTex.repeat.set(4, 3);

    // Floor: a real mirror underneath a semi-transparent concrete layer = a polished, slightly blurry reflection.
    if (!this.opts.lowPower) {
      const mirror = new Reflector(new THREE.PlaneGeometry(ROOM_W, ROOM_D), {
        color: 0x777777,
        textureWidth: Math.min(1024, window.innerWidth),
        textureHeight: Math.min(1024, window.innerHeight),
        clipBias: 0.003,
      });
      mirror.rotation.x = -Math.PI / 2;
      mirror.position.y = -0.002;
      s.add(mirror);
      this.track({ dispose: () => mirror.dispose() });
    }
    const floorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x55524d,
        map: floorTex,
        roughness: 0.42,
        metalness: 0.1,
        transparent: !this.opts.lowPower,
        opacity: this.opts.lowPower ? 1 : 0.86,
      })
    );
    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(ROOM_W, ROOM_D)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    // Street outside the doorway.
    const street = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(40, 16)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.35, metalness: 0.2 }))
    );
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, -0.01, ROOM_D / 2 + 8);
    s.add(street);

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(this.track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      s.add(m);
      return m;
    };

    // Walls (boxes so they have some thickness at the doorway).
    const T = 0.3;
    box(ROOM_W + T * 2, ROOM_H, T, wallMat, 0, ROOM_H / 2, BACK_Z - T / 2);
    box(T, ROOM_H, ROOM_D, wallMat, -SIDE_X - T / 2, ROOM_H / 2, 0);
    box(T, ROOM_H, ROOM_D, wallMat, SIDE_X + T / 2, ROOM_H / 2, 0);
    box(ROOM_W + T * 2, T, ROOM_D + T, ceilMat, 0, ROOM_H + T / 2, 0);
    // Front wall with a wide doorway.
    const DOOR_W = 4.2, DOOR_H = 3.4, FZ = ROOM_D / 2 + T / 2;
    const sideW = (ROOM_W + T * 2 - DOOR_W) / 2;
    box(sideW, ROOM_H, T, wallMat, -(DOOR_W / 2 + sideW / 2), ROOM_H / 2, FZ);
    box(sideW, ROOM_H, T, wallMat, DOOR_W / 2 + sideW / 2, ROOM_H / 2, FZ);
    box(DOOR_W, ROOM_H - DOOR_H, T, wallMat, 0, DOOR_H + (ROOM_H - DOOR_H) / 2, FZ);

    // Thin steel door frame.
    const steel = this.track(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.8, roughness: 0.35 }));
    box(0.06, DOOR_H, T + 0.04, steel, -DOOR_W / 2, DOOR_H / 2, FZ);
    box(0.06, DOOR_H, T + 0.04, steel, DOOR_W / 2, DOOR_H / 2, FZ);
    box(DOOR_W, 0.06, T + 0.04, steel, 0, DOOR_H, FZ);

    // Lit sign above the door, outside.
    const signTex = this.track(
      textTexture(
        [
          { text: "CHOPPERS", font: "900 150px 'Archivo Black', Arial Black, sans-serif", y: 120, spacing: 6 },
          { text: ".LOSTFILES", font: "600 44px Inter, Arial, sans-serif", y: 230, spacing: 30 },
        ],
        1024,
        280
      )
    );
    const signMat = this.track(new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: 0xf2efe8 }));
    const sign = new THREE.Mesh(this.track(new THREE.PlaneGeometry(3.4, 0.93)), signMat);
    sign.position.set(0, DOOR_H + 0.8, FZ + T / 2 + 0.02);
    s.add(sign);
    const porch = new THREE.SpotLight(0xffe6c8, 30, 8, 0.6, 0.8, 1.5);
    porch.position.set(0, ROOM_H + 0.4, FZ + 2.2);
    porch.target.position.set(0, 0, FZ + 1);
    s.add(porch, porch.target);

    // Same logo, quieter, on the back wall inside.
    const backSignMat = this.track(new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: 0x8d8a84 }));
    const backSign = new THREE.Mesh(this.track(new THREE.PlaneGeometry(3.0, 0.82)), backSignMat);
    backSign.position.set(0, 4.05, BACK_Z + 0.01);
    s.add(backSign);

    // Concrete benches.
    const benchTex = this.track(concreteTexture("#77736c", "rgba(0,0,0,A)", 256));
    const benchMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8a867f, map: benchTex, roughness: 0.85 }));
    const b1 = box(1.9, 0.46, 0.7, benchMat, -1.7, 0.23, 0.4);
    const b2 = box(1.2, 0.46, 0.7, benchMat, 2.1, 0.23, 1.3);
    b1.castShadow = b2.castShadow = true;
    b2.rotation.y = 0.35;

    // Two soft washes from the ceiling so the floor and benches read in the dark.
    for (const x of [-3.5, 3.5]) {
      const wash = new THREE.SpotLight(0xffe9cf, 30, 12, 0.9, 1, 1.3);
      wash.position.set(x, ROOM_H - 0.1, 1.2);
      wash.target.position.set(x * 0.6, 0, -0.5);
      s.add(wash, wash.target);
    }
    // Very low fill so the dark corners still read as a room.
    s.add(new THREE.HemisphereLight(0x4a4a52, 0x111111, 0.9));
  }

  private buildSlots() {
    const positions: { pos: THREE.Vector3; normal: THREE.Vector3; ry: number }[] = [];
    // Left wall, from the door towards the back.
    for (let i = 0; i < SIDE_SLOTS; i++) {
      positions.push({ pos: new THREE.Vector3(-SIDE_X + 0.8, RAIL_Y, 1.9 - i * 1.6), normal: new THREE.Vector3(1, 0, 0), ry: Math.PI / 2 });
    }
    // Back wall, left to right.
    const span = 1.62;
    for (let i = 0; i < BACK_SLOTS; i++) {
      positions.push({ pos: new THREE.Vector3((i - (BACK_SLOTS - 1) / 2) * span, RAIL_Y, BACK_Z + 0.8), normal: new THREE.Vector3(0, 0, 1), ry: 0 });
    }
    // Right wall, from the back towards the door.
    for (let i = 0; i < SIDE_SLOTS; i++) {
      positions.push({ pos: new THREE.Vector3(SIDE_X - 0.8, RAIL_Y, 1.9 - (SIDE_SLOTS - 1 - i) * 1.6), normal: new THREE.Vector3(-1, 0, 0), ry: -Math.PI / 2 });
    }

    const chrome = this.track(new THREE.MeshStandardMaterial({ color: 0xbfbfbf, metalness: 1, roughness: 0.22 }));
    const black = this.track(new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.6, roughness: 0.5 }));
    const lampMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff6e8 }));
    const beamTex = this.track(
      canvasTexture(4, 256, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.5, "rgba(255,255,255,0.35)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 4, 256);
      }, false)
    );
    const beamGeo = this.track(new THREE.CylinderGeometry(0.05, 0.6, 1, 32, 1, true));
    beamGeo.translate(0, -0.5, 0);
    const lampGeo = this.track(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 16));
    const discGeo = this.track(new THREE.CircleGeometry(0.06, 16));

    // Rails: one along the back, one on each side wall.
    const rail = (from: THREE.Vector3, to: THREE.Vector3) => {
      const len = from.distanceTo(to);
      const m = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.018, 0.018, len, 12)), chrome);
      m.position.copy(from).add(to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      m.castShadow = true;
      this.scene.add(m);
      for (const end of [from, to]) {
        const rod = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.01, 0.01, ROOM_H - RAIL_Y, 8)), chrome);
        rod.position.set(end.x, (ROOM_H + RAIL_Y) / 2, end.z);
        this.scene.add(rod);
      }
    };
    const halfBack = ((BACK_SLOTS - 1) / 2) * span + 0.75;
    rail(new THREE.Vector3(-halfBack, RAIL_Y, BACK_Z + 0.8), new THREE.Vector3(halfBack, RAIL_Y, BACK_Z + 0.8));
    rail(new THREE.Vector3(-SIDE_X + 0.8, RAIL_Y, 2.65), new THREE.Vector3(-SIDE_X + 0.8, RAIL_Y, 1.9 - (SIDE_SLOTS - 1) * 1.6 - 0.75));
    rail(new THREE.Vector3(SIDE_X - 0.8, RAIL_Y, 2.65), new THREE.Vector3(SIDE_X - 0.8, RAIL_Y, 1.9 - (SIDE_SLOTS - 1) * 1.6 - 0.75));

    for (const p of positions) {
      // Ceiling spotlight a little in front of the garment, aimed at its chest.
      const lampPos = p.pos.clone().addScaledVector(p.normal, 1.5);
      lampPos.y = ROOM_H - 0.12;
      const aim = p.pos.clone().addScaledVector(p.normal, 0.05);
      aim.y = RAIL_Y - 0.8;

      const light = new THREE.SpotLight(LIGHT_COLOR, 0, 11, 0.4, 0.6, 1.2);
      light.position.copy(lampPos);
      light.target.position.copy(aim);
      this.scene.add(light, light.target);

      const lamp = new THREE.Mesh(lampGeo, black);
      lamp.position.copy(lampPos);
      lamp.lookAt(aim);
      lamp.rotateX(Math.PI / 2);
      this.scene.add(lamp);
      const disc = new THREE.Mesh(discGeo, lampMat);
      disc.position.set(0, -0.111, 0);
      disc.rotation.x = Math.PI / 2;
      lamp.add(disc);

      // Faint visible light cone.
      const beamMat = this.track(
        new THREE.MeshBasicMaterial({
          color: LIGHT_COLOR,
          alphaMap: beamTex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beam = new THREE.Mesh(beamGeo, beamMat);
      const len = lampPos.distanceTo(aim) * 1.25;
      beam.scale.set(1, len, 1);
      beam.position.copy(lampPos);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim.clone().sub(lampPos).normalize());
      beam.renderOrder = 10;
      this.scene.add(beam);

      this.slots.push({ ...p, light, beam, lamp: disc, on: 0, onTarget: 0 });
    }
  }

  private buildGarments(outfits: EngineOutfit[]) {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_u, loaded, total) => this.cb.onProgress(loaded / total);
    manager.onLoad = () => {
      this.ready = true;
      this.garments.forEach((g) => this.applySide(g));
      this.cb.onReady();
    };
    const loader = new THREE.TextureLoader(manager);
    const load = (url: string) => {
      const t = loader.load(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return this.track(t);
    };

    const chrome = this.track(new THREE.MeshStandardMaterial({ color: 0xd0d0d0, metalness: 1, roughness: 0.25 }));
    const hookGeo = this.track(new THREE.TorusGeometry(0.045, 0.007, 8, 24, Math.PI * 1.4));
    const neckGeo = this.track(new THREE.CylinderGeometry(0.007, 0.007, 0.08, 8));
    const barGeo = this.track(new THREE.CylinderGeometry(0.012, 0.012, 1, 10));
    const plane = this.track(new THREE.PlaneGeometry(1, 1));

    outfits.forEach((o, i) => {
      const group = new THREE.Group();
      const body = new THREE.Group();
      group.add(body);

      const frontMat = this.track(new THREE.MeshStandardMaterial({ roughness: 0.85, alphaTest: 0.45, transparent: true, side: THREE.FrontSide }));
      const backMat = this.track(new THREE.MeshStandardMaterial({ roughness: 0.85, alphaTest: 0.45, transparent: true, side: THREE.FrontSide }));
      const frontMesh = new THREE.Mesh(plane, frontMat);
      const backMesh = new THREE.Mesh(plane, backMat);
      backMesh.rotation.y = Math.PI;
      frontMesh.position.z = 0.006;
      backMesh.position.z = -0.006;
      for (const m of [frontMesh, backMesh]) {
        m.castShadow = true;
        m.userData.garment = i;
        body.add(m);
      }

      const hanger = new THREE.Group();
      const hook = new THREE.Mesh(hookGeo, chrome);
      hook.position.y = 0.02;
      hook.rotation.z = -0.35;
      const neck = new THREE.Mesh(neckGeo, chrome);
      neck.position.y = -0.06;
      const bar = new THREE.Mesh(barGeo, chrome);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = -0.1;
      bar.name = "bar";
      hanger.add(hook, neck, bar);
      body.add(hanger);

      this.scene.add(group);
      const sides = o.sides.map((sd) => ({ front: load(sd.front), back: sd.back ? load(sd.back) : null }));
      const g: Garment = {
        group, body, frontMesh, backMesh, hanger, frontMat, backMat, sides,
        sideIdx: 0, slot: -1, pos: new THREE.Vector3(0, RAIL_Y + 3, BACK_Z + 0.8), ry: 0,
        vis: 0, visTarget: 0, hover: 0, focus: 0, rot: 0, rotTarget: null, rotVel: 0,
        phase: i * 1.7, h: 1,
      };
      group.visible = false;
      this.garments.push(g);
    });
  }

  /** Puts the chosen side's images on the garment and sizes it to the image. */
  private applySide(g: Garment) {
    const side = g.sides[g.sideIdx] ?? g.sides[0];
    const img = side.front.image as { width: number; height: number } | undefined;
    if (!img?.width) return;
    const aspect = img.width / img.height;
    let w = Math.min(MAX_W, MAX_H * aspect);
    let h = w / aspect;
    if (h > MAX_H) { h = MAX_H; w = h * aspect; }
    g.h = h;

    g.frontMat.map = side.front;
    if (side.back) {
      g.backMat.map = side.back;
      g.backMat.color.set(0xffffff);
    } else {
      // No back photo: show the front mirrored and a little darker, which reads as the inside/back.
      let mirrored = side.front.userData.mirrored as THREE.Texture | undefined;
      if (!mirrored) {
        mirrored = this.track(side.front.clone());
        mirrored.wrapS = THREE.RepeatWrapping;
        mirrored.repeat.x = -1;
        mirrored.offset.x = 1;
        mirrored.needsUpdate = true;
        side.front.userData.mirrored = mirrored;
      }
      g.backMat.map = mirrored;
      g.backMat.color.set(0x5c5c5c);
    }
    g.frontMat.needsUpdate = g.backMat.needsUpdate = true;

    const top = -0.1;
    for (const m of [g.frontMesh, g.backMesh]) {
      m.scale.set(w, h, 1);
      m.position.y = top - h / 2 + 0.02;
    }
    const bar = g.hanger.getObjectByName("bar")!;
    bar.scale.y = Math.min(0.62, w * 0.62);
  }

  /* ---------------- Public API (called from React) ---------------- */

  /** Shows only these outfits (by index), hung in order around the room. */
  setVisible(indices: number[]) {
    const n = indices.length;
    let order: number[];
    if (n <= BACK_SLOTS) {
      // Few pieces: centre them on the back rail.
      const start = SIDE_SLOTS + Math.floor((BACK_SLOTS - n) / 2);
      order = Array.from({ length: n }, (_, i) => start + i);
    } else {
      // Fill the back rail, then share the rest between the two side walls (nearest the back first).
      const rest = Math.min(n - BACK_SLOTS, SIDE_SLOTS * 2);
      const left = Math.ceil(rest / 2), right = rest - left;
      order = [
        ...Array.from({ length: left }, (_, i) => SIDE_SLOTS - left + i),
        ...Array.from({ length: BACK_SLOTS }, (_, i) => SIDE_SLOTS + i),
        ...Array.from({ length: right }, (_, i) => SIDE_SLOTS + BACK_SLOTS + i),
      ];
    }
    const used = new Set<number>();
    this.garments.forEach((g) => (g.visTarget = 0));
    indices.forEach((gi, k) => {
      const g = this.garments[gi];
      const s = order[k];
      if (!g || s === undefined) return;
      g.visTarget = 1;
      g.slot = s;
      used.add(s);
      if (g.vis < 0.02) {
        // Drop in from above instead of sliding across the room.
        g.pos.copy(this.slots[s].pos).setY(RAIL_Y + 1.2);
        g.ry = this.slots[s].ry;
      }
    });
    this.slots.forEach((s, i) => (s.onTarget = used.has(i) ? 1 : 0));
  }

  focus(index: number | null) {
    if (this.focused !== null && this.focused !== index) {
      const prev = this.garments[this.focused];
      if (prev) { prev.rotTarget = 0; prev.rotVel = 0; }
    }
    this.focused = index;
    this.zoomed = false;
    if (index !== null) this.sweep = -1;
    if (index !== null) {
      const g = this.garments[index];
      g.rot = 0;
      g.rotTarget = null;
      g.rotVel = 0;
      this.setFacing(false);
    }
  }

  setSide(index: number, sideIdx: number) {
    const g = this.garments[index];
    if (!g || g.sideIdx === sideIdx) return;
    g.sideIdx = sideIdx;
    // Quick spin so the switch feels physical.
    g.rotVel = 0;
    g.rotTarget = Math.round(g.rot / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2;
    window.setTimeout(() => this.applySide(g), this.opts.reducedMotion ? 0 : 180);
  }

  setBack(back: boolean) {
    if (this.focused === null) return;
    const g = this.garments[this.focused];
    const base = Math.round((g.rot - (back ? Math.PI : 0)) / (Math.PI * 2)) * Math.PI * 2;
    g.rotTarget = base + (back ? Math.PI : 0);
    g.rotVel = 0;
    this.setFacing(back);
  }

  setZoom(z: boolean) {
    this.zoomed = z;
  }

  skipIntro() {
    this.introUntil = 0;
    this.camSpeed = 100;
    requestAnimationFrame(() => (this.camSpeed = this.opts.reducedMotion ? 100 : 3.2));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    this.canvas.removeEventListener("pointerleave", this.onLeave);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
  }

  /* ---------------- Input ---------------- */

  private setFacing(back: boolean) {
    if (back === this.facingBack) return;
    this.facingBack = back;
    this.cb.onFacing(back);
  }

  private pick(clientX: number, clientY: number): number | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = this.garments.filter((g) => g.group.visible && g.vis > 0.5).flatMap((g) => [g.frontMesh, g.backMesh]);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    return hit ? (hit.object.userData.garment as number) : null;
  }

  private onDown = (e: PointerEvent) => {
    if (this.pointer) return;
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, moved: false, t: performance.now() };
    this.sweep = -1;
    if (this.focused !== null) {
      const g = this.garments[this.focused];
      g.rotTarget = null;
      g.rotVel = 0;
    }
  };

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    this.parallax.set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);

    const p = this.pointer;
    if (p && p.id === e.pointerId) {
      const dx = e.clientX - p.lastX;
      p.lastX = e.clientX;
      if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) {
        p.moved = true;
        this.setHover(null, 0, 0);
      }
      if (p.moved) {
        if (this.focused !== null) {
          const g = this.garments[this.focused];
          const d = (dx / r.width) * Math.PI * 2.2;
          g.rot += d;
          g.rotVel = d;
        } else {
          this.panTarget = THREE.MathUtils.clamp(this.panTarget - (dx / r.width) * 2.2, -1, 1);
        }
      }
      return;
    }
    if (e.pointerType === "mouse" && this.ready && e.target === this.canvas) {
      this.setHover(this.focused === null ? this.pick(e.clientX, e.clientY) : null, e.clientX, e.clientY);
    }
  };

  private onUp = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId) return;
    this.pointer = null;
    if (p.moved || !this.ready) return;
    if (performance.now() < this.introUntil) this.skipIntro();
    const hit = this.pick(e.clientX, e.clientY);
    if (hit !== null && hit !== this.focused) this.cb.onPick(hit);
    else if (hit === null && this.focused !== null) this.cb.onPick(null);
  };

  private onLeave = () => this.setHover(null, 0, 0);

  private onWheel = (e: WheelEvent) => {
    if (this.focused !== null) return;
    e.preventDefault();
    this.sweep = -1;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    this.panTarget = THREE.MathUtils.clamp(this.panTarget + d * 0.0016, -1, 1);
  };

  private setHover(i: number | null, x: number, y: number) {
    if (i !== this.hovered || i !== null) this.cb.onHover(i, x, y);
    this.hovered = i;
    this.canvas.style.cursor = i !== null ? "pointer" : this.focused !== null ? "grab" : "default";
  }

  /* ---------------- Frame loop ---------------- */

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 0.9;
    this.camera.fov = this.portrait ? 64 : 56;
    this.camera.updateProjectionMatrix();
  }

  private tick = () => {
    this.raf = requestAnimationFrame(this.tick);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    const now = performance.now();
    const motion = this.opts.reducedMotion ? 0 : 1;
    if (this.introUntil && now > this.introUntil && this.camSpeed < 3) this.camSpeed = this.opts.reducedMotion ? 100 : 3.2;

    // Slots: lights and beams fade in/out with their garment.
    const focusSlot = this.focused !== null ? this.garments[this.focused].slot : -1;
    for (let si = 0; si < this.slots.length; si++) {
      const s = this.slots[si];
      // While a piece is open, the other spotlights dim so it owns the room.
      const dim = focusSlot >= 0 && si !== focusSlot ? 0.3 : 1;
      s.on = damp(s.on, this.ready ? s.onTarget * dim : 0, 3, dt);
      s.light.intensity = s.on * 34;
      (s.beam.material as THREE.MeshBasicMaterial).opacity = s.on * 0.035;
      (s.lamp.material as THREE.MeshBasicMaterial).color.setScalar(0.2 + s.on * 0.8);
    }

    // Garments.
    for (let i = 0; i < this.garments.length; i++) {
      const g = this.garments[i];
      const slot = this.slots[g.slot];
      g.vis = damp(g.vis, this.ready ? g.visTarget : 0, 4, dt);
      g.group.visible = g.vis > 0.01;
      if (!g.group.visible || !slot) continue;
      const isFocus = this.focused === i;
      g.focus = damp(g.focus, isFocus ? 1 : 0, 4, dt);
      g.hover = damp(g.hover, this.hovered === i ? 1 : 0, 8, dt);

      const fall = (1 - g.visTarget) * 0.9; // hidden pieces lift away
      const target = slot.pos.clone();
      target.y += fall;
      g.pos.x = damp(g.pos.x, target.x, 3.5, dt);
      g.pos.y = damp(g.pos.y, target.y, 3.5, dt);
      g.pos.z = damp(g.pos.z, target.z, 3.5, dt);
      g.ry = damp(g.ry, slot.ry, 3.5, dt);
      g.group.position.copy(g.pos);
      g.group.rotation.y = g.ry;

      // Pull off the rail towards the viewer when focused or hovered.
      g.body.position.z = g.focus * PULL + g.hover * 0.16;
      g.body.position.y = g.focus * (1.95 - RAIL_Y + 0.08 + g.h / 2);
      g.body.scale.setScalar(1 + g.focus * 0.06);
      g.hanger.visible = true;

      if (isFocus) {
        if (!this.pointer) {
          if (g.rotTarget !== null) {
            g.rot = damp(g.rot, g.rotTarget, 6, dt);
            if (Math.abs(g.rot - g.rotTarget) < 0.002) { g.rot = g.rotTarget; g.rotTarget = null; }
          } else {
            g.rot += g.rotVel;
            g.rotVel *= Math.pow(0.04, dt);
            // Once the spin slows down, settle on the nearest face (front or back) instead of stopping edge-on.
            if (Math.abs(g.rotVel) < 0.006) {
              g.rotVel = 0;
              g.rotTarget = Math.round(g.rot / Math.PI) * Math.PI;
            }
          }
        }
        this.setFacing(Math.cos(g.rot) < 0);
      } else {
        g.rot = damp(g.rot, g.rotTarget ?? 0, 4, dt);
      }
      const sway = motion * (Math.sin(t * 0.6 + g.phase) * 0.035 * (1 - g.focus) + g.hover * Math.sin(t * 2.2) * 0.05);
      g.body.rotation.y = g.rot + sway;
      g.body.rotation.z = motion * Math.sin(t * 0.8 + g.phase * 1.3) * 0.012 * (1 - g.focus);

      for (const m of [g.frontMat, g.backMat]) {
        m.opacity = g.vis;
        m.emissive.setScalar(g.hover * 0.06);
      }
    }

    // Key light follows the focused garment and throws its shadow on the wall.
    let keyOn = 0;
    if (this.focused !== null) {
      const g = this.garments[this.focused];
      const slot = this.slots[g.slot];
      if (slot) {
        const center = new THREE.Vector3();
        g.frontMesh.getWorldPosition(center);
        const kp = center.clone().addScaledVector(slot.normal, 2.6);
        kp.y = ROOM_H - 0.3;
        const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), slot.normal);
        kp.addScaledVector(side, -0.9);
        this.keyLight.position.copy(kp);
        this.keyLight.target.position.copy(center);
        keyOn = 1;
      }
    }
    this.keyLight.intensity = damp(this.keyLight.intensity, keyOn * 30, 3, dt);

    this.updateCamera(dt, t, motion);
    this.renderer.render(this.scene, this.camera);
  };

  private updateCamera(dt: number, t: number, motion: number) {
    const wantPos = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);

    if (!this.ready) {
      wantPos.set(0, 1.75, ROOM_D / 2 + 9);
      wantLook.set(0, 1.9, 0);
    } else if (this.focused !== null && this.slots[this.garments[this.focused].slot]) {
      const g = this.garments[this.focused];
      const slot = this.slots[g.slot];
      const center = slot.pos.clone().addScaledVector(slot.normal, PULL);
      center.y = 1.95;
      // Distance that fits the garment height (and width on narrow screens).
      const fitH = (MAX_H * 0.62) / Math.tan(fovRad / 2);
      const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * this.camera.aspect);
      const fitW = (MAX_W * 0.72) / Math.tan(hFov / 2);
      let dist = Math.max(fitH, fitW) * 1.05;
      if (this.zoomed) dist *= 0.5;
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), slot.normal);
      // On wide screens, keep the garment right of centre to leave room for the info panel.
      const shift = this.portrait ? 0 : -Math.tan(hFov / 2) * dist * 0.22;
      const down = this.portrait && !this.zoomed ? -0.32 : 0;
      wantLook.copy(center).addScaledVector(right, shift);
      wantLook.y += down;
      wantPos.copy(wantLook).addScaledVector(slot.normal, dist);
      wantPos.y += 0.05;
    } else {
      // After the walk-in, glance left and right once so the side walls are discovered.
      if (this.sweep >= 0 && !this.opts.reducedMotion && performance.now() > this.introUntil) {
        this.sweep += dt;
        const ph = Math.min(1, this.sweep / 7.5);
        this.panTarget = -Math.sin(ph * Math.PI * 2) * 0.85;
        if (ph >= 1) { this.sweep = -1; this.panTarget = 0; }
      }
      this.pan = damp(this.pan, this.panTarget, 3, dt);
      const px = motion * this.parallax.x, py = motion * this.parallax.y;
      const truck = this.portrait ? 4.2 : 1.6;
      const yaw = this.pan * (this.portrait ? 0.45 : 0.6) - px * 0.04;
      wantPos.set(this.pan * truck + px * 0.25, 1.7 - py * 0.08, this.portrait ? 1.4 : 3.0);
      const dir = new THREE.Vector3(Math.sin(yaw), -0.03, -Math.cos(yaw));
      wantLook.copy(wantPos).addScaledVector(dir, 6);
      wantLook.y = (this.portrait ? 1.5 : 1.65) - py * 0.1;
      wantPos.y += motion * Math.sin(t * 0.4) * 0.015;
    }

    const sp = this.camSpeed;
    this.camPos.x = damp(this.camPos.x, wantPos.x, sp, dt);
    this.camPos.y = damp(this.camPos.y, wantPos.y, sp, dt);
    this.camPos.z = damp(this.camPos.z, wantPos.z, sp * (this.ready && this.introUntil && performance.now() < this.introUntil ? 0.7 : 1), dt);
    this.camLook.x = damp(this.camLook.x, wantLook.x, sp * 1.1, dt);
    this.camLook.y = damp(this.camLook.y, wantLook.y, sp * 1.1, dt);
    this.camLook.z = damp(this.camLook.z, wantLook.z, sp * 1.1, dt);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}
