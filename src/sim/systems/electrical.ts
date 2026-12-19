import { clamp } from '../../core/math/vec3';
import type {
  AircraftSystemsState,
  ElectricalBusInfo,
  ElectricalSystemState,
  PowerSourceId,
} from '../../core/types/aircraft';

function makeBus(
  id: ElectricalBusInfo['id'],
  energized: boolean,
  isAc: boolean,
  source: PowerSourceId,
  loadKva: number,
): ElectricalBusInfo {
  return {
    id,
    energized,
    voltageV: energized ? (isAc ? 115 : 28) : 0,
    frequencyHz: energized && isAc ? 400 : 0,
    source: energized ? source : 'NONE',
    loadKva: energized ? loadKva : 0,
  };
}

export function stepElectricalSystem(
  sys: AircraftSystemsState,
  tasKt: number,
  onGround: boolean,
  dt: number,
): void {
  const elec: ElectricalSystemState = sys.electrical;
  const eng1Running = sys.propulsion.engines[0].n2Pct >= 52;
  const eng2Running = sys.propulsion.engines[1].n2Pct >= 52;

  const gen1Avail = eng1Running && elec.gen1On && !sys.faults.GEN1_FAIL;
  const gen2Avail = eng2Running && elec.gen2On && !sys.faults.GEN2_FAIL;
  const apuGenAvail = sys.apu.avail && elec.apuGenOn;
  const extPwrAvail = onGround && elec.extPwrConnected && elec.extPwrOn;

  // RAT deploys automatically on dual AC loss in flight (>100 kt) or manual deploy
  const bothAcLostInFlight = !gen1Avail && !gen2Avail && !apuGenAvail && !onGround && tasKt > 100;
  if (bothAcLostInFlight) {
    elec.ratDeployed = true;
  }
  const emerGenAvail = elec.ratDeployed && tasKt >= 100 && sys.hydraulic.bluePsi >= 1450;
  elec.emerGenActive = emerGenAvail;

  // A320 Priority Logic: ENG GEN (own side) > APU GEN > EXT PWR > Opposite ENG GEN via BTC
  let ac1Source: PowerSourceId = 'NONE';
  let ac2Source: PowerSourceId = 'NONE';

  if (gen1Avail) ac1Source = 'GEN1';
  if (gen2Avail) ac2Source = 'GEN2';

  if (elec.busTieAuto) {
    if (ac1Source === 'NONE') {
      if (apuGenAvail) ac1Source = 'APU_GEN';
      else if (extPwrAvail) ac1Source = 'EXT_PWR';
      else if (gen2Avail) ac1Source = 'GEN2';
    }
    if (ac2Source === 'NONE') {
      if (apuGenAvail) ac2Source = 'APU_GEN';
      else if (extPwrAvail) ac2Source = 'EXT_PWR';
      else if (gen1Avail) ac2Source = 'GEN1';
    }
  } else {
    // Bus tie open: APU/EXT can only feed if directly selected, simplified single-side priority
    if (ac1Source === 'NONE' && apuGenAvail) ac1Source = 'APU_GEN';
    if (ac2Source === 'NONE' && extPwrAvail) ac2Source = 'EXT_PWR';
  }

  const ac1On = ac1Source !== 'NONE';
  const ac2On = ac2Source !== 'NONE';
  elec.busTieClosed =
    elec.busTieAuto &&
    ((ac1On && ac2On && ac1Source === ac2Source) ||
      (!gen1Avail && gen2Avail) ||
      (gen1Avail && !gen2Avail));

  // AC ESS normally fed by AC 1, or AC 2 if acEssFeedAlt selected, or EMER GEN, or Static Inverter (BAT)
  let acEssSource: PowerSourceId = 'NONE';
  if (!elec.acEssFeedAlt && ac1On) acEssSource = ac1Source;
  else if (ac2On) acEssSource = ac2Source;
  else if (ac1On) acEssSource = ac1Source;
  else if (emerGenAvail) acEssSource = 'EMER_GEN';
  else if ((elec.bat1On || elec.bat2On) && (elec.bat1SocPct > 2 || elec.bat2SocPct > 2)) {
    acEssSource = 'BAT'; // Static Inverter
  }

  const acEssOn = acEssSource !== 'NONE';
  // AC ESS SHED sheds if running purely on batteries (non-EMER GEN)
  const acEssShedOn = acEssOn && acEssSource !== 'BAT';

  // DC Distribution via Transformer Rectifiers (TR1 from AC1, TR2 from AC2, ESS TR from AC ESS)
  const batAvail =
    (elec.bat1On && elec.bat1SocPct > 1) || (elec.bat2On && elec.bat2SocPct > 1);
  const dc1Source: PowerSourceId = ac1On ? ac1Source : ac2On ? ac2Source : 'NONE';
  const dc2Source: PowerSourceId = ac2On ? ac2Source : ac1On ? ac1Source : 'NONE';
  const dcBatSource: PowerSourceId =
    dc1Source !== 'NONE' ? dc1Source : dc2Source !== 'NONE' ? dc2Source : batAvail ? 'BAT' : 'NONE';
  const dcEssSource: PowerSourceId =
    acEssOn && acEssSource !== 'BAT'
      ? acEssSource
      : dcBatSource;

  // Compute realistic bus load summation (kVA) [APPROX]
  const fuelPumpLoad =
    (sys.fuel.pumpLeft1 ? 1.8 : 0) +
    (sys.fuel.pumpLeft2 ? 1.8 : 0) +
    (sys.fuel.pumpCenter1 ? 2.1 : 0) +
    (sys.fuel.pumpCenter2 ? 2.1 : 0) +
    (sys.fuel.pumpRight1 ? 1.8 : 0) +
    (sys.fuel.pumpRight2 ? 1.8 : 0);
  const singleMainGenOnly =
    (gen1Avail !== gen2Avail) && !apuGenAvail && !extPwrAvail;
  const rawGalleyLoad = 5.5;
  const galleyShed =
    singleMainGenOnly || emerGenAvail || (ac1On && ac2On && (!gen1Avail || !gen2Avail) && !apuGenAvail && !extPwrAvail);
  elec.galleyShed = galleyShed;
  const galleyPerSide = galleyShed ? 0 : rawGalleyLoad;

  const ac1Load = ac1On
    ? 12.5 + galleyPerSide + fuelPumpLoad * 0.5 + (sys.hydraulic.blueElecPumpSwitch ? 14 : 0)
    : 0;
  const ac2Load = ac2On
    ? 10.5 + galleyPerSide + fuelPumpLoad * 0.5 + (sys.hydraulic.yellowElecPumpSwitch ? 14 : 0)
    : 0;
  const acEssLoad = acEssOn ? 6.5 : 0;

  elec.buses = {
    AC1: makeBus('AC1', ac1On, true, ac1Source, ac1Load),
    AC2: makeBus('AC2', ac2On, true, ac2Source, ac2Load),
    AC_ESS: makeBus('AC_ESS', acEssOn, true, acEssSource, acEssLoad),
    AC_ESS_SHED: makeBus('AC_ESS_SHED', acEssShedOn, true, acEssSource, acEssShedOn ? 3.2 : 0),
    DC1: makeBus('DC1', dc1Source !== 'NONE', false, dc1Source, 4.2),
    DC2: makeBus('DC2', dc2Source !== 'NONE', false, dc2Source, 3.8),
    DC_BAT: makeBus('DC_BAT', dcBatSource !== 'NONE', false, dcBatSource, 2.4),
    DC_ESS: makeBus('DC_ESS', dcEssSource !== 'NONE', false, dcEssSource, 3.1),
  };

  // Compute generator load % (90 kVA rated per IDG/APU GEN)
  const sumLoadFor = (src: PowerSourceId): number => {
    let total = 0;
    for (const b of [elec.buses.AC1, elec.buses.AC2, elec.buses.AC_ESS]) {
      if (b.energized && b.source === src) total += b.loadKva;
    }
    return clamp((total / 90) * 100, 0, 125);
  };

  elec.gen1LoadPct = sumLoadFor('GEN1');
  elec.gen2LoadPct = sumLoadFor('GEN2');
  elec.apuGenLoadPct = sumLoadFor('APU_GEN');

  // Battery charge/discharge integration (~28V NiCd, 23 Ah approx -> ~0.64 kWh each)
  const chargingFromTr = dc1Source !== 'NONE' || dc2Source !== 'NONE';
  const apuStarterDraw = sys.apu.phase === 'STARTING' ? 0.35 : 0;
  if (chargingFromTr) {
    if (elec.bat1On) elec.bat1SocPct = clamp(elec.bat1SocPct + 0.35 * dt, 0, 100);
    if (elec.bat2On) elec.bat2SocPct = clamp(elec.bat2SocPct + 0.35 * dt, 0, 100);
    elec.batVoltageV = 28.4;
  } else if (batAvail) {
    const batDrainRate = (dcEssSource === 'BAT' ? 0.14 : 0.02) + apuStarterDraw;
    if (elec.bat1On) elec.bat1SocPct = clamp(elec.bat1SocPct - batDrainRate * dt, 0, 100);
    if (elec.bat2On) elec.bat2SocPct = clamp(elec.bat2SocPct - batDrainRate * dt, 0, 100);
    const avgSoc = (elec.bat1SocPct + elec.bat2SocPct) * 0.5;
    elec.batVoltageV = 24.0 + (avgSoc / 100) * 4.2;
  } else {
    elec.batVoltageV = 0;
  }
}
