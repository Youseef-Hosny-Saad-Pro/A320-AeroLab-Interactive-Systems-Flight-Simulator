import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  ShieldAlert,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  AircraftState,
  FaultId,
  ThrustDetent,
} from '../../core/types/aircraft';
import { simStore } from '../../state/SimStore';
import {
  ElectricalBusSchematic,
  MasterDependencyDiagram,
} from '../components/SystemsSchematics';

type SystemsTabId =
  | 'master'
  | 'electrical'
  | 'fuel-air'
  | 'propulsion'
  | 'hyd-fbw';

const TABS: Array<{ id: SystemsTabId; label: string }> = [
  { id: 'master', label: 'Master & ECAM' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'fuel-air', label: 'Fuel, Bleed & ECS' },
  { id: 'propulsion', label: 'Propulsion (CFM56)' },
  { id: 'hyd-fbw', label: 'Hydraulics, FBW & Gear' },
];

const FAULT_CATALOG: Array<{ id: FaultId; label: string; impact: string }> = [
  { id: 'GEN1_FAIL', label: 'GEN 1 Fail', impact: 'BTC ties GEN 2 to AC1' },
  { id: 'GEN2_FAIL', label: 'GEN 2 Fail', impact: 'Single/dual AC loss' },
  { id: 'GREEN_EDP_FAIL', label: 'Green EDP Fail', impact: 'PTU Y->G compensates' },
  { id: 'BLUE_PUMP_FAIL', label: 'Blue Pump Fail', impact: 'Slats/Blue lost (RAT ok)' },
  { id: 'PTU_FAULT', label: 'PTU Fault', impact: 'Blocks G/Y cross-transfer' },
  { id: 'ENG1_FLAMEOUT', label: 'ENG 1 Flameout', impact: 'Asymmetric thrust & loss' },
  { id: 'ENG1_BLEED_LEAK', label: 'ENG 1 Bleed Leak', impact: 'Left duct drops to 0 psi' },
  { id: 'PACK1_FAULT', label: 'Pack 1 Fault', impact: 'Pack 2 carries cabin press' },
  { id: 'ADIRU1_FAULT', label: 'ADIRU 1 Fault', impact: 'Nav redundancy degraded' },
];

