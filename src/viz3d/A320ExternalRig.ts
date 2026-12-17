import * as THREE from 'three';
import type { AircraftState } from '../core/types/aircraft';

/**
 * Generates A320-214 fuselage texture aligned to LatheGeometry UVs after rotateZ(-PI/2):
 *  - U (X): phi / (2*PI) -> 0/1 = Starboard (+Z), 0.25 = Belly (-Y), 0.5 = Port (-Z), 0.75 = Spine (+Y)
 *  - V (Y): 0 (top of canvas) = Tail (-18.785m) to 1 (bottom) = Nose (+18.785m),
 *    Wait: Three.js CanvasTexture flips Y by default (flipY = true), so canvas y=0 maps to V=1 (tail)
 *    and canvas y=H maps to V=0 (nose)!
 */
function createFuselageLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Base Airbus satin white-gray
  ctx.fillStyle = '#e8edf3';
  ctx.fillRect(0, 0, W, H);

  // Belly fairing gray centered at u = 0.25 (-Y bottom)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(W * 0.14, 0, W * 0.22, H);

  // Longitudinal station mapping: nose (v=0) is y=H, tail (v=1) is y=0
  const yFromNoseFrac = (fracFromNose: number) => H * (1 - fracFromNose);

  // Nose radome subtle gray tip (0..0.04 from nose)
  ctx.fillStyle = '#d1d9e4';
  ctx.fillRect(0, yFromNoseFrac(0.038), W, H * 0.038);

  // Cheatline bands along Starboard (u=0 / u=1) and Port (u=0.5)
  const drawSideBand = (uCenter: number) => {
    const xStart = uCenter * W;
    const bandTopY = yFromNoseFrac(0.90);
    const bandBotY = yFromNoseFrac(0.07);
    const bandH = bandBotY - bandTopY;

    // Navy cheatline
    ctx.fillStyle = '#163b63';
    ctx.fillRect(xStart - 12, bandTopY, 24, bandH);
    // Sky accent stripe
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(xStart - 17, bandTopY, 5, bandH);
  };

  // Starboard wraps across u=0 and u=1
  drawSideBand(0);
  drawSideBand(1);
  // Port is at u=0.5
  drawSideBand(0.5);

  // Cabin passenger windows along both flanks (below spine, above cheatline)
  // Remember +Y spine is u=0.75, Belly is u=0.25; so above centerline on Starboard is u ~ 0.94, Port is u ~ 0.56
  const drawWindows = (uWin: number) => {
    const x = uWin * W;
    ctx.fillStyle = '#0f172a';
    for (let f = 0.16; f <= 0.78; f += 0.017) {
      if (f > 0.44 && f < 0.49) continue; // Overwing exits
      const y = yFromNoseFrac(f);
      ctx.beginPath();
      ctx.roundRect(x - 5, y - 4, 10, 8, 3);
      ctx.fill();
    }
    // Forward & aft doors
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 10, yFromNoseFrac(0.135), 22, 16);
    ctx.strokeRect(x - 10, yFromNoseFrac(0.825), 22, 16);
  };

  drawWindows(0.955);
  drawWindows(0.545);

  // Cockpit wraparound windshields (centered around top-nose u=0.75, station 0.065..0.095 from nose)
  const yCockpit = yFromNoseFrac(0.088);
  const cockpitH = H * 0.028;
  ctx.fillStyle = '#0b1322';
  // Center panes + side eyebrow windows spanning u = 0.62 .. 0.88
  ctx.fillRect(W * 0.64, yCockpit, W * 0.22, cockpitH);
  // Window mullions
  ctx.fillStyle = '#e8edf3';
  for (const mullionU of [0.695, 0.75, 0.805]) {
    ctx.fillRect(W * mullionU - 2, yCockpit, 4, cockpitH);
  }

  // Aircraft designation stencil near aft fuselage on both sides
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px monospace';
  ctx.translate(W * 0.92, yFromNoseFrac(0.72));
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('A320-214 · F-AERO', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px monospace';
  ctx.translate(W * 0.58, yFromNoseFrac(0.72));
  ctx.rotate(Math.PI / 2);
  ctx.fillText('A320-214 · F-AERO', -160, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildAirfoilSection(chord: number, thicknessRatio: number): THREE.Shape {
  const shape = new THREE.Shape();
  const halfT = chord * thicknessRatio * 0.5;
  shape.moveTo(chord * 0.5, 0);
  shape.bezierCurveTo(chord * 0.25, halfT * 1.25, -chord * 0.2, halfT * 0.9, -chord * 0.5, 0.02);
  shape.lineTo(-chord * 0.5, -0.02);
  shape.bezierCurveTo(-chord * 0.2, -halfT * 0.55, chord * 0.25, -halfT * 0.75, chord * 0.5, 0);
  return shape;
}

interface WingPlanformSpec {
  rootX: number;
  rootY: number;
  rootZ: number;
  spanHalf: number;
  rootChord: number;
  tipChord: number;
  sweepMidX: number;
  dihedralDeg: number;
}

function sampleWingAtFrac(spec: WingPlanformSpec, side: 1 | -1, t: number) {
  const zAbs = spec.rootZ + t * spec.spanHalf;
  const chord = THREE.MathUtils.lerp(spec.rootChord, spec.tipChord, t);
  const centerX = spec.rootX - t * spec.sweepMidX;
  const y = spec.rootY + t * spec.spanHalf * Math.tan((spec.dihedralDeg * Math.PI) / 180);
  return {
    xCenter: centerX,
    xLE: centerX + chord * 0.5,
    xTE: centerX - chord * 0.5,
    y,
    z: side * zAbs,
    chord,
  };
}

function createWingMesh(
  spec: WingPlanformSpec,
  side: 1 | -1,
  material: THREE.Material,
): THREE.Mesh {
  const shape = buildAirfoilSection(1, 0.115);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.spanHalf,
    steps: 14,
    bevelEnabled: false,
  });

  const pos = geo.attributes.position;
  const dihedralSlope = Math.tan((spec.dihedralDeg * Math.PI) / 180);

  for (let i = 0; i < pos.count; i++) {
    const zRaw = pos.getZ(i);
    const t = THREE.MathUtils.clamp(zRaw / spec.spanHalf, 0, 1);
    const chord = THREE.MathUtils.lerp(spec.rootChord, spec.tipChord, t);
    const thickScale = THREE.MathUtils.lerp(spec.rootChord, spec.tipChord * 0.85, t);
    const xLocal = spec.rootX + pos.getX(i) * chord - t * spec.sweepMidX;
    const yLocal = spec.rootY + pos.getY(i) * thickScale + zRaw * dihedralSlope;
    const zLocal = side * (spec.rootZ + zRaw);
    pos.setXYZ(i, xLocal, yLocal, zLocal);
  }

  // Flip triangle winding if side === -1 so face normals stay outward
  if (side === -1 && geo.index) {
    const idx = geo.index;
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      idx.setX(i + 1, c);
      idx.setX(i + 2, b);
    }
    idx.needsUpdate = true;
  } else if (side === -1) {
    const arr = pos.array as Float32Array;
    const norm = geo.attributes.normal;
    // Non-indexed ExtrudeGeometry: swap vertex 1 and 2 of each triangle
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const tmp = arr[(i + 1) * 3 + k];
        arr[(i + 1) * 3 + k] = arr[(i + 2) * 3 + k];
        arr[(i + 2) * 3 + k] = tmp;
      }
    }
    if (norm) norm.needsUpdate = true;
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const MAIN_WING_SPEC: WingPlanformSpec = {
  rootX: 1.4,
  rootY: -0.78,
  rootZ: 1.85,
  spanHalf: 15.2,
  rootChord: 5.5,
  tipChord: 1.65,
  sweepMidX: 6.9,
  dihedralDeg: 5.1,
};

