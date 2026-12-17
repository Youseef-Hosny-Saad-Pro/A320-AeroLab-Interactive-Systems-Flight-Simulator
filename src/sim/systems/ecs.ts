import { clamp } from '../../core/math/vec3';
import type { AtmosphereState } from '../../core/atmosphere/isa';
import type { AircraftSystemsState } from '../../core/types/aircraft';

export function stepEcsSystem(
  sys: AircraftSystemsState,
  atm: AtmosphereState,
  onGround: boolean,
  dt: number,
): void {
  const ecs = sys.ecs;
  const ac1 = sys.electrical.buses.AC1.energized;
  const ac2 = sys.electrical.buses.AC2.energized;
  const dcEss = sys.electrical.buses.DC_ESS.energized;

  const starterRunning =
    sys.propulsion.engines[0].starterValveOpen ||
    sys.propulsion.engines[1].starterValveOpen;

  // Pack valves close automatically during engine start to reserve bleed air
  ecs.pack1Active =
    ecs.pack1Switch &&
    !starterRunning &&
    !sys.faults.PACK1_FAULT &&
    sys.pneumatic.leftDuctPsi >= 18 &&
    ac1;
  ecs.pack2Active =
    ecs.pack2Switch &&
    !starterRunning &&
    sys.pneumatic.rightDuctPsi >= 18 &&
    ac2;

  const flowCoolBonus = ecs.packFlow === 'HI' ? -3 : ecs.packFlow === 'LO' ? 3 : 0;
  const targetOut1 = ecs.pack1Active ? 16 + flowCoolBonus : Math.max(18, atm.temperatureC);
  const targetOut2 = ecs.pack2Active ? 16 + flowCoolBonus : Math.max(18, atm.temperatureC);
  const tempRate = Math.min(1, 0.9 * dt);
  ecs.pack1OutletC = ecs.pack1OutletC + (targetOut1 - ecs.pack1OutletC) * tempRate;
  ecs.pack2OutletC = ecs.pack2OutletC + (targetOut2 - ecs.pack2OutletC) * tempRate;

  // Cabin pressurization schedule
  const packsSupplying = (ecs.pack1Active ? 1 : 0) + (ecs.pack2Active ? 1 : 0);
  const ambientAlt = atm.altitudeFt;

  if (onGround && packsSupplying === 0) {
    ecs.outflowOpenFrac = 1.0;
    ecs.cabinVsFpm = 0;
    ecs.cabinAltFt = ambientAlt;
  } else if (packsSupplying > 0 && dcEss) {
    let targetCabAlt = ecs.landingElevFt;
    if (ambientAlt > 8000) {
      // Proportional cruise cabin schedule: ~6,200 ft at FL350, ~7,600 ft at FL390
      targetCabAlt = clamp((ambientAlt - 4000) * 0.21, ecs.landingElevFt, 8000);
    }

    if (ecs.pressModeAuto) {
      const errFt = targetCabAlt - ecs.cabinAltFt;
      const maxRate = errFt >= 0 ? 500 : 350;
      ecs.cabinVsFpm = clamp(errFt * 1.4, -maxRate, maxRate);
      ecs.outflowOpenFrac = clamp(0.45 - ecs.cabinVsFpm / 1600, 0.05, 0.95);
    } else {
      ecs.cabinVsFpm = clamp(ecs.manualVsTargetFpm, -1500, 1500);
      ecs.outflowOpenFrac = clamp(0.45 + ecs.cabinVsFpm / 3000, 0.02, 1.0);
    }

    ecs.cabinAltFt = clamp(ecs.cabinAltFt + (ecs.cabinVsFpm / 60) * dt, -1000, 43000);
  } else {
    // Unpressurized drift toward ambient altitude
    const leakVs = clamp((ambientAlt - ecs.cabinAltFt) * 3.5, -2200, 2200);
    ecs.cabinVsFpm = leakVs;
    ecs.cabinAltFt = clamp(ecs.cabinAltFt + (leakVs / 60) * dt, -1000, 43000);
    ecs.outflowOpenFrac = 0.85;
  }

  // Differential pressure ΔP = P_cabin - P_ambient (safety valve relieves at 8.6 psi)
  const cabPressRatio = Math.pow(clamp(1 - (ecs.cabinAltFt * 0.3048 * 0.0065) / 288.15, 0.1, 1.1), 5.256);
  const cabPsi = 14.696 * cabPressRatio;
  const ambPsi = atm.pressurePa * 0.000145038;
  ecs.diffPsi = clamp(cabPsi - ambPsi, -0.5, 8.6);
}
