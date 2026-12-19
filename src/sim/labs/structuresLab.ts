import { clamp } from '../../core/math/vec3';

export interface WingSpanStation {
  yM: number;
  chordM: number;
  shearKn: number;
  bendingMnM: number;
  bendingWithoutFuelMnM: number;
  torqueKnM: number;
  stressMpa: number;
  deflectionM: number;
  twistDeg: number;
}

export interface StructuresAnalysisResult {
  stations: WingSpanStation[];
  rootShearKn: number;
  rootMomentMnM: number;
  rootMomentDryWingMnM: number;
  fuelReliefPct: number;
  peakSparStressMpa: number;
  tipDeflectionM: number;
  peakTwistDeg: number;
  cabinDiffPsi: number;
  fuselageHoopStressMpa: number;
  fuselageAxialStressMpa: number;
  aluminumYieldMarginPct: number;
}

const G0 = 9.80665;
const HALF_SPAN_M = 17.05;
const WING_ROOT_Y_M = 1.97;
const ENGINE_STATION_Y_M = 5.75;
const ENGINE_POD_MASS_KG = 2400;
const HALF_WING_STRUCT_MASS_KG = 4500;
const AL_7075_YIELD_MPA = 470;
const AL_2024_YIELD_MPA = 310;

/**
 * Computes cantilevered wing-box spanwise shear V(y), bending moment M(y),
 * inertial fuel relief, tip deflection, and cylindrical cabin pressure vessel hoop stress [APPROX].
 */
