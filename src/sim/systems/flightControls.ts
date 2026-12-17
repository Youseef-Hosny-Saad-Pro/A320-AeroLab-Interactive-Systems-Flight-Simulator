import type { AircraftSystemsState, FlightControlLaw } from '../../core/types/aircraft';

export function stepFlightControlsSystem(sys: AircraftSystemsState): void {
  const fc = sys.flightControls;
  const buses = sys.electrical.buses;

  const dcEss = buses.DC_ESS.energized;
  const dc2 = buses.DC2.energized;
  const acEss = buses.AC_ESS.energized;
  const ac2 = buses.AC2.energized;

  fc.elac1Healthy = fc.elac1On && dcEss;
  fc.elac2Healthy = fc.elac2On && dc2;
  fc.sec1Healthy = fc.sec1On && dcEss;
  fc.sec2Healthy = fc.sec2On && dc2;
  fc.sec3Healthy = fc.sec3On && dc2;
  fc.fac1Healthy = fc.fac1On && acEss && dcEss;
  fc.fac2Healthy = fc.fac2On && ac2 && dc2;

  const anyElac = fc.elac1Healthy || fc.elac2Healthy;
  const anySec = fc.sec1Healthy || fc.sec2Healthy || fc.sec3Healthy;
  const anyFac = fc.fac1Healthy || fc.fac2Healthy;
  const hydCount =
    sys.hydraulic.availGreen + sys.hydraulic.availBlue + sys.hydraulic.availYellow;
  const adiruCount = sys.avionics.adiruAlignedCount;

  let activeLaw: FlightControlLaw = 'NORMAL';

  if (hydCount === 0 || (!anyElac && !anySec)) {
    activeLaw = 'MECH_BACKUP';
  } else if (adiruCount === 0) {
    activeLaw = 'DIRECT';
  } else if (!anyElac || !anyFac || adiruCount < 2 || hydCount < 2) {
    activeLaw = 'ALTERNATE';
  } else {
    activeLaw = 'NORMAL';
  }

  fc.activeLaw = activeLaw;
  fc.flapsPowered =
    (sys.hydraulic.availGreen > 0.5 || sys.hydraulic.availYellow > 0.5) &&
    (dcEss || dc2);
  fc.slatsPowered =
    (sys.hydraulic.availGreen > 0.5 || sys.hydraulic.availBlue > 0.5) &&
    (dcEss || dc2);
}
