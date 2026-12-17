import { clamp } from '../../core/math/vec3';
import type { AircraftState, FcuState, ScenarioId } from '../../core/types/aircraft';
import { A320_214_PROFILE, FLAP_SCHEDULE } from '../../data/variants/a320_214';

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
  altConstraint?: string;
}

export const DEMO_FLIGHT_PLAN: NdWaypoint[] = [
  { id: 'LFBO', bearingDeg: 270, distNm: 0, altConstraint: 'RWY32L' },
  { id: 'TOU', bearingDeg: 278, distNm: 9, altConstraint: '4000' },
  { id: 'NARAK', bearingDeg: 312, distNm: 28, altConstraint: 'FL190' },
  { id: 'FJR', bearingDeg: 85, distNm: 68, altConstraint: 'FL350' },
  { id: 'LFML', bearingDeg: 112, distNm: 112, altConstraint: 'ILS31R' },
];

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
  // Educational A320 speed schedule approximations [APPROX]
  const greenDotKt = clamp(2 * massTon + 85, 185, 245);
  const sSpeedKt = greenDotKt - 22;
  const fSpeedKt = greenDotKt - 44;

  const flapSchedule = FLAP_SCHEDULE[surfaces.flapConfig];
  const vfeKt = flapSchedule.vfeKt;

  // V_LS scales ~1.23 * V_S1g with configuration reduction
  const confReduction = (surfaces.flapDeg / 40) * 32 + (surfaces.slatDeg / 27) * 14;
  const vlsKt = clamp(148 + (massTon - 62) * 1.1 - confReduction, 112, 210);
  const alphaProtKt = vlsKt - 9;

  // V_MAX is min(V_MO, M_MO converted to CAS, V_FE when flaps/slats extended)
  const mmoCasApproxKt =
    (A320_214_PROFILE.operatingLimits.mmoMach.value / Math.max(0.25, kinematics.mach || 0.78)) *
    Math.max(100, kinematics.casKt || 260);
  const structMax =
    surfaces.flapConfig === '0'
      ? Math.min(A320_214_PROFILE.operatingLimits.vmoKt.value, mmoCasApproxKt)
      : vfeKt;
  const vMaxKt = clamp(structMax, 170, 350);

  const rawHeading = ((kinematics.eulerDeg.yaw % 360) + 360) % 360;
  const headingDeg =
    rawHeading === 0
      ? state.scenarioId === 'cruise-fl350'
        ? 95
        : 270
      : rawHeading;

  const radioAltFt = atmosphere.altitudeFt <= 2500 ? Math.max(0, Math.round(atmosphere.altitudeFt)) : null;

  // Synthetic Flight Director guidance toward selected FCU target
  const targetAltDelta = fcu.selectedAltFt - atmosphere.altitudeFt;
  const fdPitchDeg = fcu.fdOn
    ? clamp(
        kinematics.eulerDeg.pitch + clamp(targetAltDelta / 450, -4, 6) * 0.4,
        -12,
        17.5,
      )
    : 0;
  const hdgErr = ((((fcu.selectedHdgDeg - headingDeg) % 360) + 540) % 360) - 180;
  const fdRollDeg = fcu.fdOn ? clamp(hdgErr * 0.45, -25, 25) : 0;

  // Synthetic ILS Localizer / Glideslope deviation dots when LS active near airport
  const ilsLocDots = fcu.lsOn ? clamp(-hdgErr / 5, -2.5, 2.5) : 0;
  const ilsGsDots = fcu.lsOn ? clamp((atmosphere.altitudeFt - 2500) / 350, -2.5, 2.5) : 0;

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
    altitudeFt: atmosphere.altitudeFt,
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
