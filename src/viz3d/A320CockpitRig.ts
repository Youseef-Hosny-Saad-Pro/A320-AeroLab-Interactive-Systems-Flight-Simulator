import * as THREE from 'three';
import type { AircraftState, FlapConfigId } from '../core/types/aircraft';
import { computeEfisTelemetry } from '../sim/avionics/efis';

export type CockpitControlId =
  | 'ovhd-bat1'
  | 'ovhd-bat2'
  | 'ovhd-extpwr'
  | 'ovhd-gen1'
  | 'ovhd-gen2'
  | 'ovhd-apugen'
  | 'ovhd-bustie'
  | 'ovhd-fuel-l1'
  | 'ovhd-fuel-l2'
  | 'ovhd-fuel-c1'
  | 'ovhd-fuel-c2'
  | 'ovhd-fuel-r1'
  | 'ovhd-fuel-r2'
  | 'ovhd-fuel-xfeed'
  | 'ovhd-apu-master'
  | 'ovhd-apu-start'
  | 'ovhd-apu-bleed'
  | 'ovhd-eng1-bleed'
  | 'ovhd-eng2-bleed'
  | 'ovhd-pack1'
  | 'ovhd-pack2'
  | 'ovhd-antiice-wing'
  | 'ovhd-antiice-eng1'
  | 'ovhd-antiice-eng2'
  | 'ovhd-adiru1'
  | 'ovhd-adiru2'
  | 'ovhd-adiru3'
  | 'ovhd-lt-nav'
  | 'ovhd-lt-beacon'
  | 'ovhd-lt-strobe'
  | 'ovhd-lt-land'
  | 'ovhd-lt-taxi'
  | 'master-warn'
  | 'master-caut'
  | 'fcu-fd'
  | 'fcu-ls'
  | 'fcu-ap1'
  | 'fcu-athr'
  | 'fcu-loc'
  | 'fcu-appr'
  | 'fcu-nd-mode'
  | 'fcu-nd-range'
  | 'gear-lever'
  | 'thrust-levers'
  | 'eng1-master'
  | 'eng2-master'
  | 'eng-mode'
  | 'flap-lever'
  | 'speedbrake-lever'
  | 'park-brake'
  | 'ecp-eng'
  | 'ecp-elec'
  | 'ecp-hyd'
  | 'ecp-fctl'
  | 'rudder-trim-left'
  | 'rudder-trim-right'
  | 'rudder-trim-reset';

export interface CockpitInteractiveHit {
  controlId: CockpitControlId;
  label: string;
}

const FLAP_ORDER: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

interface OverheadButtonSpec {
  id: CockpitControlId;
  label: string;
  shortName: string;
  x: number;
  z: number;
}

const OVERHEAD_BUTTONS: OverheadButtonSpec[] = [
  // Row 1 (Fwd, z = -0.25): ADIRUs & Anti-Ice
  { id: 'ovhd-adiru1', label: 'Overhead: ADIRU 1', shortName: 'ADIRU 1', x: -0.37, z: -0.25 },
  { id: 'ovhd-adiru2', label: 'Overhead: ADIRU 2', shortName: 'ADIRU 2', x: -0.29, z: -0.25 },
  { id: 'ovhd-adiru3', label: 'Overhead: ADIRU 3', shortName: 'ADIRU 3', x: -0.21, z: -0.25 },
  { id: 'ovhd-antiice-wing', label: 'Overhead: WING ANTI-ICE', shortName: 'WING A.ICE', x: 0.16, z: -0.25 },
  { id: 'ovhd-antiice-eng1', label: 'Overhead: ENG 1 ANTI-ICE', shortName: 'ENG 1 ICE', x: 0.25, z: -0.25 },
  { id: 'ovhd-antiice-eng2', label: 'Overhead: ENG 2 ANTI-ICE', shortName: 'ENG 2 ICE', x: 0.34, z: -0.25 },

  // Row 2 (z = -0.12): Fuel Pumps & Crossfeed
  { id: 'ovhd-fuel-l1', label: 'Overhead: L TK PUMP 1', shortName: 'L TK 1', x: -0.35, z: -0.12 },
  { id: 'ovhd-fuel-l2', label: 'Overhead: L TK PUMP 2', shortName: 'L TK 2', x: -0.27, z: -0.12 },
  { id: 'ovhd-fuel-c1', label: 'Overhead: CTR TK PUMP 1', shortName: 'CTR 1', x: -0.15, z: -0.12 },
  { id: 'ovhd-fuel-xfeed', label: 'Overhead: FUEL X FEED', shortName: 'X FEED', x: -0.04, z: -0.12 },
  { id: 'ovhd-fuel-c2', label: 'Overhead: CTR TK PUMP 2', shortName: 'CTR 2', x: 0.07, z: -0.12 },
  { id: 'ovhd-fuel-r1', label: 'Overhead: R TK PUMP 1', shortName: 'R TK 1', x: 0.20, z: -0.12 },
  { id: 'ovhd-fuel-r2', label: 'Overhead: R TK PUMP 2', shortName: 'R TK 2', x: 0.28, z: -0.12 },

  // Row 3 (z = 0.02): Electrical & Pneumatic / Packs
  { id: 'ovhd-bat1', label: 'Overhead: BAT 1', shortName: 'BAT 1', x: -0.37, z: 0.02 },
  { id: 'ovhd-bat2', label: 'Overhead: BAT 2', shortName: 'BAT 2', x: -0.29, z: 0.02 },
  { id: 'ovhd-extpwr', label: 'Overhead: EXT PWR', shortName: 'EXT PWR', x: -0.20, z: 0.02 },
  { id: 'ovhd-gen1', label: 'Overhead: GEN 1', shortName: 'GEN 1', x: -0.11, z: 0.02 },
  { id: 'ovhd-bustie', label: 'Overhead: BUS TIE', shortName: 'BUS TIE', x: -0.03, z: 0.02 },
  { id: 'ovhd-apugen', label: 'Overhead: APU GEN', shortName: 'APU GEN', x: 0.05, z: 0.02 },
  { id: 'ovhd-gen2', label: 'Overhead: GEN 2', shortName: 'GEN 2', x: 0.13, z: 0.02 },
  { id: 'ovhd-pack1', label: 'Overhead: PACK 1', shortName: 'PACK 1', x: 0.25, z: 0.02 },
  { id: 'ovhd-pack2', label: 'Overhead: PACK 2', shortName: 'PACK 2', x: 0.34, z: 0.02 },

  // Row 4 (Aft, z = 0.18): APU, Bleeds & Exterior Lighting
  { id: 'ovhd-apu-master', label: 'Overhead: APU MASTER SW', shortName: 'APU MSTR', x: -0.37, z: 0.18 },
  { id: 'ovhd-apu-start', label: 'Overhead: APU START', shortName: 'APU STRT', x: -0.29, z: 0.18 },
  { id: 'ovhd-apu-bleed', label: 'Overhead: APU BLEED', shortName: 'APU BLD', x: -0.20, z: 0.18 },
  { id: 'ovhd-eng1-bleed', label: 'Overhead: ENG 1 BLEED', shortName: 'ENG1 BLD', x: -0.11, z: 0.18 },
  { id: 'ovhd-eng2-bleed', label: 'Overhead: ENG 2 BLEED', shortName: 'ENG2 BLD', x: -0.02, z: 0.18 },
  { id: 'ovhd-lt-nav', label: 'Overhead: NAV LIGHTS', shortName: 'NAV', x: 0.10, z: 0.18 },
  { id: 'ovhd-lt-beacon', label: 'Overhead: BEACON LIGHT', shortName: 'BCN', x: 0.175, z: 0.18 },
  { id: 'ovhd-lt-strobe', label: 'Overhead: STROBE LIGHTS', shortName: 'STRB', x: 0.25, z: 0.18 },
  { id: 'ovhd-lt-land', label: 'Overhead: LANDING LIGHTS', shortName: 'LAND', x: 0.325, z: 0.18 },
  { id: 'ovhd-lt-taxi', label: 'Overhead: TAXI / NOSE LIGHT', shortName: 'TAXI', x: 0.40, z: 0.18 },
];

function createOverheadFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#47586c';
  ctx.fillRect(0, 0, W, H);

  // Subtle Airbus panel border lines
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  const toPx = (x: number, z: number) => ({
    px: ((x + 0.47) / 0.94) * W,
    // With default flipY = true and ovhdFace.rotation.x = +PI/2 (facing -Y),
    // canvas top (py=0) maps to aft (+Z, top of screen) and bottom (py=H) to forward (-Z).
    py: ((0.36 - z) / 0.72) * H,
  });

  const drawSectionBox = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    title: string,
  ) => {
    const a = toPx(x1, z1);
    const b = toPx(x2, z2);
    const topPy = Math.min(a.py, b.py);
    const boxH = Math.abs(b.py - a.py);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(a.px, topPy, b.px - a.px, boxH);
    ctx.fillStyle = '#47586c';
    ctx.font = 'bold 16px monospace';
    const tw = ctx.measureText(title).width + 14;
    ctx.fillRect(a.px + 10, topPy - 10, tw, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(title, a.px + 16, topPy + 4);
  };

  drawSectionBox(-0.44, -0.32, -0.15, -0.18, 'ADIRS');
  drawSectionBox(0.09, -0.32, 0.43, -0.18, 'ANTI ICE');
  drawSectionBox(-0.44, -0.17, 0.43, -0.05, 'FUEL');
  drawSectionBox(-0.44, -0.04, 0.19, 0.09, 'ELEC');
  drawSectionBox(0.20, -0.04, 0.43, 0.09, 'AIR COND');
  drawSectionBox(-0.44, 0.11, 0.04, 0.27, 'APU & BLEED');
  drawSectionBox(0.06, 0.11, 0.45, 0.27, 'EXT LT');

  ctx.textAlign = 'center';
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#e2e8f0';
  for (const b of OVERHEAD_BUTTONS) {
    const p = toPx(b.x, b.z);
    ctx.fillText(b.shortName, p.px, p.py - 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class A320CockpitRig {
  public readonly root = new THREE.Group();
  public readonly interactables: THREE.Object3D[] = [];

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly materials: THREE.Material[] = [];

  // Dynamic pivots
  private readonly captStickPivot = new THREE.Group();
  private readonly foStickPivot = new THREE.Group();
  private readonly thrustLever1Pivot = new THREE.Group();
  private readonly thrustLever2Pivot = new THREE.Group();
  private readonly flapLeverPivot = new THREE.Group();
  private readonly speedbrakePivot = new THREE.Group();
  private readonly gearLeverPivot = new THREE.Group();
  private readonly parkBrakePivot = new THREE.Group();

  // Dynamic indicator materials
  private readonly buttonMats = new Map<CockpitControlId, THREE.MeshStandardMaterial>();
  private readonly gearGreenMat: THREE.MeshStandardMaterial;

  // Live CRT/LCD CanvasTextures
  private readonly pfdCanvas: HTMLCanvasElement;
  private readonly pfdTex: THREE.CanvasTexture;
  private readonly ndCanvas: HTMLCanvasElement;
  private readonly ndTex: THREE.CanvasTexture;
  private readonly isisCanvas: HTMLCanvasElement;
  private readonly isisTex: THREE.CanvasTexture;
  private readonly ewdCanvas: HTMLCanvasElement;
  private readonly ewdTex: THREE.CanvasTexture;
  private readonly sdCanvas: HTMLCanvasElement;
  private readonly sdTex: THREE.CanvasTexture;
  private readonly fcuCanvas: HTMLCanvasElement;
  private readonly fcuTex: THREE.CanvasTexture;
  private readonly mcduCanvas: HTMLCanvasElement;
  private readonly mcduTex: THREE.CanvasTexture;
  private readonly rmpCanvas: HTMLCanvasElement;
  private readonly rmpTex: THREE.CanvasTexture;

  private lastScreenDrawMs = 0;
  private lastScreenSig = '';

  constructor(maxAnisotropy: number) {
    // Palette — authentic Airbus slate blue-gray cockpit
    const airbusBlue = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x4c5d72,
        roughness: 0.62,
        metalness: 0.14,
      }),
    );
    const darkTrim = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2532,
        roughness: 0.72,
        metalness: 0.18,
      }),
    );
    const glareshieldMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x262f3c,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    const shellWallMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b3646,
        roughness: 0.8,
        metalness: 0.1,
        side: THREE.DoubleSide,
      }),
    );
    const floorMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x151c26,
        roughness: 0.9,
        metalness: 0.05,
      }),
    );
    const chromeMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.28,
        metalness: 0.78,
      }),
    );
    const gripMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x111722,
        roughness: 0.75,
        metalness: 0.12,
      }),
    );
    const glassMullionMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x202938,
        roughness: 0.55,
        metalness: 0.3,
      }),
    );
    const glassMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
    );
    const exteriorApronMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1f2a38,
        roughness: 0.92,
        metalness: 0.04,
      }),
    );
    const runwayCenterMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x334155,
        emissiveIntensity: 0.4,
        roughness: 0.7,
      }),
    );
    const amberAccentMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      }),
    );

    this.gearGreenMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        roughness: 0.35,
      }),
    );

    // 1. Exterior Runway / Apron Horizon visible out the windshields
    const extGround = this.mesh(new THREE.PlaneGeometry(140, 140), exteriorApronMat);
    extGround.rotation.x = -Math.PI / 2;
    extGround.position.set(0, -1.65, -45);
    this.root.add(extGround);

    for (let i = 0; i < 8; i++) {
      const dash = this.mesh(new THREE.BoxGeometry(0.45, 0.04, 4.2), runwayCenterMat);
      dash.position.set(0, -1.62, -10 - i * 10);
      this.root.add(dash);
    }

    // 2. Cockpit Floor, Sidewalls, Windshield Frame & Glass
    const floor = this.mesh(new THREE.BoxGeometry(2.8, 0.08, 3.0), floorMat);
    floor.position.set(0, -0.04, 0.3);
    this.root.add(floor);

    for (const side of [-1, 1]) {
      const sideConsole = this.mesh(new THREE.BoxGeometry(0.36, 0.54, 1.85), airbusBlue);
      sideConsole.position.set(side * 1.04, 0.27, 0.1);
      this.root.add(sideConsole);

      const wall = this.mesh(new THREE.BoxGeometry(0.08, 1.68, 2.3), shellWallMat);
      wall.position.set(side * 1.24, 0.84, 0.22);
      this.root.add(wall);
    }

    const centerPost = this.mesh(new THREE.BoxGeometry(0.08, 0.86, 0.12), glassMullionMat);
    centerPost.position.set(0, 1.28, -0.78);
    centerPost.rotation.x = -0.36;
    this.root.add(centerPost);

    for (const side of [-1, 1]) {
      const midPost = this.mesh(new THREE.BoxGeometry(0.07, 0.86, 0.1), glassMullionMat);
      midPost.position.set(side * 0.68, 1.26, -0.68);
      midPost.rotation.set(-0.32, side * -0.25, 0);
      this.root.add(midPost);

      const aftPost = this.mesh(new THREE.BoxGeometry(0.09, 0.88, 0.12), glassMullionMat);
      aftPost.position.set(side * 1.15, 1.25, -0.32);
      aftPost.rotation.set(-0.18, side * -0.55, 0);
      this.root.add(aftPost);
    }

    const frontGlass = this.mesh(new THREE.PlaneGeometry(2.15, 0.72), glassMat);
    frontGlass.position.set(0, 1.24, -0.72);
    frontGlass.rotation.x = -0.34;
    this.root.add(frontGlass);

    // 3. Main Instrument Panel (MIP) & Glare-shield
    const mipGroup = new THREE.Group();
    mipGroup.position.set(0, 0.56, -0.64);
    mipGroup.rotation.x = -0.18;
    this.root.add(mipGroup);

    const mipBase = this.mesh(new THREE.BoxGeometry(2.16, 0.56, 0.22), airbusBlue);
    mipGroup.add(mipBase);

    // Procedural Display Canvases
    this.pfdCanvas = this.makeCanvas(256, 256);
    this.pfdTex = this.makeCanvasTex(this.pfdCanvas, maxAnisotropy);
    this.ndCanvas = this.makeCanvas(256, 256);
    this.ndTex = this.makeCanvasTex(this.ndCanvas, maxAnisotropy);
    this.isisCanvas = this.makeCanvas(192, 192);
    this.isisTex = this.makeCanvasTex(this.isisCanvas, maxAnisotropy);
    this.ewdCanvas = this.makeCanvas(256, 256);
    this.ewdTex = this.makeCanvasTex(this.ewdCanvas, maxAnisotropy);
    this.sdCanvas = this.makeCanvas(256, 256);
    this.sdTex = this.makeCanvasTex(this.sdCanvas, maxAnisotropy);
    this.fcuCanvas = this.makeCanvas(512, 96);
    this.fcuTex = this.makeCanvasTex(this.fcuCanvas, maxAnisotropy);
    this.mcduCanvas = this.makeCanvas(256, 256);
    this.mcduTex = this.makeCanvasTex(this.mcduCanvas, maxAnisotropy);
    this.rmpCanvas = this.makeCanvas(256, 128);
    this.rmpTex = this.makeCanvasTex(this.rmpCanvas, maxAnisotropy);

    const addDuScreen = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      w: number,
      h: number,
      tex: THREE.CanvasTexture,
      zOff = 0.115,
    ) => {
      const bezel = this.mesh(new THREE.BoxGeometry(w + 0.026, h + 0.026, 0.02), darkTrim);
      bezel.position.set(x, y, zOff);
      parent.add(bezel);

      const mat = this.regMat(new THREE.MeshBasicMaterial({ map: tex }));
      const plane = this.mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(x, y, zOff + 0.012);
      parent.add(plane);
    };

    // Captain DU 1 (PFD) & DU 2 (ND) + Standby ISIS
    addDuScreen(mipGroup, -0.76, 0.08, 0.22, 0.22, this.pfdTex);
    addDuScreen(mipGroup, -0.49, 0.08, 0.22, 0.22, this.ndTex);
    addDuScreen(mipGroup, -0.23, 0.09, 0.13, 0.13, this.isisTex);
    // Center E/WD (Upper) & SD (Lower)
    addDuScreen(mipGroup, 0.0, 0.12, 0.22, 0.22, this.ewdTex);
    addDuScreen(mipGroup, 0.0, -0.14, 0.22, 0.22, this.sdTex);
    // FO ND & PFD
    addDuScreen(mipGroup, 0.49, 0.08, 0.22, 0.22, this.ndTex);
    addDuScreen(mipGroup, 0.76, 0.08, 0.22, 0.22, this.pfdTex);

    // Landing Gear Lever on right of E/WD
    const gearHousing = this.mesh(new THREE.BoxGeometry(0.07, 0.14, 0.04), darkTrim);
    gearHousing.position.set(0.21, 0.08, 0.12);
    mipGroup.add(gearHousing);

    this.gearLeverPivot.position.set(0.21, 0.09, 0.145);
    mipGroup.add(this.gearLeverPivot);
    const gearStem = this.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.075, 10), chromeMat);
    gearStem.rotation.x = Math.PI / 2;
    gearStem.position.set(0, 0, 0.036);
    this.gearLeverPivot.add(gearStem);
    const gearWheel = this.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), gripMat);
    gearWheel.rotation.z = Math.PI / 2;
    gearWheel.position.set(0, 0, 0.074);
    this.registerHit(gearWheel, 'gear-lever', 'Landing Gear Lever (Toggle UP / DOWN)');
    this.gearLeverPivot.add(gearWheel);

    for (let i = -1; i <= 1; i++) {
      const ldgInd = this.mesh(new THREE.BoxGeometry(0.018, 0.014, 0.012), this.gearGreenMat);
      ldgInd.position.set(0.21 + i * 0.022, 0.17, 0.125);
      mipGroup.add(ldgInd);
    }

    // Glare-shield Hood & FCU Bar
    const glareHood = this.mesh(new THREE.BoxGeometry(2.14, 0.075, 0.34), glareshieldMat);
    glareHood.position.set(0, 0.87, -0.58);
    this.root.add(glareHood);

    const fcuFace = this.mesh(new THREE.BoxGeometry(1.48, 0.11, 0.14), airbusBlue);
    fcuFace.position.set(0, 0.795, -0.51);
    fcuFace.rotation.x = -0.22;
    this.root.add(fcuFace);

    const fcuScreenMat = this.regMat(new THREE.MeshBasicMaterial({ map: this.fcuTex }));
    const fcuLcd = this.mesh(new THREE.PlaneGeometry(0.72, 0.068), fcuScreenMat);
    fcuLcd.position.set(0, 0.815, -0.436);
    fcuLcd.rotation.x = -0.22;
    this.root.add(fcuLcd);

    // Master Warning & Master Caution Pushbuttons (Captain Glare Wing)
    this.addKorrySwitch('master-warn', 'MASTER WARN (Acknowledge Red Alert)', -0.68, 0.795, -0.445, 0.036, 0.028, -0.22);
    this.addKorrySwitch('master-caut', 'MASTER CAUT (Acknowledge Amber Alert)', -0.63, 0.795, -0.445, 0.036, 0.028, -0.22);

    // FCU Clickable Push-buttons
    this.addKorrySwitch('fcu-fd', 'FCU Flight Director (FD)', -0.46, 0.79, -0.445, 0.036, 0.024, -0.22);
    this.addKorrySwitch('fcu-ls', 'FCU Landing System (LS)', -0.41, 0.79, -0.445, 0.036, 0.024, -0.22);
    this.addKorrySwitch('fcu-ap1', 'Autopilot 1 (AP1)', -0.045, 0.768, -0.438, 0.042, 0.026, -0.22);
    this.addKorrySwitch('fcu-athr', 'Autothrust (A/THR)', 0.045, 0.768, -0.438, 0.042, 0.026, -0.22);
    this.addKorrySwitch('fcu-loc', 'FCU Localizer (LOC)', -0.14, 0.768, -0.438, 0.038, 0.024, -0.22);
    this.addKorrySwitch('fcu-appr', 'FCU Approach (APPR)', 0.14, 0.768, -0.438, 0.042, 0.024, -0.22);

    // EFIS ND Mode & Range Rotary Knobs (Captain side)
    const ndModeKnob = this.mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.026, 14), gripMat);
    ndModeKnob.position.set(-0.56, 0.795, -0.44);
    ndModeKnob.rotation.x = Math.PI / 2 - 0.22;
    this.registerHit(ndModeKnob, 'fcu-nd-mode', 'EFIS ND Mode (ROSE / ARC / PLAN / VOR)');
    this.root.add(ndModeKnob);

    const ndRangeKnob = this.mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.026, 14), gripMat);
    ndRangeKnob.position.set(-0.505, 0.795, -0.44);
    ndRangeKnob.rotation.x = Math.PI / 2 - 0.22;
    this.registerHit(ndRangeKnob, 'fcu-nd-range', 'EFIS ND Range (10..320 NM)');
    this.root.add(ndRangeKnob);

    // 4. Center Pedestal (MCDU, RMP, ECP, Thrust Levers, Flaps, Speedbrake, ENG Masters, Rudder Trim, Park Brake)
    const pedBase = this.mesh(new THREE.BoxGeometry(0.46, 0.42, 1.06), darkTrim);
    pedBase.position.set(0, 0.21, 0.03);
    this.root.add(pedBase);

    const pedTop = this.mesh(new THREE.BoxGeometry(0.43, 0.04, 1.0), airbusBlue);
    pedTop.position.set(0, 0.42, 0.03);
    pedTop.rotation.x = 0.09;
    this.root.add(pedTop);

    // Live MCDU Screen (Forward Left Pedestal, flush above sloped pedTop)
    const pedSurfaceY = (z: number) => 0.42 + 0.024 - (z - 0.03) * Math.sin(0.09);

    const mcduBezel = this.mesh(new THREE.BoxGeometry(0.165, 0.012, 0.165), darkTrim);
    mcduBezel.position.set(-0.11, pedSurfaceY(-0.35), -0.35);
    mcduBezel.rotation.x = 0.09;
    this.root.add(mcduBezel);

    const mcduPlane = this.mesh(
      new THREE.PlaneGeometry(0.145, 0.145),
      this.regMat(new THREE.MeshBasicMaterial({ map: this.mcduTex })),
    );
    mcduPlane.position.set(-0.11, pedSurfaceY(-0.35) + 0.008, -0.35);
    mcduPlane.rotation.x = -Math.PI / 2 + 0.09;
    this.root.add(mcduPlane);

    // Live RMP Radio Panel Screen (Forward Right Pedestal)
    const rmpBezel = this.mesh(new THREE.BoxGeometry(0.18, 0.012, 0.105), darkTrim);
    rmpBezel.position.set(0.105, pedSurfaceY(-0.35), -0.35);
    rmpBezel.rotation.x = 0.09;
    this.root.add(rmpBezel);

    const rmpPlane = this.mesh(
      new THREE.PlaneGeometry(0.16, 0.085),
      this.regMat(new THREE.MeshBasicMaterial({ map: this.rmpTex })),
    );
    rmpPlane.position.set(0.105, pedSurfaceY(-0.35) + 0.008, -0.35);
    rmpPlane.rotation.x = -Math.PI / 2 + 0.09;
    this.root.add(rmpPlane);

    // Thrust Quadrant Housing
    const quadBase = this.mesh(new THREE.BoxGeometry(0.16, 0.07, 0.24), darkTrim);
    quadBase.position.set(0, 0.46, -0.02);
    this.root.add(quadBase);

    const buildThrustLever = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.47, -0.02);
      this.root.add(pivot);
      const arm = this.mesh(new THREE.BoxGeometry(0.018, 0.13, 0.028), chromeMat);
      arm.position.set(0, 0.065, 0);
      pivot.add(arm);
      const handle = this.mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.062, 12), gripMat);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0, 0.13, 0);
      this.registerHit(handle, 'thrust-levers', 'Thrust Levers (Step Detent IDLE/CL/FLX/TOGA)');
      pivot.add(handle);
    };
    buildThrustLever(this.thrustLever1Pivot, -0.046);
    buildThrustLever(this.thrustLever2Pivot, 0.046);

    // Speedbrake Lever (Left of Thrust Quadrant)
    this.speedbrakePivot.position.set(-0.145, 0.45, -0.02);
    this.root.add(this.speedbrakePivot);
    const spdArm = this.mesh(new THREE.BoxGeometry(0.012, 0.095, 0.018), chromeMat);
    spdArm.position.set(0, 0.048, 0);
    this.speedbrakePivot.add(spdArm);
    const spdKnob = this.mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.025, 12), gripMat);
    spdKnob.position.set(0, 0.1, 0);
    this.registerHit(spdKnob, 'speedbrake-lever', 'Speedbrake Lever (Toggle Retract / 50%)');
    this.speedbrakePivot.add(spdKnob);

    // Flap Lever (Right of Thrust Quadrant)
    this.flapLeverPivot.position.set(0.145, 0.45, -0.02);
    this.root.add(this.flapLeverPivot);
    const flpArm = this.mesh(new THREE.BoxGeometry(0.012, 0.095, 0.018), chromeMat);
    flpArm.position.set(0, 0.048, 0);
    this.flapLeverPivot.add(flpArm);
    const flpKnob = this.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.026, 12), amberAccentMat);
    flpKnob.position.set(0, 0.1, 0);
    this.registerHit(flpKnob, 'flap-lever', 'Flaps Lever (Cycle 0 -> 1 -> 1+F -> 2 -> 3 -> FULL)');
    this.flapLeverPivot.add(flpKnob);

    // Engine Master Switches & Mode Selector (flush above pedTop)
    this.addKorrySwitch('eng1-master', 'ENG 1 MASTER Switch', -0.055, pedSurfaceY(0.15) + 0.006, 0.15, 0.036, 0.028, 0.09 - Math.PI / 2);
    this.addKorrySwitch('eng2-master', 'ENG 2 MASTER Switch', 0.055, pedSurfaceY(0.15) + 0.006, 0.15, 0.036, 0.028, 0.09 - Math.PI / 2);
    this.addKorrySwitch('eng-mode', 'ENG Mode Selector (CRANK/NORM/IGN)', 0, pedSurfaceY(0.18) + 0.006, 0.18, 0.038, 0.028, 0.09 - Math.PI / 2);

    // ECAM Control Panel (ECP) on forward pedestal
    this.addKorrySwitch('ecp-eng', 'ECAM SD: ENG Page', -0.11, pedSurfaceY(-0.22) + 0.006, -0.22, 0.032, 0.022, 0.09 - Math.PI / 2);
    this.addKorrySwitch('ecp-elec', 'ECAM SD: ELEC Page', -0.038, pedSurfaceY(-0.22) + 0.006, -0.22, 0.032, 0.022, 0.09 - Math.PI / 2);
    this.addKorrySwitch('ecp-hyd', 'ECAM SD: HYD Page', 0.038, pedSurfaceY(-0.22) + 0.006, -0.22, 0.032, 0.022, 0.09 - Math.PI / 2);
    this.addKorrySwitch('ecp-fctl', 'ECAM SD: F/CTL Page', 0.11, pedSurfaceY(-0.22) + 0.006, -0.22, 0.032, 0.022, 0.09 - Math.PI / 2);

    // Rudder Trim Controls on Aft Pedestal (Right of Parking Brake)
    this.addKorrySwitch('rudder-trim-left', 'Rudder Trim NOSE L (-1 deg)', 0.04, pedSurfaceY(0.34) + 0.006, 0.34, 0.032, 0.022, 0.09 - Math.PI / 2);
    this.addKorrySwitch('rudder-trim-reset', 'Rudder Trim RESET (0.0 deg)', 0.095, pedSurfaceY(0.34) + 0.006, 0.34, 0.032, 0.022, 0.09 - Math.PI / 2);
    this.addKorrySwitch('rudder-trim-right', 'Rudder Trim NOSE R (+1 deg)', 0.15, pedSurfaceY(0.34) + 0.006, 0.34, 0.032, 0.022, 0.09 - Math.PI / 2);

    // Parking Brake Rotary Handle (Aft Pedestal)
    this.parkBrakePivot.position.set(-0.09, 0.42, 0.34);
    this.root.add(this.parkBrakePivot);
    const pbHandle = this.mesh(new THREE.BoxGeometry(0.025, 0.038, 0.068), gripMat);
    pbHandle.position.set(0, 0.02, 0);
    this.registerHit(pbHandle, 'park-brake', 'Parking Brake (Toggle ON / OFF)');
    this.parkBrakePivot.add(pbHandle);

    // 5. Dual Airbus Side-sticks
    const buildStick = (pivot: THREE.Group, xPos: number) => {
      const base = this.mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.05, 16), darkTrim);
      base.position.set(xPos, 0.55, 0.14);
      this.root.add(base);

      pivot.position.set(xPos, 0.57, 0.14);
      this.root.add(pivot);

      const shaft = this.mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.14, 12), gripMat);
      shaft.position.set(0, 0.07, 0);
      pivot.add(shaft);

      const head = this.mesh(new THREE.BoxGeometry(0.042, 0.065, 0.052), gripMat);
      head.position.set(0, 0.14, -0.01);
      pivot.add(head);

      const redTrigger = this.mesh(new THREE.BoxGeometry(0.016, 0.018, 0.014), amberAccentMat);
      redTrigger.position.set(xPos < 0 ? 0.016 : -0.016, 0.155, -0.022);
      pivot.add(redTrigger);
    };
    buildStick(this.captStickPivot, -0.84);
    buildStick(this.foStickPivot, 0.84);

    // 6. Full Interactive Overhead Panel (Sloped -0.36 rad toward the flight crew)
    const overheadGroup = new THREE.Group();
    overheadGroup.position.set(0, 1.59, -0.06);
    overheadGroup.rotation.x = -0.36;
    this.root.add(overheadGroup);

    const ovhdBoard = this.mesh(new THREE.BoxGeometry(0.94, 0.06, 0.72), airbusBlue);
    overheadGroup.add(ovhdBoard);

    const ovhdFaceTex = createOverheadFaceTexture(maxAnisotropy);
    this.disposables.push(ovhdFaceTex);
    const ovhdFaceMat = this.regMat(new THREE.MeshBasicMaterial({ map: ovhdFaceTex }));
    const ovhdFace = this.mesh(new THREE.PlaneGeometry(0.94, 0.72), ovhdFaceMat);
    ovhdFace.position.set(0, -0.031, 0);
    ovhdFace.rotation.x = Math.PI / 2;
    overheadGroup.add(ovhdFace);

    for (const spec of OVERHEAD_BUTTONS) {
      const mat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: 0x0f172a,
          emissiveIntensity: 0.4,
          roughness: 0.45,
        }),
      );
      this.buttonMats.set(spec.id, mat);
      const btn = this.mesh(new THREE.BoxGeometry(0.048, 0.024, 0.042), mat);
      btn.position.set(spec.x, -0.042, spec.z);
      this.registerHit(btn, spec.id, spec.label);
      overheadGroup.add(btn);
    }

    // 7. Captain & FO Seats
    for (const side of [-1, 1]) {
      const seatGroup = new THREE.Group();
      seatGroup.position.set(side * 0.48, 0, 0.98);
      this.root.add(seatGroup);

      const cushion = this.mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), darkTrim);
      cushion.position.set(0, 0.46, 0);
      seatGroup.add(cushion);

      const backrest = this.mesh(new THREE.BoxGeometry(0.44, 0.66, 0.12), darkTrim);
      backrest.position.set(0, 0.82, 0.22);
      seatGroup.add(backrest);

      const headrest = this.mesh(new THREE.BoxGeometry(0.24, 0.22, 0.1), glareshieldMat);
      headrest.position.set(0, 1.24, 0.24);
      seatGroup.add(headrest);
    }
  }

  private addKorrySwitch(
    id: CockpitControlId,
    label: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotX: number,
  ): void {
    const mat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0f172a,
        emissiveIntensity: 0.45,
        roughness: 0.42,
      }),
    );
    this.buttonMats.set(id, mat);
    const btn = this.mesh(new THREE.BoxGeometry(w, h, 0.022), mat);
    btn.position.set(x, y, z);
    btn.rotation.x = rotX;
    this.registerHit(btn, id, label);
    this.root.add(btn);
  }

  private registerHit(obj: THREE.Object3D, controlId: CockpitControlId, label: string): void {
    obj.userData.controlId = controlId;
    obj.userData.controlLabel = label;
    this.interactables.push(obj);
  }

  private makeCanvas(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  private makeCanvasTex(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  private regMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    this.disposables.push(geo);
    return new THREE.Mesh(geo, mat);
  }

  public syncFromState(state: AircraftState, nowMs = performance.now()): void {
    const sys = state.systems;
    const fc = sys.flightControls;

    // 1. Side-sticks tilt with stick pitch/roll
    this.captStickPivot.rotation.x = -fc.sidestick.pitch * 0.28;
    this.captStickPivot.rotation.z = -fc.sidestick.roll * 0.28;
    this.foStickPivot.rotation.x = -fc.sidestick.pitch * 0.28;
    this.foStickPivot.rotation.z = -fc.sidestick.roll * 0.28;

    // 2. Thrust Levers
    const leverAngle = (tla: number, rev: boolean) => (rev ? 0.35 : -tla * 0.62);
    this.thrustLever1Pivot.rotation.x = leverAngle(
      sys.propulsion.engines[0].tla,
      sys.propulsion.engines[0].reverseSelected,
    );
    this.thrustLever2Pivot.rotation.x = leverAngle(
      sys.propulsion.engines[1].tla,
      sys.propulsion.engines[1].reverseSelected,
    );

    // 3. Flaps & Speedbrake levers
    const flapIdx = FLAP_ORDER.indexOf(state.surfaces.flapConfig);
    this.flapLeverPivot.rotation.x = ((flapIdx >= 0 ? flapIdx : 0) - 2) * 0.14;
    this.speedbrakePivot.rotation.x = -0.25 + state.surfaces.spoilersFrac * 0.65;

    // 4. Gear Lever & Parking Brake
    this.gearLeverPivot.rotation.x = sys.gearBrakes.gearLeverDown ? 0.26 : -0.32;
    this.parkBrakePivot.rotation.y = sys.gearBrakes.parkingBrakeOn ? 0.75 : -0.45;

    const acEss = sys.electrical.buses.AC_ESS.energized;
    const dcBat = sys.electrical.buses.DC_BAT.energized;

    this.gearGreenMat.emissive.setHex(
      acEss && state.surfaces.gearExtension > 0.92 ? 0x10b981 : 0x0f172a,
    );
    this.gearGreenMat.emissiveIntensity =
      acEss && state.surfaces.gearExtension > 0.92 ? 0.95 : 0.05;

    // 5. Illuminated Korry switch colors
    const setBtn = (id: CockpitControlId, hex: number, lit: boolean) => {
      const m = this.buttonMats.get(id);
      if (!m) return;
      m.color.setHex(lit ? hex : 0x1e293b);
      m.emissive.setHex(lit ? hex : 0x0b111a);
      m.emissiveIntensity = lit ? 0.78 : 0.12;
    };

    // Overhead Electrical
    setBtn('ovhd-bat1', 0xe2e8f0, sys.electrical.bat1On);
    setBtn('ovhd-bat2', 0xe2e8f0, sys.electrical.bat2On);
    setBtn(
      'ovhd-extpwr',
      sys.electrical.extPwrOn ? 0x38bdf8 : 0x10b981,
      sys.electrical.extPwrConnected,
    );
    setBtn(
      'ovhd-gen1',
      sys.faults.GEN1_FAIL ? 0xf59e0b : 0xe2e8f0,
      sys.electrical.gen1On && (sys.faults.GEN1_FAIL || sys.propulsion.engines[0].phase === 'RUNNING'),
    );
    setBtn(
      'ovhd-gen2',
      sys.faults.GEN2_FAIL ? 0xf59e0b : 0xe2e8f0,
      sys.electrical.gen2On && (sys.faults.GEN2_FAIL || sys.propulsion.engines[1].phase === 'RUNNING'),
    );
    setBtn('ovhd-apugen', 0x38bdf8, sys.electrical.apuGenOn && sys.apu.avail);
    setBtn('ovhd-bustie', 0x10b981, sys.electrical.busTieAuto && dcBat);

    // Overhead Fuel Pumps & Crossfeed
    setBtn('ovhd-fuel-l1', 0xe2e8f0, sys.fuel.pumpLeft1 && dcBat);
    setBtn('ovhd-fuel-l2', 0xe2e8f0, sys.fuel.pumpLeft2 && dcBat);
    setBtn('ovhd-fuel-c1', 0xe2e8f0, sys.fuel.pumpCenter1 && dcBat);
    setBtn('ovhd-fuel-c2', 0xe2e8f0, sys.fuel.pumpCenter2 && dcBat);
    setBtn('ovhd-fuel-r1', 0xe2e8f0, sys.fuel.pumpRight1 && dcBat);
    setBtn('ovhd-fuel-r2', 0xe2e8f0, sys.fuel.pumpRight2 && dcBat);
    setBtn('ovhd-fuel-xfeed', 0x38bdf8, sys.fuel.crossfeedOpen && dcBat);

    // Overhead APU, Bleed & ECS
    setBtn('ovhd-apu-master', 0x38bdf8, sys.apu.masterSwitch && dcBat);
    setBtn(
      'ovhd-apu-start',
      sys.apu.avail ? 0x10b981 : 0x38bdf8,
      (sys.apu.startSwitch || sys.apu.avail) && dcBat,
    );
    setBtn('ovhd-apu-bleed', 0x38bdf8, sys.pneumatic.apuBleedSwitch && dcBat);
    setBtn(
      'ovhd-eng1-bleed',
      sys.faults.ENG1_BLEED_LEAK ? 0xf59e0b : 0xe2e8f0,
      sys.pneumatic.eng1BleedSwitch && dcBat,
    );
    setBtn('ovhd-eng2-bleed', 0xe2e8f0, sys.pneumatic.eng2BleedSwitch && dcBat);
    setBtn('ovhd-pack1', 0xe2e8f0, sys.ecs.pack1Switch && acEss);
    setBtn('ovhd-pack2', 0xe2e8f0, sys.ecs.pack2Switch && acEss);

    // Overhead Anti-Ice
    setBtn('ovhd-antiice-wing', 0x38bdf8, sys.antiIce.wing && dcBat);
    setBtn('ovhd-antiice-eng1', 0x38bdf8, sys.antiIce.eng1 && dcBat);
    setBtn('ovhd-antiice-eng2', 0x38bdf8, sys.antiIce.eng2 && dcBat);

    // Overhead ADIRU
    setBtn('ovhd-adiru1', 0xe2e8f0, sys.avionics.adiru1On && dcBat);
    setBtn('ovhd-adiru2', 0xe2e8f0, sys.avionics.adiru2On && dcBat);
    setBtn('ovhd-adiru3', 0xe2e8f0, sys.avionics.adiru3On && dcBat);

    // Overhead Exterior Lights
    setBtn('ovhd-lt-nav', 0x10b981, sys.exteriorLights.nav && dcBat);
    setBtn('ovhd-lt-beacon', 0xef4444, sys.exteriorLights.beacon && dcBat);
    setBtn('ovhd-lt-strobe', 0xf8fafc, sys.exteriorLights.strobe && dcBat);
    setBtn('ovhd-lt-land', 0x38bdf8, sys.exteriorLights.landing && dcBat);
    setBtn('ovhd-lt-taxi', 0xf59e0b, sys.exteriorLights.taxi && dcBat);

    // Glareshield Master Warnings & FCU
    setBtn('master-warn', 0xef4444, sys.avionics.masterWarningLatched && acEss);
    setBtn('master-caut', 0xf59e0b, sys.avionics.masterCautionLatched && acEss);
    setBtn('fcu-fd', 0x10b981, sys.avionics.fcu.fdOn && acEss);
    setBtn('fcu-ls', 0x10b981, sys.avionics.fcu.lsOn && acEss);
    setBtn('fcu-ap1', 0x10b981, sys.avionics.ap1Engaged && acEss);
    setBtn('fcu-athr', 0x10b981, sys.avionics.athrEngaged && acEss);
    setBtn('fcu-loc', 0x10b981, sys.avionics.fcu.locArmed && acEss);
    setBtn('fcu-appr', 0x10b981, sys.avionics.fcu.apprArmed && acEss);

    // Pedestal Engines & ECAM & Rudder Trim
    setBtn('eng1-master', 0x38bdf8, sys.propulsion.engines[0].masterOn && dcBat);
    setBtn('eng2-master', 0x38bdf8, sys.propulsion.engines[1].masterOn && dcBat);
    setBtn('eng-mode', 0xf59e0b, sys.propulsion.modeSelector !== 'NORM' && dcBat);

    const sdPage = sys.avionics.fcu.sdPage;
    setBtn('ecp-eng', 0x10b981, sdPage === 'ENG' && acEss);
    setBtn('ecp-elec', 0x10b981, sdPage === 'ELEC' && acEss);
    setBtn('ecp-hyd', 0x10b981, sdPage === 'HYD' && acEss);
    setBtn('ecp-fctl', 0x10b981, sdPage === 'FCTL' && acEss);

    setBtn('rudder-trim-left', 0x38bdf8, fc.rudderTrimDeg < -0.1 && dcBat);
    setBtn('rudder-trim-reset', 0x10b981, Math.abs(fc.rudderTrimDeg) < 0.1 && dcBat);
    setBtn('rudder-trim-right', 0x38bdf8, fc.rudderTrimDeg > 0.1 && dcBat);

    // 6. Throttle 3D CanvasTexture repaint (~7 Hz or whenever key telemetry shifts)
    const sig = `${state.scenarioId}|${sys.avionics.pfdCaptPowered}|${sys.avionics.ndCaptPowered}|${sys.avionics.adiruAlignedCount}|${Math.round(state.kinematics.casKt)}|${Math.round(state.atmosphere.altitudeFt / 50)}|${sys.avionics.fcu.baroHpa}|${sys.avionics.fcu.baroStd}|${state.environment.windKt}|${sys.avionics.fcu.selectedAltFt}|${sys.avionics.fcu.selectedHdgDeg}|${sys.avionics.fcu.ndMode}|${sys.avionics.fcu.sdPage}|${Math.round(sys.propulsion.engines[0].n1Pct)}|${state.surfaces.flapConfig}|${sys.avionics.ap1Engaged}|${sys.avionics.athrEngaged}|${fc.rudderTrimDeg.toFixed(1)}`;
    if (sig !== this.lastScreenSig || nowMs - this.lastScreenDrawMs > 160) {
      this.lastScreenSig = sig;
      this.lastScreenDrawMs = nowMs;
      this.paintCockpitDisplays(state);
    }
  }

  private paintCockpitDisplays(state: AircraftState): void {
    const efis = computeEfisTelemetry(state);
    const av = state.systems.avionics;
    const fcu = av.fcu;
    const acEss = state.systems.electrical.buses.AC_ESS.energized;
    const dcBat = state.systems.electrical.buses.DC_BAT.energized;

    // 1. PFD Canvas
    {
      const ctx = this.pfdCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.pfdCaptPowered) {
        if (efis.attitudeValid) {
          ctx.save();
          ctx.translate(128, 134);
          ctx.rotate((-efis.rollDeg * Math.PI) / 180);
          const pitchPx = efis.pitchDeg * 3.5;
          ctx.fillStyle = '#1d6fa5';
          ctx.fillRect(-62, -90 + pitchPx, 124, 90);
          ctx.fillStyle = '#734b28';
          ctx.fillRect(-62, pitchPx, 124, 90);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-58, pitchPx);
          ctx.lineTo(58, pitchPx);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 16px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('ATT', 128, 134);
        }
        ctx.fillStyle = '#0b121c';
        ctx.fillRect(4, 4, 248, 34);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(efis.fma.thrMode || '---', 10, 20);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(efis.fma.vertMode || '---', 84, 20);
        ctx.fillText(efis.fma.latMode || '---', 150, 20);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(efis.fma.engagedFlags[0] ?? '', 210, 20);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(8, 52, 42, 160);
        ctx.fillRect(198, 52, 50, 160);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(efis.airspeedValid ? `${Math.round(efis.casKt)}` : 'SPD', 14, 136);
        ctx.fillText(efis.airspeedValid ? `${Math.round(efis.altitudeFt)}` : 'ALT', 202, 136);
      }
      this.pfdTex.needsUpdate = true;
    }

    // 2. ND Canvas
    {
      const ctx = this.ndCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.ndCaptPowered) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(128, 178, 108, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(128, 178, 60, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(128, 178);
        ctx.lineTo(148, 120);
        ctx.lineTo(192, 74);
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(128, 168);
        ctx.lineTo(128, 188);
        ctx.moveTo(116, 178);
        ctx.lineTo(140, 178);
        ctx.stroke();
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`GS ${Math.round(state.flightDynamics.groundSpeedKt)} · ${state.environment.windDirDeg}°/${Math.round(state.environment.windKt)}KT`, 10, 20);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`${fcu.ndMode} · ${fcu.ndRangeNm}NM`, 10, 36);
      }
      this.ndTex.needsUpdate = true;
    }

    // 3. Standby ISIS Canvas (powered on DC ESS, synchronized with FCU baro)
    {
      const ctx = this.isisCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 192, 192);
      if (state.systems.electrical.buses.DC_ESS.energized) {
        ctx.save();
        ctx.translate(96, 96);
        ctx.rotate((-state.kinematics.eulerDeg.roll * Math.PI) / 180);
        const pitchPx = state.kinematics.eulerDeg.pitch * 2.8;
        ctx.fillStyle = '#1b5f92';
        ctx.fillRect(-54, -70 + pitchPx, 108, 70);
        ctx.fillStyle = '#6f4723';
        ctx.fillRect(-54, pitchPx, 108, 70);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-50, pitchPx);
        ctx.lineTo(50, pitchPx);
        ctx.stroke();
        ctx.restore();

        // Center yellow winglet datum
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(76, 96);
        ctx.lineTo(90, 96);
        ctx.moveTo(102, 96);
        ctx.lineTo(116, 96);
        ctx.stroke();

        // Standby Airspeed & Baro Altitude boxes
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4, 76, 38, 40);
        ctx.fillRect(140, 76, 48, 40);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(state.kinematics.casKt)}`, 23, 100);
        ctx.fillText(`${Math.round(efis.altitudeFt)}`, 164, 100);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('ISIS STBY', 96, 18);
        ctx.fillText(fcu.baroStd ? 'STD' : `${fcu.baroHpa}`, 96, 180);
      }
      this.isisTex.needsUpdate = true;
    }

    // 4. E/WD Canvas
    {
      const ctx = this.ewdCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.ewdPowered) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        for (const [idx, cx] of [74, 182].entries()) {
          const eng = state.systems.propulsion.engines[idx];
          ctx.beginPath();
          ctx.arc(cx, 66, 36, Math.PI * 0.75, Math.PI * 2.1);
          ctx.stroke();
          ctx.fillStyle = '#22c55e';
          ctx.font = 'bold 15px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${eng.n1Pct.toFixed(1)}%`, cx, 72);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '11px monospace';
          ctx.fillText(`EGT ${Math.round(eng.egtC)}C`, cx, 118);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(
          `FLAP ${state.surfaces.flapConfig} · FOB ${Math.round(state.massBalance.totalFuelKg)} KG`,
          14,
          152,
        );
        const topAlerts = av.alerts.slice(0, 3);
        topAlerts.forEach((a, i) => {
          ctx.fillStyle =
            a.level === 'WARNING' ? '#ef4444' : a.level === 'CAUTION' ? '#f59e0b' : '#22c55e';
          ctx.font = '11px monospace';
          ctx.fillText(a.message.slice(0, 30), 12, 182 + i * 20);
        });
      }
      this.ewdTex.needsUpdate = true;
    }

    // 5. SD Canvas
    {
      const ctx = this.sdCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.sdPowered) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`ECAM SD · ${fcu.sdPage}`, 16, 28);
        ctx.fillStyle = '#22c55e';
        ctx.font = '12px monospace';
        ctx.fillText(
          `G ${Math.round(state.systems.hydraulic.greenPsi)}  B ${Math.round(state.systems.hydraulic.bluePsi)}  Y ${Math.round(state.systems.hydraulic.yellowPsi)}`,
          16,
          72,
        );
        ctx.fillText(
          `AC1 ${state.systems.electrical.buses.AC1.source} · AC2 ${state.systems.electrical.buses.AC2.source}`,
          16,
          106,
        );
        ctx.fillText(`LAW: ${state.systems.flightControls.activeLaw}`, 16, 140);
        ctx.fillText(`CAB ALT ${Math.round(state.systems.ecs.cabinAltFt)} FT`, 16, 174);
        ctx.fillText(
          `APU ${state.systems.apu.phase} ${Math.round(state.systems.apu.rpmPct)}%`,
          16,
          208,
        );
      }
      this.sdTex.needsUpdate = true;
    }

    // 6. FCU Backlit LCD Banner
    {
      const ctx = this.fcuCanvas.getContext('2d')!;
      ctx.fillStyle = '#0c131d';
      ctx.fillRect(0, 0, 512, 96);
      if (acEss) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 24px monospace';
        ctx.textAlign = 'left';
        const spdTxt = fcu.spdManaged
          ? '---*'
          : fcu.machMode
            ? `.${Math.round(fcu.selectedMach * 100)}`
            : `${fcu.selectedSpdKt}`;
        ctx.fillText(`SPD ${spdTxt}`, 14, 56);
        ctx.fillText(
          `HDG ${fcu.hdgManaged ? '---*' : String(fcu.selectedHdgDeg).padStart(3, '0')}`,
          168,
          56,
        );
        ctx.fillText(`ALT ${String(fcu.selectedAltFt).padStart(5, '0')}`, 322, 56);
      } else {
        roundRectPath(ctx, 4, 4, 504, 88, 6);
        ctx.strokeStyle = '#1e293b';
        ctx.stroke();
      }
      this.fcuTex.needsUpdate = true;
    }

    // 7. MCDU Screen on Pedestal
    {
      const ctx = this.mcduCanvas.getContext('2d')!;
      ctx.fillStyle = '#05090f';
      ctx.fillRect(0, 0, 256, 256);
      if (acEss || dcBat) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('MCDU · INIT / PERF', 14, 28);
        ctx.fillStyle = '#22c55e';
        ctx.font = '14px monospace';
        ctx.fillText(`FLT  A320-214`, 14, 62);
        ctx.fillText(`GW   ${(state.massBalance.totalMassKg / 1000).toFixed(1)} T`, 14, 92);
        ctx.fillText(`CG   ${state.massBalance.cgPercentMac.toFixed(1)}% MAC`, 14, 122);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`CRZ  FL${Math.round(fcu.selectedAltFt / 100)}`, 14, 152);
        ctx.fillText(`CONF ${state.surfaces.flapConfig}`, 14, 182);
        ctx.fillStyle = '#f59e0b';
        ctx.fillText(`RUD TRIM ${state.systems.flightControls.rudderTrimDeg.toFixed(1)}°`, 14, 218);
      }
      this.mcduTex.needsUpdate = true;
    }

    // 8. RMP Radio Panel Screen on Pedestal
    {
      const ctx = this.rmpCanvas.getContext('2d')!;
      ctx.fillStyle = '#090e17';
      ctx.fillRect(0, 0, 256, 128);
      if (dcBat) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('VHF1  118.100', 14, 48);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '15px monospace';
        ctx.fillText('STBY  121.500', 14, 92);
      }
      this.rmpTex.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.pfdTex.dispose();
    this.ndTex.dispose();
    this.isisTex.dispose();
    this.ewdTex.dispose();
    this.sdTex.dispose();
    this.fcuTex.dispose();
    this.mcduTex.dispose();
    this.rmpTex.dispose();
    for (const d of this.disposables) d.dispose();
    for (const m of this.materials) m.dispose();
  }
}
