import { clamp } from '../../core/math/vec3';
import type { AeroForcesState, FlapConfigId } from '../../core/types/aircraft';
import { A320_214_PROFILE, FLAP_SCHEDULE } from '../../data/variants/a320_214';

export interface AeroEvaluationInput {
  alphaDeg: number;
  betaDeg: number;
  tasMps: number;
  mach: number;
  dynamicPressurePa: number;
  altitudeAglM: number;
  flapDeg: number;
  slatDeg: number;
  gearExtension: number;
  spoilersFrac: number;
  elevatorDeg: number;
  aileronLeftDeg: number;
  aileronRightDeg: number;
  rudderDeg: number;
  thsTrimDeg: number;
  cgPercentMac: number;
  massKg: number;
  thrustN: number;
  bodyRatesRadPerSec: { p: number; q: number; r: number };
  alphaProtActive: boolean;
  highSpeedProtActive: boolean;
  icingSeverity?: number;
}

export interface AeroMomentsNm {
  l: number; // Roll moment (+ = right wing down)
  m: number; // Pitch moment (+ = nose up)
  n: number; // Yaw moment (+ = nose right)
}

export interface AeroEvaluationResult {
  state: AeroForcesState;
  momentsNm: AeroMomentsNm;
}

export interface DragPolarPoint {
  alphaDeg: number;
  cl: number;
  cd: number;
  lOverD: number;
}

const DEG_TO_RAD = Math.PI / 180;
const G0 = 9.80665;

/**
 * Educational A320-214 aerodynamic coefficient & force/moment model [APPROX].
 * Anchored to public wing geometry (S = 122.4 m^2, b = 34.10 m, AR = 9.50, MAC = 4.19 m).
 */
