import { clamp } from '../../core/math/vec3';
import type { AircraftSystemsState } from '../../core/types/aircraft';

export function stepHydraulicSystem(
  sys: AircraftSystemsState,
  tasKt: number,
  dt: number,
): void {
  const hyd = sys.hydraulic;
  const eng1Running = sys.propulsion.engines[0].n2Pct >= 45;
  const eng2Running = sys.propulsion.engines[1].n2Pct >= 45;
  const ac1On = sys.electrical.buses.AC1.energized;
  const ac2On = sys.electrical.buses.AC2.energized;

  const greenEdpActive =
    hyd.eng1PumpSwitch && eng1Running && !sys.faults.GREEN_EDP_FAIL;
  const blueElecActive =
    hyd.blueElecPumpSwitch && ac1On && !sys.faults.BLUE_PUMP_FAIL;
  const ratActive = sys.electrical.ratDeployed && tasKt >= 100;
  const yellowEdpActive = hyd.eng2PumpSwitch && eng2Running;
  const yellowElecActive = hyd.yellowElecPumpSwitch && ac2On;

  let targetGreen = greenEdpActive ? 3000 : 0;
  const targetBlue = blueElecActive ? 3000 : ratActive ? 2500 : 0;
  let targetYellow = yellowEdpActive || yellowElecActive ? 3000 : 0;

  // Bidirectional PTU transfers power between Green & Yellow when |P_G - P_Y| > 500 psi
  const ptuEnabled = hyd.ptuAuto && !sys.faults.PTU_FAULT;
  const oneEngShutdownBlocked = false; // Educational mode permits PTU whenever auto & un-faulted
  if (ptuEnabled && !oneEngShutdownBlocked) {
    if (targetGreen >= 2800 && targetYellow < 2200) {
      hyd.ptuActive = 'G_TO_Y';
      targetYellow = 2900;
    } else if (targetYellow >= 2800 && targetGreen < 2200) {
      hyd.ptuActive = 'Y_TO_G';
      targetGreen = 2900;
    } else {
      hyd.ptuActive = 'IDLE';
    }
  } else {
    hyd.ptuActive = 'IDLE';
  }

  const rate = Math.min(1, 2.8 * dt);
  hyd.greenPsi = clamp(hyd.greenPsi + (targetGreen - hyd.greenPsi) * rate, 0, 3200);
  hyd.bluePsi = clamp(hyd.bluePsi + (targetBlue - hyd.bluePsi) * rate, 0, 3200);
  hyd.yellowPsi = clamp(hyd.yellowPsi + (targetYellow - hyd.yellowPsi) * rate, 0, 3200);

  hyd.availGreen = hyd.greenPsi >= 1450 ? 1 : 0;
  hyd.availBlue = hyd.bluePsi >= 1450 ? 1 : 0;
  hyd.availYellow = hyd.yellowPsi >= 1450 ? 1 : 0;
}
