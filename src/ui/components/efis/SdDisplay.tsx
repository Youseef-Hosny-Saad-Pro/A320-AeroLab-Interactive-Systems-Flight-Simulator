import type { AircraftState, SdPageId } from '../../../core/types/aircraft';
import { simStore } from '../../../state/SimStore';

const ECP_PAGES: SdPageId[] = [
  'ENG',
  'BLEED',
  'ELEC',
  'HYD',
  'FUEL',
  'FCTL',
  'COND',
  'DOOR',
];

interface SdDisplayProps {
  state: AircraftState;
}

export function SdDisplay({ state }: SdDisplayProps) {
  const sys = state.systems;
  const page = sys.avionics.fcu.sdPage;

  const setPage = (sdPage: SdPageId) => {
    simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { sdPage } });
  };

  return (
    <div
      className="flex h-[292px] flex-col justify-between rounded-lg border border-slate-700 bg-[#060a10] p-2 font-mono select-none"
      data-testid="sd-display"
      data-powered={sys.avionics.sdPowered ? 'true' : 'false'}
      data-sd-page={page}
    >
      {/* ECAM Control Panel (ECP) Page Selector */}
      <div className="grid grid-cols-8 gap-1 border-b border-slate-800 pb-1.5">
        {ECP_PAGES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPage(p)}
            aria-label={`ECAM SD ${p}`}
            className={`rounded py-0.5 text-center text-[9.5px] font-semibold transition-colors whitespace-nowrap ${
              page === p
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Live System Display Page Body */}
      {!sys.avionics.sdPowered ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="text-xs text-slate-500">ECAM SD · LOWER DU</div>
          <div className="mt-1 text-sm text-amber-400">DISPLAY UNPOWERED</div>
        </div>
      ) : (
        <div className="my-2 flex-1 overflow-y-auto rounded border border-slate-800 bg-[#0b111a] p-2.5 text-xs tabular-nums">
          <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1">
            <span className="font-bold text-white underline decoration-sky-500">
              {page} PAGE
            </span>
            <span className="text-[10px] text-emerald-400">SDAC 1+2 NORM</span>
          </div>

          {page === 'ENG' && (
            <div className="grid grid-cols-2 gap-3">
              {sys.propulsion.engines.map((eng) => (
                <div key={eng.id} className="space-y-1 rounded border border-slate-800 p-2">
                  <div className="text-sky-400">ENG {eng.id} SECONDARY</div>
                  <div>OIL PR: <span className="text-emerald-400">{Math.round(eng.oilPsi)} PSI</span></div>
                  <div>OIL TEMP: <span className="text-emerald-400">{Math.round(eng.oilTempC)}°C</span></div>
                  <div>START VLV: <span className="text-sky-300">{eng.starterValveOpen ? 'OPEN' : 'CLOSED'}</span></div>
                  <div>HP FUEL VLV: <span className="text-emerald-400">{eng.hpFuelValveOpen ? 'OPEN' : 'SHUT'}</span></div>
                </div>
              ))}
            </div>
          )}

          {page === 'ELEC' && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded border border-slate-800 p-2">
                <div>AC 1: <span className="text-emerald-400">{sys.electrical.buses.AC1.source} ({sys.electrical.buses.AC1.voltageV}V)</span></div>
                <div>AC 2: <span className="text-emerald-400">{sys.electrical.buses.AC2.source} ({sys.electrical.buses.AC2.voltageV}V)</span></div>
                <div>AC ESS: <span className="text-emerald-400">{sys.electrical.buses.AC_ESS.source}</span></div>
                <div>SHED: <span className={sys.electrical.buses.AC_ESS_SHED.energized ? 'text-emerald-400' : 'text-amber-400'}>{sys.electrical.buses.AC_ESS_SHED.energized ? 'NORM' : 'SHED'}</span></div>
              </div>
              <div className="rounded border border-slate-800 p-2">
                <div>GEN 1 LOAD: <span className="text-emerald-400">{Math.round(sys.electrical.gen1LoadPct)}%</span></div>
                <div>GEN 2 LOAD: <span className="text-emerald-400">{Math.round(sys.electrical.gen2LoadPct)}%</span></div>
                <div>BAT BUS: <span className="text-emerald-400">{sys.electrical.batVoltageV.toFixed(1)}V</span></div>
                <div>APU GEN: <span className="text-sky-400">{sys.apu.avail ? 'AVAIL' : 'OFF'}</span></div>
              </div>
            </div>
          )}

          {page === 'HYD' && (
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { name: 'GREEN', psi: sys.hydraulic.greenPsi, pump: sys.hydraulic.eng1PumpSwitch ? 'ENG 1' : 'OFF' },
                { name: 'BLUE', psi: sys.hydraulic.bluePsi, pump: sys.hydraulic.blueElecPumpSwitch ? 'ELEC' : 'OFF' },
                { name: 'YELLOW', psi: sys.hydraulic.yellowPsi, pump: sys.hydraulic.eng2PumpSwitch ? 'ENG 2' : 'OFF' },
              ].map((h) => (
                <div key={h.name} className="rounded border border-slate-800 p-2">
                  <div className="font-bold text-white">{h.name}</div>
                  <div className={h.psi > 2000 ? 'mt-1 text-sm font-bold text-emerald-400' : 'mt-1 text-sm font-bold text-amber-400'}>
                    {Math.round(h.psi)} PSI
                  </div>
                  <div className="mt-1 text-[10px] text-sky-400">PUMP {h.pump}</div>
                </div>
              ))}
              <div className="col-span-3 text-center text-[11px] text-sky-300">
                PTU STATUS: {sys.hydraulic.ptuActive}
              </div>
            </div>
          )}

          {page === 'BLEED' && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded border border-slate-800 p-2">
                <div>LEFT DUCT: <span className="text-emerald-400">{Math.round(sys.pneumatic.leftDuctPsi)} PSI / {Math.round(sys.pneumatic.leftDuctTempC)}°C</span></div>
                <div>RIGHT DUCT: <span className="text-emerald-400">{Math.round(sys.pneumatic.rightDuctPsi)} PSI / {Math.round(sys.pneumatic.rightDuctTempC)}°C</span></div>
                <div>X-BLEED: <span className="text-sky-400">{sys.pneumatic.xBleedMode} ({sys.pneumatic.xBleedOpen ? 'OPEN' : 'SHUT'})</span></div>
              </div>
              <div className="rounded border border-slate-800 p-2">
                <div>PACK 1: <span className={sys.ecs.pack1Active ? 'text-emerald-400' : 'text-amber-400'}>{sys.ecs.pack1Active ? 'ON' : 'OFF'} ({Math.round(sys.ecs.pack1OutletC)}°C)</span></div>
                <div>PACK 2: <span className={sys.ecs.pack2Active ? 'text-emerald-400' : 'text-amber-400'}>{sys.ecs.pack2Active ? 'ON' : 'OFF'} ({Math.round(sys.ecs.pack2OutletC)}°C)</span></div>
                <div>APU BLEED: <span className="text-sky-400">{sys.apu.bleedValveOpen ? 'OPEN' : 'SHUT'}</span></div>
              </div>
            </div>
          )}

          {page === 'FUEL' && (
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded border border-slate-800 p-2">
                <div className="text-slate-400">LEFT WING</div>
                <div className="text-emerald-400">{Math.round(state.massBalance.fuelWingLeftKg)} KG</div>
                <div className="text-[10px] text-sky-400">{Math.round(sys.fuel.leftManifoldPsi)} PSI</div>
              </div>
              <div className="rounded border border-slate-800 p-2">
                <div className="text-slate-400">CENTER</div>
                <div className="text-emerald-400">{Math.round(state.massBalance.fuelCenterKg)} KG</div>
                <div className="text-[10px] text-sky-400">X-FEED {sys.fuel.crossfeedOpen ? 'OPEN' : 'SHUT'}</div>
              </div>
              <div className="rounded border border-slate-800 p-2">
                <div className="text-slate-400">RIGHT WING</div>
                <div className="text-emerald-400">{Math.round(state.massBalance.fuelWingRightKg)} KG</div>
                <div className="text-[10px] text-sky-400">{Math.round(sys.fuel.rightManifoldPsi)} PSI</div>
              </div>
            </div>
          )}

          {page === 'FCTL' && (
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between">
                <span>ACTIVE LAW: <span className="font-bold text-emerald-400">{sys.flightControls.activeLaw}</span></span>
                <span className="text-sky-400">
                  ELAC {sys.flightControls.elac1Healthy ? '1' : '-'}/{sys.flightControls.elac2Healthy ? '2' : '-'} · SEC {sys.flightControls.sec1Healthy ? '1' : '-'}/{sys.flightControls.sec2Healthy ? '2' : '-'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>AIL L/R: <span className="text-emerald-400">{state.surfaces.aileronLeftDeg.toFixed(1)}° / {state.surfaces.aileronRightDeg.toFixed(1)}°</span></div>
                <div>ELEV: <span className="text-emerald-400">{state.surfaces.elevatorDeg.toFixed(1)}°</span></div>
                <div>RUDDER: <span className="text-emerald-400">{state.surfaces.rudderDeg.toFixed(1)}°</span></div>
                <div>SPD BRK: <span className="text-emerald-400">{Math.round(state.surfaces.spoilersFrac * 100)}%</span></div>
              </div>
            </div>
          )}

          {page === 'COND' && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded border border-slate-800 p-2">
                <div>CAB ALT: <span className="text-emerald-400">{Math.round(sys.ecs.cabinAltFt)} FT</span></div>
                <div>CAB V/S: <span className="text-emerald-400">{Math.round(sys.ecs.cabinVsFpm)} FPM</span></div>
              </div>
              <div className="rounded border border-slate-800 p-2">
                <div>DIFF PRESS: <span className="text-emerald-400">{sys.ecs.diffPsi.toFixed(2)} PSI</span></div>
                <div>OUTFLOW VLV: <span className="text-sky-400">{Math.round(sys.ecs.outflowOpenFrac * 100)}%</span></div>
              </div>
            </div>
          )}

          {page === 'DOOR' && (
            <div className="space-y-1.5 text-[11px]">
              <div>
                FWD CABIN:{' '}
                <span className={sys.doors.fwdCabinClosed ? 'text-emerald-400' : 'text-amber-400'}>
                  {sys.doors.fwdCabinClosed ? 'CLOSED' : 'OPEN'} · {sys.doors.slidesArmed ? 'ARMED' : 'DISARMED'}
                </span>
              </div>
              <div>
                AFT CABIN:{' '}
                <span className={sys.doors.aftCabinClosed ? 'text-emerald-400' : 'text-amber-400'}>
                  {sys.doors.aftCabinClosed ? 'CLOSED' : 'OPEN'} · {sys.doors.slidesArmed ? 'ARMED' : 'DISARMED'}
                </span>
              </div>
              <div>
                CARGO DOORS:{' '}
                <span className={sys.doors.cargoClosed ? 'text-emerald-400' : 'text-amber-400'}>
                  {sys.doors.cargoClosed ? 'CLOSED · LOCKED' : 'UNLOCKED / OPEN'}
                </span>
              </div>
              <div>
                CREW OXY PRESSURE:{' '}
                <span className="text-emerald-400">{Math.round(sys.doors.crewOxygenPsi)} PSI</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Permanent Lower SD Footer (Compressible TAT / SAT / GW) */}
      <div className="flex items-center justify-between border-t border-slate-800 pt-1 text-[10px] text-emerald-400 tabular-nums">
        <span>
          TAT {Math.round(state.atmosphere.temperatureK * (1 + 0.196 * state.kinematics.mach * state.kinematics.mach) - 273.15)}°C
        </span>
        <span>GW {Math.round(state.massBalance.totalMassKg)} KG</span>
        <span>SAT {Math.round(state.atmosphere.temperatureC)}°C</span>
      </div>
    </div>
  );
}
