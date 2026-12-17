import * as THREE from 'three';
import type { AircraftState, FlapConfigId } from '../core/types/aircraft';
import { computeEfisTelemetry } from '../sim/avionics/efis';

export type CockpitControlId =
  | 'ovhd-bat1'
  | 'ovhd-bat2'
  | 'ovhd-extpwr'
  | 'ovhd-apu-master'
  | 'ovhd-apu-start'
  | 'ovhd-apu-bleed'
  | 'ovhd-pack1'
  | 'ovhd-adiru1'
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
  | 'ecp-fctl';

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
  private readonly ewdCanvas: HTMLCanvasElement;
  private readonly ewdTex: THREE.CanvasTexture;
  private readonly sdCanvas: HTMLCanvasElement;
  private readonly sdTex: THREE.CanvasTexture;
  private readonly fcuCanvas: HTMLCanvasElement;
  private readonly fcuTex: THREE.CanvasTexture;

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

    // 2. Cockpit Floor, Sidewalls, Rear Bulkhead, Ceiling & Windshield Frame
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

    // Canopy / Windshield pillars framing forward sky & runway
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

    // Subtle windshield glass panes (zero physical transmission for software WebGL speed)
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

    // Create 6 Display Screens (Capt PFD/ND, Upper E/WD, Lower SD, FO ND/PFD)
    this.pfdCanvas = this.makeCanvas(256, 256);
    this.pfdTex = this.makeCanvasTex(this.pfdCanvas, maxAnisotropy);
    this.ndCanvas = this.makeCanvas(256, 256);
    this.ndTex = this.makeCanvasTex(this.ndCanvas, maxAnisotropy);
    this.ewdCanvas = this.makeCanvas(256, 256);
    this.ewdTex = this.makeCanvasTex(this.ewdCanvas, maxAnisotropy);
    this.sdCanvas = this.makeCanvas(256, 256);
    this.sdTex = this.makeCanvasTex(this.sdCanvas, maxAnisotropy);
    this.fcuCanvas = this.makeCanvas(512, 96);
    this.fcuTex = this.makeCanvasTex(this.fcuCanvas, maxAnisotropy);

    const addDuScreen = (
      x: number,
      y: number,
      w: number,
      h: number,
      tex: THREE.CanvasTexture,
      zOff = 0.115,
    ) => {
      const bezel = this.mesh(new THREE.BoxGeometry(w + 0.028, h + 0.028, 0.02), darkTrim);
      bezel.position.set(x, y, zOff);
      mipGroup.add(bezel);

      const mat = this.regMat(
        new THREE.MeshBasicMaterial({
          map: tex,
        }),
      );
      const plane = this.mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.set(x, y, zOff + 0.012);
      mipGroup.add(plane);
    };

    // Captain DU 1 (PFD) & DU 2 (ND)
    addDuScreen(-0.74, 0.08, 0.23, 0.23, this.pfdTex);
    addDuScreen(-0.46, 0.08, 0.23, 0.23, this.ndTex);
    // Center E/WD (Upper) & SD (Lower)
    addDuScreen(0.0, 0.12, 0.22, 0.22, this.ewdTex);
    addDuScreen(0.0, -0.14, 0.22, 0.22, this.sdTex);
    // FO ND & PFD (mirrored educational layout)
    addDuScreen(0.46, 0.08, 0.23, 0.23, this.ndTex);
    addDuScreen(0.74, 0.08, 0.23, 0.23, this.pfdTex);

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

    // 3 green LDG indicators above gear lever
    for (let i = -1; i <= 1; i++) {
      const ldgInd = this.mesh(new THREE.BoxGeometry(0.018, 0.014, 0.012), this.gearGreenMat);
      ldgInd.position.set(0.21 + i * 0.022, 0.17, 0.125);
      mipGroup.add(ldgInd);
    }

    // Glare-shield Hood & FCU Bar
    const glareHood = this.mesh(new THREE.BoxGeometry(2.14, 0.075, 0.34), glareshieldMat);
    glareHood.position.set(0, 0.87, -0.58);
    this.root.add(glareHood);

    const fcuFace = this.mesh(new THREE.BoxGeometry(1.42, 0.11, 0.14), airbusBlue);
    fcuFace.position.set(0, 0.795, -0.51);
    fcuFace.rotation.x = -0.22;
    this.root.add(fcuFace);

    const fcuScreenMat = this.regMat(new THREE.MeshBasicMaterial({ map: this.fcuTex }));
    const fcuLcd = this.mesh(new THREE.PlaneGeometry(0.72, 0.068), fcuScreenMat);
    fcuLcd.position.set(0, 0.815, -0.436);
    fcuLcd.rotation.x = -0.22;
    this.root.add(fcuLcd);

    // FCU Clickable Push-buttons (FD, LS, AP1, A/THR, LOC, APPR, ND Mode, ND Range)
    this.addKorrySwitch(
      'fcu-fd',
      'FCU Flight Director (FD)',
      -0.46,
      0.79,
      -0.445,
      0.036,
      0.024,
      -0.22,
    );
    this.addKorrySwitch(
      'fcu-ls',
      'FCU Landing System (LS)',
      -0.41,
      0.79,
      -0.445,
      0.036,
      0.024,
      -0.22,
    );
    this.addKorrySwitch(
      'fcu-ap1',
      'Autopilot 1 (AP1)',
      -0.045,
      0.768,
      -0.438,
      0.042,
      0.026,
      -0.22,
    );
    this.addKorrySwitch(
      'fcu-athr',
      'Autothrust (A/THR)',
      0.045,
      0.768,
      -0.438,
      0.042,
      0.026,
      -0.22,
    );
    this.addKorrySwitch(
      'fcu-loc',
      'FCU Localizer (LOC)',
      -0.14,
      0.768,
      -0.438,
      0.038,
      0.024,
      -0.22,
    );
    this.addKorrySwitch(
      'fcu-appr',
      'FCU Approach (APPR)',
      0.14,
      0.768,
      -0.438,
      0.042,
      0.024,
      -0.22,
    );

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

    // 4. Center Pedestal (Thrust Levers, Flaps, Speedbrake, ENG Masters, ECP, Park Brake)
    const pedBase = this.mesh(new THREE.BoxGeometry(0.46, 0.42, 1.02), darkTrim);
    pedBase.position.set(0, 0.21, 0.02);
    this.root.add(pedBase);

    const pedTop = this.mesh(new THREE.BoxGeometry(0.43, 0.04, 0.96), airbusBlue);
    pedTop.position.set(0, 0.42, 0.02);
    pedTop.rotation.x = 0.09;
    this.root.add(pedTop);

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

    // Engine Master Switches & Mode Selector
    this.addKorrySwitch('eng1-master', 'ENG 1 MASTER Switch', -0.055, 0.44, 0.15, 0.036, 0.028, 0.09);
    this.addKorrySwitch('eng2-master', 'ENG 2 MASTER Switch', 0.055, 0.44, 0.15, 0.036, 0.028, 0.09);
    this.addKorrySwitch('eng-mode', 'ENG Mode Selector (CRANK/NORM/IGN)', 0, 0.44, 0.18, 0.038, 0.028, 0.09);

    // ECAM Control Panel (ECP) on forward pedestal
    this.addKorrySwitch('ecp-eng', 'ECAM SD: ENG Page', -0.11, 0.455, -0.25, 0.032, 0.022, 0.09);
    this.addKorrySwitch('ecp-elec', 'ECAM SD: ELEC Page', -0.038, 0.455, -0.25, 0.032, 0.022, 0.09);
    this.addKorrySwitch('ecp-hyd', 'ECAM SD: HYD Page', 0.038, 0.455, -0.25, 0.032, 0.022, 0.09);
    this.addKorrySwitch('ecp-fctl', 'ECAM SD: F/CTL Page', 0.11, 0.455, -0.25, 0.032, 0.022, 0.09);

    // Parking Brake Rotary Handle (Aft Pedestal)
    this.parkBrakePivot.position.set(-0.08, 0.42, 0.34);
    this.root.add(this.parkBrakePivot);
    const pbHandle = this.mesh(new THREE.BoxGeometry(0.025, 0.038, 0.068), gripMat);
    pbHandle.position.set(0, 0.02, 0);
    this.registerHit(pbHandle, 'park-brake', 'Parking Brake (Toggle ON / OFF)');
    this.parkBrakePivot.add(pbHandle);

    // 5. Dual Airbus Side-sticks (Captain & First Officer)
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

    // 6. Overhead Panel (Electrical, APU, Bleed/Pack, ADIRU)
    const overheadGroup = new THREE.Group();
    overheadGroup.position.set(0, 1.59, -0.08);
    overheadGroup.rotation.x = 0.42;
    this.root.add(overheadGroup);

    const ovhdBoard = this.mesh(new THREE.BoxGeometry(0.92, 0.06, 0.72), airbusBlue);
    overheadGroup.add(ovhdBoard);

    const addOvhdBtn = (
      id: CockpitControlId,
      label: string,
      x: number,
      z: number,
    ) => {
      const mat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: 0x0f172a,
          emissiveIntensity: 0.4,
          roughness: 0.45,
        }),
      );
      this.buttonMats.set(id, mat);
      const btn = this.mesh(new THREE.BoxGeometry(0.052, 0.024, 0.048), mat);
      btn.position.set(x, -0.038, z);
      this.registerHit(btn, id, label);
      overheadGroup.add(btn);
    };

    // Row 1 (Fwd Overhead): ADIRU 1 & PACK 1
    addOvhdBtn('ovhd-adiru1', 'Overhead: ADIRU 1 (ON / OFF)', -0.32, -0.22);
    addOvhdBtn('ovhd-pack1', 'Overhead: PACK 1 (ON / OFF)', 0.14, -0.14);
    // Row 2 (Mid Overhead): BAT 1, BAT 2, EXT PWR
    addOvhdBtn('ovhd-bat1', 'Overhead: BAT 1 (ON / OFF)', -0.16, 0.02);
    addOvhdBtn('ovhd-bat2', 'Overhead: BAT 2 (ON / OFF)', -0.08, 0.02);
    addOvhdBtn('ovhd-extpwr', 'Overhead: EXT PWR (ON / AVAIL)', 0.02, 0.02);
    // Row 3 (Aft Overhead): APU MASTER, APU START, APU BLEED
    addOvhdBtn('ovhd-apu-master', 'Overhead: APU MASTER SW', -0.12, 0.18);
    addOvhdBtn('ovhd-apu-start', 'Overhead: APU START', -0.03, 0.18);
    addOvhdBtn('ovhd-apu-bleed', 'Overhead: APU BLEED', 0.08, 0.18);

    // 7. Captain & FO Seats (aft of Capt-Eye camera so they frame peripheral view cleanly)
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
    const leverAngle = (tla: number, rev: boolean) =>
      rev ? 0.35 : -tla * 0.62;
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
    this.gearGreenMat.emissiveIntensity = acEss && state.surfaces.gearExtension > 0.92 ? 0.95 : 0.05;

    // 5. Illuminated Korry switch colors
    const setBtn = (id: CockpitControlId, hex: number, lit: boolean) => {
      const m = this.buttonMats.get(id);
      if (!m) return;
      m.color.setHex(lit ? hex : 0x1e293b);
      m.emissive.setHex(lit ? hex : 0x0b111a);
      m.emissiveIntensity = lit ? 0.75 : 0.1;
    };

    setBtn('ovhd-bat1', 0xe2e8f0, sys.electrical.bat1On);
    setBtn('ovhd-bat2', 0xe2e8f0, sys.electrical.bat2On);
    setBtn(
      'ovhd-extpwr',
      sys.electrical.extPwrOn ? 0x38bdf8 : 0x10b981,
      sys.electrical.extPwrConnected,
    );
    setBtn('ovhd-apu-master', 0x38bdf8, sys.apu.masterSwitch && dcBat);
    setBtn(
      'ovhd-apu-start',
      sys.apu.avail ? 0x10b981 : 0x38bdf8,
      (sys.apu.startSwitch || sys.apu.avail) && dcBat,
    );
    setBtn('ovhd-apu-bleed', 0x38bdf8, sys.pneumatic.apuBleedSwitch && dcBat);
    setBtn('ovhd-pack1', 0xe2e8f0, sys.ecs.pack1Switch && acEss);
    setBtn('ovhd-adiru1', 0xe2e8f0, sys.avionics.adiru1On && dcBat);

    setBtn('fcu-fd', 0x10b981, sys.avionics.fcu.fdOn && acEss);
    setBtn('fcu-ls', 0x10b981, sys.avionics.fcu.lsOn && acEss);
    setBtn('fcu-ap1', 0x10b981, sys.avionics.ap1Engaged && acEss);
    setBtn('fcu-athr', 0x10b981, sys.avionics.athrEngaged && acEss);
    setBtn('fcu-loc', 0x10b981, sys.avionics.fcu.locArmed && acEss);
    setBtn('fcu-appr', 0x10b981, sys.avionics.fcu.apprArmed && acEss);

    setBtn('eng1-master', 0x38bdf8, sys.propulsion.engines[0].masterOn && dcBat);
    setBtn('eng2-master', 0x38bdf8, sys.propulsion.engines[1].masterOn && dcBat);
    setBtn('eng-mode', 0xf59e0b, sys.propulsion.modeSelector !== 'NORM' && dcBat);

    const sdPage = sys.avionics.fcu.sdPage;
    setBtn('ecp-eng', 0x10b981, sdPage === 'ENG' && acEss);
    setBtn('ecp-elec', 0x10b981, sdPage === 'ELEC' && acEss);
    setBtn('ecp-hyd', 0x10b981, sdPage === 'HYD' && acEss);
    setBtn('ecp-fctl', 0x10b981, sdPage === 'FCTL' && acEss);

    // 6. Throttle 3D CanvasTexture repaint (~7 Hz or whenever key telemetry shifts)
    const sig = `${state.scenarioId}|${sys.avionics.pfdCaptPowered}|${sys.avionics.ndCaptPowered}|${sys.avionics.adiruAlignedCount}|${Math.round(state.kinematics.casKt)}|${Math.round(state.atmosphere.altitudeFt / 50)}|${sys.avionics.fcu.selectedAltFt}|${sys.avionics.fcu.selectedHdgDeg}|${sys.avionics.fcu.ndMode}|${sys.avionics.fcu.sdPage}|${Math.round(sys.propulsion.engines[0].n1Pct)}|${state.surfaces.flapConfig}|${sys.avionics.ap1Engaged}|${sys.avionics.athrEngaged}`;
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

    // 1. PFD Canvas
    {
      const ctx = this.pfdCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.pfdCaptPowered) {
        // Sky / Ground attitude sphere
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
        // FMA strip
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
        // Speed & Altitude tapes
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
        // Green Flight Plan leg
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(128, 178);
        ctx.lineTo(148, 120);
        ctx.lineTo(192, 74);
        ctx.stroke();
        // Aircraft symbol
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(128, 168);
        ctx.lineTo(128, 188);
        ctx.moveTo(116, 178);
        ctx.lineTo(140, 178);
        ctx.stroke();
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`${fcu.ndMode} · ${fcu.ndRangeNm}NM`, 10, 22);
      }
      this.ndTex.needsUpdate = true;
    }

    // 3. E/WD Canvas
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
        ctx.fillText(`FLAP ${state.surfaces.flapConfig} · FOB ${Math.round(state.massBalance.totalFuelKg)} KG`, 14, 152);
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

    // 4. SD Canvas
    {
      const ctx = this.sdCanvas.getContext('2d')!;
      ctx.fillStyle = '#060a10';
      ctx.fillRect(0, 0, 256, 256);
      if (av.sdPowered) {
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(`ECAM SD · ${fcu.sdPage}`, 16, 28);
        ctx.fillStyle = '#22c55e';
        ctx.font = '12px monospace';
        ctx.fillText(`G ${Math.round(state.systems.hydraulic.greenPsi)}  B ${Math.round(state.systems.hydraulic.bluePsi)}  Y ${Math.round(state.systems.hydraulic.yellowPsi)}`, 16, 72);
        ctx.fillText(`AC1 ${state.systems.electrical.buses.AC1.source} · AC2 ${state.systems.electrical.buses.AC2.source}`, 16, 106);
        ctx.fillText(`LAW: ${state.systems.flightControls.activeLaw}`, 16, 140);
        ctx.fillText(`CAB ALT ${Math.round(state.systems.ecs.cabinAltFt)} FT`, 16, 174);
        ctx.fillText(`APU ${state.systems.apu.phase} ${Math.round(state.systems.apu.rpmPct)}%`, 16, 208);
      }
      this.sdTex.needsUpdate = true;
    }

    // 5. FCU Backlit LCD Banner
    {
      const ctx = this.fcuCanvas.getContext('2d')!;
      ctx.fillStyle = '#0c131d';
      ctx.fillRect(0, 0, 512, 96);
      if (acEss) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 24px monospace';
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
  }

  public dispose(): void {
    this.pfdTex.dispose();
    this.ndTex.dispose();
    this.ewdTex.dispose();
    this.sdTex.dispose();
    this.fcuTex.dispose();
    for (const d of this.disposables) d.dispose();
    for (const m of this.materials) m.dispose();
  }
}
