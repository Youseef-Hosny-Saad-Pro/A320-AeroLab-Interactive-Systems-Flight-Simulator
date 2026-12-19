import { metersToFeet, mpsToKnots, tasToCasKt } from '../../core/atmosphere/isa';
import { clamp } from '../../core/math/vec3';
import type { AircraftState, FcuState, ScenarioId } from '../../core/types/aircraft';
import { A320_214_PROFILE, FLAP_SCHEDULE } from '../../data/variants/a320_214';
import { computeAerodynamics } from '../dynamics/aeroModel';

export interface FmaState {
  thrMode: string;
  thrTone: 'green' | 'white' | 'amber' | 'cyan';
  vertMode: string;
  vertSub: string;
  latMode: string;
  latSub: string;
  apprCap: string;
  engagedFlags: string[];
}

export interface EfisTelemetry {
  airspeedValid: boolean;
  attitudeValid: boolean;
  navValid: boolean;
  casKt: number;
  mach: number;
  altitudeFt: number;
  radioAltFt: number | null;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  vsFpm: number;
  vlsKt: number;
  vfeKt: number;
  vMaxKt: number;
  greenDotKt: number;
  sSpeedKt: number;
  fSpeedKt: number;
  alphaProtKt: number;
  fdPitchDeg: number;
  fdRollDeg: number;
  ilsLocDots: number;
  ilsGsDots: number;
  alphaProtActive: boolean;
  inStall: boolean;
  fma: FmaState;
}

export interface NdWaypoint {
  id: string;
  bearingDeg: number;
  distNm: number;
  northM: number;
  eastM: number;
  altConstraint?: string;
}

const NM_TO_M = 1852;

function waypointFromPolar(
  id: string,
  bearingDeg: number,
  distNm: number,
  altConstraint?: string,
): NdWaypoint {
  const rad = (bearingDeg * Math.PI) / 180;
  return {
    id,
    bearingDeg,
    distNm,
    northM: distNm * NM_TO_M * Math.cos(rad),
    eastM: distNm * NM_TO_M * Math.sin(rad),
    altConstraint,
  };
}

export const DEMO_FLIGHT_PLAN: NdWaypoint[] = [
  waypointFromPolar('LFBO', 270, 0, 'RWY27L'),
  waypointFromPolar('TOU', 278, 9, '4000'),
  waypointFromPolar('NARAK', 312, 28, 'FL190'),
  waypointFromPolar('FJR', 85, 68, 'FL350'),
  waypointFromPolar('LFML', 112, 112, 'ILS31R'),
];

export function computeNdWaypoints(state: AircraftState): NdWaypoint[] {
  const pos = state.kinematics.positionNedM;
  return DEMO_FLIGHT_PLAN.map((wp) => {
    const dN = wp.northM - pos.x;
    const dE = wp.eastM - pos.y;
    const distNm = Math.hypot(dN, dE) / NM_TO_M;
    const bearingDeg = ((Math.atan2(dE, dN) * 180) / Math.PI + 360) % 360;
    return {
      ...wp,
      bearingDeg,
      distNm,
    };
  });
}

export function createInitialFcuState(scenarioId: ScenarioId): FcuState {
  switch (scenarioId) {
    case 'takeoff-hold-rwy':
      return {
        fdOn: true,
        lsOn: false,
        spdManaged: true,
        machMode: false,
        selectedSpdKt: 250,
        selectedMach: 0.78,
        hdgManaged: true,
        selectedHdgDeg: 270,
        altManaged: true,
        selectedAltFt: 12000,
        vsFpm: 0,
        fpaMode: false,
        locArmed: false,
        apprArmed: false,
        baroHpa: 1013,
        baroStd: false,
        ndMode: 'ARC',
        ndRangeNm: 20,
        sdPage: 'ENG',
      };
    case 'approach-conf2':
      return {
        fdOn: true,
        lsOn: true,
        spdManaged: false,
        machMode: false,
        selectedSpdKt: 160,
        selectedMach: 0.45,
        hdgManaged: false,
        selectedHdgDeg: 272,
        altManaged: false,
        selectedAltFt: 2500,
        vsFpm: -700,
        fpaMode: false,
        locArmed: true,
        apprArmed: true,
        baroHpa: 1013,
        baroStd: false,
        ndMode: 'ARC',
        ndRangeNm: 20,
        sdPage: 'FCTL',
      };
    case 'cruise-fl350':
      return {
        fdOn: true,
        lsOn: false,
        spdManaged: true,
        machMode: true,
        selectedSpdKt: 254,
        selectedMach: 0.78,
        hdgManaged: true,
        selectedHdgDeg: 95,
        altManaged: true,
        selectedAltFt: 35000,
        vsFpm: 0,
        fpaMode: false,
        locArmed: false,
        apprArmed: false,
        baroHpa: 1013,
        baroStd: true,
        ndMode: 'ARC',
        ndRangeNm: 80,
        sdPage: 'COND',
      };
    case 'cold-dark-apron':
    default:
      return {
        fdOn: false,
        lsOn: false,
        spdManaged: true,
        machMode: false,
        selectedSpdKt: 100,
        selectedMach: 0.5,
        hdgManaged: true,
        selectedHdgDeg: 270,
        altManaged: true,
        selectedAltFt: 5000,
        vsFpm: 0,
        fpaMode: false,
        locArmed: false,
        apprArmed: false,
        baroHpa: 1013,
        baroStd: false,
        ndMode: 'ROSE_NAV',
        ndRangeNm: 10,
        sdPage: 'ELEC',
      };
  }
}

