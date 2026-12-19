import { clamp } from '../../core/math/vec3';
import type { AircraftSystemsState } from '../../core/types/aircraft';

export function stepGearBrakesSystem(
  sys: AircraftSystemsState,
  tasKt: number,
  casKt: number,
  gearExtension: number,
  onGround: boolean,
  dt: number,
): void {
  const gb = sys.gearBrakes;
  const greenAvail = sys.hydraulic.availGreen > 0.5;
  const yellowAvail = sys.hydraulic.availYellow > 0.5;
  const dcEss = sys.electrical.buses.DC_ESS.energized;
  const dc2 = sys.electrical.buses.DC2.energized;

  // Brake accumulator holds Yellow pressure up to ~3000 psi when Yellow is pressurized
  if (yellowAvail) {
    gb.accumulatorPsi = clamp(
      gb.accumulatorPsi + (sys.hydraulic.yellowPsi - gb.accumulatorPsi) * Math.min(1, 2.0 * dt),
      0,
      3000,
    );
  } else if (gb.parkingBrakeOn) {
    gb.accumulatorPsi = clamp(gb.accumulatorPsi - 12 * dt, 0, 3000);
  }

  gb.normalBrakesAvail = greenAvail && dcEss && gb.antiSkidSwitchOn;
  gb.altBrakesAvail = yellowAvail || gb.accumulatorPsi >= 1000;
  gb.antiSkidActive = gb.antiSkidSwitchOn && (dcEss || dc2) && (greenAvail || yellowAvail);
  gb.nwsAvailable =
    yellowAvail &&
    onGround &&
    !gb.parkingBrakeOn &&
    (dcEss || dc2) &&
    tasKt <= 130;
  gb.overspeedCaution = gearExtension > 0.1 && casKt > 280;

  // Simple educational brake cooling toward ambient
  const targetTemp = gb.parkingBrakeOn && onGround ? 55 : 32;
  const coolRate = Math.min(1, 0.08 * dt);
  gb.brakeTempC = [
    gb.brakeTempC[0] + (targetTemp - gb.brakeTempC[0]) * coolRate,
    gb.brakeTempC[1] + (targetTemp - gb.brakeTempC[1]) * coolRate,
  ];
}
