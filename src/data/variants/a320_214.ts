import type {
  AircraftVariantProfile,
  FlapConfigId,
  ScenarioId,
} from '../../core/types/aircraft';

export const A320_214_PROFILE: AircraftVariantProfile = {
  id: 'a320-214-cfm56',
  designation: 'Airbus A320-214 (A320ceo)',
  family: 'A320ceo',
  engineDesignation: '2 × CFM56-5B4/3',
  wingtipType: 'Wingtip Fences',
  dimensions: {
    lengthM: {
      value: 37.57,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual',
    },
    fuselageDiameterM: {
      value: 3.95,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual',
    },
    wingspanM: {
      value: 34.10,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual (with wingtip fences)',
    },
    wingAreaM2: {
      value: 122.4,
      unit: 'm²',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064 / standard aerodynamic reference area',
    },
    meanAerodynamicChordM: {
      value: 4.19,
      unit: 'm',
      provenance: 'ESTIMATED',
      source: 'Derived from A320 planform geometry',
    },
    aspectRatio: {
      value: 9.50,
      unit: '—',
      provenance: 'ESTIMATED',
      source: 'Calculated b² / S = 34.10² / 122.4',
    },
    wingSweepDeg: {
      value: 25.0,
      unit: 'deg',
      provenance: 'PUBLIC',
      source: 'Quarter-chord sweep (c/4)',
    },
    wingDihedralDeg: {
      value: 5.1,
      unit: 'deg',
      provenance: 'ESTIMATED',
      source: 'Open aerodynamic reference geometry',
    },
    tailHeightM: {
      value: 11.76,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual',
    },
    wheelbaseM: {
      value: 12.64,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual',
    },
    trackWidthM: {
      value: 7.59,
      unit: 'm',
      provenance: 'PUBLIC',
      source: 'Airbus A320 Airport Planning Manual',
    },
  },
  massLimits: {
    oewKg: {
      value: 42600,
      unit: 'kg',
      provenance: 'ESTIMATED',
      source: 'Typical A320-214 airline Operating Empty Weight',
    },
    mzfwKg: {
      value: 62500,
      unit: 'kg',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064 (WV008 standard baseline)',
    },
    mtowKg: {
      value: 77000,
      unit: 'kg',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064 (A320-214 standard variant)',
    },
    mlwKg: {
      value: 66000,
      unit: 'kg',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064 (A320-214 standard variant)',
    },
    maxFuelKg: {
      value: 18729,
      unit: 'kg',
      provenance: 'ESTIMATED',
      source: '23,859 L usable capacity at 0.785 kg/L Jet-A1 density',
    },
    cgMinMacPct: {
      value: 17.0,
      unit: '%MAC',
      provenance: 'APPROX',
      source: 'Representative forward CG operational envelope',
      notes: 'Varies with weight in certified AFM',
    },
    cgMaxMacPct: {
      value: 41.0,
      unit: '%MAC',
      provenance: 'APPROX',
      source: 'Representative aft CG operational envelope',
      notes: 'Varies with weight in certified AFM',
    },
  },
  propulsion: {
    architecture: {
      value: '2-Spool Direct-Drive High-Bypass Turbofan',
      provenance: 'PUBLIC',
      source: 'CFM56-5B4/3 Type Certificate',
    },
    bypassRatio: {
      value: 5.7,
      unit: ':1',
      provenance: 'PUBLIC',
      source: 'ICAO Aircraft Engine Emissions Databank',
    },
    slsMaxThrustKn: {
      value: 120.1,
      unit: 'kN',
      provenance: 'PUBLIC',
      source: 'ICAO Emissions Databank (27,000 lbf static rating per engine)',
    },
    maxContinuousThrustKn: {
      value: 111.2,
      unit: 'kN',
      provenance: 'ESTIMATED',
      source: 'Public FAA/EASA engine certification references',
    },
    idleFuelFlowKgSec: {
      value: 0.106,
      unit: 'kg/s',
      provenance: 'PUBLIC',
      source: 'ICAO Emissions Databank (7% LTO idle per engine)',
    },
    togaFuelFlowKgSec: {
      value: 1.18,
      unit: 'kg/s',
      provenance: 'PUBLIC',
      source: 'ICAO Emissions Databank (100% LTO takeoff per engine)',
    },
  },
  operatingLimits: {
    vmoKt: {
      value: 350,
      unit: 'kt CAS',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064',
    },
    mmoMach: {
      value: 0.82,
      unit: 'Mach',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064',
    },
    serviceCeilingFt: {
      value: 39800,
      unit: 'ft',
      provenance: 'PUBLIC',
      source: 'EASA TCDS A.064',
    },
    maxCabinDiffPsi: {
      value: 8.06,
      unit: 'psi',
      provenance: 'PUBLIC',
      source: 'Public A320 pressurization envelope',
    },
  },
};

