import type { AtmosphereState } from '../atmosphere/isa';
import type { Quat } from '../math/quat';
import type { Vec3 } from '../math/vec3';

export type ProvenanceTag =
  | 'PUBLIC'
  | 'ESTIMATED'
  | 'APPROX'
  | 'ASSUMPTION'
  | 'VALIDATE';

export interface ProvenancedValue<T = number | string> {
  value: T;
  unit?: string;
  provenance: ProvenanceTag;
  source: string;
  notes?: string;
}

export type WorkspaceId =
  | 'cockpit'
  | 'airframe'
  | 'flight-training'
  | 'aircraft-systems'
  | 'engineering-lab'
  | 'aerodynamics-lab'
  | 'propulsion-lab'
  | 'aircraft-performance'
  | 'aircraft-structure'
  | 'training-progress'
  | 'technical-reference';

export type CameraPresetId =
  | 'overview'
  | 'left-profile'
  | 'right-profile'
  | 'wing-flaps'
  | 'wingbox'
  | 'nacelle'
  | 'gear'
  | 'empennage'
  | 'planform'
  | 'nose';

export type ViewRenderMode = 'solid' | 'wireframe' | 'xray' | 'edges';
export type IsolatedAirframePart =
  | 'all'
  | 'wing'
  | 'fuselage'
  | 'propulsion'
  | 'gear'
  | 'empennage';

export type FlapConfigId = '0' | '1' | '1+F' | '2' | '3' | 'FULL';

export type ScenarioId =
  | 'cold-dark-apron'
  | 'takeoff-hold-rwy'
  | 'approach-conf2'
  | 'cruise-fl350';

export interface AircraftVariantProfile {
  id: 'a320-214-cfm56';
  designation: string;
  family: 'A320ceo';
  engineDesignation: string;
  wingtipType: 'Wingtip Fences';
  dimensions: {
    lengthM: ProvenancedValue<number>;
    fuselageDiameterM: ProvenancedValue<number>;
    wingspanM: ProvenancedValue<number>;
    wingAreaM2: ProvenancedValue<number>;
    meanAerodynamicChordM: ProvenancedValue<number>;
    aspectRatio: ProvenancedValue<number>;
    wingSweepDeg: ProvenancedValue<number>;
    wingDihedralDeg: ProvenancedValue<number>;
    tailHeightM: ProvenancedValue<number>;
    wheelbaseM: ProvenancedValue<number>;
    trackWidthM: ProvenancedValue<number>;
  };
  massLimits: {
    oewKg: ProvenancedValue<number>;
    mzfwKg: ProvenancedValue<number>;
    mtowKg: ProvenancedValue<number>;
    mlwKg: ProvenancedValue<number>;
    maxFuelKg: ProvenancedValue<number>;
    cgMinMacPct: ProvenancedValue<number>;
    cgMaxMacPct: ProvenancedValue<number>;
  };
  propulsion: {
    architecture: ProvenancedValue<string>;
    bypassRatio: ProvenancedValue<number>;
    slsMaxThrustKn: ProvenancedValue<number>;
    maxContinuousThrustKn: ProvenancedValue<number>;
    idleFuelFlowKgSec: ProvenancedValue<number>;
    togaFuelFlowKgSec: ProvenancedValue<number>;
  };
  operatingLimits: {
    vmoKt: ProvenancedValue<number>;
    mmoMach: ProvenancedValue<number>;
    serviceCeilingFt: ProvenancedValue<number>;
    maxCabinDiffPsi: ProvenancedValue<number>;
  };
}

export interface ControlSurfacesState {
  flapConfig: FlapConfigId;
  flapDeg: number;
  slatDeg: number;
  aileronLeftDeg: number;   // + = trailing edge down
  aileronRightDeg: number;
  elevatorDeg: number;      // + = trailing edge down
  rudderDeg: number;        // + = trailing edge left
  spoilersFrac: number;     // 0..1
  gearExtension: number;    // 0 = retracted, 1 = extended
  n1Percent: [number, number];
  previewActive: boolean;
}

export interface MassBalanceState {
  oewKg: number;
  payloadKg: number;
  fuelWingLeftKg: number;
  fuelCenterKg: number;
  fuelWingRightKg: number;
  totalFuelKg: number;
  totalMassKg: number;
  zeroFuelMassKg: number;
  cgShiftPct: number;
  cgPercentMac: number;
  withinMassLimits: boolean;
  withinCgEnvelope: boolean;
}

