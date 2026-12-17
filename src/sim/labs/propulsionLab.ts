import { computeAtmosphere, knotsToMps } from '../../core/atmosphere/isa';
import { clamp } from '../../core/math/vec3';
import { A320_214_PROFILE } from '../../data/variants/a320_214';

export interface BraytonStation {
  stationId: string;
  name: string;
  pressureKpa: number;
  tempK: number;
  tempC: number;
  entropyProxy: number; // Normalized s (kJ/(kg·K) educational proxy for T-s diagram)
}

export interface PropulsionAnalysisResult {
  stations: BraytonStation[];
  singleEngineThrustKn: number;
  coreThrustKn: number;
  bypassThrustKn: number;
  bypassThrustSharePct: number;
  fuelFlowKgSec: number;
  tsfcMgPerNs: number;
  egtC: number;
  opr: number;
  jetVelocityMps: number;
  thermalEfficiencyPct: number;
  propulsiveEfficiencyPct: number;
  overallEfficiencyPct: number;
  bleedPenaltyEgtC: number;
  bleedPenaltyTsfcPct: number;
}

export interface PropulsionSweepPoint {
  x: number;
  thrustKn: number;
  tsfcMgPerNs: number;
  egtC: number;
}

const GAMMA_AIR = 1.4;
const GAMMA_HOT = 1.33;
const CP_AIR = 1005;
const CP_HOT = 1148;
const FHV_JETA1 = 43.2e6; // J/kg

/**
 * Educational CFM56-5B4/3 2-spool high-bypass (5.7:1) turbofan Brayton cycle solver [APPROX].
 */
