import * as THREE from 'three';
import type { AircraftState, ViewRenderMode } from '../core/types/aircraft';
import { analyzeAirframeStructures } from '../sim/labs/structuresLab';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YZX');
const _upAxis = new THREE.Vector3(0, 1, 0);
const _fwdAxis = new THREE.Vector3(1, 0, 0);
const _aftAxis = new THREE.Vector3(-1, 0, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);

/**
 * Generates A320-214 fuselage texture aligned to LatheGeometry UVs after rotateZ(-PI/2):
 *  - U (X): phi / (2*PI) -> 0/1 = Starboard (+Z), 0.25 = Belly (-Y), 0.5 = Port (-Z), 0.75 = Spine (+Y)
 *  - V (Y): canvas y=0 maps to V=1 (tail), canvas y=H maps to V=0 (nose)
 */
function createFuselageLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#e8edf3';
  ctx.fillRect(0, 0, W, H);

  // Subtle fuselage panel seam lines
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 1;
  for (let f = 0.1; f <= 0.9; f += 0.065) {
    const y = H * (1 - f);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Belly fairing gray centered at u = 0.25 (-Y bottom)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(W * 0.14, 0, W * 0.22, H);

  const yFromNoseFrac = (fracFromNose: number) => H * (1 - fracFromNose);

  // Nose radome subtle gray tip (0..0.04 from nose)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, yFromNoseFrac(0.042), W, H * 0.042);

  // Cheatline bands along Starboard (u=0 / u=1) and Port (u=0.5)
  const drawSideBand = (uCenter: number) => {
    const xStart = uCenter * W;
    const bandTopY = yFromNoseFrac(0.90);
    const bandBotY = yFromNoseFrac(0.07);
    const bandH = bandBotY - bandTopY;

    ctx.fillStyle = '#163b63';
    ctx.fillRect(xStart - 12, bandTopY, 24, bandH);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(xStart - 17, bandTopY, 5, bandH);
  };

  drawSideBand(0);
  drawSideBand(1);
  drawSideBand(0.5);

  // Subtle horizontal longitudinal seams & clean A320 cheatline/windows
  const drawWindows = (uWin: number) => {
    const x = uWin * W;
    ctx.fillStyle = '#0f172a';
    for (let f = 0.16; f <= 0.78; f += 0.017) {
      if (f > 0.44 && f < 0.49) continue; // Overwing exits
      const y = yFromNoseFrac(f);
      ctx.beginPath();
      ctx.roundRect(x - 6, y - 5, 12, 10, 3);
      ctx.fill();
    }
    // Overwing emergency exit outlines
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x - 7, yFromNoseFrac(0.458), 14, 10);
    ctx.strokeRect(x - 7, yFromNoseFrac(0.482), 14, 10);

    // Forward & aft doors
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 14, yFromNoseFrac(0.135), 28, 17);
    ctx.strokeRect(x - 14, yFromNoseFrac(0.825), 28, 17);
  };

  drawWindows(0.955);
  drawWindows(0.545);

  // Authentic A320 6-pane wraparound cockpit windshield (centered around top-nose u=0.75)
  const yCockpitTop = yFromNoseFrac(0.088);
  const cockpitH = H * 0.032;
  ctx.fillStyle = '#0b1426';
  ctx.beginPath();
  ctx.roundRect(W * 0.625, yCockpitTop, W * 0.25, cockpitH, 6);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (const mullionU of [0.675, 0.715, 0.75, 0.785, 0.825]) {
    ctx.beginPath();
    ctx.moveTo(W * mullionU, yCockpitTop);
    ctx.lineTo(W * mullionU, yCockpitTop + cockpitH);
    ctx.stroke();
  }

  // Aircraft designation stencil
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
  shape.bezierCurveTo(chord * 0.25, halfT * 1.25, -chord * 0.2, halfT * 0.92, -chord * 0.5, 0.02);
  shape.lineTo(-chord * 0.5, -0.02);
  shape.bezierCurveTo(-chord * 0.2, -halfT * 0.52, chord * 0.25, -halfT * 0.78, chord * 0.5, 0);
  return shape;
}

interface WingPlanformSpec {
  rootX: number;
  rootY: number;
  rootZ: number;
  spanHalf: number;
  rootChord: number;
  tipChord: number;
  yehudiFrac?: number;
  yehudiChord?: number;
  sweepLeX: number;
  dihedralDeg: number;
  thicknessRatio?: number;
}

function sampleWingAtFrac(spec: WingPlanformSpec, side: 1 | -1, t: number) {
  const tc = THREE.MathUtils.clamp(t, 0, 1);
  const zAbs = spec.rootZ + tc * spec.spanHalf;
  let chord: number;
  if (spec.yehudiFrac !== undefined && spec.yehudiChord !== undefined) {
    if (tc <= spec.yehudiFrac) {
      chord = THREE.MathUtils.lerp(spec.rootChord, spec.yehudiChord, tc / spec.yehudiFrac);
    } else {
      chord = THREE.MathUtils.lerp(
        spec.yehudiChord,
        spec.tipChord,
        (tc - spec.yehudiFrac) / (1 - spec.yehudiFrac),
      );
    }
  } else {
    chord = THREE.MathUtils.lerp(spec.rootChord, spec.tipChord, tc);
  }
  const rootLE = spec.rootX + spec.rootChord * 0.5;
  const xLE = rootLE - tc * spec.sweepLeX;
  const xTE = xLE - chord;
  const xCenter = (xLE + xTE) * 0.5;
  const y = spec.rootY + tc * spec.spanHalf * Math.tan((spec.dihedralDeg * Math.PI) / 180);
  return {
    xCenter,
    xLE,
    xTE,
    y,
    z: side * zAbs,
    chord,
  };
}

function createWingMesh(
  spec: WingPlanformSpec,
  side: 1 | -1,
  material: THREE.Material,
  localToWingGroup = false,
): THREE.Mesh {
  const shape = buildAirfoilSection(1, spec.thicknessRatio ?? 0.118);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.spanHalf,
    steps: 18,
    bevelEnabled: false,
  });

  const pos = geo.attributes.position;
  const dihedralSlope = Math.tan((spec.dihedralDeg * Math.PI) / 180);
  const rootLE = spec.rootX + spec.rootChord * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const zRaw = pos.getZ(i);
    const t = THREE.MathUtils.clamp(zRaw / spec.spanHalf, 0, 1);
    const sample = sampleWingAtFrac(spec, side, t);
    const localNormX = pos.getX(i); // +0.5 = LE, -0.5 = TE
    const thickScale = THREE.MathUtils.lerp(spec.rootChord, spec.tipChord * 0.9, t);
    const xLocal = rootLE - t * spec.sweepLeX - (0.5 - localNormX) * sample.chord;
    const yBase = localToWingGroup ? 0 : spec.rootY;
    const yLocal = yBase + pos.getY(i) * thickScale + zRaw * dihedralSlope;
    const zLocal = localToWingGroup ? side * zRaw : side * (spec.rootZ + zRaw);
    pos.setXYZ(i, xLocal, yLocal, zLocal);
  }

  // Flip triangle winding for port wing (-1) so normals remain outward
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
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const tmp = arr[(i + 1) * 3 + k];
        arr[(i + 1) * 3 + k] = arr[(i + 2) * 3 + k];
        arr[(i + 2) * 3 + k] = tmp;
      }
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Authentic A320-214 Yehudi cranked trailing-edge planform
const MAIN_WING_SPEC: WingPlanformSpec = {
  rootX: 1.55,
  rootY: -0.78,
  rootZ: 1.85,
  spanHalf: 15.2,
  rootChord: 6.15,
  yehudiFrac: 0.34,
  yehudiChord: 3.95,
  tipChord: 1.65,
  sweepLeX: 7.75,
  dihedralDeg: 5.1,
  thicknessRatio: 0.122,
};

