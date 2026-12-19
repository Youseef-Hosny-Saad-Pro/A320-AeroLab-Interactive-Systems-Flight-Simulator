import { clamp } from '../../core/math/vec3';
import type { AtmosphereState } from '../../core/atmosphere/isa';
import type { AircraftSystemsState, EngineState } from '../../core/types/aircraft';
import { A320_214_PROFILE } from '../../data/variants/a320_214';

function stepSingleEngine(
  eng: EngineState,
  sys: AircraftSystemsState,
  atm: AtmosphereState,
  mach: number,
  dt: number,
): void {
  const idx = eng.id - 1;
  const hasStarterAir =
    idx === 0 ? sys.pneumatic.leftDuctPsi >= 24 : sys.pneumatic.rightDuctPsi >= 24;
  const fuelPsi = idx === 0 ? sys.fuel.leftManifoldPsi : sys.fuel.rightManifoldPsi;
  const hasFuel = fuelPsi >= 8;
  const fadecPowered =
    sys.electrical.buses.DC_ESS.energized || sys.electrical.buses.DC1.energized || eng.n2Pct > 15;
  const ignStartSelected = sys.propulsion.modeSelector === 'IGN_START';
  const crankSelected = sys.propulsion.modeSelector === 'CRANK';
  const faulted = eng.id === 1 && sys.faults.ENG1_FLAMEOUT;

  // Determine starter & HP fuel valve states
  const wantStart = (ignStartSelected && eng.masterOn) || eng.manStartOn || (crankSelected && eng.manStartOn);
  eng.starterValveOpen =
    eng.phase !== 'RUNNING' && wantStart && hasStarterAir && eng.n2Pct < 50 && fadecPowered;
  eng.hpFuelValveOpen = eng.masterOn && hasFuel && !faulted && (eng.n2Pct >= 19 || eng.phase === 'RUNNING');

  if (faulted && eng.phase === 'RUNNING') {
    eng.phase = 'FAULT';
  }

  if (eng.phase === 'OFF' || eng.phase === 'FAULT') {
    if (eng.starterValveOpen && !faulted) {
      eng.phase = 'CRANKING';
    } else {
      eng.n2Pct = clamp(eng.n2Pct - 9.0 * dt, 0, 100);
      eng.n1Pct = clamp(eng.n1Pct - 6.0 * dt, 0, 105);
      eng.egtC = clamp(eng.egtC - 28 * dt, atm.temperatureC, 950);
      eng.fuelFlowKgSec = 0;
      eng.thrustKn = 0;
    }
  }

  if (eng.phase === 'CRANKING') {
    if (!eng.starterValveOpen && eng.n2Pct < 19) {
      eng.phase = 'OFF';
    } else {
      // Pneumatic starter motors N2 up toward ~26%
      const targetCrankN2 = hasStarterAir ? 26 : 0;
      eng.n2Pct = eng.n2Pct + (targetCrankN2 - eng.n2Pct) * Math.min(1, 0.55 * dt);
      eng.n1Pct = clamp(eng.n2Pct * 0.25, 0, 105);
      eng.egtC = Math.max(atm.temperatureC, eng.egtC - 15 * dt);
      eng.fuelFlowKgSec = 0;
      eng.thrustKn = 0;

      if ((ignStartSelected || eng.manStartOn) && eng.hpFuelValveOpen && eng.n2Pct >= 20) {
        eng.phase = 'IGNITING';
      }
    }
  }

  if (eng.phase === 'IGNITING') {
    if (!eng.hpFuelValveOpen || faulted) {
      eng.phase = 'OFF';
    } else {
      eng.n2Pct = clamp(eng.n2Pct + 9.5 * dt, 0, 62);
      eng.n1Pct = clamp((eng.n2Pct - 18) * 0.5, 0, 22);
      eng.fuelFlowKgSec = 0.095;
      // Combustor light-off EGT peak ~635 C then settles
      const peakEgt = eng.n2Pct < 46 ? 635 : 445;
      eng.egtC = eng.egtC + (peakEgt - eng.egtC) * Math.min(1, 2.2 * dt);
      eng.thrustKn = A320_214_PROFILE.propulsion.slsMaxThrustKn.value * 0.04 * (eng.n1Pct / 20);
      if (eng.n2Pct >= 56) {
        eng.phase = 'RUNNING';
      }
    }
  }

  if (eng.phase === 'RUNNING') {
    if (!eng.masterOn || !hasFuel || faulted) {
      eng.phase = faulted ? 'FAULT' : 'OFF';
    } else {
      // Target N1 from Thrust Lever Angle (idle ~19.5% -> TOGA 98.5%)
      const targetN1 = 19.5 + eng.tla * 79.0;
      // Faster spool rate at higher N1 (realistic turbofan inertia)
      const spoolRate = 0.65 + (eng.n1Pct / 100) * 1.35;
      eng.n1Pct = eng.n1Pct + (targetN1 - eng.n1Pct) * Math.min(1, spoolRate * dt);
      eng.n2Pct = clamp(58.0 + ((eng.n1Pct - 19.5) / 79.0) * 38.5, 55, 100);

      // Bleed & anti-ice extraction reduce net core thrust slightly and increase fuel burn + EGT
      const bleedOn = idx === 0 ? sys.pneumatic.eng1BleedSwitch : sys.pneumatic.eng2BleedSwitch;
      const engineBleedActive = bleedOn && !sys.apu.bleedValveOpen;
      const wingAntiIceActive = sys.antiIce.wing && (idx === 0 ? sys.pneumatic.leftDuctPsi >= 18 : sys.pneumatic.rightDuctPsi >= 18);
      const nacAntiIceOn = idx === 0 ? sys.antiIce.eng1 : sys.antiIce.eng2;
      const thrustPenaltyFrac =
        (engineBleedActive ? 0.026 : 0) +
        (nacAntiIceOn ? 0.014 : 0) +
        (wingAntiIceActive ? 0.012 : 0);
      const ffPenaltyFrac =
        (engineBleedActive ? 0.024 : 0) +
        (nacAntiIceOn ? 0.012 : 0) +
        (wingAntiIceActive ? 0.011 : 0);

      // Thrust lapse: F_N ~ F_SLS * (N1/100)^2.35 * sigma^0.72 * (1 - 0.18*M) * bleedFactor [APPROX]
      const slsMax = A320_214_PROFILE.propulsion.slsMaxThrustKn.value;
      const n1Ratio = clamp(eng.n1Pct / 98.5, 0, 1.04);
      const lapse = Math.pow(atm.densityRatioSigma, 0.72) * Math.max(0.55, 1 - 0.18 * mach);
      const rawThrust = slsMax * Math.pow(n1Ratio, 2.35) * lapse * (1 - thrustPenaltyFrac);
      eng.thrustKn = eng.reverseSelected ? -rawThrust * 0.42 : rawThrust;

      // Bleed extraction penalty adds ~18 C EGT + ~9 C nacelle anti-ice + ~6 C wing anti-ice bleed [APPROX]
      const bleedPenaltyC =
        (engineBleedActive ? 18 : 0) +
        (nacAntiIceOn ? 9 : 0) +
        (wingAntiIceActive ? 6 : 0);
      const ambientOffsetC = (atm.temperatureC - 15) * 0.65;
      const targetEgt = clamp(410 + eng.tla * 430 + bleedPenaltyC + ambientOffsetC, 320, 935);
      eng.egtC = eng.egtC + (targetEgt - eng.egtC) * Math.min(1, 1.6 * dt);

      // Fuel flow scaled between ICAO idle (0.106 kg/s) & TOGA (1.18 kg/s) by density ratio & bleed TSFC penalty
      const idleFf = A320_214_PROFILE.propulsion.idleFuelFlowKgSec.value;
      const togaFf = A320_214_PROFILE.propulsion.togaFuelFlowKgSec.value;
      eng.fuelFlowKgSec =
        (idleFf + (togaFf - idleFf) * Math.pow(n1Ratio, 2.1)) *
        Math.max(0.28, Math.pow(atm.densityRatioSigma, 0.75)) *
        (1 + ffPenaltyFrac);
    }
  }

  eng.oilPsi = eng.n2Pct > 10 ? clamp(22 + (eng.n2Pct / 100) * 48, 0, 75) : 0;
  const targetOilTemp = eng.phase === 'RUNNING' ? 88 + eng.tla * 22 : 22;
  eng.oilTempC = eng.oilTempC + (targetOilTemp - eng.oilTempC) * Math.min(1, 0.15 * dt);
}

