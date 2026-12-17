import { clamp } from '../../core/math/vec3';
import type { AircraftSystemsState } from '../../core/types/aircraft';

export function stepApuSystem(
  sys: AircraftSystemsState,
  dt: number,
): void {
  const apu = sys.apu;
  const dcBatOn = sys.electrical.buses.DC_BAT.energized;
  const hasFuel = sys.fuel.apuFeedPsi >= 10;

  if (!dcBatOn) {
    apu.phase = 'OFF';
    apu.rpmPct = clamp(apu.rpmPct - 18 * dt, 0, 100);
    apu.egtC = clamp(apu.egtC - 35 * dt, 15, 900);
    apu.avail = false;
    apu.bleedValveOpen = false;
    apu.fuelFlowKgSec = 0;
    return;
  }

  if (!apu.masterSwitch) {
    apu.startSwitch = false;
    if (apu.rpmPct > 1) {
      apu.phase = 'COOLDOWN';
      apu.rpmPct = clamp(apu.rpmPct - 20 * dt, 0, 100);
      apu.egtC = clamp(apu.egtC - 40 * dt, 15, 900);
      apu.avail = false;
      apu.bleedValveOpen = false;
      apu.fuelFlowKgSec = 0;
    } else {
      apu.phase = 'OFF';
      apu.rpmPct = 0;
      apu.egtC = 15;
      apu.avail = false;
      apu.bleedValveOpen = false;
      apu.fuelFlowKgSec = 0;
    }
    return;
  }

  // Master switch is ON
  if (apu.phase === 'OFF' || apu.phase === 'COOLDOWN') {
    apu.phase = 'FLAP_OPEN';
  }

  if (apu.startSwitch && apu.phase === 'FLAP_OPEN') {
    apu.phase = 'STARTING';
  }

  if (apu.phase === 'STARTING') {
    if (!hasFuel && apu.rpmPct > 22) {
      // Hung / no-fuel abort
      apu.startSwitch = false;
      apu.phase = 'FLAP_OPEN';
      apu.fuelFlowKgSec = 0;
    } else {
      apu.rpmPct = clamp(apu.rpmPct + 16.5 * dt, 0, 100);
      if (apu.rpmPct >= 18 && hasFuel) {
        apu.fuelFlowKgSec = 0.045;
        // Light-off EGT peak around 60% RPM then settles ~405 C
        const peakBump = apu.rpmPct < 75 ? Math.sin(((apu.rpmPct - 18) / 57) * Math.PI) * 290 : 0;
        const targetEgt = 405 + peakBump;
        apu.egtC = apu.egtC + (targetEgt - apu.egtC) * Math.min(1, 2.5 * dt);
      }
      if (apu.rpmPct >= 99.5) {
        apu.rpmPct = 100;
        apu.phase = 'AVAIL';
        apu.startSwitch = false;
      }
    }
  } else if (apu.phase === 'AVAIL') {
    if (!hasFuel) {
      apu.phase = 'COOLDOWN';
      apu.avail = false;
    } else {
      apu.avail = true;
      apu.rpmPct = 100;
      const bleedLoadBump = apu.bleedValveOpen ? 55 : 0;
      const elecLoadBump = (sys.electrical.apuGenLoadPct / 100) * 35;
      const targetEgt = 395 + bleedLoadBump + elecLoadBump;
      apu.egtC = apu.egtC + (targetEgt - apu.egtC) * Math.min(1, 1.8 * dt);
      apu.fuelFlowKgSec = 0.036 + (apu.bleedValveOpen ? 0.012 : 0);
    }
  } else {
    apu.avail = false;
    apu.rpmPct = clamp(apu.rpmPct - 15 * dt, 0, 100);
    apu.egtC = clamp(apu.egtC - 25 * dt, 15, 900);
    apu.fuelFlowKgSec = 0;
  }

  apu.bleedValveOpen = apu.avail && sys.pneumatic.apuBleedSwitch;
}