export interface KinematicsState {
  positionNedM: Vec3;
  velocityBodyMps: Vec3;
  orientation: Quat;
  eulerDeg: { roll: number; pitch: number; yaw: number };
  onGround: boolean;
  tasKt: number;
  casKt: number;
  mach: number;
  dynamicPressurePa: number;
  alphaDeg: number;
}

export interface EnvironmentState {
  windDirDeg: number;
  windKt: number;
}

export interface ViewOptionsState {
  cameraPreset: CameraPresetId;
  xrayMode: boolean;
  renderMode: ViewRenderMode;
  explodedFactor: number;
  isolatedPart: IsolatedAirframePart;
  showBodyAxes: boolean;
  showDimensions: boolean;
  showAeroVectors: boolean;
}

export interface AeroForcesState {
  cl: number;
  cd: number;
  cm: number;
  liftN: number;
  dragN: number;
  thrustN: number;
  weightN: number;
  sideForceN: number;
  liftToDrag: number;
  loadFactorNz: number;
  stallAlphaDeg: number;
  stallMarginDeg: number;
  groundEffectFactor: number;
  inStall: boolean;
  alphaProtActive: boolean;
  highSpeedProtActive: boolean;
}

export interface FlightDynamicsState {
  physicsEnabled: boolean;
  bodyRatesDegPerSec: { p: number; q: number; r: number };
  flightPathAngleDeg: number;
  verticalSpeedFpm: number;
  groundSpeedKt: number;
  betaDeg: number;
  thsTrimDeg: number;
  groundElevationM: number;
  groundReactionN: number;
  runwayDistanceM: number;
  aero: AeroForcesState;
}

export type PowerSourceId =
  | 'NONE'
  | 'BAT'
  | 'EXT_PWR'
  | 'APU_GEN'
  | 'GEN1'
  | 'GEN2'
  | 'EMER_GEN';

export type FaultId =
  | 'GEN1_FAIL'
  | 'GEN2_FAIL'
  | 'GREEN_EDP_FAIL'
  | 'BLUE_PUMP_FAIL'
  | 'PTU_FAULT'
  | 'ENG1_FLAMEOUT'
  | 'ENG1_BLEED_LEAK'
  | 'PACK1_FAULT'
  | 'ADIRU1_FAULT';

export interface ElectricalBusInfo {
  id: 'AC1' | 'AC2' | 'AC_ESS' | 'AC_ESS_SHED' | 'DC1' | 'DC2' | 'DC_BAT' | 'DC_ESS';
  energized: boolean;
  voltageV: number;
  frequencyHz: number;
  source: PowerSourceId;
  loadKva: number;
}

export interface ElectricalSystemState {
  bat1On: boolean;
  bat2On: boolean;
  bat1SocPct: number;
  bat2SocPct: number;
  batVoltageV: number;
  extPwrConnected: boolean;
  extPwrOn: boolean;
  gen1On: boolean;
  gen2On: boolean;
  apuGenOn: boolean;
  busTieAuto: boolean;
  busTieClosed: boolean;
  acEssFeedAlt: boolean;
  ratDeployed: boolean;
  emerGenActive: boolean;
  gen1LoadPct: number;
  gen2LoadPct: number;
  apuGenLoadPct: number;
  galleyShed: boolean;
  buses: Record<ElectricalBusInfo['id'], ElectricalBusInfo>;
}

export type ApuPhase = 'OFF' | 'FLAP_OPEN' | 'STARTING' | 'AVAIL' | 'COOLDOWN';

export interface ApuState {
  masterSwitch: boolean;
  startSwitch: boolean;
  phase: ApuPhase;
  rpmPct: number;
  egtC: number;
  avail: boolean;
  bleedValveOpen: boolean;
  fuelFlowKgSec: number;
}

export interface FuelSystemState {
  pumpLeft1: boolean;
  pumpLeft2: boolean;
  pumpCenter1: boolean;
  pumpCenter2: boolean;
  pumpRight1: boolean;
  pumpRight2: boolean;
  centerModeAuto: boolean;
  crossfeedOpen: boolean;
  leftManifoldPsi: number;
  rightManifoldPsi: number;
  apuFeedPsi: number;
  totalBurnedKg: number;
}

