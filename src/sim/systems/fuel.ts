import { clamp } from '../../core/math/vec3';
import type { AircraftSystemsState, MassBalanceState } from '../../core/types/aircraft';

export function stepFuelSystem(
  sys: AircraftSystemsState,
  massBalance: MassBalanceState,
  altitudeFt: number,
  dt: number,
): {
  fuelWingLeftKg: number;
  fuelCenterKg: number;
  fuelWingRightKg: number;
} {
  const fuel = sys.fuel;
  const ac1On = sys.electrical.buses.AC1.energized;
  const ac2On = sys.electrical.buses.AC2.energized;
  const dcBatOn = sys.electrical.buses.DC_BAT.energized;

  const leftPumpOn =
    ac1On &&
    massBalance.fuelWingLeftKg > 1 &&
    (fuel.pumpLeft1 || fuel.pumpLeft2);
  const rightPumpOn =
    ac2On &&
    massBalance.fuelWingRightKg > 1 &&
    (fuel.pumpRight1 || fuel.pumpRight2);
  const ctrPump1On = ac1On && massBalance.fuelCenterKg > 1 && fuel.pumpCenter1;
  const ctrPump2On = ac2On && massBalance.fuelCenterKg > 1 && fuel.pumpCenter2;
  const centerActive = ctrPump1On || ctrPump2On;

  // Gravity feed fallback below 25,000 ft [APPROX]
  const gravityAvail = altitudeFt <= 25000;

  let leftPsi = 0;
  let rightPsi = 0;

  if (centerActive) {
    leftPsi = ctrPump1On || fuel.crossfeedOpen ? 32 : leftPumpOn ? 26 : 0;
    rightPsi = ctrPump2On || fuel.crossfeedOpen ? 32 : rightPumpOn ? 26 : 0;
  } else {
    leftPsi = leftPumpOn ? 28 : gravityAvail && massBalance.fuelWingLeftKg > 1 ? 12 : 0;
    rightPsi = rightPumpOn ? 28 : gravityAvail && massBalance.fuelWingRightKg > 1 ? 12 : 0;
    if (fuel.crossfeedOpen) {
      const maxPsi = Math.max(leftPsi, rightPsi);
      leftPsi = maxPsi;
      rightPsi = maxPsi;
    }
  }

  fuel.leftManifoldPsi = leftPsi;
  fuel.rightManifoldPsi = rightPsi;
  fuel.apuFeedPsi =
    dcBatOn && (massBalance.fuelWingLeftKg > 1 || leftPsi > 0)
      ? Math.max(leftPsi, 22)
      : 0;

  // Consume fuel from tanks (Center-tank-first when centerActive, else wing tanks)
  const ffEng1 = sys.propulsion.engines[0].fuelFlowKgSec;
  const ffEng2 = sys.propulsion.engines[1].fuelFlowKgSec;
  const ffApu = sys.apu.fuelFlowKgSec;

  const burnTotal = (ffEng1 + ffEng2 + ffApu) * dt;
  fuel.totalBurnedKg += burnTotal;

  let fuelWingLeftKg = massBalance.fuelWingLeftKg;
  let fuelCenterKg = massBalance.fuelCenterKg;
  let fuelWingRightKg = massBalance.fuelWingRightKg;

  if (centerActive && fuelCenterKg > 0) {
    const taken = Math.min(fuelCenterKg, burnTotal);
    fuelCenterKg -= taken;
    const rem = burnTotal - taken;
    fuelWingLeftKg = Math.max(0, fuelWingLeftKg - rem * 0.5);
    fuelWingRightKg = Math.max(0, fuelWingRightKg - rem * 0.5);
  } else {
    const leftDraw = (ffEng1 + ffApu) * dt;
    const rightDraw = ffEng2 * dt;
    if (fuel.crossfeedOpen) {
      const totalDraw = leftDraw + rightDraw;
      if (leftPumpOn && !rightPumpOn && fuelWingLeftKg > 1) {
        const takeL = Math.min(fuelWingLeftKg, totalDraw);
        fuelWingLeftKg = clamp(fuelWingLeftKg - takeL, 0, 6200);
        fuelWingRightKg = clamp(fuelWingRightKg - (totalDraw - takeL), 0, 6200);
      } else if (rightPumpOn && !leftPumpOn && fuelWingRightKg > 1) {
        const takeR = Math.min(fuelWingRightKg, totalDraw);
        fuelWingRightKg = clamp(fuelWingRightKg - takeR, 0, 6200);
        fuelWingLeftKg = clamp(fuelWingLeftKg - (totalDraw - takeR), 0, 6200);
      } else {
        const half = totalDraw * 0.5;
        fuelWingLeftKg = clamp(fuelWingLeftKg - half, 0, 6200);
        fuelWingRightKg = clamp(fuelWingRightKg - half, 0, 6200);
      }
    } else {
      fuelWingLeftKg = clamp(fuelWingLeftKg - leftDraw, 0, 6200);
      fuelWingRightKg = clamp(fuelWingRightKg - rightDraw, 0, 6200);
    }
  }

  return { fuelWingLeftKg, fuelCenterKg, fuelWingRightKg };
}