export function analyzeAirframeStructures(params: {
  totalMassKg: number;
  fuelPerWingKg: number;
  loadFactorNz: number;
  cabinDiffPsi: number;
}): StructuresAnalysisResult {
  const nz = clamp(params.loadFactorNz, -1.0, 2.5);
  const fuelWingKg = clamp(params.fuelPerWingKg, 0, 6200);
  const halfLiftN = 0.5 * params.totalMassKg * G0 * nz;

  const numNodes = 25;
  const dy = (HALF_SPAN_M - WING_ROOT_Y_M) / (numNodes - 1);
  const yCoords: number[] = [];
  const netLoadPerMeter: number[] = [];
  const dryLoadPerMeter: number[] = [];

  // Build trapezoidal-elliptical aerodynamic lift vs inertial structural & fuel relief loads
  const rawLiftWeights: number[] = [];
  for (let i = 0; i < numNodes; i++) {
    const y = WING_ROOT_Y_M + i * dy;
    const eta = clamp((y - WING_ROOT_Y_M) / (HALF_SPAN_M - WING_ROOT_Y_M), 0, 1);
    const ellip = Math.sqrt(Math.max(0.01, 1 - eta * eta * 0.92));
    rawLiftWeights.push(ellip * (1 - 0.35 * eta));
  }
  const liftIntegral = rawLiftWeights.reduce((acc, w) => acc + w * dy, 0);

  for (let i = 0; i < numNodes; i++) {
    const y = WING_ROOT_Y_M + i * dy;
    yCoords.push(y);
    const eta = clamp((y - WING_ROOT_Y_M) / (HALF_SPAN_M - WING_ROOT_Y_M), 0, 1);
    const liftPerM = (halfLiftN * rawLiftWeights[i]) / Math.max(0.1, liftIntegral);

    // Structural wing mass tapers linearly toward tip
    const structMassPerM = (HALF_WING_STRUCT_MASS_KG / (HALF_SPAN_M - WING_ROOT_Y_M)) * (1.45 - 0.9 * eta);
    const structReliefPerM = structMassPerM * G0 * nz;

    // Wing tank resides mainly between y=2.2m and y=11.8m
    const inTank = y >= 2.1 && y <= 11.8 ? 1 : 0;
    const tankSpan = 9.7;
    const fuelReliefPerM = inTank ? (fuelWingKg / tankSpan) * G0 * nz : 0;

    netLoadPerMeter.push(liftPerM - structReliefPerM - fuelReliefPerM);
    dryLoadPerMeter.push(liftPerM - structReliefPerM);
  }

  // Integrate inward from wingtip -> wing root: V(y) and M(y)
  const shearN = new Array<number>(numNodes).fill(0);
  const momentNm = new Array<number>(numNodes).fill(0);
  const dryMomentNm = new Array<number>(numNodes).fill(0);
  const dryShearN = new Array<number>(numNodes).fill(0);

  for (let i = numNodes - 2; i >= 0; i--) {
    const yMid = 0.5 * (yCoords[i] + yCoords[i + 1]);
    let dV = 0.5 * (netLoadPerMeter[i] + netLoadPerMeter[i + 1]) * dy;
    let dVDry = 0.5 * (dryLoadPerMeter[i] + dryLoadPerMeter[i + 1]) * dy;

    // Point relief of engine pod at y = 5.75 m
    if (yCoords[i] <= ENGINE_STATION_Y_M && yCoords[i + 1] > ENGINE_STATION_Y_M) {
      const engForceN = ENGINE_POD_MASS_KG * G0 * nz;
      dV -= engForceN;
      dVDry -= engForceN;
    }

    shearN[i] = shearN[i + 1] + dV;
    dryShearN[i] = dryShearN[i + 1] + dVDry;

    momentNm[i] = momentNm[i + 1] + 0.5 * (shearN[i] + shearN[i + 1]) * dy;
    dryMomentNm[i] = dryMomentNm[i + 1] + 0.5 * (dryShearN[i] + dryShearN[i + 1]) * dy;
    void yMid;
  }

  // Integrate spanwise aerodynamic + engine pod overhang torsion T(y) inward from tip -> root [APPROX]
  const torqueNm = new Array<number>(numNodes).fill(0);
  const rawLiftPerM = rawLiftWeights.map((w) => (halfLiftN * w) / Math.max(0.1, liftIntegral));
  for (let i = numNodes - 2; i >= 0; i--) {
    const y = yCoords[i];
    const eta = clamp((y - WING_ROOT_Y_M) / (HALF_SPAN_M - WING_ROOT_Y_M), 0, 1);
    const chordM = 5.5 * (1 - 0.7 * eta);
    // Aerodynamic center (~25%c) ahead of elastic axis (~38%c) creates nose-up twist (+0.13*c)
    const aeroTorquePerM = rawLiftPerM[i] * (0.13 * chordM);
    let dT = aeroTorquePerM * dy;
    // Engine pod CG overhangs ~2.4 m forward of wing box elastic axis (nose-down relief torque)
    if (yCoords[i] <= ENGINE_STATION_Y_M && yCoords[i + 1] > ENGINE_STATION_Y_M) {
      dT -= ENGINE_POD_MASS_KG * G0 * nz * 2.15;
    }
    torqueNm[i] = torqueNm[i + 1] + dT;
  }

  // Integrate curvature M(y)/(E*I(y)) and torsion T(y)/(G*J(y)) outward from root -> tip
  const E_AL = 71.7e9; // Pa (7075-T6 wing box)
  const G_AL = 26.9e9; // Pa (shear modulus)
  const slope = new Array<number>(numNodes).fill(0);
  const deflM = new Array<number>(numNodes).fill(0);
  const twistRad = new Array<number>(numNodes).fill(0);
  const stations: WingSpanStation[] = [];

  for (let i = 0; i < numNodes; i++) {
    const y = yCoords[i];
    const eta = clamp((y - WING_ROOT_Y_M) / (HALF_SPAN_M - WING_ROOT_Y_M), 0, 1);
    const chordM = 5.5 * (1 - 0.7 * eta);
    const boxHeightM = 0.58 * (1 - 0.68 * eta);
    const inertiaI = Math.max(0.0004, 0.0048 * Math.pow(1 - 0.68 * eta, 2.7));
    const polarJ = Math.max(0.0006, 0.0085 * Math.pow(1 - 0.66 * eta, 2.6));

    if (i > 0) {
      const etaPrev = clamp((yCoords[i - 1] - WING_ROOT_Y_M) / (HALF_SPAN_M - WING_ROOT_Y_M), 0, 1);
      const kappaPrev = momentNm[i - 1] / (E_AL * Math.max(0.0004, 0.0048 * Math.pow(1 - 0.68 * etaPrev, 2.7)));
      const kappaCurr = momentNm[i] / (E_AL * inertiaI);
      slope[i] = slope[i - 1] + 0.5 * (kappaPrev + kappaCurr) * dy;
      deflM[i] = deflM[i - 1] + 0.5 * (slope[i - 1] + slope[i]) * dy;

      const jPrev = Math.max(0.0006, 0.0085 * Math.pow(1 - 0.66 * etaPrev, 2.6));
      const dThetaPrev = torqueNm[i - 1] / (G_AL * jPrev);
      const dThetaCurr = torqueNm[i] / (G_AL * polarJ);
      twistRad[i] = twistRad[i - 1] + 0.5 * (dThetaPrev + dThetaCurr) * dy;
    }

    const stressPa = (Math.abs(momentNm[i]) * (0.5 * boxHeightM)) / inertiaI;
    stations.push({
      yM: Number(y.toFixed(2)),
      chordM: Number(chordM.toFixed(2)),
      shearKn: Number((shearN[i] / 1000).toFixed(1)),
      bendingMnM: Number((momentNm[i] / 1e6).toFixed(3)),
      bendingWithoutFuelMnM: Number((dryMomentNm[i] / 1e6).toFixed(3)),
      torqueKnM: Number((torqueNm[i] / 1000).toFixed(1)),
      stressMpa: Number((stressPa / 1e6).toFixed(1)),
      deflectionM: Number(deflM[i].toFixed(3)),
      twistDeg: Number(((twistRad[i] * 180) / Math.PI).toFixed(2)),
    });
  }

  const rootMomentMnM = stations[0].bendingMnM;
  const rootMomentDryWingMnM = stations[0].bendingWithoutFuelMnM;
  const fuelReliefPct =
    Math.abs(rootMomentDryWingMnM) > 0.01
      ? ((rootMomentDryWingMnM - rootMomentMnM) / rootMomentDryWingMnM) * 100
      : 0;
  const peakSparStressMpa = Math.max(...stations.map((s) => s.stressMpa));
  const peakTwistDeg = stations[stations.length - 1].twistDeg;

  // Cylindrical fuselage pressure vessel stresses (2024-T3 skin, R=1.975 m, t=1.8 mm)
  const psi = clamp(params.cabinDiffPsi, 0, 9.5);
  const pa = psi * 6894.76;
  const hoopMpa = (pa * 1.975) / 0.0018 / 1e6;
  const axialMpa = hoopMpa * 0.5;
  const aluminumYieldMarginPct = Math.max(
    0,
    Math.min(
      100,
      100 - Math.max((peakSparStressMpa / AL_7075_YIELD_MPA) * 100, (hoopMpa / AL_2024_YIELD_MPA) * 100),
    ),
  );

  return {
    stations,
    rootShearKn: stations[0].shearKn,
    rootMomentMnM,
    rootMomentDryWingMnM,
    fuelReliefPct,
    peakSparStressMpa,
    tipDeflectionM: stations[stations.length - 1].deflectionM,
    peakTwistDeg,
    cabinDiffPsi: psi,
    fuselageHoopStressMpa: Number(hoopMpa.toFixed(1)),
    fuselageAxialStressMpa: Number(axialMpa.toFixed(1)),
    aluminumYieldMarginPct: Number(aluminumYieldMarginPct.toFixed(1)),
  };
}