export interface PneumaticSystemState {
  eng1BleedSwitch: boolean;
  eng2BleedSwitch: boolean;
  apuBleedSwitch: boolean;
  xBleedMode: 'SHUT' | 'AUTO' | 'OPEN';
  groundAirConnected: boolean;
  leftDuctPsi: number;
  rightDuctPsi: number;
  leftDuctTempC: number;
  rightDuctTempC: number;
  xBleedOpen: boolean;
  starterAirAvailable: [boolean, boolean];
}

export interface EcsSystemState {
  pack1Switch: boolean;
  pack2Switch: boolean;
  packFlow: 'LO' | 'NORM' | 'HI';
  pack1Active: boolean;
  pack2Active: boolean;
  pack1OutletC: number;
  pack2OutletC: number;
  pressModeAuto: boolean;
  manualVsTargetFpm: number;
  landingElevFt: number;
  cabinAltFt: number;
  cabinVsFpm: number;
  diffPsi: number;
  outflowOpenFrac: number;
}

export interface HydraulicSystemState {
  eng1PumpSwitch: boolean;
  eng2PumpSwitch: boolean;
  blueElecPumpSwitch: boolean;
  yellowElecPumpSwitch: boolean;
  ptuAuto: boolean;
  ptuActive: 'IDLE' | 'G_TO_Y' | 'Y_TO_G';
  greenPsi: number;
  bluePsi: number;
  yellowPsi: number;
  availGreen: number;
  availBlue: number;
  availYellow: number;
}

export type EngineStartPhase = 'OFF' | 'CRANKING' | 'IGNITING' | 'RUNNING' | 'FAULT';
export type EngineModeSelector = 'CRANK' | 'NORM' | 'IGN_START';
export type ThrustDetent = 'REV' | 'IDLE' | 'CL' | 'FLX' | 'TOGA';

export interface EngineState {
  id: 1 | 2;
  masterOn: boolean;
  manStartOn: boolean;
  tla: number; // 0..1 forward
  detent: ThrustDetent;
  reverseSelected: boolean;
  phase: EngineStartPhase;
  n1Pct: number;
  n2Pct: number;
  egtC: number;
  fuelFlowKgSec: number;
  thrustKn: number;
  oilPsi: number;
  oilTempC: number;
  starterValveOpen: boolean;
  hpFuelValveOpen: boolean;
}

export interface PropulsionSystemState {
  modeSelector: EngineModeSelector;
  engines: [EngineState, EngineState];
  totalThrustKn: number;
  totalFuelFlowKgSec: number;
}

export type FlightControlLaw = 'NORMAL' | 'ALTERNATE' | 'DIRECT' | 'MECH_BACKUP';

export interface FlightControlsSystemState {
  elac1On: boolean;
  elac2On: boolean;
  sec1On: boolean;
  sec2On: boolean;
  sec3On: boolean;
  fac1On: boolean;
  fac2On: boolean;
  elac1Healthy: boolean;
  elac2Healthy: boolean;
  sec1Healthy: boolean;
  sec2Healthy: boolean;
  sec3Healthy: boolean;
  fac1Healthy: boolean;
  fac2Healthy: boolean;
  activeLaw: FlightControlLaw;
  flapsPowered: boolean;
  slatsPowered: boolean;
  aileronsPowered: boolean;
  elevatorsPowered: boolean;
  rudderPowered: boolean;
  thsPowered: boolean;
  spoilersAvailCount: number;
  rudderTrimDeg: number; // -20..+20 (+ = nose/TE left)
  sidestick: {
    pitch: number; // -1..+1 (+ = nose up)
    roll: number;  // -1..+1 (+ = right wing down)
  };
}

export type AutobrakeMode = 'OFF' | 'LO' | 'MED' | 'MAX';

export interface GearBrakesSystemState {
  gearLeverDown: boolean;
  antiSkidSwitchOn: boolean;
  parkingBrakeOn: boolean;
  autobrake: AutobrakeMode;
  antiSkidActive: boolean;
  nwsAvailable: boolean;
  normalBrakesAvail: boolean;
  altBrakesAvail: boolean;
  overspeedCaution: boolean;
  noseGearCompression: number;
  mainGearCompression: number;
  accumulatorPsi: number;
  brakeTempC: [number, number];
}

export interface EcamAlert {
  id: string;
  level: 'WARNING' | 'CAUTION' | 'MEMO';
  system: string;
  message: string;
}