export function computeAerodynamics(input: AeroEvaluationInput): AeroEvaluationResult {
  const S = A320_214_PROFILE.dimensions.wingAreaM2.value;
  const b = A320_214_PROFILE.dimensions.wingspanM.value;
  const ar = A320_214_PROFILE.dimensions.aspectRatio.value;
  const mac = A320_214_PROFILE.dimensions.meanAerodynamicChordM.value;

  const flapFrac = clamp(input.flapDeg / 40, 0, 1);
  const slatFrac = clamp(input.slatDeg / 27, 0, 1);
  const icing = clamp(input.icingSeverity ?? 0, 0, 1);
  const qBar = Math.max(0, input.dynamicPressurePa);
  const vSafe = Math.max(12, input.tasMps);

  // Compressibility factor (Prandtl-Glauert clamped smoothly below sonic drag divergence)
  const machClamped = clamp(input.mach, 0, 0.86);
  const pgFactor = 1 / Math.sqrt(Math.max(0.26, 1 - machClamped * machClamped));

  // Lift curve slope & zero-alpha lift offset (icing degrades max camber & stall AoA)
  const clAlphaPerRad = 5.15 * Math.min(1.42, 0.88 + 0.14 * pgFactor) * (1 - 0.08 * icing);
  const cl0 = 0.16 + 0.58 * flapFrac + 0.14 * slatFrac - 0.18 * input.spoilersFrac - 0.08 * icing;
  const stallAlphaDeg = 14.2 + 2.4 * slatFrac - 1.4 * input.spoilersFrac - 3.4 * icing;

  const alphaRad = clamp(input.alphaDeg, -25, 35) * DEG_TO_RAD;
  const betaRad = clamp(input.betaDeg, -30, 30) * DEG_TO_RAD;
  const elevRad = input.elevatorDeg * DEG_TO_RAD;
  const thsRad = input.thsTrimDeg * DEG_TO_RAD;
  const ailDiffRad = ((input.aileronLeftDeg - input.aileronRightDeg) * 0.5) * DEG_TO_RAD;
  const rudderRad = input.rudderDeg * DEG_TO_RAD;

  // Ground effect proximity decay (exponential within one wingspan)
  const geRaw =
    input.altitudeAglM >= 0 && input.altitudeAglM < b
      ? Math.exp(-input.altitudeAglM / (0.28 * b))
      : 0;
  const groundEffectFactor = clamp(geRaw, 0, 1);

  // Linear lift + smooth post-stall roll-off above stallAlphaDeg
  const linearCl = cl0 + clAlphaPerRad * alphaRad - 0.42 * elevRad;
  let cl = linearCl;
  const stallMarginDeg = stallAlphaDeg - input.alphaDeg;
  const inStall = input.alphaDeg > stallAlphaDeg;

  if (inStall) {
    const excessDeg = input.alphaDeg - stallAlphaDeg;
    const stallDrop = clamp(1 - 0.048 * excessDeg, 0.48, 1);
    const clAtStall = cl0 + clAlphaPerRad * (stallAlphaDeg * DEG_TO_RAD);
    cl = clAtStall * stallDrop - 0.42 * elevRad;
  } else if (input.alphaDeg < -12) {
    const negExcess = -12 - input.alphaDeg;
    cl = (cl0 + clAlphaPerRad * (-12 * DEG_TO_RAD)) * clamp(1 - 0.04 * negExcess, 0.45, 1);
  }

  // Ground effect lift cushion & induced drag relief
  cl *= 1 + 0.08 * groundEffectFactor;
  const eOswald = 0.82 - 0.06 * flapFrac;
  const inducedK = (1 - 0.36 * groundEffectFactor) / (Math.PI * ar * eOswald);

  // Parasitic, configuration, icing, wave, and post-stall drag [APPROX]
  const cd0Clean = 0.0205 + 0.019 * icing;
  const cdFlap = 0.062 * flapFrac + 0.012 * slatFrac;
  const cdGear = 0.021 * clamp(input.gearExtension, 0, 1);
  const cdSpoiler = 0.058 * clamp(input.spoilersFrac, 0, 1);
  const cdWave = machClamped > 0.77 ? 0.45 * Math.pow(machClamped - 0.77, 2) * 10 : 0;
  const cdStall = inStall ? 0.025 * Math.pow(input.alphaDeg - stallAlphaDeg, 1.35) * 0.22 : 0;

  const cd =
    cd0Clean +
    cdFlap +
    cdGear +
    cdSpoiler +
    cdWave +
    cdStall +
    inducedK * cl * cl;

  // Longitudinal static stability dependent on CG %MAC (Neutral Point ~42% MAC)
  const staticMarginMac = clamp((42.0 - input.cgPercentMac) / 100, 0.01, 0.28);
  const cmAlpha = -staticMarginMac * clAlphaPerRad;
  const qHat = (input.bodyRatesRadPerSec.q * mac) / (2 * vSafe);
  const stallNoseDrop = inStall ? -0.055 * clamp((input.alphaDeg - stallAlphaDeg) / 6, 0, 1) : 0;
  const cm =
    0.024 +
    cmAlpha * alphaRad -
    0.065 * flapFrac +
    stallNoseDrop -
    1.05 * elevRad -
    2.25 * thsRad -
    14.5 * qHat;

  // Lateral-directional coefficients (dihedral stability, roll damping, yaw weathercock)
  const pHat = (input.bodyRatesRadPerSec.p * b) / (2 * vSafe);
  const rHat = (input.bodyRatesRadPerSec.r * b) / (2 * vSafe);

  const cy = -0.78 * betaRad + 0.19 * rudderRad;
  const cRoll =
    -0.095 * betaRad -
    0.48 * pHat +
    0.11 * rHat +
    0.18 * ailDiffRad +
    0.018 * rudderRad;
  const cYaw =
    0.145 * betaRad -
    0.032 * pHat -
    0.26 * rHat -
    0.016 * ailDiffRad -
    0.135 * rudderRad;

  const liftN = qBar * S * cl;
  const dragN = qBar * S * cd;
  const sideForceN = qBar * S * cy;
  const weightN = input.massKg * G0;
  const loadFactorNz = weightN > 1 ? liftN / weightN : 1;

  return {
    state: {
      cl,
      cd,
      cm,
      liftN,
      dragN,
      thrustN: input.thrustN,
      weightN,
      sideForceN,
      liftToDrag: cd > 1e-4 ? cl / cd : 0,
      loadFactorNz,
      stallAlphaDeg,
      stallMarginDeg,
      groundEffectFactor,
      inStall,
      alphaProtActive: input.alphaProtActive,
      highSpeedProtActive: input.highSpeedProtActive,
    },
    momentsNm: {
      l: qBar * S * b * cRoll,
      m: qBar * S * mac * cm,
      n: qBar * S * b * cYaw,
    },
  };
}

