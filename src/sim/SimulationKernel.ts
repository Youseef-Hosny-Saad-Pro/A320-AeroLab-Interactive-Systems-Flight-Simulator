import {
  computeAtmosphere,
  computeDynamicPressurePa,
  knotsToMps,
  tasToCasKt,
} from '../core/atmosphere/isa';
import { quatFromEuler } from '../core/math/quat';
import { clamp } from '../core/math/vec3';
import type {
  AircraftState,
  AutobrakeMode,
  FlapConfigId,
  MassBalanceState,
  ScenarioId,
  SimCommand,
  ThrustDetent,
} from '../core/types/aircraft';
import {
  A320_214_PROFILE,
  FLAP_SCHEDULE,
  SCENARIO_PRESETS,
} from '../data/variants/a320_214';
import { computeLevelTrim } from './dynamics/aeroModel';
import {
  createInitialFlightDynamicsState,
  stepFlightDynamics,
} from './dynamics/flightDynamics';
import { createInitialSystemsState, stepAllSystems } from './systems';

const FIXED_DT_SEC = 1 / 60;

function computeMassBalance(
  payloadKg: number,
  fuelWingLeftKg: number,
  fuelCenterKg: number,
  fuelWingRightKg: number,
  cgShiftPct = 0,
): MassBalanceState {
  const oewKg = A320_214_PROFILE.massLimits.oewKg.value;
  const clampedPayload = clamp(payloadKg, 0, 22000);
  const clampedL = clamp(fuelWingLeftKg, 0, 6200);
  const clampedC = clamp(fuelCenterKg, 0, 6500);
  const clampedR = clamp(fuelWingRightKg, 0, 6200);

  const zeroFuelMassKg = oewKg + clampedPayload;
  const totalFuelKg = clampedL + clampedC + clampedR;
  const totalMassKg = zeroFuelMassKg + totalFuelKg;

  // Educational linear moment approximation around 26.5% MAC baseline [APPROX]
  const wingFuelMoment = ((clampedL + clampedR) / 12400) * 1.4;
  const centerFuelMoment = (clampedC / 6500) * -1.8;
  const payloadMoment = ((clampedPayload - 14000) / 10000) * 1.1;
  const cgPercentMac = clamp(
    26.5 + wingFuelMoment + centerFuelMoment + payloadMoment + cgShiftPct,
    12.0,
    46.0,
  );

  const withinMassLimits =
    zeroFuelMassKg <= A320_214_PROFILE.massLimits.mzfwKg.value &&
    totalMassKg <= A320_214_PROFILE.massLimits.mtowKg.value;

  const withinCgEnvelope =
    cgPercentMac >= A320_214_PROFILE.massLimits.cgMinMacPct.value &&
    cgPercentMac <= A320_214_PROFILE.massLimits.cgMaxMacPct.value;

  return {
    oewKg,
    payloadKg: clampedPayload,
    fuelWingLeftKg: clampedL,
    fuelCenterKg: clampedC,
    fuelWingRightKg: clampedR,
    totalFuelKg,
    totalMassKg,
    zeroFuelMassKg,
    cgShiftPct,
    cgPercentMac,
    withinMassLimits,
    withinCgEnvelope,
  };
}

function detentToTla(detent: ThrustDetent): { tla: number; reverse: boolean } {
  switch (detent) {
    case 'REV':
      return { tla: 0.35, reverse: true };
    case 'IDLE':
      return { tla: 0, reverse: false };
    case 'CL':
      return { tla: 0.72, reverse: false };
    case 'FLX':
      return { tla: 0.88, reverse: false };
    case 'TOGA':
      return { tla: 1.0, reverse: false };
  }
}

function tlaToDetent(tla: number, reverse: boolean): ThrustDetent {
  if (reverse) return 'REV';
  if (tla <= 0.05) return 'IDLE';
  if (tla < 0.8) return 'CL';
  if (tla < 0.95) return 'FLX';
  return 'TOGA';
}