export type NdMode = 'ROSE_NAV' | 'ARC' | 'PLAN' | 'VOR';
export type NdRangeNm = 10 | 20 | 40 | 80 | 160 | 320;
export type SdPageId = 'ENG' | 'BLEED' | 'ELEC' | 'HYD' | 'FUEL' | 'FCTL' | 'COND' | 'DOOR';
export type CockpitCameraId = 'capt-eye' | 'mip' | 'fcu' | 'overhead' | 'pedestal';

export interface FcuState {
  fdOn: boolean;
  lsOn: boolean;
  spdManaged: boolean;
  machMode: boolean;
  selectedSpdKt: number;
  selectedMach: number;
  hdgManaged: boolean;
  selectedHdgDeg: number;
  altManaged: boolean;
  selectedAltFt: number;
  vsFpm: number;
  fpaMode: boolean;
  locArmed: boolean;
  apprArmed: boolean;
  baroHpa: number;
  baroStd: boolean;
  ndMode: NdMode;
  ndRangeNm: NdRangeNm;
  sdPage: SdPageId;
}

export interface AvionicsSystemState {
  adiru1On: boolean;
  adiru2On: boolean;
  adiru3On: boolean;
  adiruAlignedCount: number;
  pfdCaptPowered: boolean;
  ndCaptPowered: boolean;
  ewdPowered: boolean;
  sdPowered: boolean;
  ap1Engaged: boolean;
  athrEngaged: boolean;
  masterWarningLatched: boolean;
  masterCautionLatched: boolean;
  fcu: FcuState;
  alerts: EcamAlert[];
}

export interface ExteriorLightsState {
  nav: boolean;
  beacon: boolean;
  strobe: boolean;
  landing: boolean;
  taxi: boolean;
}

export interface AntiIceSystemState {
  wing: boolean;
  eng1: boolean;
  eng2: boolean;
  icingSeverity: number; // 0..1 ice accretion on wings/cowls
}

export interface DoorsOxygenState {
  fwdCabinClosed: boolean;
  aftCabinClosed: boolean;
  cargoClosed: boolean;
  slidesArmed: boolean;
  crewOxygenPsi: number;
}

export interface AircraftSystemsState {
  electrical: ElectricalSystemState;
  apu: ApuState;
  fuel: FuelSystemState;
  pneumatic: PneumaticSystemState;
  ecs: EcsSystemState;
  hydraulic: HydraulicSystemState;
  propulsion: PropulsionSystemState;
  flightControls: FlightControlsSystemState;
  gearBrakes: GearBrakesSystemState;
  avionics: AvionicsSystemState;
  exteriorLights: ExteriorLightsState;
  antiIce: AntiIceSystemState;
  doors: DoorsOxygenState;
  faults: Record<FaultId, boolean>;
}

export interface SimulationClockState {
  running: boolean;
  simTimeSec: number;
  timeScale: number;
  tickCount: number;
}

export interface AircraftState {
  variantId: 'a320-214-cfm56';
  scenarioId: ScenarioId;
  clock: SimulationClockState;
  atmosphere: AtmosphereState;
  environment: EnvironmentState;
  kinematics: KinematicsState;
  massBalance: MassBalanceState;
  surfaces: ControlSurfacesState;
  systems: AircraftSystemsState;
  flightDynamics: FlightDynamicsState;
  viewOptions: ViewOptionsState;
}