const HSTAB_SPEC: WingPlanformSpec = {
  rootX: -15.3,
  rootY: 0.92,
  rootZ: 0.35,
  spanHalf: 5.85,
  rootChord: 2.8,
  tipChord: 1.0,
  sweepLeX: 2.9,
  dihedralDeg: 5.5,
  thicknessRatio: 0.105,
};

export class A320ExternalRig {
  public readonly root = new THREE.Group();
  private readonly airframeGroup = new THREE.Group();

  // Tagged top-level engineering assemblies for isolation & exploded view
  private readonly fuselageGroup = new THREE.Group();
  private readonly wingLeftGroup = new THREE.Group();
  private readonly wingRightGroup = new THREE.Group();
  private readonly propulsionLeftGroup = new THREE.Group();
  private readonly propulsionRightGroup = new THREE.Group();
  private readonly empennageGroup = new THREE.Group();
  private readonly gearGroup = new THREE.Group();

  private readonly flapInnerLeft = new THREE.Group();
  private readonly flapOuterLeft = new THREE.Group();
  private readonly flapInnerRight = new THREE.Group();
  private readonly flapOuterRight = new THREE.Group();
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
  private readonly gearNoseOleo = new THREE.Group();
  private readonly gearNoseDoorL = new THREE.Group();
  private readonly gearNoseDoorR = new THREE.Group();

  private readonly gearMainLeft = new THREE.Group();
  private readonly gearMainRight = new THREE.Group();
  private readonly gearMainLeftOleo = new THREE.Group();
  private readonly gearMainRightOleo = new THREE.Group();
  private readonly gearMainDoorL = new THREE.Group();
  private readonly gearMainDoorR = new THREE.Group();

  private readonly xrayOnlyObjects: THREE.Object3D[] = [];
  private readonly edgeOverlays: THREE.LineSegments[] = [];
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
  private readonly edgeLineMat: THREE.LineBasicMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private lastRenderMode: ViewRenderMode = 'solid';
  private dampedExplode = 0;
  private dampedWingFlexRad = 0;
  private flapInnerRightRestX = 0;
  private flapOuterRightRestX = 0;
  private flapInnerLeftRestX = 0;
  private flapOuterLeftRestX = 0;
  private lastFlexCalcMs = 0;
  private cachedFlexRad = 0;