const HSTAB_SPEC: WingPlanformSpec = {
  rootX: -15.3,
  rootY: 0.92,
  rootZ: 0.35,
  spanHalf: 5.85,
  rootChord: 2.8,
  tipChord: 1.0,
  sweepMidX: 2.4,
  dihedralDeg: 5.5,
};

export class A320ExternalRig {
  public readonly root = new THREE.Group();
  private readonly airframeGroup = new THREE.Group();

  private readonly flapLeft = new THREE.Group();
  private readonly flapRight = new THREE.Group();
  private readonly slatLeft = new THREE.Group();
  private readonly slatRight = new THREE.Group();
  private readonly aileronLeft = new THREE.Group();
  private readonly aileronRight = new THREE.Group();
  private readonly spoilersLeft: THREE.Mesh[] = [];
  private readonly spoilersRight: THREE.Mesh[] = [];
  private readonly elevatorLeft = new THREE.Group();
  private readonly elevatorRight = new THREE.Group();
  private readonly rudder = new THREE.Group();
  private readonly fanLeft = new THREE.Group();
  private readonly fanRight = new THREE.Group();
  private readonly gearNoseGroup = new THREE.Group();
  private readonly gearMainLeft = new THREE.Group();
  private readonly gearMainRight = new THREE.Group();

  private readonly structuralGroup = new THREE.Group();
  private readonly axesGroup = new THREE.Group();
  private readonly dimensionsGroup = new THREE.Group();
  private readonly aeroVectorsGroup = new THREE.Group();
  private readonly liftArrow: THREE.ArrowHelper;
  private readonly dragArrow: THREE.ArrowHelper;
  private readonly thrustArrow: THREE.ArrowHelper;
  private readonly weightArrow: THREE.ArrowHelper;
  private readonly cgMarker: THREE.Mesh;
  private readonly fuelLeftMesh: THREE.Mesh;
  private readonly fuelCenterMesh: THREE.Mesh;
  private readonly fuelRightMesh: THREE.Mesh;
  private readonly hydGreenMat: THREE.MeshStandardMaterial;
  private readonly hydBlueMat: THREE.MeshStandardMaterial;
  private readonly hydYellowMat: THREE.MeshStandardMaterial;
  private readonly elecBusMat: THREE.MeshStandardMaterial;
  private readonly combustorMatLeft: THREE.MeshStandardMaterial;
  private readonly combustorMatRight: THREE.MeshStandardMaterial;

  // Exterior Lighting emitters & cones
  private readonly navRedMat: THREE.MeshStandardMaterial;
  private readonly navGreenMat: THREE.MeshStandardMaterial;
  private readonly navWhiteMat: THREE.MeshStandardMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly strobeMat: THREE.MeshStandardMaterial;
  private readonly landingLightMat: THREE.MeshStandardMaterial;
  private readonly taxiLightMat: THREE.MeshStandardMaterial;
  private readonly landingCones: THREE.Mesh[] = [];
  private readonly taxiCone: THREE.Mesh;

  private readonly skinMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private lastXray = false;
  private flapRightRestX = 0;
  private flapLeftRestX = 0;

