import { clamp } from '../../core/math/vec3';
import type { AircraftSystemsState } from '../../core/types/aircraft';

export function stepPneumaticSystem(
  sys: AircraftSystemsState,
  onGround: boolean,
  dt: number,
): void {
  const pneu = sys.pneumatic;
  const eng1 = sys.propulsion.engines[0];
  const eng2 = sys.propulsion.engines[1];

  // APU Bleed takes priority over Engine Bleed when APU bleed valve is open [PUBLIC]
  const apuBleedActive = sys.apu.bleedValveOpen;
  const eng1BleedAvail =
    !apuBleedActive &&
    pneu.eng1BleedSwitch &&
    eng1.n2Pct >= 50 &&
    !sys.faults.ENG1_BLEED_LEAK;
  const eng2BleedAvail =
    !apuBleedActive && pneu.eng2BleedSwitch && eng2.n2Pct >= 50;
  const gndAirAvail = onGround && pneu.groundAirConnected;

  // Source pressures (psi) [APPROX]
  const eng1SrcPsi = eng1BleedAvail ? 34 + (eng1.n2Pct - 50) * 0.28 : 0;
  const eng2SrcPsi = eng2BleedAvail ? 34 + (eng2.n2Pct - 50) * 0.28 : 0;
  const apuSrcPsi = apuBleedActive ? 38 : 0;
  const gndSrcPsi = gndAirAvail ? 42 : 0;

  let leftTargetPsi = Math.max(eng1SrcPsi, apuSrcPsi, gndSrcPsi);
  let rightTargetPsi = eng2SrcPsi;

  // Crossbleed opens automatically when APU bleed is active (AUTO) or manually OPEN
  pneu.xBleedOpen =
    pneu.xBleedMode === 'OPEN' ||
    (pneu.xBleedMode === 'AUTO' && (apuBleedActive || eng1.starterValveOpen || eng2.starterValveOpen));

  if (pneu.xBleedOpen) {
    const sharedPsi = Math.max(leftTargetPsi, rightTargetPsi);
    leftTargetPsi = sharedPsi;
    rightTargetPsi = sharedPsi;
  }

  // Pneumatic demand drop during engine start cranking, packs, or anti-ice bleed
  const starterDemand =
    (eng1.starterValveOpen ? 8 : 0) + (eng2.starterValveOpen ? 8 : 0);
  const packDemand =
    (sys.ecs.pack1Active ? 3.5 : 0) + (sys.ecs.pack2Active ? 3.5 : 0);
  const wingIceDemand = sys.antiIce.wing ? 4.5 : 0;
  const eng1IceDemand = sys.antiIce.eng1 && eng1.n2Pct >= 50 ? 2.5 : 0;
  const eng2IceDemand = sys.antiIce.eng2 && eng2.n2Pct >= 50 ? 2.5 : 0;

  leftTargetPsi = clamp(
    leftTargetPsi - starterDemand * 0.5 - packDemand * 0.4 - wingIceDemand * 0.6 - eng1IceDemand,
    0,
    52,
  );
  rightTargetPsi = clamp(
    rightTargetPsi - starterDemand * 0.5 - packDemand * 0.4 - wingIceDemand * 0.6 - eng2IceDemand,
    0,
    52,
  );

  if (sys.faults.ENG1_BLEED_LEAK) {
    leftTargetPsi = 0;
  }

  const rate = Math.min(1, 3.2 * dt);
  pneu.leftDuctPsi = pneu.leftDuctPsi + (leftTargetPsi - pneu.leftDuctPsi) * rate;
  pneu.rightDuctPsi = pneu.rightDuctPsi + (rightTargetPsi - pneu.rightDuctPsi) * rate;

  const targetTempL = pneu.leftDuctPsi > 5 ? 185 + pneu.leftDuctPsi * 0.4 : 20;
  const targetTempR = pneu.rightDuctPsi > 5 ? 185 + pneu.rightDuctPsi * 0.4 : 20;
  pneu.leftDuctTempC = pneu.leftDuctTempC + (targetTempL - pneu.leftDuctTempC) * rate;
  pneu.rightDuctTempC = pneu.rightDuctTempC + (targetTempR - pneu.rightDuctTempC) * rate;

  pneu.starterAirAvailable = [pneu.leftDuctPsi >= 24, pneu.rightDuctPsi >= 24];
}