export const FLAP_SCHEDULE: Record<
  FlapConfigId,
  { slatDeg: number; flapDeg: number; label: string; vfeKt: number }
> = {
  '0': { slatDeg: 0, flapDeg: 0, label: 'CONF 0 (Clean)', vfeKt: 350 },
  '1': { slatDeg: 18, flapDeg: 0, label: 'CONF 1 (Slats Only)', vfeKt: 230 },
  '1+F': { slatDeg: 18, flapDeg: 10, label: 'CONF 1+F (Takeoff)', vfeKt: 215 },
  '2': { slatDeg: 22, flapDeg: 15, label: 'CONF 2 (TO / App)', vfeKt: 200 },
  '3': { slatDeg: 22, flapDeg: 20, label: 'CONF 3 (Approach)', vfeKt: 185 },
  FULL: { slatDeg: 27, flapDeg: 40, label: 'CONF FULL (Landing)', vfeKt: 177 },
};

export interface ScenarioPreset {
  id: ScenarioId;
  name: string;
  subtitle: string;
  altitudeFt: number;
  deltaIsaC: number;
  tasKt: number;
  alphaDeg: number;
  pitchDeg: number;
  onGround: boolean;
  flapConfig: FlapConfigId;
  gearExtended: boolean;
  n1Percent: number;
  payloadKg: number;
  fuelWingLeftKg: number;
  fuelCenterKg: number;
  fuelWingRightKg: number;
}

export const SCENARIO_PRESETS: Record<ScenarioId, ScenarioPreset> = {
  'cold-dark-apron': {
    id: 'cold-dark-apron',
    name: 'Cold & Dark (Apron)',
    subtitle: 'Parked at stand · Engines off · Gear down',
    altitudeFt: 0,
    deltaIsaC: 0,
    tasKt: 0,
    alphaDeg: 0,
    pitchDeg: 0,
    onGround: true,
    flapConfig: '0',
    gearExtended: true,
    n1Percent: 0,
    payloadKg: 14200,
    fuelWingLeftKg: 5400,
    fuelCenterKg: 0,
    fuelWingRightKg: 5400,
  },
  'takeoff-hold-rwy': {
    id: 'takeoff-hold-rwy',
    name: 'Takeoff Lineup (RWY 27L)',
    subtitle: 'CONF 1+F · Ground idle · Ready for roll',
    altitudeFt: 85,
    deltaIsaC: 5,
    tasKt: 0,
    alphaDeg: 0,
    pitchDeg: 0,
    onGround: true,
    flapConfig: '1+F',
    gearExtended: true,
    n1Percent: 21.5,
    payloadKg: 16500,
    fuelWingLeftKg: 5500,
    fuelCenterKg: 2500,
    fuelWingRightKg: 5500,
  },
  'approach-conf2': {
    id: 'approach-conf2',
    name: 'Final Approach (2,500 ft)',
    subtitle: 'CONF 2 · Gear down · 160 kt TAS',
    altitudeFt: 2500,
    deltaIsaC: 0,
    tasKt: 160,
    alphaDeg: 4.5,
    pitchDeg: 1.5,
    onGround: false,
    flapConfig: '2',
    gearExtended: true,
    n1Percent: 54.0,
    payloadKg: 15000,
    fuelWingLeftKg: 3200,
    fuelCenterKg: 0,
    fuelWingRightKg: 3200,
  },
  'cruise-fl350': {
    id: 'cruise-fl350',
    name: 'High-Altitude Cruise (FL350)',
    subtitle: 'Clean wing · Mach 0.78 · 449 kt TAS',
    altitudeFt: 35000,
    deltaIsaC: 0,
    tasKt: 449,
    alphaDeg: 2.3,
    pitchDeg: 2.3,
    onGround: false,
    flapConfig: '0',
    gearExtended: false,
    n1Percent: 84.5,
    payloadKg: 16000,
    fuelWingLeftKg: 4800,
    fuelCenterKg: 600,
    fuelWingRightKg: 4800,
  },
};