function SwitchButton({
  label,
  active,
  stateText,
  onClick,
  tone = 'emerald',
}: {
  label: string;
  active: boolean;
  stateText: string;
  onClick: () => void;
  tone?: 'emerald' | 'sky' | 'amber' | 'rose';
}) {
  const activeStyle =
    tone === 'rose'
      ? 'border-rose-500/70 bg-rose-950/50 text-rose-200'
      : tone === 'amber'
        ? 'border-amber-500/70 bg-amber-950/40 text-amber-200'
        : tone === 'sky'
          ? 'border-sky-500/70 bg-sky-950/50 text-sky-200'
          : 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
        active
          ? activeStyle
          : 'border-slate-700 bg-[#0b111a] text-slate-300 hover:border-slate-500'
      }`}
    >
      <span className="text-xs font-semibold text-white whitespace-nowrap">
        {label}
      </span>
      <span className="mt-1 font-mono text-[11px] tabular-nums">
        {stateText}
      </span>
    </button>
  );
}

export function SystemsLabWorkspace({ state }: { state: AircraftState }) {
  const [tab, setTab] = useState<SystemsTabId>('master');
  const sys = state.systems;
  const activeFaultCount = Object.values(sys.faults).filter(Boolean).length;

  const powerUpExternal = () => {
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwrConnect', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: true });
  };

  const prepareApuAndBleed = () => {
    powerUpExternal();
    simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft1', value: true });
    simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft2', value: true });
    simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight1', value: true });
    simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight2', value: true });
    simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'master', value: true });
    simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'start', value: true });
    simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'apuBleed', value: true });
  };

  const checklistItems = [
    {
      label: 'BAT 1 + 2 & DC BAT Bus',
      done: sys.electrical.bat1On && sys.electrical.bat2On && sys.electrical.buses.DC_BAT.energized,
    },
    {
      label: 'AC1 / AC2 Energized (EXT or GEN)',
      done: sys.electrical.buses.AC1.energized && sys.electrical.buses.AC2.energized,
    },
    {
      label: 'ADIRU 1/2/3 Aligned',
      done: sys.avionics.adiruAlignedCount >= 2,
    },
    {
      label: 'Fuel Wing Pumps Active',
      done: sys.fuel.leftManifoldPsi >= 18 && sys.fuel.rightManifoldPsi >= 18,
    },
    {
      label: 'APU Running & Bleed Pressure >= 24 psi',
      done:
        (sys.apu.avail && sys.pneumatic.rightDuctPsi >= 24) ||
        (sys.propulsion.engines[0].phase === 'RUNNING' &&
          sys.propulsion.engines[1].phase === 'RUNNING'),
    },
    {
      label: 'ENG 2 & ENG 1 Running (Hyd G/B/Y 3000 psi)',
      done:
        sys.propulsion.engines[0].phase === 'RUNNING' &&
        sys.propulsion.engines[1].phase === 'RUNNING' &&
        sys.hydraulic.availGreen > 0.5 &&
        sys.hydraulic.availYellow > 0.5,
    },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-6">
      {/* Workspace Header & Quick Procedure Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#121b29] px-5 py-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-white">
            A320-214 Aircraft Systems Lab
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>9 Coupled Subsystems</span>
            <span aria-hidden="true">·</span>
            <span>FBW Law: {sys.flightControls.activeLaw}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeFaultCount} Active Fault{activeFaultCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={powerUpExternal}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-sky-500 whitespace-nowrap shrink-0"
          >
            1. Power BAT + EXT PWR
          </button>
          <button
            type="button"
            onClick={prepareApuAndBleed}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-sky-500 whitespace-nowrap shrink-0"
          >
            2. Start APU & Bleed
          </button>
          <button
            type="button"
            onClick={() =>
              simStore.dispatch({ type: 'LOAD_SCENARIO', scenarioId: 'takeoff-hold-rwy' })
            }
            className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            3. Ready for Takeoff
          </button>
        </div>
      </section>

      {/* Sub-Tab Selector */}
      <div
        role="tablist"
        aria-label="Aircraft System Panels"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#121b29] p-1.5"
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Main 2-Zone Workbench Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
        {/* Left Interactive Schematic + Overhead Controls */}
        <div className="space-y-4">
          {tab === 'master' && (
            <>
              <MasterDependencyDiagram state={state} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#121b29] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Zap className="h-3.5 w-3.5 text-sky-400" />
                    <span>AC ESS / DC ESS</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    {sys.electrical.buses.AC_ESS.energized ? '115V' : '0V'} /{' '}
                    {sys.electrical.buses.DC_ESS.energized ? '28V' : '0V'}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Source: {sys.electrical.buses.AC_ESS.source}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#121b29] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    <span>CFM56 Thrust</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    {sys.propulsion.totalThrustKn.toFixed(1)} kN
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    N1 {sys.propulsion.engines[0].n1Pct.toFixed(1)} /{' '}
                    {sys.propulsion.engines[1].n1Pct.toFixed(1)}%
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#121b29] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Droplets className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Hydraulics G / B / Y</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    {Math.round(sys.hydraulic.greenPsi)} /{' '}
                    {Math.round(sys.hydraulic.bluePsi)} /{' '}
                    {Math.round(sys.hydraulic.yellowPsi)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    PTU: {sys.hydraulic.ptuActive}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#121b29] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Wind className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Cabin Alt / ΔP</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    {Math.round(sys.ecs.cabinAltFt)} ft
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    ΔP {sys.ecs.diffPsi.toFixed(2)} psi
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'electrical' && (
            <>
              <ElectricalBusSchematic state={state} />
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <h2 className="font-display text-sm font-semibold text-white">
                  Overhead ELEC Control Panel
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                  <SwitchButton
                    label="BAT 1"
                    active={sys.electrical.bat1On}
                    stateText={sys.electrical.bat1On ? `ON · ${sys.electrical.bat1SocPct.toFixed(0)}%` : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1' })}
                  />
                  <SwitchButton
                    label="BAT 2"
                    active={sys.electrical.bat2On}
                    stateText={sys.electrical.bat2On ? `ON · ${sys.electrical.bat2SocPct.toFixed(0)}%` : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2' })}
                  />
                  <SwitchButton
                    label="EXT PWR"
                    active={sys.electrical.extPwrOn}
                    tone="sky"
                    stateText={
                      sys.electrical.extPwrOn
                        ? 'ON'
                        : sys.electrical.extPwrConnected
                          ? 'AVAIL'
                          : 'DISC'
                    }
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr' })}
                  />
                  <SwitchButton
                    label="APU GEN"
                    active={sys.electrical.apuGenOn && sys.apu.avail}
                    stateText={sys.electrical.apuGenOn ? (sys.apu.avail ? 'ON' : 'ARMED') : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'apuGen' })}
                  />
                  <SwitchButton
                    label="BUS TIE"
                    active={sys.electrical.busTieAuto}
                    stateText={sys.electrical.busTieAuto ? 'AUTO' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'busTieAuto' })}
                  />
                  <SwitchButton
                    label="GEN 1"
                    active={sys.electrical.gen1On && !sys.faults.GEN1_FAIL}
                    tone={sys.faults.GEN1_FAIL ? 'rose' : 'emerald'}
                    stateText={sys.faults.GEN1_FAIL ? 'FAULT' : sys.electrical.gen1On ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'gen1' })}
                  />
                  <SwitchButton
                    label="GEN 2"
                    active={sys.electrical.gen2On && !sys.faults.GEN2_FAIL}
                    tone={sys.faults.GEN2_FAIL ? 'rose' : 'emerald'}
                    stateText={sys.electrical.gen2On ? (sys.faults.GEN2_FAIL ? 'FAULT' : 'ON') : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'gen2' })}
                  />
                  <SwitchButton
                    label="AC ESS FEED"
                    active={sys.electrical.acEssFeedAlt}
                    tone="amber"
                    stateText={sys.electrical.acEssFeedAlt ? 'ALTN (AC2)' : 'NORM (AC1)'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'acEssFeedAlt' })}
                  />
                  <SwitchButton
                    label="RAT MAN ON"
                    active={sys.electrical.ratDeployed}
                    tone="amber"
                    stateText={sys.electrical.ratDeployed ? 'DEPLOYED' : 'STOWED'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'ratManual' })}
                  />
                  <SwitchButton
                    label="GND CART"
                    active={sys.electrical.extPwrConnected}
                    tone="sky"
                    stateText={sys.electrical.extPwrConnected ? 'PLUGGED' : 'REMOVED'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwrConnect' })}
                  />
                </div>
              </section>
            </>
          )}

          {tab === 'fuel-air' && (
            <div className="space-y-4">
              {/* APU & Bleed */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    APU & Pneumatic Bleed Manifold
                  </h2>
                  <div className="font-mono text-xs text-slate-300 tabular-nums">
                    APU: {sys.apu.phase} · {sys.apu.rpmPct.toFixed(0)}% RPM · {Math.round(sys.apu.egtC)}°C ·
                    Ducts L {Math.round(sys.pneumatic.leftDuctPsi)} / R {Math.round(sys.pneumatic.rightDuctPsi)} psi
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SwitchButton
                    label="APU MASTER"
                    active={sys.apu.masterSwitch}
                    stateText={sys.apu.masterSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'master' })}
                  />
                  <SwitchButton
                    label="APU START"
                    active={sys.apu.avail || sys.apu.startSwitch}
                    tone="sky"
                    stateText={sys.apu.avail ? 'AVAIL' : sys.apu.startSwitch ? 'STARTING' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'start' })}
                  />
                  <SwitchButton
                    label="APU BLEED"
                    active={sys.pneumatic.apuBleedSwitch}
                    stateText={sys.apu.bleedValveOpen ? 'OPEN' : sys.pneumatic.apuBleedSwitch ? 'ARMED' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'apuBleed' })}
                  />
                  <SwitchButton
                    label="GND HP AIR"
                    active={sys.pneumatic.groundAirConnected}
                    tone="sky"
                    stateText={sys.pneumatic.groundAirConnected ? '42 PSI ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'groundAir' })}
                  />
                  <SwitchButton
                    label="ENG 1 BLEED"
                    active={sys.pneumatic.eng1BleedSwitch && !sys.faults.ENG1_BLEED_LEAK}
                    tone={sys.faults.ENG1_BLEED_LEAK ? 'rose' : 'emerald'}
                    stateText={sys.faults.ENG1_BLEED_LEAK ? 'LEAK FAULT' : sys.pneumatic.eng1BleedSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng1Bleed' })}
                  />
                  <SwitchButton
                    label="ENG 2 BLEED"
                    active={sys.pneumatic.eng2BleedSwitch}
                    stateText={sys.pneumatic.eng2BleedSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'eng2Bleed' })}
                  />
                  <SwitchButton
                    label="X-BLEED MODE"
                    active={sys.pneumatic.xBleedOpen}
                    tone="sky"
                    stateText={`${sys.pneumatic.xBleedMode} (${sys.pneumatic.xBleedOpen ? 'OPEN' : 'SHUT'})`}
                    onClick={() => {
                      const next =
                        sys.pneumatic.xBleedMode === 'AUTO'
                          ? 'OPEN'
                          : sys.pneumatic.xBleedMode === 'OPEN'
                            ? 'SHUT'
                            : 'AUTO';
                      simStore.dispatch({ type: 'SYS_PNEU_SWITCH', target: 'xBleed', value: next });
                    }}
                  />
                  <SwitchButton
                    label="PACK 1 / PACK 2"
                    active={sys.ecs.pack1Active || sys.ecs.pack2Active}
                    tone={sys.faults.PACK1_FAULT ? 'amber' : 'emerald'}
                    stateText={`P1:${sys.ecs.pack1Active ? 'ON' : 'OFF'} P2:${sys.ecs.pack2Active ? 'ON' : 'OFF'}`}
                    onClick={() => simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pack1' })}
                  />
                </div>
              </section>

              {/* Fuel Tanks & Pumps */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Fuel Tanks & Manifold Feeds
                  </h2>
                  <div className="font-mono text-xs text-slate-300 tabular-nums">
                    L: {Math.round(state.massBalance.fuelWingLeftKg)} kg ({sys.fuel.leftManifoldPsi} psi) ·
                    CTR: {Math.round(state.massBalance.fuelCenterKg)} kg ·
                    R: {Math.round(state.massBalance.fuelWingRightKg)} kg ({sys.fuel.rightManifoldPsi} psi)
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SwitchButton
                    label="L TK PUMPS 1+2"
                    active={sys.fuel.pumpLeft1 && sys.fuel.pumpLeft2}
                    stateText={sys.fuel.pumpLeft1 ? 'ON' : 'OFF'}
                    onClick={() => {
                      const next = !(sys.fuel.pumpLeft1 && sys.fuel.pumpLeft2);
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft1', value: next });
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpLeft2', value: next });
                    }}
                  />
                  <SwitchButton
                    label="CTR TK PUMPS 1+2"
                    active={sys.fuel.pumpCenter1 && sys.fuel.pumpCenter2}
                    stateText={sys.fuel.pumpCenter1 ? 'ON' : 'OFF'}
                    onClick={() => {
                      const next = !(sys.fuel.pumpCenter1 && sys.fuel.pumpCenter2);
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpCenter1', value: next });
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpCenter2', value: next });
                    }}
                  />
                  <SwitchButton
                    label="R TK PUMPS 1+2"
                    active={sys.fuel.pumpRight1 && sys.fuel.pumpRight2}
                    stateText={sys.fuel.pumpRight1 ? 'ON' : 'OFF'}
                    onClick={() => {
                      const next = !(sys.fuel.pumpRight1 && sys.fuel.pumpRight2);
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight1', value: next });
                      simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'pumpRight2', value: next });
                    }}
                  />
                  <SwitchButton
                    label="CROSSFEED"
                    active={sys.fuel.crossfeedOpen}
                    tone="amber"
                    stateText={sys.fuel.crossfeedOpen ? 'OPEN' : 'SHUT'}
                    onClick={() => simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: 'crossfeed' })}
                  />
                </div>
              </section>

              {/* ECS Cabin Pressurization */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    ECS & Cabin Pressurization
                  </h2>
                  <div className="font-mono text-xs text-slate-300 tabular-nums">
                    CAB ALT: {Math.round(sys.ecs.cabinAltFt)} ft · V/S: {Math.round(sys.ecs.cabinVsFpm)} fpm ·
                    ΔP: {sys.ecs.diffPsi.toFixed(2)} psi · Outflow {Math.round(sys.ecs.outflowOpenFrac * 100)}%
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SwitchButton
                    label="PACK 1"
                    active={sys.ecs.pack1Switch && !sys.faults.PACK1_FAULT}
                    tone={sys.faults.PACK1_FAULT ? 'rose' : 'emerald'}
                    stateText={sys.faults.PACK1_FAULT ? 'FAULT' : sys.ecs.pack1Switch ? `ON · ${Math.round(sys.ecs.pack1OutletC)}°C` : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pack1' })}
                  />
                  <SwitchButton
                    label="PACK 2"
                    active={sys.ecs.pack2Switch}
                    stateText={sys.ecs.pack2Switch ? `ON · ${Math.round(sys.ecs.pack2OutletC)}°C` : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pack2' })}
                  />
                  <SwitchButton
                    label="PACK FLOW"
                    active={sys.ecs.packFlow !== 'LO'}
                    tone="sky"
                    stateText={sys.ecs.packFlow}
                    onClick={() => {
                      const next =
                        sys.ecs.packFlow === 'LO'
                          ? 'NORM'
                          : sys.ecs.packFlow === 'NORM'
                            ? 'HI'
                            : 'LO';
                      simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'packFlow', value: next });
                    }}
                  />
                  <SwitchButton
                    label="PRESS MODE"
                    active={sys.ecs.pressModeAuto}
                    stateText={sys.ecs.pressModeAuto ? 'AUTO' : 'MANUAL'}
                    onClick={() => simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pressAuto' })}
                  />
                </div>
              </section>
            </div>
          )}

          {tab === 'propulsion' && (
            <div className="space-y-4">
              {/* Engine Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {sys.propulsion.engines.map((eng, idx) => (
                  <section
                    key={eng.id}
                    className="rounded-xl border border-slate-800 bg-[#121b29] p-4"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-white">
                          Engine {eng.id} · CFM56-5B4/3
                        </h2>
                        <div className="text-xs text-slate-400">
                          Phase: {eng.phase} · Starter Valve:{' '}
                          {eng.starterValveOpen ? 'OPEN' : 'CLOSED'} · HP Fuel:{' '}
                          {eng.hpFuelValveOpen ? 'OPEN' : 'SHUT'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          simStore.dispatch({
                            type: 'SYS_PROP_CONTROL',
                            engineIndex: idx as 0 | 1,
                            masterOn: !eng.masterOn,
                          })
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                          eng.masterOn
                            ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200'
                            : 'border-slate-700 bg-[#0b111a] text-slate-300'
                        }`}
                      >
                        MASTER {eng.masterOn ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-3 font-mono tabular-nums">
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">N1 %</div>
                        <div className="mt-0.5 text-lg font-semibold text-emerald-400">
                          {eng.n1Pct.toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">EGT °C</div>
                        <div
                          className={`mt-0.5 text-lg font-semibold ${
                            eng.egtC > 850 ? 'text-amber-400' : 'text-white'
                          }`}
                        >
                          {Math.round(eng.egtC)}°C
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">N2 %</div>
                        <div className="mt-0.5 text-lg font-semibold text-sky-400">
                          {eng.n2Pct.toFixed(1)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">Fuel Flow</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-100">
                          {eng.fuelFlowKgSec.toFixed(3)} kg/s
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">Net Thrust</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-100">
                          {eng.thrustKn.toFixed(1)} kN
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0b111a] p-2.5">
                        <div className="text-[11px] text-slate-400">Oil Press</div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-100">
                          {Math.round(eng.oilPsi)} psi
                        </div>
                      </div>
                    </div>
                  </section>
                ))}
              </div>

              {/* Engine Start Mode & Thrust Lever Quadrant */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-300">
                      ENG MODE Selector
                    </div>
                    <div className="mt-2 flex items-center gap-1 rounded-lg bg-[#0b111a] p-1">
                      {(['CRANK', 'NORM', 'IGN_START'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            simStore.dispatch({ type: 'SYS_PROP_CONTROL', modeSelector: m })
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            sys.propulsion.modeSelector === m
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m.replace('_', '/')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300">
                      Thrust Lever Detents (Both Engines)
                    </div>
                    <div className="mt-2 flex items-center gap-1 rounded-lg bg-[#0b111a] p-1">
                      {(['REV', 'IDLE', 'CL', 'FLX', 'TOGA'] as ThrustDetent[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            simStore.dispatch({ type: 'SYS_PROP_CONTROL', detent: d })
                          }
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            sys.propulsion.engines[0].detent === d
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Fine Thrust Lever Angle (TLA)</span>
                    <span className="font-mono tabular-nums">
                      {(sys.propulsion.engines[0].tla * 100).toFixed(0)}% ({sys.propulsion.engines[0].detent})
                    </span>
                  </div>
                  <input
                    aria-label="Thrust Lever Angle"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(sys.propulsion.engines[0].tla * 100)}
                    onChange={(e) =>
                      simStore.dispatch({
                        type: 'SYS_PROP_CONTROL',
                        tla: Number(e.target.value) / 100,
                      })
                    }
                    className="mt-1.5 w-full accent-sky-500"
                  />
                </div>
              </section>
            </div>
          )}

          {tab === 'hyd-fbw' && (
            <div className="space-y-4">
              {/* Hydraulics G / B / Y */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Hydraulic Loops (Green / Blue / Yellow) & PTU
                  </h2>
                  <span className="font-mono text-xs text-slate-300">
                    PTU: {sys.hydraulic.ptuActive}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-3">
                    <div className="text-xs font-semibold text-emerald-400">
                      GREEN (ENG 1 EDP + PTU)
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                      {Math.round(sys.hydraulic.greenPsi)} psi
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Gear · Flaps/Slats · Normal Brakes
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-3">
                    <div className="text-xs font-semibold text-sky-400">
                      BLUE (AC1 ELEC + RAT)
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                      {Math.round(sys.hydraulic.bluePsi)} psi
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      EMER GEN · Slats · Primary Pitch/Roll
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-3">
                    <div className="text-xs font-semibold text-amber-400">
                      YELLOW (ENG 2 EDP + ELEC + PTU)
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                      {Math.round(sys.hydraulic.yellowPsi)} psi
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Flaps · Alt Brakes · Nosewheel Steering
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <SwitchButton
                    label="ENG 1 PUMP"
                    active={sys.hydraulic.eng1PumpSwitch}
                    stateText={sys.hydraulic.eng1PumpSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_HYD_SWITCH', target: 'eng1Pump' })}
                  />
                  <SwitchButton
                    label="BLUE ELEC"
                    active={sys.hydraulic.blueElecPumpSwitch}
                    tone="sky"
                    stateText={sys.hydraulic.blueElecPumpSwitch ? 'AUTO' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_HYD_SWITCH', target: 'blueElec' })}
                  />
                  <SwitchButton
                    label="PTU"
                    active={sys.hydraulic.ptuAuto}
                    stateText={sys.hydraulic.ptuAuto ? `AUTO (${sys.hydraulic.ptuActive})` : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_HYD_SWITCH', target: 'ptuAuto' })}
                  />
                  <SwitchButton
                    label="ENG 2 PUMP"
                    active={sys.hydraulic.eng2PumpSwitch}
                    stateText={sys.hydraulic.eng2PumpSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_HYD_SWITCH', target: 'eng2Pump' })}
                  />
                  <SwitchButton
                    label="YELLOW ELEC"
                    active={sys.hydraulic.yellowElecPumpSwitch}
                    tone="amber"
                    stateText={sys.hydraulic.yellowElecPumpSwitch ? 'ON' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_HYD_SWITCH', target: 'yellowElec' })}
                  />
                </div>
              </section>

              {/* Flight Control Computers & Gear */}
              <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Fly-By-Wire Computers & Landing Gear / Brakes
                  </h2>
                  <span className="font-mono text-xs font-semibold text-sky-400">
                    Active Law: {sys.flightControls.activeLaw}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                  {(
                    [
                      ['elac1', 'ELAC 1', sys.flightControls.elac1On, sys.flightControls.elac1Healthy],
                      ['elac2', 'ELAC 2', sys.flightControls.elac2On, sys.flightControls.elac2Healthy],
                      ['sec1', 'SEC 1', sys.flightControls.sec1On, sys.flightControls.sec1Healthy],
                      ['sec2', 'SEC 2', sys.flightControls.sec2On, sys.flightControls.sec2Healthy],
                      ['sec3', 'SEC 3', sys.flightControls.sec3On, sys.flightControls.sec3Healthy],
                      ['fac1', 'FAC 1', sys.flightControls.fac1On, sys.flightControls.fac1Healthy],
                      ['fac2', 'FAC 2', sys.flightControls.fac2On, sys.flightControls.fac2Healthy],
                    ] as const
                  ).map(([key, label, on, healthy]) => (
                    <SwitchButton
                      key={key}
                      label={label}
                      active={on && healthy}
                      tone={!on ? 'amber' : healthy ? 'emerald' : 'rose'}
                      stateText={!on ? 'OFF' : healthy ? 'HEALTHY' : 'NO PWR'}
                      onClick={() =>
                        simStore.dispatch({ type: 'SYS_FCTL_COMPUTER', computer: key })
                      }
                    />
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SwitchButton
                    label="GEAR LEVER"
                    active={sys.gearBrakes.gearLeverDown}
                    stateText={sys.gearBrakes.gearLeverDown ? 'DOWN' : 'UP'}
                    onClick={() => simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'gearLeverDown' })}
                  />
                  <SwitchButton
                    label="PARK BRAKE"
                    active={sys.gearBrakes.parkingBrakeOn}
                    tone="amber"
                    stateText={sys.gearBrakes.parkingBrakeOn ? 'SET' : 'RELEASED'}
                    onClick={() => simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'parkingBrake' })}
                  />
                  <SwitchButton
                    label="A/SKID & NWS"
                    active={sys.gearBrakes.antiSkidSwitchOn}
                    stateText={sys.gearBrakes.antiSkidActive ? 'ON (ACTIVE)' : sys.gearBrakes.antiSkidSwitchOn ? 'ARMED' : 'OFF'}
                    onClick={() => simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'antiSkid' })}
                  />
                  <SwitchButton
                    label="AUTOBRAKE"
                    active={sys.gearBrakes.autobrake !== 'OFF'}
                    tone="sky"
                    stateText={sys.gearBrakes.autobrake}
                    onClick={() => {
                      const order = ['OFF', 'LO', 'MED', 'MAX'] as const;
                      const next = order[(order.indexOf(sys.gearBrakes.autobrake) + 1) % 4];
                      simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'autobrake', value: next });
                    }}
                  />
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Right Dock: Prioritized ECAM + Checklist + 9-Fault Matrix */}
        <aside className="space-y-4">
          {/* ECAM E/WD Alert Queue */}
          <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="font-display text-sm font-semibold text-white">
                ECAM Alerts & Memos
              </h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {sys.avionics.alerts.length} Active
              </span>
            </div>
            <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
              {sys.avionics.alerts.length === 0 ? (
                <div className="text-xs text-slate-400">
                  No active warnings, cautions, or memos.
                </div>
              ) : (
                sys.avionics.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      alert.level === 'WARNING'
                        ? 'border-rose-500/60 bg-rose-950/40 text-rose-200'
                        : alert.level === 'CAUTION'
                          ? 'border-amber-500/60 bg-amber-950/30 text-amber-200'
                          : 'border-emerald-600/40 bg-emerald-950/20 text-emerald-300'
                    }`}
                  >
                    {alert.level === 'WARNING' ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    ) : alert.level === 'CAUTION' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Gauge className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    )}
                    <div>
                      <span className="font-mono font-semibold">
                        [{alert.level} · {alert.system}]
                      </span>{' '}
                      <span>{alert.message}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Cold & Dark Startup Checklist */}
          <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <h2 className="font-display text-sm font-semibold text-white">
              Startup Causal Sequence
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              {checklistItems.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      item.done ? 'text-emerald-400' : 'text-slate-600'
                    }`}
                  />
                  <span className={item.done ? 'text-slate-100' : 'text-slate-400'}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 9-Fault Injection Matrix */}
          <section className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="font-display text-sm font-semibold text-white">
                Fault Injection Matrix
              </h2>
              {activeFaultCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    for (const f of FAULT_CATALOG) {
                      if (sys.faults[f.id]) {
                        simStore.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: f.id, active: false });
                      }
                    }
                  }}
                  className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Clear All
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-1.5">
              {FAULT_CATALOG.map((f) => {
                const on = sys.faults[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => simStore.dispatch({ type: 'SYS_TOGGLE_FAULT', fault: f.id })}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      on
                        ? 'border-rose-500/70 bg-rose-950/50 text-rose-200'
                        : 'border-slate-800 bg-[#0b111a] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-white">{f.label}</div>
                      <div className="text-[11px] text-slate-400">{f.impact}</div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold whitespace-nowrap shrink-0">
                      {on ? 'FAULT ACTIVE' : 'NOMINAL'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
