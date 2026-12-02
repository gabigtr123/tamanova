import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PROPS } from '../../engine/catalog';
import { getMood } from '../../engine/simulation';
import { getSkyPalette } from '../../engine/time';
import type {
  CompanionState,
  FoodItem,
  PlaydateVisitor,
  PropId,
  RoomThemeId,
} from '../../engine/types';
import { getBreathingPhase } from '../../engine/wellness';
import { CompanionRig3D } from './companion3d';
import { createPlushMaterial, getRugTextures } from './materials';
import { createProp3D, type Prop3DHandle } from './props3d';

interface RoomStyle {
  bg: string;
  floor: string;
  showRug: boolean;
  showArch: boolean;
  archColor: string;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  moteColor: string;
}

const ROOM_STYLES: Record<RoomThemeId, RoomStyle> = {
  studio: {
    bg: '#EDE4D6',
    floor: '#E3D5C1',
    showRug: true,
    showArch: true,
    archColor: '#DCE8F5',
    keyColor: '#FFF4E0',
    keyIntensity: 2.35,
    rimColor: '#FFDDB3',
    rimIntensity: 1.15,
    hemiSky: '#FFF8ED',
    hemiGround: '#CBB69C',
    hemiIntensity: 1.05,
    moteColor: '#FFF6D8',
  },
  oled: {
    bg: '#040406',
    floor: '#040406',
    showRug: false,
    showArch: false,
    archColor: '#040406',
    keyColor: '#FFF7EC',
    keyIntensity: 2.8,
    rimColor: '#9E8CFF',
    rimIntensity: 2.1,
    hemiSky: '#F0EEFF',
    hemiGround: '#1E1A2A',
    hemiIntensity: 0.72,
    moteColor: '#C5B8FF',
  },
  sakura: {
    bg: '#F3E1E5',
    floor: '#E9D3D7',
    showRug: true,
    showArch: true,
    archColor: '#FCEBF0',
    keyColor: '#FFF0F3',
    keyIntensity: 2.25,
    rimColor: '#FFB8CD',
    rimIntensity: 1.3,
    hemiSky: '#FFF2F6',
    hemiGround: '#C9A8B0',
    hemiIntensity: 1.05,
    moteColor: '#F5A6BE',
  },
  observatory: {
    bg: '#10182C',
    floor: '#16213A',
    showRug: true,
    showArch: true,
    archColor: '#1E3156',
    keyColor: '#DCEBFF',
    keyIntensity: 2.1,
    rimColor: '#7BE3D4',
    rimIntensity: 1.75,
    hemiSky: '#8AAEE8',
    hemiGround: '#161C2E',
    hemiIntensity: 0.85,
    moteColor: '#FFE89E',
  },
  terrarium: {
    bg: '#DCE5DA',
    floor: '#CAD6C7',
    showRug: true,
    showArch: true,
    archColor: '#EAF4E8',
    keyColor: '#FFF9E8',
    keyIntensity: 2.25,
    rimColor: '#A8E0B6',
    rimIntensity: 1.25,
    hemiSky: '#F2FAF0',
    hemiGround: '#9FB39E',
    hemiIntensity: 1.05,
    moteColor: '#F6E394',
  },
};

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'star' | 'bubble' | 'crumb';
}

interface AmbientMote3D {
  mesh: THREE.Mesh;
  speed: number;
  phase: number;
  baseX: number;
}

interface ToyBall3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  bouncesLeft: number;
}

export class SanctuaryStage3D {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly stageGroup = new THREE.Group();

  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly shadowFloorMesh: THREE.Mesh;
  private readonly rugMesh: THREE.Mesh;
  private readonly archGroup = new THREE.Group();
  private readonly archPaneMat: THREE.MeshBasicMaterial;

  private readonly companion: CompanionRig3D;
  private visitorRig: CompanionRig3D | null = null;
  private visitorSpecies: string | null = null;

  private readonly propHandles = new Map<PropId, Prop3DHandle>();
  private readonly messGroup = new THREE.Group();
  private readonly breathingGroup = new THREE.Group();
  private readonly breathOuterRing: THREE.Mesh;
  private readonly breathInnerRing: THREE.Mesh;

  private readonly ambientMotes: AmbientMote3D[] = [];
  private readonly rainLines: THREE.Mesh[] = [];
  private readonly particles: Particle3D[] = [];
  private toyBall: ToyBall3D | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly pmremGen: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;