export function createInitialAircraftState(
  scenarioId: ScenarioId = 'cold-dark-apron',
): AircraftState {
  const preset = SCENARIO_PRESETS[scenarioId];
  const atm = computeAtmosphere(preset.altitudeFt, preset.deltaIsaC);
  const tasKt = preset.tasKt;
  const casKt = tasToCasKt(tasKt, atm);
  const mach = knotsToMps(tasKt) / atm.speedOfSoundMps;
  const dynamicPressurePa = computeDynamicPressurePa(tasKt, atm.densityKgM3);
  const flapMeta = FLAP_SCHEDULE[preset.flapConfig];
  const massBalance = computeMassBalance(
    preset.payloadKg,
    preset.fuelWingLeftKg,
    preset.fuelCenterKg,
    preset.fuelWingRightKg,
  );
  const yawDeg =
    scenarioId === 'cruise-fl350' ? 95 : scenarioId === 'approach-conf2' ? 272 : 270;
  const environment =
    scenarioId === 'cruise-fl350'
      ? { windDirDeg: 310, windKt: 42 }
      : scenarioId === 'approach-conf2'
        ? { windDirDeg: 240, windKt: 16 }
        : scenarioId === 'takeoff-hold-rwy'
          ? { windDirDeg: 270, windKt: 0 }
          : { windDirDeg: 0, windKt: 0 };
  const initialNedPos =
    scenarioId === 'approach-conf2'
      ? { x: 80, y: 13700, z: -atm.altitudeM }
      : { x: 0, y: 0, z: -atm.altitudeM };

  // For steady cruise preset, initialize exact 1g level trim alpha & pitch
  let alphaDeg = preset.alphaDeg;
  let pitchDeg = preset.pitchDeg;
  if (scenarioId === 'cruise-fl350') {
    const trim = computeLevelTrim({
      massKg: massBalance.totalMassKg,
      dynamicPressurePa,
      mach,
      flapDeg: flapMeta.flapDeg,
      slatDeg: flapMeta.slatDeg,
      gearExtension: preset.gearExtended ? 1 : 0,
      cgPercentMac: massBalance.cgPercentMac,
    });
    alphaDeg = trim.alphaDeg;
    pitchDeg = trim.alphaDeg;
  }

  const pitchRad = (pitchDeg * Math.PI) / 180;
  const yawRad = (yawDeg * Math.PI) / 180;
  const alphaRad = (alphaDeg * Math.PI) / 180;

  const baseState: Omit<AircraftState, 'flightDynamics'> = {
    variantId: 'a320-214-cfm56',
    scenarioId,
    clock: {
      running: true,
      simTimeSec: 0,
      timeScale: 1,
      tickCount: 0,
    },
    atmosphere: atm,
    environment,
    kinematics: {
      positionNedM: initialNedPos,
      velocityBodyMps: {
        x: knotsToMps(tasKt) * Math.cos(alphaRad),
        y: 0,
        z: knotsToMps(tasKt) * Math.sin(alphaRad),
      },
      orientation: quatFromEuler(0, pitchRad, yawRad),
      eulerDeg: { roll: 0, pitch: pitchDeg, yaw: yawDeg },
      onGround: preset.onGround,
      tasKt,
      casKt,
      mach,
      dynamicPressurePa,
      alphaDeg,
    },
    massBalance,
    surfaces: {
      flapConfig: preset.flapConfig,
      flapDeg: flapMeta.flapDeg,
      slatDeg: flapMeta.slatDeg,
      aileronLeftDeg: 0,
      aileronRightDeg: 0,
      elevatorDeg: 0,
      rudderDeg: 0,
      spoilersFrac: 0,
      gearExtension: preset.gearExtended ? 1 : 0,
      n1Percent: [preset.n1Percent, preset.n1Percent],
      previewActive: false,
    },
    systems: createInitialSystemsState(scenarioId),
    viewOptions: {
      cameraPreset: 'overview',
      xrayMode: false,
      renderMode: 'solid',
      explodedFactor: 0,
      isolatedPart: 'all',
      showBodyAxes: false,
      showDimensions: false,
      showAeroVectors: false,
    },
  };

  return {
    ...baseState,
    flightDynamics: createInitialFlightDynamicsState(baseState),
  };
}

export class SimulationKernel {
  private state: AircraftState;
  private accumulatorSec = 0;
  private cgShiftPct = 0;
  private targetFlapDeg: number;
  private targetSlatDeg: number;
  private targetGearExtension: number;
  private surfacePreviewBypass = false;
  private n1PreviewOverride = false;

  constructor(initialScenario: ScenarioId = 'cold-dark-apron') {
    this.state = createInitialAircraftState(initialScenario);
    this.targetFlapDeg = this.state.surfaces.flapDeg;
    this.targetSlatDeg = this.state.surfaces.slatDeg;
    this.targetGearExtension = this.state.surfaces.gearExtension;
  }

  public getState(): AircraftState {
    return this.state;
  }