  constructor(maxAnisotropy: number) {
    this.airframeGroup.rotation.order = 'YZX';
    this.root.add(this.airframeGroup);

    const fuselageTex = createFuselageLiveryTexture(maxAnisotropy);
    this.disposables.push(fuselageTex);

    const fuselageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fuselageTex,
      roughness: 0.34,
      metalness: 0.08,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ed,
      roughness: 0.36,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.54,
      metalness: 0.25,
    });
    const nacelleMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.3,
      metalness: 0.22,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.84,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.9,
      metalness: 0.05,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x164e78,
      roughness: 0.36,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.36,
      metalness: 0.18,
    });

    this.skinMaterials.push(fuselageMat, wingMat, tailMat);
    this.disposables.push(
      fuselageMat,
      wingMat,
      darkTrimMat,
      nacelleMat,
      metalMat,
      tireMat,
      tailMat,
      accentMat,
    );

    // 1. Fuselage (37.57 m along X, radius 1.975 m)
    const lathePts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 18.785),
      new THREE.Vector2(0.62, 18.3),
      new THREE.Vector2(1.22, 17.3),
      new THREE.Vector2(1.62, 16.0),
      new THREE.Vector2(1.94, 14.2),
      new THREE.Vector2(1.975, 11.5),
      new THREE.Vector2(1.975, -8.5),
      new THREE.Vector2(1.62, -12.5),
      new THREE.Vector2(1.02, -16.0),
      new THREE.Vector2(0.32, -18.785),
      new THREE.Vector2(0.0, -18.785),
    ];
    const fuseGeo = new THREE.LatheGeometry(lathePts, 36);
    fuseGeo.rotateZ(-Math.PI / 2);
    const fuselageMesh = new THREE.Mesh(fuseGeo, fuselageMat);
    fuselageMesh.castShadow = true;
    fuselageMesh.receiveShadow = true;
    this.airframeGroup.add(fuselageMesh);
    this.disposables.push(fuseGeo);

    // Wing-body belly fairing
    const bellyGeo = new THREE.CapsuleGeometry(1.68, 7.6, 8, 18);
    bellyGeo.rotateZ(Math.PI / 2);
    bellyGeo.scale(1, 0.58, 1.1);
    const bellyMesh = new THREE.Mesh(bellyGeo, darkTrimMat);
    bellyMesh.position.set(0.5, -1.24, 0);
    this.airframeGroup.add(bellyMesh);
    this.disposables.push(bellyGeo);

    // 2. Main Wings (Span 34.10 m) & Signature Wingtip Fences
    const rightWing = createWingMesh(MAIN_WING_SPEC, 1, wingMat);
    const leftWing = createWingMesh(MAIN_WING_SPEC, -1, wingMat);
    this.airframeGroup.add(rightWing, leftWing);
    this.disposables.push(rightWing.geometry, leftWing.geometry);

    const fenceGeo = new THREE.BoxGeometry(1.3, 1.45, 0.09);
    this.disposables.push(fenceGeo);
    for (const side of [-1, 1] as const) {
      const tip = sampleWingAtFrac(MAIN_WING_SPEC, side, 1);
      const fence = new THREE.Mesh(fenceGeo, accentMat);
      fence.position.set(tip.xCenter, tip.y + 0.1, tip.z);
      this.airframeGroup.add(fence);
    }

    // 3. Flush Wing Control Surfaces aligned to exact LE/TE vectors
    const addControlStrip = (
      side: 1 | -1,
      t0: number,
      t1: number,
      edge: 'LE' | 'TE',
      chordSize: number,
      thickness: number,
      pivot: THREE.Group,
      mat: THREE.Material,
    ) => {
      const p0 = sampleWingAtFrac(MAIN_WING_SPEC, side, t0);
      const p1 = sampleWingAtFrac(MAIN_WING_SPEC, side, t1);
      const x0 = edge === 'LE' ? p0.xLE : p0.xTE;
      const x1 = edge === 'LE' ? p1.xLE : p1.xTE;
      const midX = (x0 + x1) * 0.5;
      const midY = (p0.y + p1.y) * 0.5;
      const midZ = (p0.z + p1.z) * 0.5;

      const dx = x1 - x0;
      const dy = p1.y - p0.y;
      const dz = p1.z - p0.z;
      const length = Math.hypot(dx, dy, dz);

      const geo = new THREE.BoxGeometry(chordSize, thickness, length * 0.96);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(edge === 'LE' ? chordSize * 0.35 : -chordSize * 0.38, 0, 0);

      pivot.add(mesh);
      pivot.position.set(midX, midY, midZ);
      // Align local Z along (dx, dy, dz)
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      if (side === -1) dir.negate();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        dir,
      );
      pivot.quaternion.copy(quat);
      this.airframeGroup.add(pivot);
      return midX;
    };

    this.flapRightRestX = addControlStrip(1, 0.04, 0.62, 'TE', 0.85, 0.12, this.flapRight, accentMat);
    this.flapLeftRestX = addControlStrip(-1, 0.04, 0.62, 'TE', 0.85, 0.12, this.flapLeft, accentMat);
    addControlStrip(1, 0.16, 0.94, 'LE', 0.44, 0.12, this.slatRight, metalMat);
    addControlStrip(-1, 0.16, 0.94, 'LE', 0.44, 0.12, this.slatLeft, metalMat);
    addControlStrip(1, 0.66, 0.95, 'TE', 0.6, 0.1, this.aileronRight, darkTrimMat);
    addControlStrip(-1, 0.66, 0.95, 'TE', 0.6, 0.1, this.aileronLeft, darkTrimMat);

    // 5 Spoilers per wing mounted flush on upper surface ahead of flaps
    const spoilerGeo = new THREE.BoxGeometry(0.62, 0.05, 1.18);
    this.disposables.push(spoilerGeo);
    for (const [side, arr] of [
      [1, this.spoilersRight],
      [-1, this.spoilersLeft],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const t = 0.12 + i * 0.105;
        const p = sampleWingAtFrac(MAIN_WING_SPEC, side, t);
        const sp = new THREE.Mesh(spoilerGeo, darkTrimMat);
        sp.position.set(p.xTE + 0.65, p.y + 0.14, p.z);
        sp.rotation.y = side * 0.24;
        this.airframeGroup.add(sp);
        arr.push(sp);
      }
    }

    // 4. Twin Underwing CFM56-5B4/3 Nacelles
    const buildEngine = (side: 1 | -1, fanGroup: THREE.Group) => {
      const engGroup = new THREE.Group();
      engGroup.position.set(2.9, -1.72, side * 5.75);

      const cowlPts = [
        new THREE.Vector2(1.06, 1.95),
        new THREE.Vector2(1.25, 1.3),
        new THREE.Vector2(1.27, 0.1),
        new THREE.Vector2(1.08, -1.35),
        new THREE.Vector2(0.84, -1.35),
        new THREE.Vector2(0.95, 0.4),
        new THREE.Vector2(1.0, 1.95),
      ];
      const cowlGeo = new THREE.LatheGeometry(cowlPts, 28);
      cowlGeo.rotateZ(-Math.PI / 2);
      const cowlMesh = new THREE.Mesh(cowlGeo, nacelleMat);
      cowlMesh.castShadow = true;
      engGroup.add(cowlMesh);
      this.disposables.push(cowlGeo);

      const lipGeo = new THREE.TorusGeometry(1.03, 0.065, 12, 28);
      lipGeo.rotateY(Math.PI / 2);
      const lipMesh = new THREE.Mesh(lipGeo, metalMat);
      lipMesh.position.set(1.94, 0, 0);
      engGroup.add(lipMesh);
      this.disposables.push(lipGeo);

      const nozzleGeo = new THREE.ConeGeometry(0.58, 1.45, 22);
      nozzleGeo.rotateZ(Math.PI / 2);
      const nozzleMesh = new THREE.Mesh(nozzleGeo, metalMat);
      nozzleMesh.position.set(-1.75, 0, 0);
      engGroup.add(nozzleMesh);
      this.disposables.push(nozzleGeo);

      const pylonGeo = new THREE.BoxGeometry(2.6, 1.25, 0.34);
      const pylonMesh = new THREE.Mesh(pylonGeo, wingMat);
      pylonMesh.position.set(-0.35, 1.05, 0);
      engGroup.add(pylonMesh);
      this.disposables.push(pylonGeo);

      const spinnerGeo = new THREE.ConeGeometry(0.28, 0.55, 18);
      spinnerGeo.rotateZ(-Math.PI / 2);
      const spinner = new THREE.Mesh(spinnerGeo, darkTrimMat);
      spinner.position.set(0.2, 0, 0);
      fanGroup.add(spinner);
      this.disposables.push(spinnerGeo);

      const bladeGeo = new THREE.BoxGeometry(0.05, 0.92, 0.16);
      this.disposables.push(bladeGeo);
      for (let b = 0; b < 16; b++) {
        const blade = new THREE.Mesh(bladeGeo, metalMat);
        const angle = (b / 16) * Math.PI * 2;
        blade.position.set(0, Math.cos(angle) * 0.52, Math.sin(angle) * 0.52);
        blade.rotation.x = angle;
        blade.rotation.y = 0.42;
        fanGroup.add(blade);
      }
      const coreMat = side === -1 ? this.combustorMatLeft : this.combustorMatRight;
      const coreGlowGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.85, 18);
      coreGlowGeo.rotateZ(Math.PI / 2);
      const coreGlowMesh = new THREE.Mesh(coreGlowGeo, coreMat);
      coreGlowMesh.position.set(-1.32, 0, 0);
      engGroup.add(coreGlowMesh);
      this.disposables.push(coreGlowGeo);

      fanGroup.position.set(1.28, 0, 0);
      engGroup.add(fanGroup);

      this.airframeGroup.add(engGroup);
    };

    this.combustorMatLeft = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xf97316,
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.5,
    });
    this.combustorMatRight = this.combustorMatLeft.clone();
    this.disposables.push(this.combustorMatLeft, this.combustorMatRight);

    buildEngine(-1, this.fanLeft);
    buildEngine(1, this.fanRight);

    // 5. Empennage (Vertical Tailfin & Rudder + Horizontal Stabilizers & Elevators)
    const vTailShape = new THREE.Shape();
    vTailShape.moveTo(0, 0);
    vTailShape.lineTo(-4.8, 0);
    vTailShape.lineTo(-6.9, 6.4);
    vTailShape.lineTo(-4.7, 6.4);
    vTailShape.closePath();

    const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.04,
      bevelSegments: 2,
    });
    vTailGeo.translate(0, 0, -0.13);
    const vTailMesh = new THREE.Mesh(vTailGeo, tailMat);
    vTailMesh.position.set(-12.2, 1.45, 0);
    vTailMesh.castShadow = true;
    this.airframeGroup.add(vTailMesh);
    this.disposables.push(vTailGeo);

    // Flush Rudder aligned along vertical tail trailing edge (-4.8, 0) -> (-6.9, 6.4)
    const rudderGeo = new THREE.BoxGeometry(0.95, 5.9, 0.16);
    const rudderMesh = new THREE.Mesh(rudderGeo, accentMat);
    rudderMesh.position.set(-0.42, 0, 0);
    this.rudder.add(rudderMesh);
    this.rudder.position.set(-18.0, 4.55, 0);
    this.rudder.rotation.z = Math.atan2(2.1, 6.4);
    this.airframeGroup.add(this.rudder);
    this.disposables.push(rudderGeo);

    // Horizontal Stabilizers & Flush Elevators
    const hStabRight = createWingMesh(HSTAB_SPEC, 1, tailMat);
    const hStabLeft = createWingMesh(HSTAB_SPEC, -1, tailMat);
    this.airframeGroup.add(hStabRight, hStabLeft);
    this.disposables.push(hStabRight.geometry, hStabLeft.geometry);

    const elevGeo = new THREE.BoxGeometry(0.58, 0.09, 4.9);
    this.disposables.push(elevGeo);
    for (const [side, pivot] of [
      [1, this.elevatorRight],
      [-1, this.elevatorLeft],
    ] as const) {
      const p0 = sampleWingAtFrac(HSTAB_SPEC, side, 0.1);
      const p1 = sampleWingAtFrac(HSTAB_SPEC, side, 0.92);
      const mesh = new THREE.Mesh(elevGeo, accentMat);
      mesh.position.set(-0.25, 0, 0);
      pivot.add(mesh);
      pivot.position.set((p0.xTE + p1.xTE) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
      const dir = new THREE.Vector3(p1.xTE - p0.xTE, p1.y - p0.y, p1.z - p0.z).normalize();
      if (side === -1) dir.negate();
      pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      this.airframeGroup.add(pivot);
    }

    // 6. Tricycle Landing Gear (Wheelbase 12.64 m, Track 7.59 m)
    const strutGeo = new THREE.CylinderGeometry(0.11, 0.1, 2.05, 12);
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.34, 20);
    tireGeo.rotateX(Math.PI / 2);
    const noseTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 18);
    noseTireGeo.rotateX(Math.PI / 2);
    this.disposables.push(strutGeo, tireGeo, noseTireGeo);

    const noseStrut = new THREE.Mesh(strutGeo, metalMat);
    noseStrut.position.set(0, -1.0, 0);
    this.gearNoseGroup.add(noseStrut);
    for (const tz of [-0.2, 0.2]) {
      const nt = new THREE.Mesh(noseTireGeo, tireMat);
      nt.position.set(0, -2.02, tz);
      this.gearNoseGroup.add(nt);
    }
    this.gearNoseGroup.position.set(13.2, -1.25, 0);
    this.airframeGroup.add(this.gearNoseGroup);

    for (const [side, group] of [
      [-1, this.gearMainLeft],
      [1, this.gearMainRight],
    ] as const) {
      const mainStrut = new THREE.Mesh(strutGeo, metalMat);
      mainStrut.position.set(0, -1.0, 0);
      group.add(mainStrut);
      for (const tz of [-0.26, 0.26]) {
        const mt = new THREE.Mesh(tireGeo, tireMat);
        mt.position.set(0, -1.96, tz);
        mt.castShadow = true;
        group.add(mt);
      }
      group.position.set(0.56, -1.18, side * 3.795);
      this.airframeGroup.add(group);
    }

    // 6b. Exterior Lighting Array (NAV, Beacon, Strobe, Landing, Taxi)
    const bulbGeo = new THREE.SphereGeometry(0.16, 12, 12);
    const coneGeo = new THREE.ConeGeometry(1.5, 11, 16, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    this.disposables.push(bulbGeo, coneGeo);

    this.navRedMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0xef4444,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.navGreenMat = new THREE.MeshStandardMaterial({
      color: 0x052e16,
      emissive: 0x22c55e,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.navWhiteMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xf8fafc,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: 0x450a0a,
      emissive: 0xff2222,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    this.strobeMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.15,
    });
    this.landingLightMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xfffbeb,
      emissiveIntensity: 0,
      roughness: 0.15,
    });
    this.taxiLightMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xfef3c7,
      emissiveIntensity: 0,
      roughness: 0.15,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(
      this.navRedMat,
      this.navGreenMat,
      this.navWhiteMat,
      this.beaconMat,
      this.strobeMat,
      this.landingLightMat,
      this.taxiLightMat,
      beamMat,
    );

    const portTip = sampleWingAtFrac(MAIN_WING_SPEC, -1, 1);
    const stbdTip = sampleWingAtFrac(MAIN_WING_SPEC, 1, 1);

    const portNav = new THREE.Mesh(bulbGeo, this.navRedMat);
    portNav.position.set(portTip.xLE - 0.15, portTip.y + 0.05, portTip.z - 0.12);
    const stbdNav = new THREE.Mesh(bulbGeo, this.navGreenMat);
    stbdNav.position.set(stbdTip.xLE - 0.15, stbdTip.y + 0.05, stbdTip.z + 0.12);
    const tailNav = new THREE.Mesh(bulbGeo, this.navWhiteMat);
    tailNav.position.set(-18.85, 1.35, 0);

    const portStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    portStrobe.position.set(portTip.xTE + 0.1, portTip.y + 0.05, portTip.z - 0.14);
    const stbdStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    stbdStrobe.position.set(stbdTip.xTE + 0.1, stbdTip.y + 0.05, stbdTip.z + 0.14);
    const tailStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    tailStrobe.position.set(-18.85, 1.55, 0);

    const topBeacon = new THREE.Mesh(bulbGeo, this.beaconMat);
    topBeacon.position.set(-1.5, 2.02, 0);
    const bellyBeacon = new THREE.Mesh(bulbGeo, this.beaconMat);
    bellyBeacon.position.set(2.0, -1.78, 0);

    this.airframeGroup.add(
      portNav,
      stbdNav,
      tailNav,
      portStrobe,
      stbdStrobe,
      tailStrobe,
      topBeacon,
      bellyBeacon,
    );

    for (const side of [-1, 1] as const) {
      const lamp = new THREE.Mesh(bulbGeo, this.landingLightMat);
      lamp.position.set(2.9, -0.95, side * 2.25);
      this.airframeGroup.add(lamp);

      const cone = new THREE.Mesh(coneGeo, beamMat);
      cone.position.set(8.4, -1.15, side * 2.25);
      cone.visible = false;
      this.airframeGroup.add(cone);
      this.landingCones.push(cone);
    }

    const taxiBulb = new THREE.Mesh(bulbGeo, this.taxiLightMat);
    taxiBulb.position.set(0.18, -1.25, 0);
    this.gearNoseGroup.add(taxiBulb);
    this.taxiCone = new THREE.Mesh(coneGeo, beamMat);
    this.taxiCone.scale.set(0.7, 0.7, 0.7);
    this.taxiCone.position.set(4.1, -1.45, 0);
    this.taxiCone.visible = false;
    this.gearNoseGroup.add(this.taxiCone);

    // 7. Foundation Engineering Overlays (X-Ray Structural Spars/Ribs, Body Axes, Dimensions)
    const sparMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.6,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.4,
    });
    this.disposables.push(sparMat, ribMat);

    const ringGeo = new THREE.TorusGeometry(1.75, 0.055, 8, 28);
    ringGeo.rotateY(Math.PI / 2);
    this.disposables.push(ringGeo);
    for (let x = -9; x <= 12; x += 2.6) {
      const ring = new THREE.Mesh(ringGeo, sparMat);
      ring.position.set(x, 0, 0);
      this.structuralGroup.add(ring);
    }

    // Swept Front & Rear Wing Spars
    for (const side of [-1, 1] as const) {
      const rootP = sampleWingAtFrac(MAIN_WING_SPEC, side, 0);
      const tipP = sampleWingAtFrac(MAIN_WING_SPEC, side, 0.96);
      for (const chordFrac of [0.22, -0.25]) {
        const pStart = new THREE.Vector3(
          rootP.xCenter + rootP.chord * chordFrac,
          rootP.y,
          rootP.z,
        );
        const pEnd = new THREE.Vector3(
          tipP.xCenter + tipP.chord * chordFrac,
          tipP.y,
          tipP.z,
        );
        const len = pStart.distanceTo(pEnd);
        const sparGeo = new THREE.BoxGeometry(0.16, 0.24, len);
        this.disposables.push(sparGeo);
        const spar = new THREE.Mesh(sparGeo, ribMat);
        spar.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
        spar.lookAt(pEnd);
        this.structuralGroup.add(spar);
      }
    }

    const cgGeo = new THREE.SphereGeometry(0.42, 20, 20);
    const cgMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xbe123c,
      emissiveIntensity: 0.55,
    });
    this.cgMarker = new THREE.Mesh(cgGeo, cgMat);
    this.cgMarker.position.set(0.6, 0, 0);
    this.structuralGroup.add(this.cgMarker);
    this.disposables.push(cgGeo, cgMat);

    // X-Ray Fuel Tank Volumes (Wing Left, Center Box, Wing Right)
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    });
    const wingTankGeo = new THREE.BoxGeometry(1.25, 0.34, 7.6);
    const centerTankGeo = new THREE.BoxGeometry(3.0, 0.56, 2.6);
    this.disposables.push(fuelMat, wingTankGeo, centerTankGeo);

    this.fuelLeftMesh = new THREE.Mesh(wingTankGeo, fuelMat);
    this.fuelLeftMesh.position.set(-0.32, -0.34, -6.9);
    this.fuelLeftMesh.rotation.y = -0.39;

    this.fuelRightMesh = new THREE.Mesh(wingTankGeo, fuelMat);
    this.fuelRightMesh.position.set(-0.32, -0.34, 6.9);
    this.fuelRightMesh.rotation.y = 0.39;

    this.fuelCenterMesh = new THREE.Mesh(centerTankGeo, fuelMat);
    this.fuelCenterMesh.position.set(0.8, -0.78, 0);

    this.structuralGroup.add(this.fuelLeftMesh, this.fuelCenterMesh, this.fuelRightMesh);

    // X-Ray Hydraulic Conduits (Green, Blue, Yellow)
    this.hydGreenMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0,
      roughness: 0.3,
    });
    this.hydBlueMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0,
      roughness: 0.3,
    });
    this.hydYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0,
      roughness: 0.3,
    });
    this.elecBusMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    const conduitGeo = new THREE.BoxGeometry(24.0, 0.11, 0.11);
    const elecSpineGeo = new THREE.BoxGeometry(21.0, 0.14, 0.22);
    this.disposables.push(
      this.hydGreenMat,
      this.hydBlueMat,
      this.hydYellowMat,
      this.elecBusMat,
      conduitGeo,
      elecSpineGeo,
    );

    const greenLine = new THREE.Mesh(conduitGeo, this.hydGreenMat);
    greenLine.position.set(-2.5, -0.95, -0.45);
    const blueLine = new THREE.Mesh(conduitGeo, this.hydBlueMat);
    blueLine.position.set(-2.5, -0.95, 0);
    const yellowLine = new THREE.Mesh(conduitGeo, this.hydYellowMat);
    yellowLine.position.set(-2.5, -0.95, 0.45);
    const elecLine = new THREE.Mesh(elecSpineGeo, this.elecBusMat);
    elecLine.position.set(2.0, 0.95, 0);
    this.structuralGroup.add(greenLine, blueLine, yellowLine, elecLine);

    this.structuralGroup.visible = false;
    this.airframeGroup.add(this.structuralGroup);

    const xbArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      10,
      0xef4444,
      1.2,
      0.55,
    );
    const ybArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      10,
      0x10b981,
      1.2,
      0.55,
    );
    const zbArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 0),
      6.5,
      0x38bdf8,
      1.0,
      0.5,
    );
    this.axesGroup.add(xbArrow, ybArrow, zbArrow);
    this.axesGroup.visible = false;
    this.airframeGroup.add(this.axesGroup);

    const dimMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    this.disposables.push(dimMat);
    const spanPts = [
      new THREE.Vector3(-5.5, -3.52, -17.05),
      new THREE.Vector3(-5.5, -3.52, 17.05),
    ];
    const lenPts = [
      new THREE.Vector3(-18.785, -3.52, -19.5),
      new THREE.Vector3(18.785, -3.52, -19.5),
    ];
    const spanGeo = new THREE.BufferGeometry().setFromPoints(spanPts);
    const lenGeo = new THREE.BufferGeometry().setFromPoints(lenPts);
    this.disposables.push(spanGeo, lenGeo);
    this.dimensionsGroup.add(
      new THREE.Line(spanGeo, dimMat),
      new THREE.Line(lenGeo, dimMat),
    );
    this.dimensionsGroup.visible = false;
    this.airframeGroup.add(this.dimensionsGroup);

    // 8. Live 3D Aerodynamic Force Vectors (Lift, Drag, Thrust, Weight)
    this.liftArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      6,
      0x10b981,
      1.1,
      0.55,
    );
    this.dragArrow = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      3,
      0xf59e0b,
      0.9,
      0.45,
    );
    this.thrustArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, -1.2, 0),
      3,
      0x38bdf8,
      0.9,
      0.45,
    );
    this.weightArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 0),
      6,
      0xf43f5e,
      1.1,
      0.55,
    );
    this.aeroVectorsGroup.add(
      this.liftArrow,
      this.dragArrow,
      this.thrustArrow,
      this.weightArrow,
    );
    this.aeroVectorsGroup.visible = false;
    this.root.add(this.aeroVectorsGroup);
  }

  public syncFromState(state: AircraftState, dtSec: number): void {
    const { surfaces, kinematics, massBalance, viewOptions, flightDynamics } = state;

    const groundClearance = 3.6;
    const altOffset = !kinematics.onGround
      ? 4.2
      : surfaces.gearExtension * groundClearance;
    this.airframeGroup.position.y = altOffset;

    const baseYaw =
      state.scenarioId === 'cruise-fl350'
        ? 95
        : state.scenarioId === 'approach-conf2'
          ? 272
          : 270;
    const relYawDeg = ((((kinematics.eulerDeg.yaw - baseYaw) % 360) + 540) % 360) - 180;
    this.airframeGroup.rotation.y = -THREE.MathUtils.degToRad(relYawDeg);
    this.airframeGroup.rotation.z = THREE.MathUtils.degToRad(kinematics.eulerDeg.pitch);
    this.airframeGroup.rotation.x = THREE.MathUtils.degToRad(kinematics.eulerDeg.roll);

    // Flap Fowler translation + droop (trailing edge at -X: +rotation.z droops down)
    const flapFrac = surfaces.flapDeg / 40;
    this.flapRight.position.x = this.flapRightRestX - flapFrac * 0.42;
    this.flapLeft.position.x = this.flapLeftRestX - flapFrac * 0.42;
    if (this.flapRight.children[0]) {
      this.flapRight.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.flapDeg) * 0.85;
    }
    if (this.flapLeft.children[0]) {
      this.flapLeft.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.flapDeg) * 0.85;
    }

    // Slat droop (leading edge at +X: -rotation.z droops down)
    if (this.slatRight.children[0]) {
      this.slatRight.children[0].rotation.z = -THREE.MathUtils.degToRad(surfaces.slatDeg) * 0.7;
    }
    if (this.slatLeft.children[0]) {
      this.slatLeft.children[0].rotation.z = -THREE.MathUtils.degToRad(surfaces.slatDeg) * 0.7;
    }

    if (this.aileronRight.children[0]) {
      this.aileronRight.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.aileronRightDeg);
    }
    if (this.aileronLeft.children[0]) {
      this.aileronLeft.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.aileronLeftDeg);
    }

    if (this.elevatorRight.children[0]) {
      this.elevatorRight.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.elevatorDeg);
    }
    if (this.elevatorLeft.children[0]) {
      this.elevatorLeft.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.elevatorDeg);
    }

    if (this.rudder.children[0]) {
      this.rudder.children[0].rotation.y = THREE.MathUtils.degToRad(surfaces.rudderDeg);
    }

    const spoilerAngle = surfaces.spoilersFrac * THREE.MathUtils.degToRad(45);
    for (const sp of this.spoilersLeft) sp.rotation.z = spoilerAngle;
    for (const sp of this.spoilersRight) sp.rotation.z = spoilerAngle;

    const retract = 1 - surfaces.gearExtension;
    this.gearNoseGroup.rotation.z = -retract * 1.65;
    this.gearNoseGroup.visible = surfaces.gearExtension > 0.05;
    this.gearMainLeft.rotation.x = -retract * 1.55;
    this.gearMainRight.rotation.x = retract * 1.55;
    this.gearMainLeft.visible = surfaces.gearExtension > 0.05;
    this.gearMainRight.visible = surfaces.gearExtension > 0.05;

    const fanSpeedL = (surfaces.n1Percent[0] / 100) * 32;
    const fanSpeedR = (surfaces.n1Percent[1] / 100) * 32;
    this.fanLeft.rotation.x += fanSpeedL * dtSec;
    this.fanRight.rotation.x += fanSpeedR * dtSec;

    if (viewOptions.xrayMode !== this.lastXray) {
      this.lastXray = viewOptions.xrayMode;
      for (const mat of this.skinMaterials) {
        mat.transparent = viewOptions.xrayMode;
        mat.opacity = viewOptions.xrayMode ? 0.24 : 1.0;
        mat.depthWrite = !viewOptions.xrayMode;
        mat.needsUpdate = true;
      }
      this.structuralGroup.visible = viewOptions.xrayMode;
    }

    const cgOffsetNorm = (massBalance.cgPercentMac - 26.5) / 100;
    this.cgMarker.position.x = 0.6 - cgOffsetNorm * 4.19;

    // Live X-Ray subsystem state sync
    this.fuelLeftMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelWingLeftKg / 6200, 0.04, 1.0);
    this.fuelLeftMesh.visible = massBalance.fuelWingLeftKg > 1;
    this.fuelRightMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelWingRightKg / 6200, 0.04, 1.0);
    this.fuelRightMesh.visible = massBalance.fuelWingRightKg > 1;
    this.fuelCenterMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelCenterKg / 6500, 0.04, 1.0);
    this.fuelCenterMesh.visible = massBalance.fuelCenterKg > 1;

    const { hydraulic, electrical, propulsion } = state.systems;
    const gUp = hydraulic.availGreen > 0.5;
    const bUp = hydraulic.availBlue > 0.5;
    const yUp = hydraulic.availYellow > 0.5;
    this.hydGreenMat.color.setHex(gUp ? 0x10b981 : 0x334155);
    this.hydGreenMat.emissiveIntensity = gUp ? 0.65 : 0;
    this.hydBlueMat.color.setHex(bUp ? 0x38bdf8 : 0x334155);
    this.hydBlueMat.emissiveIntensity = bUp ? 0.65 : 0;
    this.hydYellowMat.color.setHex(yUp ? 0xfacc15 : 0x334155);
    this.hydYellowMat.emissiveIntensity = yUp ? 0.65 : 0;

    const mainAcOn = electrical.buses.AC1.energized || electrical.buses.AC2.energized;
    const essOnly = !mainAcOn && electrical.buses.AC_ESS.energized;
    this.elecBusMat.color.setHex(mainAcOn ? 0x38bdf8 : essOnly ? 0xf59e0b : 0x1e293b);
    this.elecBusMat.emissive.setHex(mainAcOn ? 0x0284c7 : essOnly ? 0xd97706 : 0x000000);
    this.elecBusMat.emissiveIntensity = mainAcOn ? 0.75 : essOnly ? 0.55 : 0;

    const egtL = propulsion.engines[0].egtC;
    const egtR = propulsion.engines[1].egtC;
    this.combustorMatLeft.emissiveIntensity = THREE.MathUtils.clamp((egtL - 120) / 680, 0, 1.15);
    this.combustorMatRight.emissiveIntensity = THREE.MathUtils.clamp((egtR - 120) / 680, 0, 1.15);

    // Exterior Lights Animation (powered by DC_BAT / AC buses)
    const busPower =
      electrical.buses.DC_BAT.energized || electrical.buses.AC1.energized;
    const lt = state.systems.exteriorLights;
    const tSec = state.clock.simTimeSec || performance.now() / 1000;
    const navOn = busPower && lt.nav;
    const beaconFlash = busPower && lt.beacon && Math.sin(tSec * Math.PI * 2.0) > 0.35;
    const strobeMod = tSec % 1.25;
    const strobeFlash =
      busPower && lt.strobe && (strobeMod < 0.08 || (strobeMod > 0.16 && strobeMod < 0.24));
    const landingOn = busPower && lt.landing;
    const taxiOn = busPower && lt.taxi && surfaces.gearExtension > 0.8;

    this.navRedMat.emissiveIntensity = navOn ? 2.4 : 0;
    this.navGreenMat.emissiveIntensity = navOn ? 2.4 : 0;
    this.navWhiteMat.emissiveIntensity = navOn ? 2.0 : 0;
    this.beaconMat.emissiveIntensity = beaconFlash ? 3.2 : 0.08;
    this.strobeMat.emissiveIntensity = strobeFlash ? 3.8 : 0;
    this.landingLightMat.emissiveIntensity = landingOn ? 2.8 : 0;
    this.taxiLightMat.emissiveIntensity = taxiOn ? 2.4 : 0;
    for (const cone of this.landingCones) cone.visible = landingOn;
    this.taxiCone.visible = taxiOn;

    this.axesGroup.visible = viewOptions.showBodyAxes;
    this.dimensionsGroup.visible = viewOptions.showDimensions;

    this.aeroVectorsGroup.visible = viewOptions.showAeroVectors;
    if (viewOptions.showAeroVectors) {
      this.aeroVectorsGroup.position.set(0, altOffset, 0);
      const scaleVerticalForce = (newtons: number) =>
        THREE.MathUtils.clamp((Math.max(0, newtons) / 1000) / 100, 1.2, 8.2);
      const scaleAxialForce = (newtons: number) =>
        newtons < 500
          ? 0.4
          : THREE.MathUtils.clamp((newtons / 1000) / 18, 2.2, 11.5);

      const euler = this.airframeGroup.rotation;
      const liftDir = new THREE.Vector3(0, 1, 0).applyEuler(euler).normalize();
      const dragDir = new THREE.Vector3(-1, 0, 0).applyEuler(euler).normalize();
      const thrustDir = new THREE.Vector3(1, 0, 0).applyEuler(euler).normalize();

      const liftAnchor = new THREE.Vector3(0, 2.05, 0).applyEuler(euler);
      const weightAnchor = new THREE.Vector3(0, -2.05, 0);
      const thrustAnchor = new THREE.Vector3(19.0, 0, 0).applyEuler(euler);
      const dragAnchor = new THREE.Vector3(-19.0, 0.35, 0).applyEuler(euler);

      const liftLen = scaleVerticalForce(flightDynamics.aero.liftN);
      const weightLen = scaleVerticalForce(flightDynamics.aero.weightN);
      const thrustLen = scaleAxialForce(flightDynamics.aero.thrustN);
      const dragLen = scaleAxialForce(flightDynamics.aero.dragN);

      this.liftArrow.position.copy(liftAnchor);
      this.liftArrow.setDirection(liftDir);
      this.liftArrow.setLength(liftLen, Math.min(1.4, liftLen * 0.25), 0.65);

      this.weightArrow.position.copy(weightAnchor);
      this.weightArrow.setLength(weightLen, Math.min(1.4, weightLen * 0.25), 0.65);

      this.thrustArrow.position.copy(thrustAnchor);
      this.thrustArrow.setDirection(thrustDir);
      this.thrustArrow.setLength(thrustLen, Math.min(1.3, thrustLen * 0.28), 0.6);

      this.dragArrow.position.copy(dragAnchor);
      this.dragArrow.setDirection(dragDir);
      this.dragArrow.setLength(dragLen, Math.min(1.3, dragLen * 0.28), 0.6);
    }
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