export function analyzeTurbofanCycle(params: {
  n1Pct: number;
  altitudeFt: number;
  mach: number;
  deltaIsaC: number;
  bleedExtractionOn: boolean;
}): PropulsionAnalysisResult {
  const n1Clamped = clamp(params.n1Pct, 19.5, 100);
  const n1Ratio = n1Clamped / 98.5;
  const tlaProxy = clamp((n1Clamped - 19.5) / 79.0, 0, 1.02);

  const atm = computeAtmosphere(params.altitudeFt, params.deltaIsaC);
  const p0Kpa = atm.pressurePa / 1000;
  const t0K = atm.temperatureK;
  const m = clamp(params.mach, 0, 0.86);
  const v0Mps = m * atm.speedOfSoundMps;

  // Ram recovery (Station 2)
  const ramFactor = 1 + 0.2 * m * m;
  const p2Kpa = p0Kpa * Math.pow(ramFactor, GAMMA_AIR / (GAMMA_AIR - 1)) * 0.985;
  const t2K = t0K * ramFactor;

  // Fan + LPC (Station 25) & HPC (Station 3)
  const fanPr = 1 + 0.62 * Math.pow(n1Ratio, 1.85);
  const opr = 4.5 + 27.5 * Math.pow(n1Ratio, 1.65);
  const etaComp = 0.87;
  const p25Kpa = p2Kpa * (fanPr * 1.45);
  const t25K = t2K * (1 + (Math.pow(fanPr * 1.45, (GAMMA_AIR - 1) / GAMMA_AIR) - 1) / etaComp);

  const p3Kpa = p2Kpa * opr;
  const t3K = t2K * (1 + (Math.pow(opr, (GAMMA_AIR - 1) / GAMMA_AIR) - 1) / etaComp);

  // Combustor (Station 4) — Turbine Inlet Temp scaled realistically
  const bleedPenaltyEgtC = params.bleedExtractionOn ? 18 : 0;
  const bleedPenaltyTsfcPct = params.bleedExtractionOn ? 2.4 : 0;
  const t4K = clamp(820 + tlaProxy * 760 + (t0K - 288.15) * 0.4 + bleedPenaltyEgtC, 760, 1660);
  const p4Kpa = p3Kpa * 0.95;

  // Turbine expansion (Station 5 Exhaust Gas Temp)
  const workNeededJ = CP_AIR * (t3K - t2K) * 1.03;
  const t45K = Math.max(t3K + 40, t4K - workNeededJ / CP_HOT);
  const egtC = clamp(410 + tlaProxy * 430 + bleedPenaltyEgtC + (atm.temperatureC - 15) * 0.65, 320, 935);
  const t5K = egtC + 273.15;
  const p5Kpa = p0Kpa * (1.12 + 0.55 * n1Ratio);

  // Bypass cold stream (Station 19)
  const p19Kpa = p2Kpa * fanPr;
  const t19K = t2K * (1 + (Math.pow(fanPr, (GAMMA_AIR - 1) / GAMMA_AIR) - 1) / 0.89);

  // Thrust & Fuel Flow anchored to propulsion.ts lapse law
  const slsMax = A320_214_PROFILE.propulsion.slsMaxThrustKn.value;
  const lapse = Math.pow(atm.densityRatioSigma, 0.72) * Math.max(0.55, 1 - 0.18 * m);
  const singleEngineThrustKn = slsMax * Math.pow(n1Ratio, 2.35) * lapse;

  const idleFf = A320_214_PROFILE.propulsion.idleFuelFlowKgSec.value;
  const togaFf = A320_214_PROFILE.propulsion.togaFuelFlowKgSec.value;
  const bleedMult = 1 + bleedPenaltyTsfcPct / 100;
  const fuelFlowKgSec =
    (idleFf + (togaFf - idleFf) * Math.pow(n1Ratio, 2.1)) *
    Math.max(0.28, Math.pow(atm.densityRatioSigma, 0.75)) *
    bleedMult;

  const tsfcMgPerNs =
    singleEngineThrustKn > 0.2
      ? (fuelFlowKgSec * 1e6) / (singleEngineThrustKn * 1000)
      : 0;

  // High-bypass (5.7:1) cold/core thrust partition
  const bpr = A320_214_PROFILE.propulsion.bypassRatio.value;
  const bypassThrustSharePct = clamp(74 + (bpr / 6) * 9 - tlaProxy * 3.5, 72, 85);
  const bypassThrustKn = singleEngineThrustKn * (bypassThrustSharePct / 100);
  const coreThrustKn = singleEngineThrustKn - bypassThrustKn;

  // Effective average jet velocity & propulsive/thermal efficiency
  const jetVelocityMps = clamp(v0Mps + 95 + 225 * n1Ratio, v0Mps + 25, 480);
  const propulsiveEff = v0Mps > 5 ? (2 * v0Mps) / (v0Mps + jetVelocityMps) : 0.08;
  const jetPowerW = singleEngineThrustKn * 1000 * (v0Mps + 0.5 * (jetVelocityMps - v0Mps));
  const fuelPowerW = Math.max(1000, fuelFlowKgSec * FHV_JETA1);
  const thermalEff = clamp((jetPowerW / fuelPowerW) * 1.15, 0.14, 0.49);
  const overallEff = thermalEff * propulsiveEff;

  // Normalized educational T-s entropy proxy
  const s0 = 0.0;
  const s2 = 0.04;
  const s3 = s2 + 0.08;
  const s4 = s3 + Math.log(t4K / t3K) * 1.15;
  const s5 = s4 + 0.11;

  const stations: BraytonStation[] = [
    { stationId: '0', name: 'Ambient Inlet', pressureKpa: p0Kpa, tempK: t0K, tempC: t0K - 273.15, entropyProxy: s0 },
    { stationId: '2', name: 'Fan Face (Ram)', pressureKpa: p2Kpa, tempK: t2K, tempC: t2K - 273.15, entropyProxy: s2 },
    { stationId: '25', name: 'LPC / Booster', pressureKpa: p25Kpa, tempK: t25K, tempC: t25K - 273.15, entropyProxy: s2 + 0.03 },
    { stationId: '3', name: 'HPC Exit', pressureKpa: p3Kpa, tempK: t3K, tempC: t3K - 273.15, entropyProxy: s3 },
    { stationId: '4', name: 'Combustor TIT', pressureKpa: p4Kpa, tempK: t4K, tempC: t4K - 273.15, entropyProxy: s4 },
    { stationId: '45', name: 'HPT Exit', pressureKpa: (p4Kpa + p5Kpa) * 0.45, tempK: t45K, tempC: t45K - 273.15, entropyProxy: s4 + 0.05 },
    { stationId: '5', name: 'Exhaust (EGT)', pressureKpa: p5Kpa, tempK: t5K, tempC: t5K - 273.15, entropyProxy: s5 },
    { stationId: '19', name: 'Bypass Nozzle', pressureKpa: p19Kpa, tempK: t19K, tempC: t19K - 273.15, entropyProxy: s2 + 0.04 },
  ];

  // Unused CP_HOT/GAMMA_HOT check safeguard
  void GAMMA_HOT;
  void knotsToMps;

  return {
    stations,
    singleEngineThrustKn,
    coreThrustKn,
    bypassThrustKn,
    bypassThrustSharePct,
    fuelFlowKgSec,
    tsfcMgPerNs,
    egtC,
    opr,
    jetVelocityMps,
    thermalEfficiencyPct: thermalEff * 100,
    propulsiveEfficiencyPct: propulsiveEff * 100,
    overallEfficiencyPct: overallEff * 100,
    bleedPenaltyEgtC,
    bleedPenaltyTsfcPct,
  };
}

export function sweepPropulsionVsAltitude(params: {
  n1Pct: number;
  mach: number;
  deltaIsaC: number;
  bleedExtractionOn: boolean;
}): PropulsionSweepPoint[] {
  const pts: PropulsionSweepPoint[] = [];
  for (let alt = 0; alt <= 40000; alt += 4000) {
    const res = analyzeTurbofanCycle({
      n1Pct: params.n1Pct,
      altitudeFt: alt,
      mach: params.mach,
      deltaIsaC: params.deltaIsaC,
      bleedExtractionOn: params.bleedExtractionOn,
    });
    pts.push({
      x: alt,
      thrustKn: Number((res.singleEngineThrustKn * 2).toFixed(1)),
      tsfcMgPerNs: Number(res.tsfcMgPerNs.toFixed(2)),
      egtC: Math.round(res.egtC),
    });
  }
  return pts;
}