  public dispatch(cmd: SimCommand): void {
    const sys = this.state.systems;
    let harmonizeSystems = false;

    switch (cmd.type) {
      case 'SET_RUNNING': {
        this.state.clock.running = cmd.running;
        break;
      }
      case 'SET_TIME_SCALE': {
        this.state.clock.timeScale = clamp(cmd.scale, 0.1, 4.0);
        break;
      }
      case 'STEP_SIM': {
        const dt = clamp(cmd.dtSec ?? FIXED_DT_SEC, 0.001, 0.25);
        this.stepInternal(dt);
        break;
      }
      case 'LOAD_SCENARIO': {
        const prevView = this.state.viewOptions;
        const prevRunning = this.state.clock.running;
        this.cgShiftPct = 0;
        this.surfacePreviewBypass = false;
        this.n1PreviewOverride = false;
        this.state = createInitialAircraftState(cmd.scenarioId);
        this.state.viewOptions = { ...prevView };
        this.state.clock.running = prevRunning;
        this.targetFlapDeg = this.state.surfaces.flapDeg;
        this.targetSlatDeg = this.state.surfaces.slatDeg;
        this.targetGearExtension = this.state.surfaces.gearExtension;
        break;
      }
      case 'SET_ENVIRONMENT': {
        const altFt = cmd.altitudeFt ?? this.state.atmosphere.altitudeFt;
        const deltaIsa = cmd.deltaIsaC ?? this.state.atmosphere.deltaIsaC;
        const tasKt = clamp(cmd.tasKt ?? this.state.kinematics.tasKt, 0, 560);
        if (cmd.windDirDeg !== undefined) {
          this.state.environment.windDirDeg = ((Math.round(cmd.windDirDeg) % 360) + 360) % 360;
        }
        if (cmd.windKt !== undefined) {
          this.state.environment.windKt = clamp(cmd.windKt, 0, 140);
        }
        const atm = computeAtmosphere(altFt, deltaIsa);
        this.state.atmosphere = atm;
        this.state.kinematics.tasKt = tasKt;
        this.state.kinematics.casKt = tasToCasKt(tasKt, atm);
        this.state.kinematics.mach = knotsToMps(tasKt) / atm.speedOfSoundMps;
        this.state.kinematics.dynamicPressurePa = computeDynamicPressurePa(
          tasKt,
          atm.densityKgM3,
        );
        this.state.kinematics.positionNedM.z = -atm.altitudeM;
        this.state.kinematics.onGround = atm.altitudeFt <= 100 && tasKt < 40;
        const alphaRad = (this.state.kinematics.alphaDeg * Math.PI) / 180;
        const tasMps = knotsToMps(tasKt);
        this.state.kinematics.velocityBodyMps = {
          x: tasMps * Math.cos(alphaRad),
          y: 0,
          z: tasMps * Math.sin(alphaRad),
        };
        this.state.flightDynamics.bodyRatesDegPerSec = { p: 0, q: 0, r: 0 };
        stepFlightDynamics(this.state, 0);
        harmonizeSystems = true;
        break;
      }
      case 'SET_MASS_LOAD': {
        const mb = this.state.massBalance;
        if (cmd.cgShiftPct !== undefined) {
          this.cgShiftPct = clamp(cmd.cgShiftPct, -10, 10);
        }
        this.state.massBalance = computeMassBalance(
          cmd.payloadKg ?? mb.payloadKg,
          cmd.fuelWingLeftKg ?? mb.fuelWingLeftKg,
          cmd.fuelCenterKg ?? mb.fuelCenterKg,
          cmd.fuelWingRightKg ?? mb.fuelWingRightKg,
          this.cgShiftPct,
        );
        stepFlightDynamics(this.state, 0);
        harmonizeSystems = true;
        break;
      }
      case 'SET_SURFACE_PREVIEW': {
        const s = this.state.surfaces;
        if (cmd.flapConfig !== undefined) {
          const cfg: FlapConfigId = cmd.flapConfig;
          s.flapConfig = cfg;
          this.targetFlapDeg = FLAP_SCHEDULE[cfg].flapDeg;
          this.targetSlatDeg = FLAP_SCHEDULE[cfg].slatDeg;
          this.surfacePreviewBypass = true;
        }
        if (cmd.aileronDeg !== undefined) {
          const a = clamp(cmd.aileronDeg, -25, 25);
          s.aileronLeftDeg = a;
          s.aileronRightDeg = -a;
        }
        if (cmd.elevatorDeg !== undefined) {
          s.elevatorDeg = clamp(cmd.elevatorDeg, -30, 17);
        }
        if (cmd.rudderDeg !== undefined) {
          s.rudderDeg = clamp(cmd.rudderDeg, -30, 30);
        }
        if (cmd.spoilersFrac !== undefined) {
          s.spoilersFrac = clamp(cmd.spoilersFrac, 0, 1);
        }
        if (cmd.gearExtended !== undefined) {
          this.targetGearExtension = cmd.gearExtended ? 1 : 0;
          this.state.systems.gearBrakes.gearLeverDown = cmd.gearExtended;
          this.surfacePreviewBypass = true;
        }
        if (cmd.n1Percent !== undefined) {
          const n1 = clamp(cmd.n1Percent, 0, 102);
          s.n1Percent = [n1, n1];
          this.n1PreviewOverride = true;
        }
        s.previewActive = this.surfacePreviewBypass || this.n1PreviewOverride;
        break;
      }
      case 'SET_VIEW_OPTIONS': {
        const prev = this.state.viewOptions;
        let nextRenderMode = cmd.renderMode ?? prev.renderMode;
        let nextXray = cmd.xrayMode ?? prev.xrayMode;
        if (cmd.renderMode !== undefined) {
          nextXray = cmd.renderMode === 'xray';
        } else if (cmd.xrayMode !== undefined) {
          nextRenderMode = cmd.xrayMode
            ? 'xray'
            : prev.renderMode === 'xray'
              ? 'solid'
              : prev.renderMode;
        }
        this.state.viewOptions = {
          ...prev,
          ...(cmd.cameraPreset !== undefined ? { cameraPreset: cmd.cameraPreset } : {}),
          xrayMode: nextXray,
          renderMode: nextRenderMode,
          ...(cmd.explodedFactor !== undefined
            ? { explodedFactor: clamp(cmd.explodedFactor, 0, 1) }
            : {}),
          ...(cmd.isolatedPart !== undefined ? { isolatedPart: cmd.isolatedPart } : {}),
          ...(cmd.showBodyAxes !== undefined ? { showBodyAxes: cmd.showBodyAxes } : {}),
          ...(cmd.showDimensions !== undefined ? { showDimensions: cmd.showDimensions } : {}),
          ...(cmd.showAeroVectors !== undefined
            ? { showAeroVectors: cmd.showAeroVectors }
            : {}),
        };
        break;
      }
      case 'SET_FLIGHT_DYNAMICS': {
        const fd = this.state.flightDynamics;
        const kin = this.state.kinematics;
        if (cmd.physicsEnabled !== undefined) {
          fd.physicsEnabled = cmd.physicsEnabled;
        }
        if (cmd.action === 'trim' && !kin.onGround) {
          const trim = computeLevelTrim({
            massKg: this.state.massBalance.totalMassKg,
            dynamicPressurePa: kin.dynamicPressurePa,
            mach: kin.mach,
            flapDeg: this.state.surfaces.flapDeg,
            slatDeg: this.state.surfaces.slatDeg,
            gearExtension: this.state.surfaces.gearExtension,
            cgPercentMac: this.state.massBalance.cgPercentMac,
          });
          const alphaRad = (trim.alphaDeg * Math.PI) / 180;
          const yawRad = (kin.eulerDeg.yaw * Math.PI) / 180;
          const tasMps = knotsToMps(kin.tasKt);
          kin.alphaDeg = trim.alphaDeg;
          kin.eulerDeg = { roll: 0, pitch: trim.alphaDeg, yaw: kin.eulerDeg.yaw };
          kin.orientation = quatFromEuler(0, alphaRad, yawRad);
          kin.velocityBodyMps = {
            x: tasMps * Math.cos(alphaRad),
            y: 0,
            z: tasMps * Math.sin(alphaRad),
          };
          fd.bodyRatesDegPerSec = { p: 0, q: 0, r: 0 };
          fd.thsTrimDeg = trim.thsTrimDeg;
          fd.verticalSpeedFpm = 0;
          fd.flightPathAngleDeg = 0;
          sys.flightControls.sidestick = { pitch: 0, roll: 0 };
          stepFlightDynamics(this.state, 0);
        } else if (cmd.action === 'pitch-pulse' && !kin.onGround) {
          fd.bodyRatesDegPerSec.q += 4.5;
        } else if (cmd.action === 'roll-bank-25' && !kin.onGround) {
          sys.avionics.ap1Engaged = false;
          const rollDeg = 25;
          kin.eulerDeg.roll = rollDeg;
          kin.orientation = quatFromEuler(
            (rollDeg * Math.PI) / 180,
            (kin.eulerDeg.pitch * Math.PI) / 180,
            (kin.eulerDeg.yaw * Math.PI) / 180,
          );
          stepFlightDynamics(this.state, 0);
        } else if (cmd.action === 'reset-runway') {
          const prevView = this.state.viewOptions;
          const prevRunning = this.state.clock.running;
          this.cgShiftPct = 0;
          this.surfacePreviewBypass = false;
          this.n1PreviewOverride = false;
          this.state = createInitialAircraftState('takeoff-hold-rwy');
          this.state.viewOptions = { ...prevView };
          this.state.clock.running = prevRunning;
          this.targetFlapDeg = this.state.surfaces.flapDeg;
          this.targetSlatDeg = this.state.surfaces.slatDeg;
          this.targetGearExtension = this.state.surfaces.gearExtension;
          harmonizeSystems = true;
        }
        break;
      }
      case 'SYS_ELEC_SWITCH': {
        const e = sys.electrical;
        switch (cmd.target) {
          case 'bat1':
            e.bat1On = cmd.value ?? !e.bat1On;
            break;
          case 'bat2':
            e.bat2On = cmd.value ?? !e.bat2On;
            break;
          case 'extPwrConnect':
            e.extPwrConnected = cmd.value ?? !e.extPwrConnected;
            if (!e.extPwrConnected) e.extPwrOn = false;
            break;
          case 'extPwr':
            e.extPwrOn = cmd.value ?? !e.extPwrOn;
            break;
          case 'gen1':
            e.gen1On = cmd.value ?? !e.gen1On;
            break;
          case 'gen2':
            e.gen2On = cmd.value ?? !e.gen2On;
            break;
          case 'apuGen':
            e.apuGenOn = cmd.value ?? !e.apuGenOn;
            break;
          case 'busTieAuto':
            e.busTieAuto = cmd.value ?? !e.busTieAuto;
            break;
          case 'acEssFeedAlt':
            e.acEssFeedAlt = cmd.value ?? !e.acEssFeedAlt;
            break;
          case 'ratManual':
            e.ratDeployed = cmd.value ?? true;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_APU_SWITCH': {
        const a = sys.apu;
        if (cmd.target === 'master') {
          a.masterSwitch = cmd.value ?? !a.masterSwitch;
          if (!a.masterSwitch) a.startSwitch = false;
        } else if (cmd.target === 'start') {
          if (a.masterSwitch) {
            a.startSwitch = cmd.value ?? true;
          }
        } else if (cmd.target === 'bleed') {
          sys.pneumatic.apuBleedSwitch = cmd.value ?? !sys.pneumatic.apuBleedSwitch;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_FUEL_SWITCH': {
        const f = sys.fuel;
        switch (cmd.target) {
          case 'pumpLeft1':
            f.pumpLeft1 = cmd.value ?? !f.pumpLeft1;
            break;
          case 'pumpLeft2':
            f.pumpLeft2 = cmd.value ?? !f.pumpLeft2;
            break;
          case 'pumpCenter1':
            f.pumpCenter1 = cmd.value ?? !f.pumpCenter1;
            break;
          case 'pumpCenter2':
            f.pumpCenter2 = cmd.value ?? !f.pumpCenter2;
            break;
          case 'pumpRight1':
            f.pumpRight1 = cmd.value ?? !f.pumpRight1;
            break;
          case 'pumpRight2':
            f.pumpRight2 = cmd.value ?? !f.pumpRight2;
            break;
          case 'centerModeAuto':
            f.centerModeAuto = cmd.value ?? !f.centerModeAuto;
            break;
          case 'crossfeed':
            f.crossfeedOpen = cmd.value ?? !f.crossfeedOpen;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_PNEU_SWITCH': {
        const p = sys.pneumatic;
        switch (cmd.target) {
          case 'eng1Bleed':
            p.eng1BleedSwitch = typeof cmd.value === 'boolean' ? cmd.value : !p.eng1BleedSwitch;
            break;
          case 'eng2Bleed':
            p.eng2BleedSwitch = typeof cmd.value === 'boolean' ? cmd.value : !p.eng2BleedSwitch;
            break;
          case 'apuBleed':
            p.apuBleedSwitch = typeof cmd.value === 'boolean' ? cmd.value : !p.apuBleedSwitch;
            break;
          case 'groundAir':
            p.groundAirConnected =
              typeof cmd.value === 'boolean' ? cmd.value : !p.groundAirConnected;
            break;
          case 'xBleed':
            if (cmd.value === 'SHUT' || cmd.value === 'AUTO' || cmd.value === 'OPEN') {
              p.xBleedMode = cmd.value;
            }
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_ECS_SWITCH': {
        const ecs = sys.ecs;
        switch (cmd.target) {
          case 'pack1':
            ecs.pack1Switch = typeof cmd.value === 'boolean' ? cmd.value : !ecs.pack1Switch;
            break;
          case 'pack2':
            ecs.pack2Switch = typeof cmd.value === 'boolean' ? cmd.value : !ecs.pack2Switch;
            break;
          case 'packFlow':
            if (cmd.value === 'LO' || cmd.value === 'NORM' || cmd.value === 'HI') {
              ecs.packFlow = cmd.value;
            }
            break;
          case 'pressAuto':
            ecs.pressModeAuto = typeof cmd.value === 'boolean' ? cmd.value : !ecs.pressModeAuto;
            break;
          case 'manualVs':
            if (typeof cmd.value === 'number') {
              ecs.manualVsTargetFpm = clamp(cmd.value, -1500, 1500);
            }
            break;
          case 'landingElev':
            if (typeof cmd.value === 'number') {
              ecs.landingElevFt = clamp(Math.round(cmd.value / 100) * 100, -1000, 14000);
            }
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_HYD_SWITCH': {
        const h = sys.hydraulic;
        switch (cmd.target) {
          case 'eng1Pump':
            h.eng1PumpSwitch = cmd.value ?? !h.eng1PumpSwitch;
            break;
          case 'eng2Pump':
            h.eng2PumpSwitch = cmd.value ?? !h.eng2PumpSwitch;
            break;
          case 'blueElec':
            h.blueElecPumpSwitch = cmd.value ?? !h.blueElecPumpSwitch;
            break;
          case 'yellowElec':
            h.yellowElecPumpSwitch = cmd.value ?? !h.yellowElecPumpSwitch;
            break;
          case 'ptuAuto':
            h.ptuAuto = cmd.value ?? !h.ptuAuto;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_PROP_CONTROL': {
        this.n1PreviewOverride = false;
        this.state.surfaces.previewActive = this.surfacePreviewBypass;
        if (cmd.modeSelector !== undefined) {
          sys.propulsion.modeSelector = cmd.modeSelector;
        }
        const indices: Array<0 | 1> =
          cmd.engineIndex !== undefined ? [cmd.engineIndex] : [0, 1];
        for (const i of indices) {
          const eng = sys.propulsion.engines[i];
          if (cmd.masterOn !== undefined) eng.masterOn = cmd.masterOn;
          if (cmd.manStartOn !== undefined) eng.manStartOn = cmd.manStartOn;
          if (cmd.detent !== undefined) {
            const mapped = detentToTla(cmd.detent);
            eng.detent = cmd.detent;
            eng.tla = mapped.tla;
            eng.reverseSelected = mapped.reverse;
          } else if (cmd.tla !== undefined) {
            eng.tla = clamp(cmd.tla, 0, 1);
            eng.reverseSelected = false;
            eng.detent = tlaToDetent(eng.tla, false);
          }
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_FCTL_COMPUTER': {
        const fc = sys.flightControls;
        switch (cmd.computer) {
          case 'elac1':
            fc.elac1On = cmd.value ?? !fc.elac1On;
            break;
          case 'elac2':
            fc.elac2On = cmd.value ?? !fc.elac2On;
            break;
          case 'sec1':
            fc.sec1On = cmd.value ?? !fc.sec1On;
            break;
          case 'sec2':
            fc.sec2On = cmd.value ?? !fc.sec2On;
            break;
          case 'sec3':
            fc.sec3On = cmd.value ?? !fc.sec3On;
            break;
          case 'fac1':
            fc.fac1On = cmd.value ?? !fc.fac1On;
            break;
          case 'fac2':
            fc.fac2On = cmd.value ?? !fc.fac2On;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_GEAR_BRAKES': {
        const gb = sys.gearBrakes;
        switch (cmd.target) {
          case 'gearLeverDown':
            gb.gearLeverDown =
              typeof cmd.value === 'boolean' ? cmd.value : !gb.gearLeverDown;
            this.surfacePreviewBypass = false;
            this.state.surfaces.previewActive = this.n1PreviewOverride;
            this.targetGearExtension = gb.gearLeverDown ? 1 : 0;
            break;
          case 'antiSkid':
            gb.antiSkidSwitchOn =
              typeof cmd.value === 'boolean' ? cmd.value : !gb.antiSkidSwitchOn;
            break;
          case 'parkingBrake':
            gb.parkingBrakeOn =
              typeof cmd.value === 'boolean' ? cmd.value : !gb.parkingBrakeOn;
            break;
          case 'autobrake':
            if (
              cmd.value === 'OFF' ||
              cmd.value === 'LO' ||
              cmd.value === 'MED' ||
              cmd.value === 'MAX'
            ) {
              gb.autobrake = cmd.value as AutobrakeMode;
            }
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_AVIONICS_SWITCH': {
        const av = sys.avionics;
        switch (cmd.target) {
          case 'adiru1':
            av.adiru1On = cmd.value ?? !av.adiru1On;
            break;
          case 'adiru2':
            av.adiru2On = cmd.value ?? !av.adiru2On;
            break;
          case 'adiru3':
            av.adiru3On = cmd.value ?? !av.adiru3On;
            break;
          case 'ap1':
            av.ap1Engaged = cmd.value ?? !av.ap1Engaged;
            break;
          case 'athr':
            av.athrEngaged = cmd.value ?? !av.athrEngaged;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_TOGGLE_FAULT': {
        sys.faults[cmd.fault] = cmd.active ?? !sys.faults[cmd.fault];
        harmonizeSystems = true;
        break;
      }
      case 'COCKPIT_FCU_CONTROL': {
        const fcu = sys.avionics.fcu;
        const p = cmd.patch;
        if (p.fdOn !== undefined) fcu.fdOn = p.fdOn;
        if (p.lsOn !== undefined) fcu.lsOn = p.lsOn;
        if (p.spdManaged !== undefined) fcu.spdManaged = p.spdManaged;
        if (p.machMode !== undefined) fcu.machMode = p.machMode;
        if (p.selectedSpdKt !== undefined) {
          fcu.selectedSpdKt = clamp(Math.round(p.selectedSpdKt), 100, 399);
        }
        if (p.selectedMach !== undefined) {
          fcu.selectedMach = clamp(Number(p.selectedMach.toFixed(2)), 0.4, 0.84);
        }
        if (p.hdgManaged !== undefined) fcu.hdgManaged = p.hdgManaged;
        if (p.selectedHdgDeg !== undefined) {
          fcu.selectedHdgDeg = ((Math.round(p.selectedHdgDeg) % 360) + 360) % 360;
        }
        if (p.altManaged !== undefined) fcu.altManaged = p.altManaged;
        if (p.selectedAltFt !== undefined) {
          fcu.selectedAltFt = clamp(Math.round(p.selectedAltFt / 100) * 100, 100, 41000);
        }
        if (p.vsFpm !== undefined) {
          fcu.vsFpm = clamp(Math.round(p.vsFpm / 100) * 100, -6000, 6000);
        }
        if (p.fpaMode !== undefined) fcu.fpaMode = p.fpaMode;
        if (p.locArmed !== undefined) fcu.locArmed = p.locArmed;
        if (p.apprArmed !== undefined) {
          fcu.apprArmed = p.apprArmed;
          if (p.apprArmed) fcu.locArmed = true;
        }
        if (p.baroHpa !== undefined) {
          fcu.baroHpa = clamp(Math.round(p.baroHpa), 950, 1050);
        }
        if (p.baroStd !== undefined) fcu.baroStd = p.baroStd;
        if (p.ndMode !== undefined) fcu.ndMode = p.ndMode;
        if (p.ndRangeNm !== undefined) fcu.ndRangeNm = p.ndRangeNm;
        if (p.sdPage !== undefined) fcu.sdPage = p.sdPage;
        harmonizeSystems = true;
        break;
      }
      case 'COCKPIT_SIDESTICK': {
        const fc = sys.flightControls;
        const nextPitch =
          cmd.pitch !== undefined ? clamp(cmd.pitch, -1, 1) : fc.sidestick.pitch;
        const nextRoll =
          cmd.roll !== undefined ? clamp(cmd.roll, -1, 1) : fc.sidestick.roll;
        fc.sidestick = { pitch: nextPitch, roll: nextRoll };

        // Map stick commands onto surface deflections respecting per-surface hydraulic channels
        const authority = fc.activeLaw === 'NORMAL' ? 1 : 0.78;
        if (fc.elevatorsPowered) {
          this.state.surfaces.elevatorDeg = clamp(-nextPitch * 18 * authority, -30, 17);
        }
        if (fc.aileronsPowered) {
          const ail = clamp(nextRoll * 22 * authority, -25, 25);
          this.state.surfaces.aileronLeftDeg = ail;
          this.state.surfaces.aileronRightDeg = -ail;
        }
        if (cmd.rudderTrimDeg !== undefined) {
          fc.rudderTrimDeg = clamp(Number(cmd.rudderTrimDeg.toFixed(1)), -20, 20);
        }
        if (cmd.rudderDeg !== undefined) {
          this.state.surfaces.rudderDeg = clamp(cmd.rudderDeg + fc.rudderTrimDeg, -30, 30);
        } else if (cmd.rudderTrimDeg !== undefined) {
          this.state.surfaces.rudderDeg = clamp(fc.rudderTrimDeg, -30, 30);
        }
        break;
      }
      case 'COCKPIT_FLAP_LEVER': {
        const cfg: FlapConfigId = cmd.flapConfig;
        this.state.surfaces.flapConfig = cfg;
        this.targetFlapDeg = FLAP_SCHEDULE[cfg].flapDeg;
        this.targetSlatDeg = FLAP_SCHEDULE[cfg].slatDeg;
        this.surfacePreviewBypass = false;
        this.state.surfaces.previewActive = this.n1PreviewOverride;
        if (cmd.spoilersFrac !== undefined) {
          this.state.surfaces.spoilersFrac = clamp(cmd.spoilersFrac, 0, 1);
        }
        harmonizeSystems = true;
        break;
      }
      case 'SYS_LIGHT_SWITCH': {
        const lights = sys.exteriorLights;
        lights[cmd.target] = cmd.value ?? !lights[cmd.target];
        break;
      }
      case 'SYS_ANTI_ICE_SWITCH': {
        const ice = sys.antiIce;
        ice[cmd.target] = cmd.value ?? !ice[cmd.target];
        harmonizeSystems = true;
        break;
      }
      case 'SYS_DOOR_CONTROL': {
        const d = sys.doors;
        switch (cmd.target) {
          case 'fwdCabin':
            d.fwdCabinClosed = cmd.value ?? !d.fwdCabinClosed;
            break;
          case 'aftCabin':
            d.aftCabinClosed = cmd.value ?? !d.aftCabinClosed;
            break;
          case 'cargo':
            d.cargoClosed = cmd.value ?? !d.cargoClosed;
            break;
          case 'slides':
            d.slidesArmed = cmd.value ?? !d.slidesArmed;
            break;
        }
        harmonizeSystems = true;
        break;
      }
      case 'COCKPIT_MASTER_ACK': {
        if (cmd.level === 'WARNING' || cmd.level === 'ALL') {
          sys.avionics.masterWarningLatched = false;
        }
        if (cmd.level === 'CAUTION' || cmd.level === 'ALL') {
          sys.avionics.masterCautionLatched = false;
        }
        break;
      }
    }

    if (harmonizeSystems) {
      stepAllSystems(this.state, 0);
    }
  }

  public advanceFrame(elapsedRealSec: number): void {
    if (!this.state.clock.running) return;
    const clampedElapsed = clamp(elapsedRealSec, 0, 0.1) * this.state.clock.timeScale;
    this.accumulatorSec += clampedElapsed;

    while (this.accumulatorSec >= FIXED_DT_SEC) {
      this.stepInternal(FIXED_DT_SEC);
      this.accumulatorSec -= FIXED_DT_SEC;
    }
  }

  private stepInternal(dt: number): void {
    this.state.clock.simTimeSec += dt;
    this.state.clock.tickCount += 1;

    const nextFuel = stepAllSystems(this.state, dt);
    const mb = this.state.massBalance;
    if (
      Math.abs(nextFuel.fuelWingLeftKg - mb.fuelWingLeftKg) > 1e-6 ||
      Math.abs(nextFuel.fuelCenterKg - mb.fuelCenterKg) > 1e-6 ||
      Math.abs(nextFuel.fuelWingRightKg - mb.fuelWingRightKg) > 1e-6
    ) {
      this.state.massBalance = computeMassBalance(
        mb.payloadKg,
        nextFuel.fuelWingLeftKg,
        nextFuel.fuelCenterKg,
        nextFuel.fuelWingRightKg,
        this.cgShiftPct,
      );
    }

    const s = this.state.surfaces;
    if (!this.n1PreviewOverride) {
      s.n1Percent = [
        this.state.systems.propulsion.engines[0].n1Pct,
        this.state.systems.propulsion.engines[1].n1Pct,
      ];
    }
    s.previewActive = this.surfacePreviewBypass || this.n1PreviewOverride;

    const hyd = this.state.systems.hydraulic;
    const flapHydChannels = (hyd.availGreen > 0.5 ? 1 : 0) + (hyd.availYellow > 0.5 ? 1 : 0);
    const slatHydChannels = (hyd.availGreen > 0.5 ? 1 : 0) + (hyd.availBlue > 0.5 ? 1 : 0);

    const flapCanMove =
      this.surfacePreviewBypass || this.state.systems.flightControls.flapsPowered;
    const slatCanMove =
      this.surfacePreviewBypass || this.state.systems.flightControls.slatsPowered;
    // Gear retraction requires Green; gravity alternate extension permits extending DOWN without Green
    const gearCanMove =
      this.surfacePreviewBypass ||
      hyd.availGreen > 0.5 ||
      (this.targetGearExtension === 1 && s.gearExtension < 1);

    if (flapCanMove) {
      const rate = this.surfacePreviewBypass || flapHydChannels >= 2 ? 4.5 : 2.25;
      s.flapDeg = moveToward(s.flapDeg, this.targetFlapDeg, rate * dt);
    }
    if (slatCanMove) {
      const rate = this.surfacePreviewBypass || slatHydChannels >= 2 ? 3.8 : 1.9;
      s.slatDeg = moveToward(s.slatDeg, this.targetSlatDeg, rate * dt);
    }
    if (gearCanMove) {
      const gearRate = !this.surfacePreviewBypass && hyd.availGreen < 0.5 ? 0.09 : 0.18;
      s.gearExtension = moveToward(s.gearExtension, this.targetGearExtension, gearRate * dt);
    }

    stepFlightDynamics(this.state, dt);
  }
}

function moveToward(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}