export type SimCommand =
  | { type: 'SET_RUNNING'; running: boolean }
  | { type: 'STEP_SIM'; dtSec?: number }
  | { type: 'SET_TIME_SCALE'; scale: number }
  | { type: 'LOAD_SCENARIO'; scenarioId: ScenarioId }
  | {
      type: 'SET_ENVIRONMENT';
      altitudeFt?: number;
      deltaIsaC?: number;
      tasKt?: number;
      windDirDeg?: number;
      windKt?: number;
    }
  | {
      type: 'SET_MASS_LOAD';
      payloadKg?: number;
      fuelWingLeftKg?: number;
      fuelCenterKg?: number;
      fuelWingRightKg?: number;
      cgShiftPct?: number;
    }
  | {
      type: 'SET_SURFACE_PREVIEW';
      flapConfig?: FlapConfigId;
      aileronDeg?: number;
      elevatorDeg?: number;
      rudderDeg?: number;
      spoilersFrac?: number;
      gearExtended?: boolean;
      n1Percent?: number;
    }
  | {
      type: 'SET_VIEW_OPTIONS';
      cameraPreset?: CameraPresetId;
      xrayMode?: boolean;
      renderMode?: ViewRenderMode;
      explodedFactor?: number;
      isolatedPart?: IsolatedAirframePart;
      showBodyAxes?: boolean;
      showDimensions?: boolean;
      showAeroVectors?: boolean;
    }
  | {
      type: 'SET_FLIGHT_DYNAMICS';
      physicsEnabled?: boolean;
      action?: 'trim' | 'pitch-pulse' | 'roll-bank-25' | 'reset-runway';
    }
  | {
      type: 'SYS_ELEC_SWITCH';
      target:
        | 'bat1'
        | 'bat2'
        | 'extPwr'
        | 'extPwrConnect'
        | 'gen1'
        | 'gen2'
        | 'apuGen'
        | 'busTieAuto'
        | 'acEssFeedAlt'
        | 'ratManual';
      value?: boolean;
    }
  | {
      type: 'SYS_APU_SWITCH';
      target: 'master' | 'start' | 'bleed';
      value?: boolean;
    }
  | {
      type: 'SYS_FUEL_SWITCH';
      target:
        | 'pumpLeft1'
        | 'pumpLeft2'
        | 'pumpCenter1'
        | 'pumpCenter2'
        | 'pumpRight1'
        | 'pumpRight2'
        | 'centerModeAuto'
        | 'crossfeed';
      value?: boolean;
    }
  | {
      type: 'SYS_PNEU_SWITCH';
      target: 'eng1Bleed' | 'eng2Bleed' | 'apuBleed' | 'groundAir' | 'xBleed';
      value?: boolean | 'SHUT' | 'AUTO' | 'OPEN';
    }
  | {
      type: 'SYS_ECS_SWITCH';
      target: 'pack1' | 'pack2' | 'packFlow' | 'pressAuto' | 'manualVs' | 'landingElev';
      value?: boolean | 'LO' | 'NORM' | 'HI' | number;
    }
  | {
      type: 'SYS_HYD_SWITCH';
      target: 'eng1Pump' | 'eng2Pump' | 'blueElec' | 'yellowElec' | 'ptuAuto';
      value?: boolean;
    }
  | {
      type: 'SYS_PROP_CONTROL';
      engineIndex?: 0 | 1;
      modeSelector?: EngineModeSelector;
      masterOn?: boolean;
      manStartOn?: boolean;
      tla?: number;
      detent?: ThrustDetent;
    }
  | {
      type: 'SYS_FCTL_COMPUTER';
      computer: 'elac1' | 'elac2' | 'sec1' | 'sec2' | 'sec3' | 'fac1' | 'fac2';
      value?: boolean;
    }
  | {
      type: 'SYS_GEAR_BRAKES';
      target: 'gearLeverDown' | 'antiSkid' | 'parkingBrake' | 'autobrake';
      value?: boolean | AutobrakeMode;
    }
  | {
      type: 'SYS_AVIONICS_SWITCH';
      target: 'adiru1' | 'adiru2' | 'adiru3' | 'ap1' | 'athr';
      value?: boolean;
    }
  | {
      type: 'SYS_TOGGLE_FAULT';
      fault: FaultId;
      active?: boolean;
    }
  | {
      type: 'COCKPIT_FCU_CONTROL';
      patch: Partial<FcuState>;
    }
  | {
      type: 'COCKPIT_SIDESTICK';
      pitch?: number;
      roll?: number;
      rudderDeg?: number;
      rudderTrimDeg?: number;
    }
  | {
      type: 'COCKPIT_FLAP_LEVER';
      flapConfig: FlapConfigId;
      spoilersFrac?: number;
    }
  | {
      type: 'SYS_LIGHT_SWITCH';
      target: keyof ExteriorLightsState;
      value?: boolean;
    }
  | {
      type: 'SYS_ANTI_ICE_SWITCH';
      target: 'wing' | 'eng1' | 'eng2';
      value?: boolean;
    }
  | {
      type: 'SYS_DOOR_CONTROL';
      target: 'fwdCabin' | 'aftCabin' | 'cargo' | 'slides';
      value?: boolean;
    }
  | {
      type: 'COCKPIT_MASTER_ACK';
      level: 'WARNING' | 'CAUTION' | 'ALL';
    };

