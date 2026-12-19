import type {
  AircraftState,
  AircraftSystemsState,
  ScenarioId,
} from '../../core/types/aircraft';
import { stepElectricalSystem } from './electrical';
import { stepFuelSystem } from './fuel';
import { stepApuSystem } from './apu';
import { stepPneumaticSystem } from './pneumatic';
import { stepPropulsionSystem } from './propulsion';
import { stepHydraulicSystem } from './hydraulic';
import { stepFlightControlsSystem } from './flightControls';
import { stepGearBrakesSystem } from './gearBrakes';
import { stepEcsSystem } from './ecs';
import { stepAvionicsSystem, updateAdiruAlignment } from './avionics';
import { createInitialFcuState } from '../avionics/efis';

export function createInitialSystemsState(scenarioId: ScenarioId): AircraftSystemsState {
  const coldDark = scenarioId === 'cold-dark-apron';
  const airborne = scenarioId === 'approach-conf2' || scenarioId === 'cruise-fl350';
  const cruise = scenarioId === 'cruise-fl350';
  const takeoffHold = scenarioId === 'takeoff-hold-rwy';

  const initialN1 = cruise ? 86 : takeoffHold ? 21 : scenarioId === 'approach-conf2' ? 54 : 0;
  const initialN2 = coldDark ? 0 : cruise ? 91 : takeoffHold ? 59 : 76;
  const initialEgt = coldDark ? 18 : cruise ? 740 : takeoffHold ? 425 : 590;
  const initialTla = cruise ? 0.72 : takeoffHold ? 0.0 : scenarioId === 'approach-conf2' ? 0.42 : 0;
  const initialDetent = cruise ? 'CL' : 'IDLE';
  const initialCabinAlt = cruise ? 6100 : airborne ? 1900 : 0;
  const initialDiffPsi = cruise ? 7.85 : airborne ? 1.1 : 0;

  const sys: AircraftSystemsState = {
    electrical: {
      bat1On: !coldDark,
      bat2On: !coldDark,
      bat1SocPct: 96,
      bat2SocPct: 96,
      batVoltageV: coldDark ? 0 : 28.4,
      extPwrConnected: coldDark,
      extPwrOn: false,
      gen1On: true,
      gen2On: true,
      apuGenOn: true,
      busTieAuto: true,
      busTieClosed: false,
      acEssFeedAlt: false,
      ratDeployed: false,
      emerGenActive: false,
      gen1LoadPct: coldDark ? 0 : 32,
      gen2LoadPct: coldDark ? 0 : 30,
      apuGenLoadPct: 0,
      galleyShed: false,
      buses: {
        AC1: { id: 'AC1', energized: !coldDark, voltageV: coldDark ? 0 : 115, frequencyHz: coldDark ? 0 : 400, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
        AC2: { id: 'AC2', energized: !coldDark, voltageV: coldDark ? 0 : 115, frequencyHz: coldDark ? 0 : 400, source: coldDark ? 'NONE' : 'GEN2', loadKva: 0 },
        AC_ESS: { id: 'AC_ESS', energized: !coldDark, voltageV: coldDark ? 0 : 115, frequencyHz: coldDark ? 0 : 400, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
        AC_ESS_SHED: { id: 'AC_ESS_SHED', energized: !coldDark, voltageV: coldDark ? 0 : 115, frequencyHz: coldDark ? 0 : 400, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
        DC1: { id: 'DC1', energized: !coldDark, voltageV: coldDark ? 0 : 28, frequencyHz: 0, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
        DC2: { id: 'DC2', energized: !coldDark, voltageV: coldDark ? 0 : 28, frequencyHz: 0, source: coldDark ? 'NONE' : 'GEN2', loadKva: 0 },
        DC_BAT: { id: 'DC_BAT', energized: !coldDark, voltageV: coldDark ? 0 : 28, frequencyHz: 0, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
        DC_ESS: { id: 'DC_ESS', energized: !coldDark, voltageV: coldDark ? 0 : 28, frequencyHz: 0, source: coldDark ? 'NONE' : 'GEN1', loadKva: 0 },
      },
    },
    apu: {
      masterSwitch: false,
      startSwitch: false,
      phase: 'OFF',
      rpmPct: 0,
      egtC: 18,
      avail: false,
      bleedValveOpen: false,
      fuelFlowKgSec: 0,
    },
    fuel: {
      pumpLeft1: !coldDark,
      pumpLeft2: !coldDark,
      pumpCenter1: !coldDark,
      pumpCenter2: !coldDark,
      pumpRight1: !coldDark,
      pumpRight2: !coldDark,
      centerModeAuto: true,
      crossfeedOpen: false,
      leftManifoldPsi: coldDark ? 0 : 28,
      rightManifoldPsi: coldDark ? 0 : 28,
      apuFeedPsi: coldDark ? 0 : 22,
      totalBurnedKg: 0,
    },
    pneumatic: {
      eng1BleedSwitch: true,
      eng2BleedSwitch: true,
      apuBleedSwitch: false,
      xBleedMode: 'AUTO',
      groundAirConnected: false,
      leftDuctPsi: coldDark ? 0 : 38,
      rightDuctPsi: coldDark ? 0 : 38,
      leftDuctTempC: coldDark ? 18 : 196,
      rightDuctTempC: coldDark ? 18 : 196,
      xBleedOpen: false,
      starterAirAvailable: [false, false],
    },
    ecs: {
      pack1Switch: true,
      pack2Switch: true,
      packFlow: 'NORM',
      pack1Active: !coldDark,
      pack2Active: !coldDark,
      pack1OutletC: coldDark ? 18 : 16,
      pack2OutletC: coldDark ? 18 : 16,
      pressModeAuto: true,
      manualVsTargetFpm: 0,
      landingElevFt: 0,
      cabinAltFt: initialCabinAlt,
      cabinVsFpm: 0,
      diffPsi: initialDiffPsi,
      outflowOpenFrac: airborne ? 0.32 : 1.0,
    },
    hydraulic: {
      eng1PumpSwitch: true,
      eng2PumpSwitch: true,
      blueElecPumpSwitch: true,
      yellowElecPumpSwitch: false,
      ptuAuto: true,
      ptuActive: 'IDLE',
      greenPsi: coldDark ? 0 : 3000,
      bluePsi: coldDark ? 0 : 3000,
      yellowPsi: coldDark ? 0 : 3000,
      availGreen: coldDark ? 0 : 1,
      availBlue: coldDark ? 0 : 1,
      availYellow: coldDark ? 0 : 1,
    },
    propulsion: {
      modeSelector: 'NORM',
      engines: [
        {
          id: 1,
          masterOn: !coldDark,
          manStartOn: false,
          tla: initialTla,
          detent: initialDetent,
          reverseSelected: false,
          phase: coldDark ? 'OFF' : 'RUNNING',
          n1Pct: initialN1,
          n2Pct: initialN2,
          egtC: initialEgt,
          fuelFlowKgSec: coldDark ? 0 : 0.35,
          thrustKn: coldDark ? 0 : 14,
          oilPsi: coldDark ? 0 : 54,
          oilTempC: coldDark ? 22 : 92,
          starterValveOpen: false,
          hpFuelValveOpen: !coldDark,
        },
        {
          id: 2,
          masterOn: !coldDark,
          manStartOn: false,
          tla: initialTla,
          detent: initialDetent,
          reverseSelected: false,
          phase: coldDark ? 'OFF' : 'RUNNING',
          n1Pct: initialN1,
          n2Pct: initialN2,
          egtC: initialEgt,
          fuelFlowKgSec: coldDark ? 0 : 0.35,
          thrustKn: coldDark ? 0 : 14,
          oilPsi: coldDark ? 0 : 54,
          oilTempC: coldDark ? 22 : 92,
          starterValveOpen: false,
          hpFuelValveOpen: !coldDark,
        },
      ],
      totalThrustKn: coldDark ? 0 : 28,
      totalFuelFlowKgSec: coldDark ? 0 : 0.7,
    },
    flightControls: {
      elac1On: true,
      elac2On: true,
      sec1On: true,
      sec2On: true,
      sec3On: true,
      fac1On: true,
      fac2On: true,
      elac1Healthy: !coldDark,
      elac2Healthy: !coldDark,
      sec1Healthy: !coldDark,
      sec2Healthy: !coldDark,
      sec3Healthy: !coldDark,
      fac1Healthy: !coldDark,
      fac2Healthy: !coldDark,
      activeLaw: coldDark ? 'MECH_BACKUP' : 'NORMAL',
      flapsPowered: !coldDark,
      slatsPowered: !coldDark,
      aileronsPowered: !coldDark,
      elevatorsPowered: !coldDark,
      rudderPowered: !coldDark,
      thsPowered: !coldDark,
      spoilersAvailCount: coldDark ? 0 : 5,
      rudderTrimDeg: 0,
      sidestick: { pitch: 0, roll: 0 },
    },
    gearBrakes: {
      gearLeverDown: !cruise,
      antiSkidSwitchOn: true,
      parkingBrakeOn: coldDark || takeoffHold,
      autobrake: takeoffHold ? 'MAX' : scenarioId === 'approach-conf2' ? 'MED' : 'OFF',
      antiSkidActive: !coldDark,
      nwsAvailable: takeoffHold,
      normalBrakesAvail: !coldDark,
      altBrakesAvail: !coldDark,
      overspeedCaution: false,
      noseGearCompression: coldDark || takeoffHold ? 0.52 : 0,
      mainGearCompression: coldDark || takeoffHold ? 0.58 : 0,
      accumulatorPsi: coldDark ? 1850 : 3000,
      brakeTempC: [32, 32],
    },
    avionics: {
      adiru1On: !coldDark,
      adiru2On: !coldDark,
      adiru3On: !coldDark,
      adiruAlignedCount: coldDark ? 0 : 3,
      pfdCaptPowered: !coldDark,
      ndCaptPowered: !coldDark,
      ewdPowered: !coldDark,
      sdPowered: !coldDark,
      ap1Engaged: cruise,
      athrEngaged: cruise,
      masterWarningLatched: false,
      masterCautionLatched: false,
      fcu: createInitialFcuState(scenarioId),
      alerts: [],
    },
    exteriorLights: {
      nav: !coldDark,
      beacon: !coldDark,
      strobe: takeoffHold || airborne,
      landing: takeoffHold || scenarioId === 'approach-conf2',
      taxi: takeoffHold,
    },
    antiIce: {
      wing: false,
      eng1: false,
      eng2: false,
      icingSeverity: 0,
    },
    doors: {
      fwdCabinClosed: true,
      aftCabinClosed: true,
      cargoClosed: true,
      slidesArmed: !coldDark,
      crewOxygenPsi: 1850,
    },
    faults: {
      GEN1_FAIL: false,
      GEN2_FAIL: false,
      GREEN_EDP_FAIL: false,
      BLUE_PUMP_FAIL: false,
      PTU_FAULT: false,
      ENG1_FLAMEOUT: false,
      ENG1_BLEED_LEAK: false,
      PACK1_FAULT: false,
      ADIRU1_FAULT: false,
    },
  };

  // Run one instantaneous evaluation to harmonize all initial bus & ECAM fields
  stepElectricalSystem(sys, airborne ? 250 : 0, !airborne, 0);
  stepFlightControlsSystem(sys);
  stepAvionicsSystem(sys, !airborne);

  return sys;
}

export function stepAllSystems(
  state: AircraftState,
  dt: number,
): {
  fuelWingLeftKg: number;
  fuelCenterKg: number;
  fuelWingRightKg: number;
} {
  const sys = state.systems;
  const { tasKt, casKt, onGround, mach } = state.kinematics;
  const atm = state.atmosphere;

  stepElectricalSystem(sys, tasKt, onGround, dt);
  const nextFuel = stepFuelSystem(sys, state.massBalance, atm.altitudeFt, dt);
  stepApuSystem(sys, dt);
  stepPneumaticSystem(sys, onGround, dt);
  stepPropulsionSystem(sys, atm, mach, onGround, dt);
  stepHydraulicSystem(sys, tasKt, dt);
  stepEcsSystem(sys, atm, onGround, dt);
  stepGearBrakesSystem(sys, tasKt, casKt, state.surfaces.gearExtension, onGround, dt);
  updateAdiruAlignment(sys);
  stepFlightControlsSystem(sys);
  stepAvionicsSystem(sys, onGround);

  return nextFuel;
}