/**
 * Generates an aerodynamic drag polar sweep across alpha = -4..+18 deg for plotting.
 */
export function generateDragPolarCurve(
  flapConfig: FlapConfigId,
  gearExtension: number,
  mach: number,
  cgPercentMac = 27.0,
): DragPolarPoint[] {
  const sched = FLAP_SCHEDULE[flapConfig];
  const points: DragPolarPoint[] = [];
  for (let alphaDeg = -4; alphaDeg <= 18; alphaDeg += 1) {
    const res = computeAerodynamics({
      alphaDeg,
      betaDeg: 0,
      tasMps: 120,
      mach,
      dynamicPressurePa: 5000,
      altitudeAglM: 1000,
      flapDeg: sched.flapDeg,
      slatDeg: sched.slatDeg,
      gearExtension,
      spoilersFrac: 0,
      elevatorDeg: 0,
      aileronLeftDeg: 0,
      aileronRightDeg: 0,
      rudderDeg: 0,
      thsTrimDeg: 0,
      cgPercentMac,
      massKg: 65000,
      thrustN: 0,
      bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
      alphaProtActive: false,
      highSpeedProtActive: false,
    });
    points.push({
      alphaDeg,
      cl: res.state.cl,
      cd: res.state.cd,
      lOverD: res.state.liftToDrag,
    });
  }
  return points;
}

/**
 * Solves steady 1g level trim alpha and THS stabilizer setting for a given flight condition.
 */
export function computeLevelTrim(params: {
  massKg: number;
  dynamicPressurePa: number;
  mach: number;
  flapDeg: number;
  slatDeg: number;
  gearExtension: number;
  cgPercentMac: number;
}): { alphaDeg: number; thsTrimDeg: number; cl: number; cd: number; dragN: number } {
  const S = A320_214_PROFILE.dimensions.wingAreaM2.value;
  const qBar = Math.max(200, params.dynamicPressurePa);
  const targetCl = clamp((params.massKg * G0) / (qBar * S), -0.2, 2.2);

  // Simple bisection solve on alpha in [-3..15] deg
  let lo = -3;
  let hi = 15;
  for (let i = 0; i < 20; i++) {
    const mid = 0.5 * (lo + hi);
    const evalMid = computeAerodynamics({
      alphaDeg: mid,
      betaDeg: 0,
      tasMps: 150,
      mach: params.mach,
      dynamicPressurePa: qBar,
      altitudeAglM: 1000,
      flapDeg: params.flapDeg,
      slatDeg: params.slatDeg,
      gearExtension: params.gearExtension,
      spoilersFrac: 0,
      elevatorDeg: 0,
      aileronLeftDeg: 0,
      aileronRightDeg: 0,
      rudderDeg: 0,
      thsTrimDeg: 0,
      cgPercentMac: params.cgPercentMac,
      massKg: params.massKg,
      thrustN: 0,
      bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
      alphaProtActive: false,
      highSpeedProtActive: false,
    });
    if (evalMid.state.cl < targetCl) lo = mid;
    else hi = mid;
  }

  const alphaDeg = 0.5 * (lo + hi);
  const base = computeAerodynamics({
    alphaDeg,
    betaDeg: 0,
    tasMps: 150,
    mach: params.mach,
    dynamicPressurePa: qBar,
    altitudeAglM: 1000,
    flapDeg: params.flapDeg,
    slatDeg: params.slatDeg,
    gearExtension: params.gearExtension,
    spoilersFrac: 0,
    elevatorDeg: 0,
    aileronLeftDeg: 0,
    aileronRightDeg: 0,
    rudderDeg: 0,
    thsTrimDeg: 0,
    cgPercentMac: params.cgPercentMac,
    massKg: params.massKg,
    thrustN: 0,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
  });

  // Zero out cm via THS: cm = cm_no_ths - 2.25 * thsRad = 0 => thsRad = cm / 2.25
  const thsTrimDeg = clamp((base.state.cm / 2.25) * (180 / Math.PI), -13.5, 4.0);

  return {
    alphaDeg,
    thsTrimDeg,
    cl: base.state.cl,
    cd: base.state.cd,
    dragN: base.state.dragN,
  };
}