export function stepPropulsionSystem(
  sys: AircraftSystemsState,
  atm: AtmosphereState,
  mach: number,
  onGround: boolean,
  dt: number,
): void {
  stepSingleEngine(sys.propulsion.engines[0], sys, atm, mach, dt);
  stepSingleEngine(sys.propulsion.engines[1], sys, atm, mach, dt);

  sys.propulsion.totalThrustKn =
    sys.propulsion.engines[0].thrustKn + sys.propulsion.engines[1].thrustKn;
  sys.propulsion.totalFuelFlowKgSec =
    sys.propulsion.engines[0].fuelFlowKgSec + sys.propulsion.engines[1].fuelFlowKgSec;

  // Atmospheric structural icing accumulation & Wing Anti-Ice hot-bleed clearing
  const wingHotAir =
    sys.antiIce.wing &&
    (sys.pneumatic.leftDuctPsi >= 18 || sys.pneumatic.rightDuctPsi >= 18);
  const inIcingZone =
    !onGround &&
    atm.temperatureC <= 2.0 &&
    atm.temperatureC >= -22.0 &&
    atm.altitudeFt >= 1500 &&
    atm.altitudeFt <= 24000;

  if (wingHotAir || atm.temperatureC > 4.0) {
    sys.antiIce.icingSeverity = clamp(sys.antiIce.icingSeverity - 0.18 * dt, 0, 1);
  } else if (inIcingZone) {
    sys.antiIce.icingSeverity = clamp(sys.antiIce.icingSeverity + 0.032 * dt, 0, 1);
  }
}
