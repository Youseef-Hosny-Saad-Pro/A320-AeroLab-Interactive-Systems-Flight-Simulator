import type { AircraftSystemsState, EcamAlert } from '../../core/types/aircraft';

export function updateAdiruAlignment(sys: AircraftSystemsState): void {
  const av = sys.avionics;
  const buses = sys.electrical.buses;
  const acEss = buses.AC_ESS.energized;
  const ac2 = buses.AC2.energized;
  const ac1 = buses.AC1.energized;
  const dcEss = buses.DC_ESS.energized;

  const adiru1Ok = av.adiru1On && acEss && dcEss && !sys.faults.ADIRU1_FAULT;
  const adiru2Ok = av.adiru2On && ac2;
  const adiru3Ok = av.adiru3On && (acEss || ac1);
  av.adiruAlignedCount = (adiru1Ok ? 1 : 0) + (adiru2Ok ? 1 : 0) + (adiru3Ok ? 1 : 0);
}

export function stepAvionicsSystem(
  sys: AircraftSystemsState,
  onGround: boolean,
): void {
  updateAdiruAlignment(sys);
  const av = sys.avionics;
  const buses = sys.electrical.buses;
  const acEss = buses.AC_ESS.energized;
  const acEssShed = buses.AC_ESS_SHED.energized;
  const ac2 = buses.AC2.energized;

  av.pfdCaptPowered = acEss;
  av.ndCaptPowered = acEssShed;
  av.ewdPowered = acEss;
  av.sdPowered = ac2 || acEss;

  // AP1 & ATHR availability gates
  if (
    onGround ||
    sys.flightControls.activeLaw !== 'NORMAL' ||
    av.adiruAlignedCount < 2 ||
    !acEss
  ) {
    av.ap1Engaged = false;
  }
  if (
    !sys.propulsion.engines.some((e) => e.phase === 'RUNNING') ||
    !acEss
  ) {
    av.athrEngaged = false;
  }

  // Prioritized ECAM Alerts: WARNING > CAUTION > MEMO
  // ECAM display is dark in Cold & Dark unless AC_ESS (EWD) or DC_BAT (ground memos) is energized
  const alerts: EcamAlert[] = [];

  if (av.ewdPowered) {
    if (sys.faults.ENG1_FLAMEOUT) {
      alerts.push({
        id: 'ENG1_FAIL',
        level: 'WARNING',
        system: 'ENG',
        message: 'ENG 1 FAIL — THR LEVER 1 IDLE / ENG 1 MASTER OFF',
      });
    }
    if (sys.ecs.diffPsi > 8.4 || (!onGround && sys.ecs.cabinAltFt > 9550)) {
      alerts.push({
        id: 'CAB_PR_EXCESS',
        level: 'WARNING',
        system: 'CAB PR',
        message: 'EXCESS CAB ALT — CHECK PACKS 1+2 & PRESS MODE',
      });
    }

    if (sys.faults.GEN1_FAIL || (sys.propulsion.engines[0].phase === 'RUNNING' && !buses.AC1.energized)) {
      alerts.push({
        id: 'ELEC_GEN1',
        level: 'CAUTION',
        system: 'ELEC',
        message: 'GEN 1 FAULT — BUS TIE AUTO SUPPLIES AC1',
      });
    }
    if (sys.faults.GEN2_FAIL) {
      alerts.push({
        id: 'ELEC_GEN2',
        level: 'CAUTION',
        system: 'ELEC',
        message: 'GEN 2 FAULT — CHECK APU GEN OR BUS TIE',
      });
    }
    if (sys.electrical.emerGenActive) {
      alerts.push({
        id: 'ELEC_EMER',
        level: 'WARNING',
        system: 'ELEC',
        message: 'EMER CONFIG — RAT & EMER GEN ACTIVE · AC ESS SHED',
      });
    }
    if (sys.hydraulic.availGreen < 0.5 && buses.AC1.energized) {
      alerts.push({
        id: 'HYD_G_LO',
        level: 'CAUTION',
        system: 'HYD',
        message: 'HYD G RSVR LO PR — CHECK ENG 1 PUMP / PTU',
      });
    }
    if (sys.hydraulic.availBlue < 0.5 && buses.AC1.energized) {
      alerts.push({
        id: 'HYD_B_LO',
        level: 'CAUTION',
        system: 'HYD',
        message: 'HYD B ELEC PUMP LO PR — SLATS RATE LIMITED',
      });
    }
    if (sys.faults.PTU_FAULT) {
      alerts.push({
        id: 'HYD_PTU_FAULT',
        level: 'CAUTION',
        system: 'HYD',
        message: 'HYD PTU FAULT — G/Y CROSS-TRANSFER INHIBITED',
      });
    }
    if (sys.faults.ENG1_BLEED_LEAK) {
      alerts.push({
        id: 'AIR_BLEED_LEAK',
        level: 'CAUTION',
        system: 'AIR',
        message: 'AIR ENG 1 BLEED LEAK — ISOLATE ENG 1 BLEED',
      });
    }
    if (sys.faults.PACK1_FAULT) {
      alerts.push({
        id: 'AIR_PACK1',
        level: 'CAUTION',
        system: 'AIR',
        message: 'AIR PACK 1 FAULT — PACK 1 OFF',
      });
    }
    if (sys.faults.ADIRU1_FAULT || av.adiruAlignedCount < 2) {
      alerts.push({
        id: 'NAV_ADR1',
        level: 'CAUTION',
        system: 'NAV',
        message:
          av.adiruAlignedCount === 0
            ? 'NAV ALL ADR LOST — F/CTL DIRECT LAW'
            : 'NAV ADR 1 FAULT — CHECK ADIRU 1/2/3',
      });
    }
    if (sys.flightControls.activeLaw !== 'NORMAL') {
      alerts.push({
        id: 'FCTL_LAW',
        level: sys.flightControls.activeLaw === 'MECH_BACKUP' ? 'WARNING' : 'CAUTION',
        system: 'F/CTL',
        message: `F/CTL ${sys.flightControls.activeLaw} LAW (PROT LOST)`,
      });
    }
    if (sys.antiIce.icingSeverity > 0.25 && !sys.antiIce.wing) {
      alerts.push({
        id: 'ICE_DETECTED',
        level: 'CAUTION',
        system: 'ANTI ICE',
        message: 'ICE DETECTED — SELECT WING ANTI-ICE ON',
      });
    }
    if (sys.gearBrakes.overspeedCaution) {
      alerts.push({
        id: 'GEAR_OVERSPEED',
        level: 'CAUTION',
        system: 'L/G',
        message: 'L/G GEAR NOT UP / V_LE 280 KT EXCEEDED',
      });
    }
    if (
      (!sys.doors.fwdCabinClosed || !sys.doors.aftCabinClosed || !sys.doors.cargoClosed) &&
      (!onGround || sys.propulsion.engines.some((e) => e.phase === 'RUNNING'))
    ) {
      alerts.push({
        id: 'DOOR_NOT_CLOSED',
        level: 'CAUTION',
        system: 'DOOR',
        message: 'DOOR NOT CLOSED — CHECK CABIN & CARGO DOORS',
      });
    }
  }

  // Memos (only displayed when aircraft electrical DC_BAT or EWD is powered, plus EXT PWR AVAIL)
  if (sys.electrical.extPwrConnected) {
    alerts.push({
      id: 'MEMO_EXT_PWR',
      level: 'MEMO',
      system: 'ELEC',
      message: sys.electrical.extPwrOn ? 'EXT PWR ON' : 'EXT PWR AVAIL',
    });
  }
  if (av.ewdPowered || buses.DC_BAT.energized) {
    if (sys.apu.avail) {
      alerts.push({
        id: 'MEMO_APU',
        level: 'MEMO',
        system: 'APU',
        message: sys.apu.bleedValveOpen ? 'APU AVAIL · APU BLEED' : 'APU AVAIL',
      });
    }
    if (sys.gearBrakes.parkingBrakeOn && onGround) {
      alerts.push({
        id: 'MEMO_PARK_BRK',
        level: 'MEMO',
        system: 'BRAKES',
        message: 'PARK BRK ON',
      });
    }
    if (sys.antiIce.wing || sys.antiIce.eng1 || sys.antiIce.eng2) {
      alerts.push({
        id: 'MEMO_ANTI_ICE',
        level: 'MEMO',
        system: 'ANTI ICE',
        message: [
          sys.antiIce.wing ? 'WING A.ICE' : '',
          sys.antiIce.eng1 || sys.antiIce.eng2 ? 'ENG A.ICE' : '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
    if (sys.electrical.galleyShed) {
      alerts.push({
        id: 'MEMO_GALLEY_SHED',
        level: 'MEMO',
        system: 'ELEC',
        message: 'GALLEY SHED',
      });
    }
  }

  const order = { WARNING: 0, CAUTION: 1, MEMO: 2 } as const;
  alerts.sort((a, b) => order[a.level] - order[b.level]);

  const prevHadWarn = av.alerts.some((a) => a.level === 'WARNING');
  const prevHadCaut = av.alerts.some((a) => a.level === 'CAUTION');
  const hasWarn = av.ewdPowered && alerts.some((a) => a.level === 'WARNING');
  const hasCaut = av.ewdPowered && alerts.some((a) => a.level === 'CAUTION');

  if (!hasWarn) {
    av.masterWarningLatched = false;
  } else if (!prevHadWarn) {
    av.masterWarningLatched = true;
  }

  if (!hasCaut) {
    av.masterCautionLatched = false;
  } else if (!prevHadCaut) {
    av.masterCautionLatched = true;
  }

  av.alerts = alerts;
}