  private currentRoom: RoomThemeId | null = null;
  private lastMessSignature = '';
  private orbitYaw = 0;
  private targetOrbitYaw = 0;

  constructor(canvas: HTMLCanvasElement, initialState: CompanionState) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 412 / 820, 0.1, 40);
    this.camera.position.set(0, 1.85, 7.6);
    this.camera.lookAt(0, 1.18, 0);

    // Subtle studio softbox reflection environment for sparkling eyes & plush sheen
    this.pmremGen = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGen.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.48;

    this.scene.add(this.stageGroup);

    // 3-Point Studio Pixar Lighting
    this.hemiLight = new THREE.HemisphereLight('#FFF8ED', '#CBB69C', 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFF4E0', 2.35);
    this.keyLight.position.set(2.4, 4.6, 3.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.8;
    this.keyLight.shadow.camera.right = 2.8;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -1.5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 4;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#FFDDB3', 1.15);
    this.rimLight.position.set(-2.8, 3.2, -3.2);
    this.scene.add(this.rimLight);

    // Studio Floor + Soft Shadow Catcher
    this.floorMat = new THREE.MeshStandardMaterial({
      color: '#E3D5C1',
      roughness: 0.92,
      metalness: 0.0,
    });
    this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(14, 48), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.stageGroup.add(this.floorMesh);

    this.shadowFloorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.ShadowMaterial({ opacity: 0.28 })
    );
    this.shadowFloorMesh.rotation.x = -Math.PI / 2;
    this.shadowFloorMesh.position.y = 0.002;
    this.shadowFloorMesh.receiveShadow = true;
    this.stageGroup.add(this.shadowFloorMesh);

    // Woven Braided Studio Rug
    const rugTex = getRugTextures();
    this.rugMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.5, 0.024, 48),
      new THREE.MeshStandardMaterial({
        map: rugTex.map,
        bumpMap: rugTex.bumpMap,
        bumpScale: 0.015,
        roughness: 0.95,
      })
    );
    this.rugMesh.position.y = 0.012;
    this.rugMesh.receiveShadow = true;
    this.stageGroup.add(this.rugMesh);

    // Minimalist Architectural Arched Window Backdrop (visible in bright loft/sakura/observatory/terrarium)
    this.archPaneMat = new THREE.MeshBasicMaterial({ color: '#DCE8F5' });
    const archFrameMat = createPlushMaterial('#DFD2C0', { roughness: 0.85, bumpScale: 0.004 });
    const archRect = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.2), this.archPaneMat);
    archRect.position.set(0, 1.5, -2.55);
    this.archGroup.add(archRect);

    const archTop = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), this.archPaneMat);
    archTop.position.set(0, 2.6, -2.55);
    this.archGroup.add(archTop);

    // Subtle mullions & sill
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 3.25, 0.06), archFrameMat);
    mullionV.position.set(0, 2.02, -2.5);
    this.archGroup.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.055, 0.06), archFrameMat);
    mullionH.position.set(0, 1.85, -2.5);
    this.archGroup.add(mullionH);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 0.24), archFrameMat);
    sill.position.set(0, 0.42, -2.44);
    this.archGroup.add(sill);
    this.stageGroup.add(this.archGroup);

    // Guided 4-4-4 Breathing Luminous 3D Rings
    this.breathOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.025, 16, 64),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 })
    );
    this.breathInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.018, 16, 64),
      new THREE.MeshBasicMaterial({ color: '#86CEB2', transparent: true, opacity: 0.58 })
    );
    this.breathingGroup.add(this.breathOuterRing, this.breathInnerRing);
    this.breathingGroup.position.set(0, 1.05, -0.55);
    this.breathingGroup.visible = false;
    this.stageGroup.add(this.breathingGroup);

    // Floor Messes container
    this.stageGroup.add(this.messGroup);

    // Ambient floating dust / sakura / star motes
    const moteGeo = new THREE.SphereGeometry(0.025, 8, 8);
    for (let i = 0; i < 24; i += 1) {
      const m = new THREE.Mesh(
        moteGeo,
        new THREE.MeshBasicMaterial({ color: '#FFF6D8', transparent: true, opacity: 0.55 })
      );
      const bx = (Math.random() - 0.5) * 4.2;
      m.position.set(bx, 0.3 + Math.random() * 2.8, (Math.random() - 0.5) * 2.4 - 0.4);
      this.stageGroup.add(m);
      this.ambientMotes.push({
        mesh: m,
        speed: 0.14 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
        baseX: bx,
      });
    }

    // 3D Rain streaks (visible when weather is rain!)
    const rainGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.28, 6);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#C8E4FF',
      transparent: true,
      opacity: 0.48,
    });
    for (let i = 0; i < 32; i += 1) {
      const drop = new THREE.Mesh(rainGeo, rainMat);
      drop.position.set(
        (Math.random() - 0.5) * 4.5,
        Math.random() * 3.8,
        (Math.random() - 0.5) * 2.6
      );
      drop.rotation.z = 0.1;
      drop.visible = false;
      this.stageGroup.add(drop);
      this.rainLines.push(drop);
    }

    // Main Companion 3D Rig
    this.companion = new CompanionRig3D(initialState.species);
    this.stageGroup.add(this.companion.root);

    this.applyRoomTheme(initialState.activeRoom, initialState.isSleeping);
  }

  public resize(width: number, height: number): void {
    const safeW = Math.max(240, Math.round(width));
    const safeH = Math.max(360, Math.round(height));
    this.renderer.setSize(safeW, safeH, false);
    this.camera.aspect = safeW / safeH;
    // Slightly widen FOV on narrow phones so duo playdates fit comfortably
    this.camera.fov = safeW / safeH < 0.52 ? 36 : 33;
    this.camera.updateProjectionMatrix();
  }

  public addOrbitDrag(deltaX: number): void {
    this.targetOrbitYaw = Math.max(-0.68, Math.min(0.68, this.targetOrbitYaw + deltaX * 0.006));
  }

  public releaseOrbitDrag(): void {
    this.targetOrbitYaw = 0;
  }

  public applyRoomTheme(room: RoomThemeId, isSleeping: boolean): void {
    const style = ROOM_STYLES[room];
    const sky = getSkyPalette(new Date(), isSleeping);
    const sleepDim = isSleeping && room !== 'oled' ? 0.52 : 1;
    const duskMix = !isSleeping && sky.phase === 'dusk' && room === 'studio' ? 0.16 : 0;

    const bgColor = new THREE.Color(style.bg);
    if (duskMix > 0) bgColor.lerp(new THREE.Color('#E8AD89'), duskMix);
    if (isSleeping && room !== 'oled') bgColor.lerp(new THREE.Color('#131A2C'), 0.58);
    this.scene.background = bgColor;
    this.scene.fog = room === 'oled' ? null : new THREE.FogExp2(bgColor.getHex(), 0.055);

    this.floorMesh.visible = room !== 'oled';
    this.floorMat.color.set(style.floor);
    if (isSleeping && room !== 'oled') this.floorMat.color.lerp(new THREE.Color('#182033'), 0.55);

    this.rugMesh.visible = style.showRug;
    this.archGroup.visible = style.showArch;
    this.archPaneMat.color.set(
      isSleeping
        ? '#1D2944'
        : sky.phase === 'dusk' && room === 'studio'
          ? '#F3C7A6'
          : style.archColor
    );

    this.keyLight.color.set(style.keyColor);
    this.keyLight.intensity = style.keyIntensity * sleepDim;
    this.rimLight.color.set(style.rimColor);
    this.rimLight.intensity = style.rimIntensity * (isSleeping ? 0.7 : 1);
    this.hemiLight.color.set(style.hemiSky);
    this.hemiLight.groundColor.set(style.hemiGround);
    this.hemiLight.intensity = style.hemiIntensity * sleepDim;

    for (const m of this.ambientMotes) {
      (m.mesh.material as THREE.MeshBasicMaterial).color.set(style.moteColor);
    }

    this.currentRoom = room;
  }

  public syncProps(activeProps: PropId[], hasVisitor: boolean): void {
    // Remove props no longer active
    for (const [id, handle] of this.propHandles.entries()) {
      if (!activeProps.includes(id)) {
        this.stageGroup.remove(handle.group);
        this.propHandles.delete(id);
      }
    }
    // Add & position active props cleanly on left/right sides of rug
    for (const propId of activeProps) {
      let handle = this.propHandles.get(propId);
      if (!handle) {
        handle = createProp3D(propId);
        this.stageGroup.add(handle.group);
        this.propHandles.set(propId, handle);
      }
      const meta = PROPS.find((p) => p.id === propId);
      const isLeft = (meta?.xRatio ?? 0.2) < 0.5;
      const xPos = isLeft ? (hasVisitor ? -1.38 : -0.98) : hasVisitor ? 1.38 : 0.98;
      handle.group.position.set(xPos, 0.022, 0.26);
      handle.group.rotation.y = isLeft ? 0.35 : -0.35;
    }
  }

  public syncMesses(messes: CompanionState['messes']): void {
    const sig = messes.map((m) => m.id).join(',');
    if (sig === this.lastMessSignature) return;
    this.lastMessSignature = sig;

    while (this.messGroup.children.length > 0) {
      this.messGroup.remove(this.messGroup.children[0]!);
    }

    const mat = createPlushMaterial('#8C6A4D', { roughness: 0.88 });
    for (const mess of messes) {
      const g = new THREE.Group();
      g.userData = { isMess: true };
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), mat);
      b1.scale.set(1.2, 0.6, 1.2);
      b1.position.y = 0.05;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), mat);
      b2.position.y = 0.12;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), mat);
      b3.position.y = 0.19;
      g.add(b1, b2, b3);
      g.position.set((mess.xRatio - 0.5) * 2.4, 0.02, 0.65);
      this.messGroup.add(g);
    }
  }

  public setVisitor(visitor: PlaydateVisitor | null): void {
    if (!visitor) {
      if (this.visitorRig) {
        this.stageGroup.remove(this.visitorRig.root);
        this.visitorRig = null;
        this.visitorSpecies = null;
      }
      return;
    }
    if (!this.visitorRig || this.visitorSpecies !== visitor.species) {
      if (this.visitorRig) this.stageGroup.remove(this.visitorRig.root);
      this.visitorRig = new CompanionRig3D(visitor.species);
      this.visitorSpecies = visitor.species;
      this.stageGroup.add(this.visitorRig.root);
    }
  }

  public spawnToyBall(): void {
    if (this.toyBall) {
      this.stageGroup.remove(this.toyBall.mesh);
    }
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 22, 18),
      new THREE.MeshPhysicalMaterial({
        color: '#E86A4A',
        roughness: 0.25,
        clearcoat: 0.7,
      })
    );
    mesh.castShadow = true;
    mesh.position.set((Math.random() - 0.5) * 1.4, 2.2, 0.75);
    this.stageGroup.add(mesh);
    this.toyBall = {
      mesh,
      vx: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.7),
      vy: 0.5,
      vz: 0,
      bouncesLeft: 8,
    };
  }

  public spawnBurst(
    worldX: number,
    worldY: number,
    kind: Particle3D['kind'],
    colorHex: string,
    count: number
  ): void {
    const geo =
      kind === 'star'
        ? new THREE.OctahedronGeometry(0.065, 0)
        : kind === 'bubble'
          ? new THREE.SphereGeometry(0.075, 14, 12)
          : new THREE.SphereGeometry(0.06, 12, 10);

    for (let i = 0; i < count; i += 1) {
      const mat =
        kind === 'bubble'
          ? new THREE.MeshPhysicalMaterial({
              color: colorHex,
              roughness: 0.08,
              transparent: true,
              opacity: 0.62,
              clearcoat: 1,
            })
          : new THREE.MeshStandardMaterial({
              color: colorHex,
              emissive: colorHex,
              emissiveIntensity: 0.35,
              roughness: 0.35,
              transparent: true,
              opacity: 0.95,
            });
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 0.7 + Math.random() * 1.1;
      mesh.position.set(
        worldX + (Math.random() - 0.5) * 0.3,
        worldY + (Math.random() - 0.5) * 0.2,
        0.35 + (Math.random() - 0.5) * 0.3
      );
      this.stageGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 0.9 + Math.random() * 1.1,
        vz: Math.sin(angle) * speed * 0.45,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.55,
        kind,
      });
    }
  }

  public hitTest(
    normX: number,
    normY: number
  ):
    | { kind: 'ball' }
    | { kind: 'mess' }
    | { kind: 'prop'; propId: PropId }
    | { kind: 'visitor' }
    | { kind: 'companion' }
    | { kind: 'none' } {
    this.ndc.set(normX * 2 - 1, -(normY * 2 - 1));
    this.raycaster.setFromCamera(this.ndc, this.camera);

    if (this.toyBall) {
      const ballHits = this.raycaster.intersectObject(this.toyBall.mesh, false);
      if (ballHits.length > 0) return { kind: 'ball' };
    }

    if (this.messGroup.children.length > 0) {
      const messHits = this.raycaster.intersectObjects(this.messGroup.children, true);
      if (messHits.length > 0) return { kind: 'mess' };
    }

    for (const [propId, handle] of this.propHandles.entries()) {
      const propHits = this.raycaster.intersectObject(handle.group, true);
      if (propHits.length > 0) return { kind: 'prop', propId };
    }

    if (this.visitorRig) {
      const vHits = this.raycaster.intersectObject(this.visitorRig.root, true);
      if (vHits.length > 0) return { kind: 'visitor' };
    }

    const petHits = this.raycaster.intersectObject(this.companion.root, true);
    if (petHits.length > 0) return { kind: 'companion' };

    return { kind: 'none' };
  }

  public kickBall(): void {
    if (!this.toyBall) return;
    this.toyBall.vy = 3.2;
    this.toyBall.vx = (Math.random() - 0.5) * 2.4;
    this.toyBall.bouncesLeft = Math.min(8, this.toyBall.bouncesLeft + 2);
  }

  public updateAndRender(params: {
    state: CompanionState;
    visitor: PlaydateVisitor | null;
    dt: number;
    timeSec: number;
    petWorldX: number;
    lookX: number;
    lookY: number;
    bounceY: number;
    visitorBounceY: number;
    squashX: number;
    squashY: number;
    spinBoost: number;
    eatingPhase: number;
    waveBoost: number;
    isFocusing: boolean;
    isBreathing: boolean;
    breathingStartSec: number;
    isRaining: boolean;
    propPulse: Partial<Record<PropId, number>>;
    draggedFood: { food: FoodItem; normX: number; normY: number } | null;
    onBallPetHit: () => void;
  }): void {
    const { state, visitor, dt, timeSec } = params;

    // Sync room lighting & theme dynamically
    if (this.currentRoom !== state.activeRoom || Math.floor(timeSec) % 5 === 0) {
      this.applyRoomTheme(state.activeRoom, state.isSleeping);
    }

    this.companion.setSpecies(state.species);
    this.setVisitor(visitor);
    this.syncProps(state.activeProps, visitor !== null);
    this.syncMesses(state.messes);

    // Smooth interactive 3D orbit peek with gentle spring return
    this.orbitYaw += (this.targetOrbitYaw - this.orbitYaw) * Math.min(1, dt * 7);
    this.stageGroup.rotation.y = this.orbitYaw;

    // Update props
    for (const [id, handle] of this.propHandles.entries()) {
      handle.update(timeSec, params.propPulse[id] ?? 0);
    }

    // Guided 4-4-4 Breathing 3D Halo
    let breathSquashX = params.squashX;
    let breathSquashY = params.squashY;
    if (params.isBreathing) {
      const frame = getBreathingPhase(timeSec - params.breathingStartSec);
      const ringScale = 0.72 + frame.progress * 0.42;
      this.breathingGroup.visible = true;
      this.breathOuterRing.scale.set(ringScale, ringScale, 1);
      this.breathInnerRing.scale.set(ringScale * 0.94, ringScale * 0.94, 1);
      this.breathingGroup.rotation.z = timeSec * 0.15;
      breathSquashX *= 0.96 + frame.progress * 0.08;
      breathSquashY *= 0.96 + frame.progress * 0.08;
    } else {
      this.breathingGroup.visible = false;
    }

    // Smoothly frame solo vs duo playdate & rain umbrella without ever cropping edges
    const desiredZ = visitor ? 8.7 : params.isRaining ? 8.1 : 7.55;
    this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, dt * 5);
    this.camera.lookAt(0, 1.18, 0);

    // Companion placement & scale (side-by-side during playdates!)
    const targetPetX = visitor ? -0.66 : params.petWorldX;
    const petScale = visitor ? 0.84 : 1.0;
    this.companion.root.position.set(targetPetX, 0.02, 0);
    this.companion.root.scale.setScalar(petScale);
    this.companion.root.rotation.y = visitor ? 0.24 : 0;

    const mood = getMood(state);
    this.companion.update({
      mood,
      accessory: state.activeAccessory,
      timeSec,
      dt,
      eggWarmth: state.eggWarmth,
      lookX: params.draggedFood ? (params.draggedFood.normX - 0.5) * 2 : params.lookX,
      lookY: params.draggedFood ? -(params.draggedFood.normY - 0.5) * 2 : params.lookY,
      bounceY: params.bounceY,
      squashX: breathSquashX,
      squashY: breathSquashY,
      eatingPhase: params.eatingPhase,
      spinBoost: params.spinBoost,
      isFocusing: params.isFocusing,
      isRaining: params.isRaining,
      isPlaydate: visitor !== null,
      waveBoost: params.waveBoost,
    });

    if (this.visitorRig && visitor) {
      this.visitorRig.root.position.set(0.64, 0.02, 0);
      this.visitorRig.root.scale.setScalar(0.88);
      this.visitorRig.root.rotation.y = -0.26;
      this.visitorRig.update({
        mood: 'happy',
        accessory: visitor.accessory,
        timeSec: timeSec + 1.1,
        dt,
        eggWarmth: 100,
        lookX: -0.35 + params.lookX * 0.35,
        lookY: params.lookY * 0.35,
        bounceY: params.visitorBounceY,
        squashX: 1,
        squashY: 1,
        eatingPhase: 0,
        spinBoost: 0,
        isFocusing: false,
        isRaining: params.isRaining,
        isPlaydate: true,
        waveBoost: 0.5,
      });
    }

    // Update 3D Toy Ball physics
    if (this.toyBall) {
      const b = this.toyBall;
      b.vy -= 6.8 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.rotation.z -= b.vx * dt * 2.5;

      if (b.mesh.position.x < -1.55) {
        b.mesh.position.x = -1.55;
        b.vx = Math.abs(b.vx) * 0.85;
      } else if (b.mesh.position.x > 1.55) {
        b.mesh.position.x = 1.55;
        b.vx = -Math.abs(b.vx) * 0.85;
      }

      if (b.mesh.position.y < 0.2) {
        b.mesh.position.y = 0.2;
        b.vy = Math.abs(b.vy) * 0.72;
        b.vx *= 0.92;
        b.bouncesLeft -= 1;
      }

      const distToPet = Math.hypot(
        b.mesh.position.x - this.companion.root.position.x,
        b.mesh.position.y - 0.8
      );
      if (distToPet < 0.75 && b.vy < 0 && !state.isSleeping && state.stage !== 'egg') {
        b.vy = 3.4;
        b.vx = (Math.random() > 0.5 ? 1 : -1) * (1.3 + Math.random() * 0.8);
        this.spawnBurst(b.mesh.position.x, b.mesh.position.y, 'star', '#F4C44E', 6);
        params.onBallPetHit();
      }

      if (b.bouncesLeft <= 0 && Math.abs(b.vy) < 0.35) {
        this.stageGroup.remove(b.mesh);
        this.toyBall = null;
      }
    }

    // Update ambient floating motes
    for (const m of this.ambientMotes) {
      m.mesh.position.y -= m.speed * dt;
      m.mesh.position.x = m.baseX + Math.sin(timeSec * 0.9 + m.phase) * 0.22;
      if (m.mesh.position.y < 0.08) {
        m.mesh.position.y = 3.1;
      }
    }

    // Update 3D Rain streaks
    for (const drop of this.rainLines) {
      drop.visible = params.isRaining;
      if (params.isRaining) {
        drop.position.y -= 5.8 * dt;
        drop.position.x -= 0.55 * dt;
        if (drop.position.y < 0.05) {
          drop.position.y = 3.4 + Math.random() * 0.6;
          drop.position.x = (Math.random() - 0.5) * 4.5;
        }
      }
    }

    // Update 3D particle bursts
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.stageGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.kind === 'crumb') p.vy -= 3.2 * dt;
      else if (p.kind === 'bubble') p.vy += 0.35 * dt;
      else p.vy -= 0.8 * dt;

      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      (p.mesh.material as THREE.Material).opacity = alpha;
      p.mesh.rotation.y += dt * 4;
      p.mesh.scale.setScalar(0.5 + alpha * 0.6);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.envRT.dispose();
    this.pmremGen.dispose();
    this.renderer.dispose();
  }
}