  constructor(maxAnisotropy: number) {
    this.airframeGroup.rotation.order = 'YZX';
    this.root.add(this.airframeGroup);

    // Mount wing groups at wing root hinge so elastic flex rotates full wing assemblies cleanly
    this.wingRightGroup.position.set(0, MAIN_WING_SPEC.rootY, MAIN_WING_SPEC.rootZ);
    this.wingLeftGroup.position.set(0, MAIN_WING_SPEC.rootY, -MAIN_WING_SPEC.rootZ);

    this.propulsionLeftGroup.position.set(2.85, -1.78, -5.75);
    this.propulsionRightGroup.position.set(2.85, -1.78, 5.75);

    this.airframeGroup.add(
      this.fuselageGroup,
      this.wingLeftGroup,
      this.wingRightGroup,
      this.propulsionLeftGroup,
      this.propulsionRightGroup,
      this.empennageGroup,
      this.gearGroup,
    );

    const fuselageTex = createFuselageLiveryTexture(maxAnisotropy);
    this.disposables.push(fuselageTex);

    this.edgeLineMat = new THREE.LineBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.78,
    });
    this.disposables.push(this.edgeLineMat);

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
      roughness: 0.28,
      metalness: 0.24,
      side: THREE.DoubleSide,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.24,
      metalness: 0.86,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.96,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.92,
      metalness: 0.04,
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
    const sparMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.6,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.42,
    });
    const stringerMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.38,
      metalness: 0.55,
    });

    this.skinMaterials.push(fuselageMat, wingMat, tailMat, nacelleMat);
    this.disposables.push(
      fuselageMat,
      wingMat,
      darkTrimMat,
      nacelleMat,
      metalMat,
      chromeMat,
      tireMat,
      tailMat,
      accentMat,
      sparMat,
      ribMat,
      stringerMat,
    );

    const addEdgeOverlay = (mesh: THREE.Mesh, thresholdDeg = 22) => {
      const eGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
      const lines = new THREE.LineSegments(eGeo, this.edgeLineMat);
      lines.visible = false;
      mesh.add(lines);
      this.edgeOverlays.push(lines);
      this.disposables.push(eGeo);
    };

    const registerXray = (obj: THREE.Object3D) => {
      obj.visible = false;
      this.xrayOnlyObjects.push(obj);
      return obj;
    };

    // 1. Sculpted Double-Bubble Fuselage with Slight Drooped Nose (37.57 m along X)
    const lathePts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 18.785),
      new THREE.Vector2(0.58, 18.35),
      new THREE.Vector2(1.18, 17.35),
      new THREE.Vector2(1.64, 15.95),
      new THREE.Vector2(1.94, 14.2),
      new THREE.Vector2(1.975, 11.4),
      new THREE.Vector2(1.975, -8.4),
      new THREE.Vector2(1.62, -12.4),
      new THREE.Vector2(1.02, -16.0),
      new THREE.Vector2(0.32, -18.785),
      new THREE.Vector2(0.0, -18.785),
    ];
    const fuseGeo = new THREE.LatheGeometry(lathePts, 40);
    fuseGeo.rotateZ(-Math.PI / 2);
    // Double-bubble vertical ovality, smooth Airbus drooped nose, & TRUE axial UV parameterization
    // (LatheGeometry maps V by point index instead of arc length, which squashed cabin windows & cockpit glass!)
    const fPos = fuseGeo.attributes.position;
    const fUv = fuseGeo.attributes.uv;
    for (let i = 0; i < fPos.count; i++) {
      const x = fPos.getX(i);
      let y = fPos.getY(i) * 1.045;
      const z = fPos.getZ(i);
      if (x > 13.0) {
        const nt = (x - 13.0) / 5.785;
        y -= nt * nt * 0.34;
      }
      fPos.setXYZ(i, x, y, z);
      // Map physical nose-to-tail fraction: V=1 at nose (x=+18.785 -> canvas y=0? No: flipY=true => V=0 is nose)
      // createFuselageLiveryTexture uses yFromNoseFrac(f) = H * (1 - f) => V = 0 at nose, V = 1 at tail
      const fracFromNose = THREE.MathUtils.clamp((18.785 - x) / 37.57, 0, 1);
      fUv.setY(i, fracFromNose);
    }
    fPos.needsUpdate = true;
    fUv.needsUpdate = true;
    fuseGeo.computeVertexNormals();

    const fuselageMesh = new THREE.Mesh(fuseGeo, fuselageMat);
    fuselageMesh.castShadow = true;
    fuselageMesh.receiveShadow = true;
    addEdgeOverlay(fuselageMesh, 16);
    this.fuselageGroup.add(fuselageMesh);
    this.disposables.push(fuseGeo);

    // Sleek blended white-grey wing-body belly fairing
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.34,
      metalness: 0.12,
    });
    this.skinMaterials.push(bellyMat);
    this.disposables.push(bellyMat);
    const bellyGeo = new THREE.CapsuleGeometry(1.38, 7.6, 8, 20);
    bellyGeo.rotateZ(Math.PI / 2);
    bellyGeo.scale(1, 0.42, 1.08);
    const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
    bellyMesh.position.set(0.65, -1.52, 0);
    addEdgeOverlay(bellyMesh, 16);
    this.fuselageGroup.add(bellyMesh);
    this.disposables.push(bellyGeo);

    // 2. Main Wings (Yehudi Cranked Planform) & Extruded Swept Wingtip Fences
    const rightWing = createWingMesh(MAIN_WING_SPEC, 1, wingMat, true);
    const leftWing = createWingMesh(MAIN_WING_SPEC, -1, wingMat, true);
    addEdgeOverlay(rightWing, 18);
    addEdgeOverlay(leftWing, 18);
    this.wingRightGroup.add(rightWing);
    this.wingLeftGroup.add(leftWing);
    this.disposables.push(rightWing.geometry, leftWing.geometry);

    const fenceShape = new THREE.Shape();
    fenceShape.moveTo(0.85, 0.05);
    fenceShape.lineTo(0.28, 1.05);
    fenceShape.lineTo(-0.55, 1.05);
    fenceShape.lineTo(-0.78, 0.0);
    fenceShape.lineTo(-0.58, -0.58);
    fenceShape.lineTo(0.1, -0.58);
    fenceShape.closePath();
    const fenceGeo = new THREE.ExtrudeGeometry(fenceShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    });
    fenceGeo.translate(0, 0, -0.04);
    this.disposables.push(fenceGeo);

    for (const [side, group] of [
      [-1, this.wingLeftGroup],
      [1, this.wingRightGroup],
    ] as const) {
      const tip = sampleWingAtFrac(MAIN_WING_SPEC, side, 1);
      const fence = new THREE.Mesh(fenceGeo, accentMat);
      fence.position.set(tip.xCenter, tip.y - MAIN_WING_SPEC.rootY + 0.02, side * MAIN_WING_SPEC.spanHalf);
      addEdgeOverlay(fence, 22);
      group.add(fence);
    }

    // 3. Flush Wing Control Surfaces aligned to segmented Yehudi TE/LE vectors
    const addControlStrip = (
      side: 1 | -1,
      parentWing: THREE.Group,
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
      const midY = (p0.y + p1.y) * 0.5 - MAIN_WING_SPEC.rootY;
      const midZ = (p0.z + p1.z) * 0.5 - side * MAIN_WING_SPEC.rootZ;

      const dx = x1 - x0;
      const dy = p1.y - p0.y;
      const dz = p1.z - p0.z;
      const length = Math.hypot(dx, dy, dz);

      const geo = new THREE.BoxGeometry(chordSize, thickness, length * 0.96);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(edge === 'LE' ? chordSize * 0.34 : -chordSize * 0.36, 0, 0);
      addEdgeOverlay(mesh, 28);

      pivot.add(mesh);
      pivot.position.set(midX, midY, midZ);
      const dir = new THREE.Vector3(dx, dy, dz).normalize();
      if (side === -1) dir.negate();
      pivot.quaternion.setFromUnitVectors(_zAxis, dir);
      parentWing.add(pivot);
      return midX;
    };

    // Segmented inboard + outboard flaps flush along Yehudi crank!
    this.flapInnerRightRestX = addControlStrip(1, this.wingRightGroup, 0.03, 0.335, 'TE', 0.95, 0.13, this.flapInnerRight, accentMat);
    this.flapOuterRightRestX = addControlStrip(1, this.wingRightGroup, 0.345, 0.635, 'TE', 0.82, 0.11, this.flapOuterRight, accentMat);
    this.flapInnerLeftRestX = addControlStrip(-1, this.wingLeftGroup, 0.03, 0.335, 'TE', 0.95, 0.13, this.flapInnerLeft, accentMat);
    this.flapOuterLeftRestX = addControlStrip(-1, this.wingLeftGroup, 0.345, 0.635, 'TE', 0.82, 0.11, this.flapOuterLeft, accentMat);

    addControlStrip(1, this.wingRightGroup, 0.14, 0.95, 'LE', 0.44, 0.12, this.slatRight, metalMat);
    addControlStrip(-1, this.wingLeftGroup, 0.14, 0.95, 'LE', 0.44, 0.12, this.slatLeft, metalMat);
    addControlStrip(1, this.wingRightGroup, 0.66, 0.955, 'TE', 0.56, 0.1, this.aileronRight, darkTrimMat);
    addControlStrip(-1, this.wingLeftGroup, 0.66, 0.955, 'TE', 0.56, 0.1, this.aileronLeft, darkTrimMat);

    // 5 Spoilers per wing mounted flush on upper surface ahead of flaps
    const spoilerGeo = new THREE.BoxGeometry(0.6, 0.05, 1.15);
    this.disposables.push(spoilerGeo);
    for (const [side, arr, group] of [
      [1, this.spoilersRight, this.wingRightGroup],
      [-1, this.spoilersLeft, this.wingLeftGroup],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const t = 0.12 + i * 0.105;
        const p = sampleWingAtFrac(MAIN_WING_SPEC, side, t);
        const sp = new THREE.Mesh(spoilerGeo, darkTrimMat);
        sp.position.set(p.xTE + 0.68, p.y - MAIN_WING_SPEC.rootY + 0.15, p.z - side * MAIN_WING_SPEC.rootZ);
        sp.rotation.y = side * (t < 0.34 ? 0.05 : 0.28);
        group.add(sp);
        arr.push(sp);
      }
    }

    // Flap track fairings (4 classic A320 canoes per wing)
    const canoeGeo = new THREE.CapsuleGeometry(0.11, 1.35, 6, 10);
    canoeGeo.rotateZ(Math.PI / 2);
    this.disposables.push(canoeGeo);
    for (const [side, group] of [
      [1, this.wingRightGroup],
      [-1, this.wingLeftGroup],
    ] as const) {
      for (const ft of [0.18, 0.34, 0.49, 0.62]) {
        const p = sampleWingAtFrac(MAIN_WING_SPEC, side, ft);
        const canoe = new THREE.Mesh(canoeGeo, wingMat);
        canoe.position.set(p.xTE - 0.1, p.y - MAIN_WING_SPEC.rootY - 0.14, p.z - side * MAIN_WING_SPEC.rootZ);
        group.add(canoe);
      }
    }

    // 4. Twin Underwing CFM56-5B4/3 Hollow Cowls & Swept Contoured Pylons
    this.combustorMatLeft = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xf97316,
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.5,
    });
    this.combustorMatRight = this.combustorMatLeft.clone();
    this.disposables.push(this.combustorMatLeft, this.combustorMatRight);

    const buildEngine = (side: 1 | -1, fanGroup: THREE.Group, engGroup: THREE.Group) => {
      // Sculpted hollow nacelle with thick intake bellmouth & tapering bypass exhaust shroud
      const cowlPts = [
        new THREE.Vector2(1.03, 2.0),
        new THREE.Vector2(1.16, 1.75),
        new THREE.Vector2(1.29, 1.1),
        new THREE.Vector2(1.28, -0.05),
        new THREE.Vector2(1.11, -1.25),
        new THREE.Vector2(0.95, -1.42),
        new THREE.Vector2(0.87, -1.25),
        new THREE.Vector2(0.96, 0.3),
        new THREE.Vector2(0.97, 1.7),
        new THREE.Vector2(1.03, 2.0),
      ];
      const cowlGeo = new THREE.LatheGeometry(cowlPts, 32);
      cowlGeo.rotateZ(-Math.PI / 2);
      const cowlMesh = new THREE.Mesh(cowlGeo, nacelleMat);
      cowlMesh.castShadow = true;
      addEdgeOverlay(cowlMesh, 24);
      engGroup.add(cowlMesh);
      this.disposables.push(cowlGeo);

      // Intake metallic anti-ice lip ring
      const lipGeo = new THREE.TorusGeometry(1.03, 0.068, 12, 32);
      lipGeo.rotateY(Math.PI / 2);
      const lipMesh = new THREE.Mesh(lipGeo, chromeMat);
      lipMesh.position.set(1.98, 0, 0);
      engGroup.add(lipMesh);
      this.disposables.push(lipGeo);

      // Dark acoustic bypass duct liner ring
      const linerGeo = new THREE.CylinderGeometry(0.95, 0.92, 1.35, 24, 1, true);
      linerGeo.rotateZ(Math.PI / 2);
      const linerMesh = new THREE.Mesh(linerGeo, darkTrimMat);
      linerMesh.position.set(1.15, 0, 0);
      engGroup.add(linerMesh);
      this.disposables.push(linerGeo);

      // Core exhaust collar + center plug
      const coreShroudGeo = new THREE.CylinderGeometry(0.56, 0.72, 0.95, 24, 1, true);
      coreShroudGeo.rotateZ(Math.PI / 2);
      const coreShroud = new THREE.Mesh(coreShroudGeo, metalMat);
      coreShroud.position.set(-1.55, 0, 0);
      engGroup.add(coreShroud);
      this.disposables.push(coreShroudGeo);

      const nozzleGeo = new THREE.ConeGeometry(0.46, 1.35, 22);
      nozzleGeo.rotateZ(Math.PI / 2);
      const nozzleMesh = new THREE.Mesh(nozzleGeo, darkTrimMat);
      nozzleMesh.position.set(-2.15, 0, 0);
      engGroup.add(nozzleMesh);
      this.disposables.push(nozzleGeo);

      // Contoured swept airfoil-section pylon joining wing spar box cleanly
      const pylonShape = new THREE.Shape();
      pylonShape.moveTo(1.15, 0.75);
      pylonShape.lineTo(0.85, 1.48);
      pylonShape.lineTo(-2.35, 1.52);
      pylonShape.lineTo(-1.85, 0.65);
      pylonShape.closePath();
      const pylonGeo = new THREE.ExtrudeGeometry(pylonShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      });
      pylonGeo.translate(0, 0, -0.17);
      const pylonMesh = new THREE.Mesh(pylonGeo, wingMat);
      addEdgeOverlay(pylonMesh, 24);
      engGroup.add(pylonMesh);
      this.disposables.push(pylonGeo);

      // Spinning fan blades + spiral nose spinner
      const spinnerGeo = new THREE.ConeGeometry(0.28, 0.56, 18);
      spinnerGeo.rotateZ(-Math.PI / 2);
      const spinner = new THREE.Mesh(spinnerGeo, darkTrimMat);
      spinner.position.set(0.24, 0, 0);
      fanGroup.add(spinner);
      this.disposables.push(spinnerGeo);

      const bladeGeo = new THREE.BoxGeometry(0.05, 0.92, 0.16);
      this.disposables.push(bladeGeo);
      for (let b = 0; b < 18; b++) {
        const blade = new THREE.Mesh(bladeGeo, metalMat);
        const angle = (b / 18) * Math.PI * 2;
        blade.position.set(0, Math.cos(angle) * 0.52, Math.sin(angle) * 0.52);
        blade.rotation.x = angle;
        blade.rotation.y = 0.44;
        fanGroup.add(blade);
      }

      const coreMat = side === -1 ? this.combustorMatLeft : this.combustorMatRight;
      const coreGlowGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.78, 18);
      coreGlowGeo.rotateZ(Math.PI / 2);
      const coreGlowMesh = new THREE.Mesh(coreGlowGeo, coreMat);
      coreGlowMesh.position.set(-1.35, 0, 0);
      engGroup.add(coreGlowMesh);
      this.disposables.push(coreGlowGeo);

      fanGroup.position.set(1.36, 0, 0);
      engGroup.add(fanGroup);
    };

    buildEngine(-1, this.fanLeft, this.propulsionLeftGroup);
    buildEngine(1, this.fanRight, this.propulsionRightGroup);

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
    addEdgeOverlay(vTailMesh, 22);
    this.empennageGroup.add(vTailMesh);
    this.disposables.push(vTailGeo);

    const rudderGeo = new THREE.BoxGeometry(0.95, 5.9, 0.16);
    const rudderMesh = new THREE.Mesh(rudderGeo, accentMat);
    rudderMesh.position.set(-0.42, 0, 0);
    addEdgeOverlay(rudderMesh, 26);
    this.rudder.add(rudderMesh);
    this.rudder.position.set(-18.0, 4.55, 0);
    this.rudder.rotation.z = Math.atan2(2.1, 6.4);
    this.empennageGroup.add(this.rudder);
    this.disposables.push(rudderGeo);

    const hStabRight = createWingMesh(HSTAB_SPEC, 1, tailMat);
    const hStabLeft = createWingMesh(HSTAB_SPEC, -1, tailMat);
    addEdgeOverlay(hStabRight, 18);
    addEdgeOverlay(hStabLeft, 18);
    this.empennageGroup.add(hStabRight, hStabLeft);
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
      pivot.quaternion.setFromUnitVectors(_zAxis, dir);
      this.empennageGroup.add(pivot);
    }

    // 6. Tricycle Landing Gear with Bay Doors & Compressing Chrome Oleo Pistons
    const outerStrutGeo = new THREE.CylinderGeometry(0.14, 0.13, 1.38, 14);
    const innerOleoGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.15, 14);
    const tireGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.34, 22);
    tireGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.36, 16);
    hubGeo.rotateX(Math.PI / 2);
    const noseTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 18);
    noseTireGeo.rotateX(Math.PI / 2);
    const noseHubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.26, 14);
    noseHubGeo.rotateX(Math.PI / 2);
    const noseDoorGeo = new THREE.BoxGeometry(2.15, 0.06, 0.55);
    const mainDoorGeo = new THREE.BoxGeometry(2.1, 0.06, 1.65);
    this.disposables.push(
      outerStrutGeo,
      innerOleoGeo,
      tireGeo,
      hubGeo,
      noseTireGeo,
      noseHubGeo,
      noseDoorGeo,
      mainDoorGeo,
    );

    // Nose gear + clamshell doors
    const nDoorMeshL = new THREE.Mesh(noseDoorGeo, darkTrimMat);
    nDoorMeshL.position.set(0, 0, -0.27);
    this.gearNoseDoorL.add(nDoorMeshL);
    this.gearNoseDoorL.position.set(13.6, -1.65, -0.02);

    const nDoorMeshR = new THREE.Mesh(noseDoorGeo, darkTrimMat);
    nDoorMeshR.position.set(0, 0, 0.27);
    this.gearNoseDoorR.add(nDoorMeshR);
    this.gearNoseDoorR.position.set(13.6, -1.65, 0.02);
    this.gearGroup.add(this.gearNoseDoorL, this.gearNoseDoorR);

    const noseOuter = new THREE.Mesh(outerStrutGeo, metalMat);
    noseOuter.position.set(0, -0.68, 0);
    this.gearNoseGroup.add(noseOuter);
    const noseOleoMesh = new THREE.Mesh(innerOleoGeo, chromeMat);
    noseOleoMesh.position.set(0, 0.25, 0);
    this.gearNoseOleo.add(noseOleoMesh);
    for (const tz of [-0.21, 0.21]) {
      const nt = new THREE.Mesh(noseTireGeo, tireMat);
      nt.position.set(0, -0.22, tz);
      const nh = new THREE.Mesh(noseHubGeo, metalMat);
      nh.position.set(0, -0.22, tz);
      this.gearNoseOleo.add(nt, nh);
    }
    this.gearNoseOleo.position.set(0, -1.78, 0);
    this.gearNoseGroup.add(this.gearNoseOleo);
    this.gearNoseGroup.position.set(13.2, -1.25, 0);
    this.gearGroup.add(this.gearNoseGroup);

    // Main gear bogies + recessed bay doors
    for (const [side, group, oleo, door] of [
      [-1, this.gearMainLeft, this.gearMainLeftOleo, this.gearMainDoorL],
      [1, this.gearMainRight, this.gearMainRightOleo, this.gearMainDoorR],
    ] as const) {
      const mainDoor = new THREE.Mesh(mainDoorGeo, darkTrimMat);
      mainDoor.position.set(0, 0, -side * 0.8);
      door.add(mainDoor);
      door.position.set(0.56, -1.48, side * 3.85);
      this.gearGroup.add(door);

      const mainOuter = new THREE.Mesh(outerStrutGeo, metalMat);
      mainOuter.position.set(0, -0.68, 0);
      group.add(mainOuter);
      const mainOleo = new THREE.Mesh(innerOleoGeo, chromeMat);
      mainOleo.position.set(0, 0.28, 0);
      oleo.add(mainOleo);
      for (const tz of [-0.27, 0.27]) {
        const mt = new THREE.Mesh(tireGeo, tireMat);
        mt.position.set(0, -0.24, tz);
        mt.castShadow = true;
        const mh = new THREE.Mesh(hubGeo, metalMat);
        mh.position.set(0, -0.24, tz);
        oleo.add(mt, mh);
      }
      oleo.position.set(0, -1.72, 0);
      group.add(oleo);
      group.position.set(0.56, -1.18, side * 3.795);
      this.gearGroup.add(group);
    }

    // 6b. Exterior Lighting Array (attached to matching isolated assemblies)
    const bulbGeo = new THREE.SphereGeometry(0.14, 12, 12);
    const coneGeo = new THREE.ConeGeometry(0.95, 7.5, 16, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    this.disposables.push(bulbGeo, coneGeo);

    this.navRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0, roughness: 0.2 });
    this.navGreenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0, roughness: 0.2 });
    this.navWhiteMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xf8fafc, emissiveIntensity: 0, roughness: 0.2 });
    this.beaconMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff2222, emissiveIntensity: 0, roughness: 0.2 });
    this.strobeMat = new THREE.MeshStandardMaterial({ color: 0x475569, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.15 });
    this.landingLightMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0xfffbeb, emissiveIntensity: 0, roughness: 0.15 });
    this.taxiLightMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0xfef3c7, emissiveIntensity: 0, roughness: 0.15 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.085,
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
    const tipLocalY = portTip.y - MAIN_WING_SPEC.rootY;

    const portNav = new THREE.Mesh(bulbGeo, this.navRedMat);
    portNav.position.set(portTip.xLE - 0.15, tipLocalY + 0.05, -MAIN_WING_SPEC.spanHalf - 0.12);
    const portStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    portStrobe.position.set(portTip.xTE + 0.1, tipLocalY + 0.05, -MAIN_WING_SPEC.spanHalf - 0.14);
    this.wingLeftGroup.add(portNav, portStrobe);

    const stbdNav = new THREE.Mesh(bulbGeo, this.navGreenMat);
    stbdNav.position.set(stbdTip.xLE - 0.15, tipLocalY + 0.05, MAIN_WING_SPEC.spanHalf + 0.12);
    const stbdStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    stbdStrobe.position.set(stbdTip.xTE + 0.1, tipLocalY + 0.05, MAIN_WING_SPEC.spanHalf + 0.14);
    this.wingRightGroup.add(stbdNav, stbdStrobe);

    const tailNav = new THREE.Mesh(bulbGeo, this.navWhiteMat);
    tailNav.position.set(-18.85, 1.35, 0);
    const tailStrobe = new THREE.Mesh(bulbGeo, this.strobeMat);
    tailStrobe.position.set(-18.85, 1.55, 0);
    this.empennageGroup.add(tailNav, tailStrobe);

    const topBeacon = new THREE.Mesh(bulbGeo, this.beaconMat);
    topBeacon.position.set(-1.5, 2.08, 0);
    const bellyBeacon = new THREE.Mesh(bulbGeo, this.beaconMat);
    bellyBeacon.position.set(2.0, -1.78, 0);
    this.fuselageGroup.add(topBeacon, bellyBeacon);

    for (const [side, group] of [
      [-1, this.wingLeftGroup],
      [1, this.wingRightGroup],
    ] as const) {
      const lamp = new THREE.Mesh(bulbGeo, this.landingLightMat);
      lamp.position.set(3.4, -0.15, side * 0.48);
      group.add(lamp);

      const cone = new THREE.Mesh(coneGeo, beamMat);
      cone.position.set(7.1, -0.35, side * 0.48);
      cone.visible = false;
      group.add(cone);
      this.landingCones.push(cone);
    }

    const taxiBulb = new THREE.Mesh(bulbGeo, this.taxiLightMat);
    taxiBulb.position.set(0.18, -1.25, 0);
    this.gearNoseGroup.add(taxiBulb);
    this.taxiCone = new THREE.Mesh(coneGeo, beamMat);
    this.taxiCone.scale.set(0.62, 0.62, 0.62);
    this.taxiCone.position.set(2.85, -1.35, 0);
    this.taxiCone.visible = false;
    this.gearNoseGroup.add(this.taxiCone);

    // 7. Expanded X-Ray Internal Structural Elements (Frames, Stringers, Spars, Ribs, Trunnion)
    const ringGeo = new THREE.TorusGeometry(1.76, 0.055, 8, 28);
    ringGeo.rotateY(Math.PI / 2);
    this.disposables.push(ringGeo);
    for (let x = -10.5; x <= 12.2; x += 2.25) {
      const ring = new THREE.Mesh(ringGeo, sparMat);
      ring.position.set(x, 0, 0);
      this.fuselageGroup.add(registerXray(ring));
    }

    // 8 Longitudinal fuselage stringers along crown, keel, and flanks
    const stringerGeo = new THREE.CylinderGeometry(0.032, 0.032, 23.0, 6);
    stringerGeo.rotateZ(Math.PI / 2);
    this.disposables.push(stringerGeo);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const s = new THREE.Mesh(stringerGeo, stringerMat);
      s.position.set(1.0, Math.sin(ang) * 1.82, Math.cos(ang) * 1.72);
      this.fuselageGroup.add(registerXray(s));
    }

    // Landing gear trunnion cross-beam inside wing-body box
    const trunnionGeo = new THREE.BoxGeometry(0.5, 0.36, 7.6);
    this.disposables.push(trunnionGeo);
    const trunnion = new THREE.Mesh(trunnionGeo, ribMat);
    trunnion.position.set(0.56, -0.92, 0);
    this.gearGroup.add(registerXray(trunnion));

    // Wing internal front/rear spars following BOTH Yehudi crank segments in local coords
    for (const [side, group] of [
      [-1, this.wingLeftGroup],
      [1, this.wingRightGroup],
    ] as const) {
      const yFrac = MAIN_WING_SPEC.yehudiFrac ?? 0.34;
      const segs: Array<[number, number]> = [
        [0, yFrac],
        [yFrac, 0.95],
      ];
      for (const [t0, t1] of segs) {
        const pA = sampleWingAtFrac(MAIN_WING_SPEC, side, t0);
        const pB = sampleWingAtFrac(MAIN_WING_SPEC, side, t1);
        for (const chordFrac of [0.22, -0.18]) {
          const pStart = new THREE.Vector3(
            pA.xCenter + pA.chord * chordFrac,
            pA.y - MAIN_WING_SPEC.rootY,
            side * (t0 * MAIN_WING_SPEC.spanHalf),
          );
          const pEnd = new THREE.Vector3(
            pB.xCenter + pB.chord * chordFrac,
            pB.y - MAIN_WING_SPEC.rootY,
            side * (t1 * MAIN_WING_SPEC.spanHalf),
          );
          const dir = pEnd.clone().sub(pStart);
          const len = dir.length();
          const sparGeo = new THREE.BoxGeometry(0.16, 0.24, len);
          this.disposables.push(sparGeo);
          const spar = new THREE.Mesh(sparGeo, ribMat);
          spar.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
          spar.quaternion.setFromUnitVectors(_zAxis, dir.normalize());
          group.add(registerXray(spar));
        }
      }

      for (let r = 0; r < 10; r++) {
        const t = 0.04 + (r / 9) * 0.88;
        const rp = sampleWingAtFrac(MAIN_WING_SPEC, side, t);
        const ribLen = rp.chord * 0.56;
        const ribHeight = rp.chord * 0.082;
        const ribGeo = new THREE.BoxGeometry(ribLen, ribHeight, 0.065);
        this.disposables.push(ribGeo);
        const rib = new THREE.Mesh(ribGeo, sparMat);
        rib.position.set(rp.xCenter, rp.y - MAIN_WING_SPEC.rootY, side * (t * MAIN_WING_SPEC.spanHalf));
        group.add(registerXray(rib));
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
    this.fuselageGroup.add(registerXray(this.cgMarker));
    this.disposables.push(cgGeo, cgMat);

    // X-Ray Fuel Tank Volumes aligned precisely inside Yehudi swept wingbox
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    });
    const centerTankGeo = new THREE.BoxGeometry(3.2, 0.56, 2.7);
    this.disposables.push(fuelMat, centerTankGeo);

    const buildWingTank = (side: 1 | -1, parentWing: THREE.Group) => {
      const pA = sampleWingAtFrac(MAIN_WING_SPEC, side, 0.06);
      const pB = sampleWingAtFrac(MAIN_WING_SPEC, side, 0.56);
      const pStart = new THREE.Vector3(pA.xCenter + pA.chord * 0.02, pA.y - MAIN_WING_SPEC.rootY, side * 0.06 * MAIN_WING_SPEC.spanHalf);
      const pEnd = new THREE.Vector3(pB.xCenter + pB.chord * 0.02, pB.y - MAIN_WING_SPEC.rootY, side * 0.56 * MAIN_WING_SPEC.spanHalf);
      const dir = pEnd.clone().sub(pStart);
      const geo = new THREE.BoxGeometry(1.15, 0.26, dir.length());
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, fuelMat);
      mesh.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(_zAxis, dir.normalize());
      parentWing.add(registerXray(mesh));
      return mesh;
    };

    this.fuelLeftMesh = buildWingTank(-1, this.wingLeftGroup);
    this.fuelRightMesh = buildWingTank(1, this.wingRightGroup);

    this.fuelCenterMesh = new THREE.Mesh(centerTankGeo, fuelMat);
    this.fuelCenterMesh.position.set(0.9, -0.78, 0);
    this.fuselageGroup.add(registerXray(this.fuelCenterMesh));

    // X-Ray Hydraulic Conduits & Electrical Spine
    this.hydGreenMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0, roughness: 0.3 });
    this.hydBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0, roughness: 0.3 });
    this.hydYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0, roughness: 0.3 });
    this.elecBusMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0, roughness: 0.25 });
    const conduitGeo = new THREE.BoxGeometry(24.0, 0.11, 0.11);
    const elecSpineGeo = new THREE.BoxGeometry(21.0, 0.14, 0.22);
    this.disposables.push(this.hydGreenMat, this.hydBlueMat, this.hydYellowMat, this.elecBusMat, conduitGeo, elecSpineGeo);

    const greenLine = new THREE.Mesh(conduitGeo, this.hydGreenMat);
    greenLine.position.set(-2.5, -0.95, -0.45);
    const blueLine = new THREE.Mesh(conduitGeo, this.hydBlueMat);
    blueLine.position.set(-2.5, -0.95, 0);
    const yellowLine = new THREE.Mesh(conduitGeo, this.hydYellowMat);
    yellowLine.position.set(-2.5, -0.95, 0.45);
    const elecLine = new THREE.Mesh(elecSpineGeo, this.elecBusMat);
    elecLine.position.set(2.0, 0.95, 0);
    this.fuselageGroup.add(
      registerXray(greenLine),
      registerXray(blueLine),
      registerXray(yellowLine),
      registerXray(elecLine),
    );

    const xbArrow = new THREE.ArrowHelper(_fwdAxis, new THREE.Vector3(0, 0, 0), 10, 0xef4444, 1.2, 0.55);
    const ybArrow = new THREE.ArrowHelper(_zAxis, new THREE.Vector3(0, 0, 0), 10, 0x10b981, 1.2, 0.55);
    const zbArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 0), 6.5, 0x38bdf8, 1.0, 0.5);
    this.axesGroup.add(xbArrow, ybArrow, zbArrow);
    this.axesGroup.visible = false;
    this.airframeGroup.add(this.axesGroup);

    const dimMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    this.disposables.push(dimMat);
    const spanGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-5.5, -3.52, -17.05),
      new THREE.Vector3(-5.5, -3.52, 17.05),
    ]);
    const lenGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-18.785, -3.52, -19.5),
      new THREE.Vector3(18.785, -3.52, -19.5),
    ]);
    this.disposables.push(spanGeo, lenGeo);
    this.dimensionsGroup.add(new THREE.Line(spanGeo, dimMat), new THREE.Line(lenGeo, dimMat));
    this.dimensionsGroup.visible = false;
    this.airframeGroup.add(this.dimensionsGroup);

    // 8. Live 3D Aerodynamic Force Vectors
    this.liftArrow = new THREE.ArrowHelper(_upAxis, new THREE.Vector3(0, 0, 0), 6, 0x10b981, 1.1, 0.55);
    this.dragArrow = new THREE.ArrowHelper(_aftAxis, new THREE.Vector3(0, 0, 0), 3, 0xf59e0b, 0.9, 0.45);
    this.thrustArrow = new THREE.ArrowHelper(_fwdAxis, new THREE.Vector3(0, -1.2, 0), 3, 0x38bdf8, 0.9, 0.45);
    this.weightArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 0), 6, 0xf43f5e, 1.1, 0.55);
    this.aeroVectorsGroup.add(this.liftArrow, this.dragArrow, this.thrustArrow, this.weightArrow);
    this.aeroVectorsGroup.visible = false;
    this.root.add(this.aeroVectorsGroup);
  }

  public syncFromState(state: AircraftState, simDtSec: number, visualDtSec = 0.016): void {
    const { surfaces, kinematics, massBalance, viewOptions, flightDynamics } = state;

    const groundClearance = 3.6;
    const altOffset = !kinematics.onGround ? 4.2 : surfaces.gearExtension * groundClearance;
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

    // Smoothly damped exploded separation & part isolation
    const vdt = Math.max(0.004, Math.min(0.1, visualDtSec));
    this.dampedExplode = THREE.MathUtils.damp(this.dampedExplode, viewOptions.explodedFactor, 8.5, vdt);
    const e = this.dampedExplode;

    // Live elastic wing flex driven by structuresLab beam curvature (~5 Hz refresh cap)
    const nowMs = performance.now();
    if (nowMs - this.lastFlexCalcMs > 200) {
      this.lastFlexCalcMs = nowMs;
      const struct = analyzeAirframeStructures({
        totalMassKg: massBalance.totalMassKg,
        fuelPerWingKg: (massBalance.fuelWingLeftKg + massBalance.fuelWingRightKg) * 0.5,
        loadFactorNz: kinematics.onGround ? 0.12 : flightDynamics.aero.loadFactorNz,
        cabinDiffPsi: state.systems.ecs.diffPsi,
      });
      this.cachedFlexRad = THREE.MathUtils.clamp(Math.atan2(struct.tipDeflectionM * 0.58, 15.2), -0.05, 0.09);
    }
    this.dampedWingFlexRad = THREE.MathUtils.damp(this.dampedWingFlexRad, this.cachedFlexRad, 5.0, vdt);

    // Lift full assembly smoothly during Exploded View so gear & nacelles never clip the apron ground
    const explodeLift = e * 4.2;
    this.airframeGroup.position.y = altOffset + explodeLift;

    this.wingRightGroup.position.set(0, MAIN_WING_SPEC.rootY + e * 0.6, MAIN_WING_SPEC.rootZ + e * 5.0);
    this.wingLeftGroup.position.set(0, MAIN_WING_SPEC.rootY + e * 0.6, -MAIN_WING_SPEC.rootZ - e * 5.0);
    this.wingRightGroup.rotation.x = -this.dampedWingFlexRad;
    this.wingLeftGroup.rotation.x = this.dampedWingFlexRad;

    this.propulsionRightGroup.position.set(2.85 + e * 1.4, -1.78 - e * 1.5, 5.75 + e * 5.2);
    this.propulsionLeftGroup.position.set(2.85 + e * 1.4, -1.78 - e * 1.5, -5.75 - e * 5.2);
    this.empennageGroup.position.set(-e * 5.2, 0, 0);
    this.gearGroup.position.set(0, -e * 1.6, 0);

    const iso = viewOptions.isolatedPart;
    this.fuselageGroup.visible = iso === 'all' || iso === 'fuselage';
    this.wingLeftGroup.visible = iso === 'all' || iso === 'wing';
    this.wingRightGroup.visible = iso === 'all' || iso === 'wing';
    this.propulsionLeftGroup.visible = iso === 'all' || iso === 'propulsion';
    this.propulsionRightGroup.visible = iso === 'all' || iso === 'propulsion';
    this.empennageGroup.visible = iso === 'all' || iso === 'empennage';
    this.gearGroup.visible = iso === 'all' || iso === 'gear';

    // Segmented Fowler Flap translation + droop
    const flapFrac = surfaces.flapDeg / 40;
    this.flapInnerRight.position.x = this.flapInnerRightRestX - flapFrac * 0.44;
    this.flapOuterRight.position.x = this.flapOuterRightRestX - flapFrac * 0.36;
    this.flapInnerLeft.position.x = this.flapInnerLeftRestX - flapFrac * 0.44;
    this.flapOuterLeft.position.x = this.flapOuterLeftRestX - flapFrac * 0.36;
    const flapRad = THREE.MathUtils.degToRad(surfaces.flapDeg) * 0.85;
    for (const grp of [this.flapInnerRight, this.flapOuterRight, this.flapInnerLeft, this.flapOuterLeft]) {
      if (grp.children[0]) grp.children[0].rotation.z = flapRad;
    }

    const slatRad = -THREE.MathUtils.degToRad(surfaces.slatDeg) * 0.7;
    if (this.slatRight.children[0]) this.slatRight.children[0].rotation.z = slatRad;
    if (this.slatLeft.children[0]) this.slatLeft.children[0].rotation.z = slatRad;

    if (this.aileronRight.children[0]) this.aileronRight.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.aileronRightDeg);
    if (this.aileronLeft.children[0]) this.aileronLeft.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.aileronLeftDeg);
    if (this.elevatorRight.children[0]) this.elevatorRight.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.elevatorDeg);
    if (this.elevatorLeft.children[0]) this.elevatorLeft.children[0].rotation.z = THREE.MathUtils.degToRad(surfaces.elevatorDeg);
    if (this.rudder.children[0]) this.rudder.children[0].rotation.y = THREE.MathUtils.degToRad(surfaces.rudderDeg);

    const spoilerAngle = surfaces.spoilersFrac * THREE.MathUtils.degToRad(45);
    for (const sp of this.spoilersLeft) sp.rotation.z = spoilerAngle;
    for (const sp of this.spoilersRight) sp.rotation.z = spoilerAngle;

    // Retractable landing gear + proportional bay doors + oleo telescoping
    const ext = surfaces.gearExtension;
    const retract = 1 - ext;
    const doorOpenFrac = THREE.MathUtils.clamp(ext * 2.2, 0, 1);
    this.gearNoseDoorL.rotation.x = -doorOpenFrac * 1.48;
    this.gearNoseDoorR.rotation.x = doorOpenFrac * 1.48;
    this.gearMainDoorL.rotation.x = -doorOpenFrac * 1.42;
    this.gearMainDoorR.rotation.x = doorOpenFrac * 1.42;

    this.gearNoseGroup.rotation.z = -retract * 1.65;
    this.gearNoseGroup.visible = ext > 0.04;
    this.gearMainLeft.rotation.x = -retract * 1.55;
    this.gearMainRight.rotation.x = retract * 1.55;
    this.gearMainLeft.visible = ext > 0.04;
    this.gearMainRight.visible = ext > 0.04;

    const noseComp = state.systems.gearBrakes.noseGearCompression;
    const mainComp = state.systems.gearBrakes.mainGearCompression;
    this.gearNoseOleo.position.y = -1.85 + noseComp * 0.34;
    this.gearMainLeftOleo.position.y = -1.78 + mainComp * 0.36;
    this.gearMainRightOleo.position.y = -1.78 + mainComp * 0.36;

    const fanSpeedL = (surfaces.n1Percent[0] / 100) * 32;
    const fanSpeedR = (surfaces.n1Percent[1] / 100) * 32;
    this.fanLeft.rotation.x += fanSpeedL * simDtSec;
    this.fanRight.rotation.x += fanSpeedR * simDtSec;

    // Render Mode transitions (solid / edges / wireframe / xray)
    if (viewOptions.renderMode !== this.lastRenderMode) {
      this.lastRenderMode = viewOptions.renderMode;
      const isXray = viewOptions.renderMode === 'xray';
      const isWire = viewOptions.renderMode === 'wireframe';
      const isEdges = viewOptions.renderMode === 'edges';
      for (const mat of this.skinMaterials) {
        mat.wireframe = isWire;
        mat.transparent = isXray;
        mat.opacity = isXray ? 0.24 : 1.0;
        mat.depthWrite = !isXray;
        mat.needsUpdate = true;
      }
      for (const line of this.edgeOverlays) {
        line.visible = isEdges;
      }
      for (const obj of this.xrayOnlyObjects) {
        obj.visible = isXray;
      }
    }

    const cgOffsetNorm = (massBalance.cgPercentMac - 26.5) / 100;
    this.cgMarker.position.x = 0.6 - cgOffsetNorm * 4.19;

    // Live X-Ray subsystem state sync
    const showFuelTanks = viewOptions.renderMode === 'xray';
    this.fuelLeftMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelWingLeftKg / 6200, 0.04, 1.0);
    this.fuelLeftMesh.visible = showFuelTanks && massBalance.fuelWingLeftKg > 1;
    this.fuelRightMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelWingRightKg / 6200, 0.04, 1.0);
    this.fuelRightMesh.visible = showFuelTanks && massBalance.fuelWingRightKg > 1;
    this.fuelCenterMesh.scale.y = THREE.MathUtils.clamp(massBalance.fuelCenterKg / 6500, 0.04, 1.0);
    this.fuelCenterMesh.visible = showFuelTanks && massBalance.fuelCenterKg > 1;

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

    this.combustorMatLeft.emissiveIntensity = THREE.MathUtils.clamp((propulsion.engines[0].egtC - 120) / 680, 0, 1.15);
    this.combustorMatRight.emissiveIntensity = THREE.MathUtils.clamp((propulsion.engines[1].egtC - 120) / 680, 0, 1.15);

    // Exterior Lights Animation
    const busPower = electrical.buses.DC_BAT.energized || electrical.buses.AC1.energized;
    const lt = state.systems.exteriorLights;
    const tSec = state.clock.simTimeSec || performance.now() / 1000;
    const navOn = busPower && lt.nav;
    const beaconFlash = busPower && lt.beacon && Math.sin(tSec * Math.PI * 2.0) > 0.35;
    const strobeMod = tSec % 1.25;
    const strobeFlash = busPower && lt.strobe && (strobeMod < 0.08 || (strobeMod > 0.16 && strobeMod < 0.24));
    const landingOn = busPower && lt.landing;
    const taxiOn = busPower && lt.taxi && ext > 0.8;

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
        THREE.MathUtils.clamp(Math.max(0, newtons) / 1000 / 100, 1.2, 8.2);
      const scaleAxialForce = (newtons: number) =>
        newtons < 500 ? 0.4 : THREE.MathUtils.clamp(newtons / 1000 / 18, 2.2, 11.5);

      _euler.copy(this.airframeGroup.rotation);
      const liftDir = _vecA.set(0, 1, 0).applyEuler(_euler).normalize();
      const liftLen = scaleVerticalForce(flightDynamics.aero.liftN);
      const weightLen = scaleVerticalForce(flightDynamics.aero.weightN);
      const thrustLen = scaleAxialForce(flightDynamics.aero.thrustN);
      const dragLen = scaleAxialForce(flightDynamics.aero.dragN);

      this.liftArrow.position.copy(_vecB.set(0, 2.05, 0).applyEuler(_euler));
      this.liftArrow.setDirection(liftDir);
      this.liftArrow.setLength(liftLen, Math.min(1.4, liftLen * 0.25), 0.65);

      this.weightArrow.position.set(0, -2.05, 0);
      this.weightArrow.setLength(weightLen, Math.min(1.4, weightLen * 0.25), 0.65);

      this.thrustArrow.position.copy(_vecB.set(19.0, 0, 0).applyEuler(_euler));
      this.thrustArrow.setDirection(_vecC.set(1, 0, 0).applyEuler(_euler).normalize());
      this.thrustArrow.setLength(thrustLen, Math.min(1.3, thrustLen * 0.28), 0.6);

      this.dragArrow.position.copy(_vecB.set(-19.0, 0.35, 0).applyEuler(_euler));
      this.dragArrow.setDirection(_vecC.set(-1, 0, 0).applyEuler(_euler).normalize());
      this.dragArrow.setLength(dragLen, Math.min(1.3, dragLen * 0.28), 0.6);
    }
  }

  public dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