export function computeFmaState(state: AircraftState): FmaState {
  const { avionics, propulsion } = state.systems;
  const fcu = avionics.fcu;
  const { onGround } = state.kinematics;
  const maxDetent = propulsion.engines[0].detent;

  let thrMode = '';
  let thrTone: FmaState['thrTone'] = 'green';

  if (maxDetent === 'TOGA') {
    thrMode = 'MAN TOGA';
    thrTone = 'white';
  } else if (maxDetent === 'FLX') {
    thrMode = 'MAN FLX';
    thrTone = 'white';
  } else if (avionics.athrEngaged) {
    if (fcu.machMode) thrMode = 'MACH';
    else if (Math.abs(state.atmosphere.altitudeFt - fcu.selectedAltFt) > 300 && !onGround) {
      thrMode = state.atmosphere.altitudeFt < fcu.selectedAltFt ? 'THR CLB' : 'THR IDLE';
    } else {
      thrMode = 'SPEED';
    }
    thrTone = 'green';
  } else if (propulsion.engines.some((e) => e.phase === 'RUNNING')) {
    thrMode = 'A/THR ARMED';
    thrTone = 'cyan';
  }

  let vertMode = '';
  let vertSub = '';
  if (!onGround) {
    if (fcu.apprArmed && fcu.lsOn && state.atmosphere.altitudeFt <= 4500) {
      vertMode = 'G/S';
      vertSub = 'ALT';
    } else if (Math.abs(state.atmosphere.altitudeFt - fcu.selectedAltFt) <= 150) {
      vertMode = fcu.altManaged ? 'ALT CRZ' : 'ALT';
    } else if (fcu.vsFpm !== 0 && !fcu.altManaged) {
      const sign = fcu.vsFpm >= 0 ? '+' : '';
      vertMode = fcu.fpaMode ? `FPA ${(fcu.vsFpm / 2000).toFixed(1)}°` : `V/S ${sign}${Math.round(fcu.vsFpm)}`;
    } else {
      vertMode = fcu.altManaged
        ? state.atmosphere.altitudeFt < fcu.selectedAltFt
          ? 'CLB'
          : 'DES'
        : state.atmosphere.altitudeFt < fcu.selectedAltFt
          ? 'OP CLB'
          : 'OP DES';
    }
  } else if (fcu.fdOn) {
    vertMode = 'SRS';
    vertSub = 'CLB';
  }

  let latMode = '';
  let latSub = '';
  if (fcu.apprArmed && fcu.lsOn && state.atmosphere.altitudeFt <= 4500) {
    latMode = 'LOC';
  } else if (fcu.locArmed) {
    latMode = fcu.hdgManaged ? 'NAV' : 'HDG';
    latSub = 'LOC';
  } else if (!onGround || fcu.fdOn) {
    latMode = fcu.hdgManaged ? 'NAV' : 'HDG';
  }

  const apprCap =
    fcu.apprArmed && fcu.lsOn
      ? avionics.ap1Engaged
        ? 'CAT 3 DUAL'
        : 'CAT 1'
      : '';

  const engagedFlags: string[] = [];
  if (avionics.ap1Engaged) engagedFlags.push('AP1');
  if (fcu.fdOn) engagedFlags.push('1FD1');
  if (avionics.athrEngaged) engagedFlags.push('A/THR');

  return {
    thrMode,
    thrTone,
    vertMode,
    vertSub,
    latMode,
    latSub,
    apprCap,
    engagedFlags,
  };
}

export function computeEfisTelemetry(state: AircraftState): EfisTelemetry {
  const { avionics } = state.systems;
  const fcu = avionics.fcu;
  const { atmosphere, kinematics, massBalance, surfaces } = state;

  const adiruValid = avionics.adiruAlignedCount >= 1;
  const airspeedValid = avionics.pfdCaptPowered && adiruValid;
  const attitudeValid = avionics.pfdCaptPowered && adiruValid;
  const navValid = avionics.ndCaptPowered && adiruValid;

  const massTon = massBalance.totalMassKg / 1000;
  // Green Dot / S / F operational maneuver speeds anchored to weight & slat/flap schedule
  const greenDotKt = clamp(2 * massTon + 85, 185, 245);
  const sSpeedKt = greenDotKt - 22;
  const fSpeedKt = greenDotKt - 44;

  const flapSchedule = FLAP_SCHEDULE[surfaces.flapConfig];
  const vfeKt = flapSchedule.vfeKt;

  // Aerodynamic 1g stall speed solved from aeroModel CL_max (affected by flaps/slats & wing icing)
  const slatFrac = clamp(surfaces.slatDeg / 27, 0, 1);
  const stallGuessDeg = 14.2 + 2.4 * slatFrac - 3.4 * state.systems.antiIce.icingSeverity;
  const stallEval = computeAerodynamics({
    alphaDeg: stallGuessDeg,
    betaDeg: 0,
    tasMps: 75,
    mach: 0.22,
    dynamicPressurePa: 3400,
    altitudeAglM: 1000,
    flapDeg: surfaces.flapDeg,
    slatDeg: surfaces.slatDeg,
    gearExtension: surfaces.gearExtension,
    spoilersFrac: 0,
    elevatorDeg: 0,
    aileronLeftDeg: 0,
    aileronRightDeg: 0,
    rudderDeg: 0,
    thsTrimDeg: 0,
    cgPercentMac: massBalance.cgPercentMac,
    massKg: massBalance.totalMassKg,
    thrustN: 0,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
    icingSeverity: state.systems.antiIce.icingSeverity,
  });
  const clMax = Math.max(0.95, stallEval.state.cl);
  const vS1gMps = Math.sqrt(
    (2 * massBalance.totalMassKg * 9.80665) /
      (1.225 * A320_214_PROFILE.dimensions.wingAreaM2.value * clMax),
  );
  const vlsKt = clamp(mpsToKnots(vS1gMps) * 1.23, 108, 225);
  const alphaProtKt = vlsKt - 9;

  // V_MAX = min(V_MO, M_MO converted to CAS via Saint-Venant pitot equation, V_FE)
  const mmoCasKt = tasToCasKt(
    mpsToKnots(A320_214_PROFILE.operatingLimits.mmoMach.value * atmosphere.speedOfSoundMps),
    atmosphere,
  );
  const structMax =
    surfaces.flapConfig === '0'
      ? Math.min(A320_214_PROFILE.operatingLimits.vmoKt.value, mmoCasKt)
      : vfeKt;
  const vMaxKt = clamp(structMax, 170, 350);

  const rawHeading = ((kinematics.eulerDeg.yaw % 360) + 360) % 360;
  const headingDeg =
    rawHeading === 0
      ? state.scenarioId === 'cruise-fl350'
        ? 95
        : 270
      : rawHeading;

  // Barometric altimeter indication responds to selected QNH vs 1013 hPa datum unless STD
  const baroOffsetFt = fcu.baroStd ? 0 : (fcu.baroHpa - 1013) * 27.3;
  const indicatedAltFt = atmosphere.altitudeFt + baroOffsetFt;

  const aglFt = Math.max(0, atmosphere.altitudeFt - metersToFeet(state.flightDynamics.groundElevationM));
  const radioAltFt = aglFt <= 2500 ? Math.max(0, Math.round(aglFt)) : null;

  // Synthetic Flight Director guidance toward selected FCU target
  const targetAltDelta = fcu.selectedAltFt - indicatedAltFt;
  const fdPitchDeg = fcu.fdOn
    ? clamp(
        kinematics.eulerDeg.pitch + clamp(targetAltDelta / 450, -4, 6) * 0.4,
        -12,
        17.5,
      )
    : 0;
  const hdgErr = ((((fcu.selectedHdgDeg - headingDeg) % 360) + 540) % 360) - 180;
  const fdRollDeg = fcu.fdOn ? clamp(hdgErr * 0.45, -25, 25) : 0;

  // Spatial ILS RWY 27L emitter geometry anchored at LFBO threshold (N=0, E=0, Elev=85 ft)
  const distEastM = Math.max(500, kinematics.positionNedM.y);
  const locAngleDeg = (Math.atan2(kinematics.positionNedM.x, distEastM) * 180) / Math.PI;
  const ilsLocDots = fcu.lsOn ? clamp(-locAngleDeg / 1.25, -2.5, 2.5) : 0;

  const heightAboveThreshM = Math.max(0, atmosphere.altitudeM - 25.9);
  const gsAngleDeg = (Math.atan2(heightAboveThreshM, distEastM) * 180) / Math.PI;
  const ilsGsDots = fcu.lsOn ? clamp((gsAngleDeg - 3.0) / 0.35, -2.5, 2.5) : 0;

  const liveVsFpm = kinematics.onGround
    ? 0
    : state.flightDynamics.physicsEnabled
      ? Math.round(state.flightDynamics.verticalSpeedFpm)
      : fcu.vsFpm;

  return {
    airspeedValid,
    attitudeValid,
    navValid,
    casKt: kinematics.casKt,
    mach: kinematics.mach,
    altitudeFt: indicatedAltFt,
    radioAltFt,
    headingDeg,
    pitchDeg: kinematics.eulerDeg.pitch,
    rollDeg: kinematics.eulerDeg.roll,
    vsFpm: liveVsFpm,
    vlsKt,
    vfeKt,
    vMaxKt,
    greenDotKt,
    sSpeedKt,
    fSpeedKt,
    alphaProtKt,
    fdPitchDeg,
    fdRollDeg,
    ilsLocDots,
    ilsGsDots,
    alphaProtActive: state.flightDynamics.aero.alphaProtActive,
    inStall: state.flightDynamics.aero.inStall,
    fma: computeFmaState(state),
  };
}
