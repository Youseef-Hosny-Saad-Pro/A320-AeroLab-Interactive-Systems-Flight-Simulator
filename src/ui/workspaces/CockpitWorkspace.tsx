import { useEffect, useState, type PointerEvent } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { cockpitAudio } from '../../audio/CockpitAudioEngine';
import type {
  AircraftState,
  CockpitCameraId,
  FlapConfigId,
  NdMode,
  NdRangeNm,
  ScenarioId,
  ThrustDetent,
} from '../../core/types/aircraft';
import { COCKPIT_CONTROL_KNOWLEDGE } from '../../sim/cockpitKnowledge';
import { simStore } from '../../state/SimStore';
import type { CockpitControlId } from '../../viz3d/A320CockpitRig';
import { CockpitViewport } from '../components/CockpitViewport';
import { EwdDisplay } from '../components/efis/EwdDisplay';
import { NdDisplay } from '../components/efis/NdDisplay';
import { PfdDisplay } from '../components/efis/PfdDisplay';
import { SdDisplay } from '../components/efis/SdDisplay';

type CockpitLayoutMode = 'split' | 'efis' | '3d';

const CAMERA_TABS: Array<{ id: CockpitCameraId; label: string }> = [
  { id: 'capt-eye', label: 'Capt Eye' },
  { id: 'mip', label: 'Main Panel' },
  { id: 'fcu', label: 'Glareshield FCU' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'pedestal', label: 'Pedestal' },
];

const ND_MODES: Array<{ id: NdMode; label: string }> = [
  { id: 'ROSE_NAV', label: 'ROSE' },
  { id: 'ARC', label: 'ARC' },
  { id: 'PLAN', label: 'PLAN' },
  { id: 'VOR', label: 'VOR' },
];

const ND_RANGES: NdRangeNm[] = [10, 20, 40, 80, 160, 320];
const FLAP_STEPS: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];
const DETENT_STEPS: ThrustDetent[] = ['REV', 'IDLE', 'CL', 'FLX', 'TOGA'];

interface CockpitWorkspaceProps {
  state: AircraftState;
  onOpenAeroLab?: () => void;
  onOpenTraining?: () => void;
}

export function CockpitWorkspace({
  state,
  onOpenAeroLab,
  onOpenTraining,
}: CockpitWorkspaceProps) {
  const [cameraPreset, setCameraPreset] = useState<CockpitCameraId>('capt-eye');
  const [layoutMode, setLayoutMode] = useState<CockpitLayoutMode>('split');
  const [inspectedControl, setInspectedControl] = useState<CockpitControlId>('ovhd-bat1');
  const [showOvhdDrawer, setShowOvhdDrawer] = useState(false);
  const [audioOn, setAudioOn] = useState(() => cockpitAudio.isEnabled());

  useEffect(() => cockpitAudio.subscribe(setAudioOn), []);

  const sys = state.systems;
  const fcu = sys.avionics.fcu;
  const stick = sys.flightControls.sidestick;
  const eng1 = sys.propulsion.engines[0];
  const eng2 = sys.propulsion.engines[1];
  const acEss = sys.electrical.buses.AC_ESS.energized;
  const activeKnowledge = COCKPIT_CONTROL_KNOWLEDGE[inspectedControl];

  const patchFcu = (patch: Partial<typeof fcu>) => {
    simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch });
  };

  const loadScenario = (scenarioId: ScenarioId) => {
    simStore.dispatch({ type: 'LOAD_SCENARIO', scenarioId });
  };

  const powerExternalAndAlign = () => {
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwrConnect', value: true });
    simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: true });
    simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: true });
  };

  const handleStickPadPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const normY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    simStore.dispatch({
      type: 'COCKPIT_SIDESTICK',
      roll: Math.max(-1, Math.min(1, Number(normX.toFixed(2)))),
      pitch: Math.max(-1, Math.min(1, Number((-normY).toFixed(2)))),
    });
  };

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-2.5 p-3"
      data-testid="cockpit-workspace"
    >
      {/* Top Flight Deck Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#121b29] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'split', label: 'Split 3D + EFIS' },
              { id: 'efis', label: 'EFIS Suite' },
              { id: '3d', label: '3D Deck' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setLayoutMode(mode.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                layoutMode === mode.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
              }`}
            >
              {mode.label}
            </button>
          ))}

          {layoutMode !== 'efis' && (
            <>
              <span className="ml-1.5 text-[11px] font-medium text-slate-500">·</span>
              {CAMERA_TABS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraPreset(cam.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    cameraPreset === cam.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => loadScenario('cold-dark-apron')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              state.scenarioId === 'cold-dark-apron' && !acEss
                ? 'bg-slate-700 text-white'
                : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            Cold & Dark
          </button>
          <button
            type="button"
            onClick={powerExternalAndAlign}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              sys.electrical.extPwrOn && acEss
                ? 'bg-emerald-600 text-white'
                : 'border border-emerald-500/50 bg-[#0b111a] text-emerald-300 hover:bg-emerald-600/20'
            }`}
          >
            Power External
          </button>
          <button
            type="button"
            onClick={() => loadScenario('takeoff-hold-rwy')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              state.scenarioId === 'takeoff-hold-rwy'
                ? 'bg-sky-600 text-white'
                : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            Takeoff Lineup
          </button>
          <button
            type="button"
            onClick={() => loadScenario('cruise-fl350')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              state.scenarioId === 'cruise-fl350'
                ? 'bg-sky-600 text-white'
                : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            Cruise FL350
          </button>
          <button
            type="button"
            onClick={() => loadScenario('approach-conf2')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              state.scenarioId === 'approach-conf2'
                ? 'bg-sky-600 text-white'
                : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            Approach CONF 2
          </button>
          {onOpenAeroLab && (
            <button
              type="button"
              onClick={onOpenAeroLab}
              className="rounded-md border border-sky-500/40 bg-[#0b111a] px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-950/60 whitespace-nowrap"
            >
              Aero Lab
            </button>
          )}
          {onOpenTraining && (
            <button
              type="button"
              onClick={onOpenTraining}
              className="rounded-md border border-amber-500/40 bg-[#0b111a] px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-950/60 whitespace-nowrap"
            >
              Training
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowOvhdDrawer((v) => !v)}
            aria-expanded={showOvhdDrawer}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              showOvhdDrawer
                ? 'border-sky-500 bg-sky-600/20 text-sky-200'
                : 'border-slate-700 bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            <span>Overhead & Trim</span>
          </button>
          <button
            type="button"
            onClick={() => cockpitAudio.toggleEnabled()}
            aria-pressed={audioOn}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              audioOn
                ? 'border-emerald-500 bg-emerald-600/20 text-emerald-300'
                : 'border-slate-700 bg-[#0b111a] text-slate-300 hover:bg-slate-800'
            }`}
          >
            {audioOn ? (
              <Volume2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{audioOn ? 'Audio ON' : 'Audio'}</span>
          </button>
        </div>
      </section>

      {/* Glareshield FCU & EFIS Selector Bar */}
      <section
        className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#121b29] p-2.5 lg:grid-cols-[auto_1fr_auto]"
        data-testid="fcu-panel"
      >
        {/* Captain EFIS Baro, Master Warn/Caut & ND Control */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-2 lg:border-b-0 lg:border-r lg:pr-3 lg:pb-0">
          <button
            type="button"
            onClick={() => {
              setInspectedControl('master-warn');
              simStore.dispatch({ type: 'COCKPIT_MASTER_ACK', level: 'WARNING' });
            }}
            className={`rounded border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
              sys.avionics.masterWarningLatched && acEss
                ? 'border-rose-400 bg-rose-600 text-white'
                : 'border-slate-700 bg-[#0b111a] text-slate-500'
            }`}
          >
            WARN
          </button>
          <button
            type="button"
            onClick={() => {
              setInspectedControl('master-caut');
              simStore.dispatch({ type: 'COCKPIT_MASTER_ACK', level: 'CAUTION' });
            }}
            className={`rounded border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
              sys.avionics.masterCautionLatched && acEss
                ? 'border-amber-400 bg-amber-600 text-slate-950'
                : 'border-slate-700 bg-[#0b111a] text-slate-500'
            }`}
          >
            CAUT
          </button>
          <div className="flex items-center gap-1 rounded border border-slate-700 bg-[#0b111a] px-2 py-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => patchFcu({ baroHpa: fcu.baroHpa - 1, baroStd: false })}
              className="px-1 text-slate-400 hover:text-white"
              aria-label="Decrease Baro hPa"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => patchFcu({ baroStd: !fcu.baroStd })}
              className="min-w-[66px] text-center font-bold text-amber-400 tabular-nums"
            >
              {fcu.baroStd ? 'STD' : `${fcu.baroHpa} hPa`}
            </button>
            <button
              type="button"
              onClick={() => patchFcu({ baroHpa: fcu.baroHpa + 1, baroStd: false })}
              className="px-1 text-slate-400 hover:text-white"
              aria-label="Increase Baro hPa"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => patchFcu({ fdOn: !fcu.fdOn })}
            className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
              fcu.fdOn ? 'bg-emerald-600 text-white' : 'bg-[#0b111a] text-slate-400'
            }`}
          >
            FD
          </button>
          <button
            type="button"
            onClick={() => patchFcu({ lsOn: !fcu.lsOn })}
            className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
              fcu.lsOn ? 'bg-emerald-600 text-white' : 'bg-[#0b111a] text-slate-400'
            }`}
          >
            LS
          </button>

          <div className="flex items-center gap-1 rounded border border-slate-700 bg-[#0b111a] p-0.5">
            {ND_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => patchFcu({ ndMode: m.id })}
                className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                  fcu.ndMode === m.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            aria-label="ND Range NM"
            value={fcu.ndRangeNm}
            onChange={(e) =>
              patchFcu({ ndRangeNm: Number(e.target.value) as NdRangeNm })
            }
            className="rounded border border-slate-700 bg-[#0b111a] px-2 py-1 font-mono text-xs text-sky-300"
          >
            {ND_RANGES.map((r) => (
              <option key={r} value={r}>
                {r} NM
              </option>
            ))}
          </select>
        </div>

        {/* Center FCU Windows: SPD/MACH | HDG | ALT | V/S */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {/* SPD / MACH */}
          <div className="flex flex-col justify-between rounded border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 font-mono">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>{fcu.machMode ? 'MACH' : 'SPD'}</span>
              <button
                type="button"
                onClick={() => patchFcu({ machMode: !fcu.machMode })}
                className="text-sky-400 hover:text-sky-300"
              >
                SPD/M
              </button>
            </div>
            <div className="my-0.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Decrease FCU Speed"
                onClick={() =>
                  fcu.machMode
                    ? patchFcu({ selectedMach: fcu.selectedMach - 0.01, spdManaged: false })
                    : patchFcu({ selectedSpdKt: fcu.selectedSpdKt - 5, spdManaged: false })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => patchFcu({ spdManaged: !fcu.spdManaged })}
                className="text-sm font-bold text-amber-400 tabular-nums"
              >
                {fcu.spdManaged
                  ? '---*'
                  : fcu.machMode
                    ? fcu.selectedMach.toFixed(2)
                    : fcu.selectedSpdKt}
              </button>
              <button
                type="button"
                aria-label="Increase FCU Speed"
                onClick={() =>
                  fcu.machMode
                    ? patchFcu({ selectedMach: fcu.selectedMach + 0.01, spdManaged: false })
                    : patchFcu({ selectedSpdKt: fcu.selectedSpdKt + 5, spdManaged: false })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                +
              </button>
            </div>
          </div>

          {/* HDG */}
          <div className="flex flex-col justify-between rounded border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 font-mono">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>HDG</span>
              <button
                type="button"
                onClick={() => patchFcu({ hdgManaged: !fcu.hdgManaged })}
                className="text-sky-400 hover:text-sky-300"
              >
                {fcu.hdgManaged ? 'MGD' : 'SEL'}
              </button>
            </div>
            <div className="my-0.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Decrease FCU Heading"
                onClick={() =>
                  patchFcu({ selectedHdgDeg: fcu.selectedHdgDeg - 5, hdgManaged: false })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                -
              </button>
              <span className="text-sm font-bold text-amber-400 tabular-nums">
                {fcu.hdgManaged
                  ? '---*'
                  : String(fcu.selectedHdgDeg).padStart(3, '0')}
              </span>
              <button
                type="button"
                aria-label="Increase FCU Heading"
                onClick={() =>
                  patchFcu({ selectedHdgDeg: fcu.selectedHdgDeg + 5, hdgManaged: false })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                +
              </button>
            </div>
          </div>

          {/* ALT */}
          <div className="flex flex-col justify-between rounded border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 font-mono">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>ALT FT</span>
              <button
                type="button"
                onClick={() => patchFcu({ altManaged: !fcu.altManaged })}
                className="text-sky-400 hover:text-sky-300"
              >
                {fcu.altManaged ? 'MGD' : 'OP'}
              </button>
            </div>
            <div className="my-0.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Decrease FCU Altitude"
                onClick={() =>
                  patchFcu({ selectedAltFt: fcu.selectedAltFt - 1000 })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                -
              </button>
              <span className="text-sm font-bold text-amber-400 tabular-nums">
                {String(fcu.selectedAltFt).padStart(5, '0')}
              </span>
              <button
                type="button"
                aria-label="Increase FCU Altitude"
                onClick={() =>
                  patchFcu({ selectedAltFt: fcu.selectedAltFt + 1000 })
                }
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                +
              </button>
            </div>
          </div>

          {/* V/S */}
          <div className="flex flex-col justify-between rounded border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 font-mono">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>V/S FPM</span>
              <button
                type="button"
                onClick={() => patchFcu({ vsFpm: 0 })}
                className="text-sky-400 hover:text-sky-300"
              >
                LVL
              </button>
            </div>
            <div className="my-0.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Decrease Vertical Speed"
                onClick={() => patchFcu({ vsFpm: fcu.vsFpm - 500, altManaged: false })}
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                -
              </button>
              <span className="text-sm font-bold text-amber-400 tabular-nums">
                {fcu.vsFpm >= 0 ? `+${fcu.vsFpm}` : fcu.vsFpm}
              </span>
              <button
                type="button"
                aria-label="Increase Vertical Speed"
                onClick={() => patchFcu({ vsFpm: fcu.vsFpm + 500, altManaged: false })}
                className="rounded bg-slate-800 px-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* AP1 / ATHR / LOC / APPR Push-buttons */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-2 lg:border-t-0 lg:border-l lg:pl-3 lg:pt-0">
          <button
            type="button"
            onClick={() =>
              simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'ap1' })
            }
            className={`rounded px-3 py-1.5 font-mono text-xs font-bold ${
              sys.avionics.ap1Engaged
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-[#0b111a] text-slate-300 hover:border-slate-500'
            }`}
          >
            AP 1
          </button>
          <button
            type="button"
            onClick={() =>
              simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'athr' })
            }
            className={`rounded px-3 py-1.5 font-mono text-xs font-bold ${
              sys.avionics.athrEngaged
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-[#0b111a] text-slate-300 hover:border-slate-500'
            }`}
          >
            A/THR
          </button>
          <button
            type="button"
            onClick={() => patchFcu({ locArmed: !fcu.locArmed })}
            className={`rounded px-2.5 py-1.5 font-mono text-xs font-semibold ${
              fcu.locArmed
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-[#0b111a] text-slate-300'
            }`}
          >
            LOC
          </button>
          <button
            type="button"
            onClick={() => patchFcu({ apprArmed: !fcu.apprArmed })}
            className={`rounded px-2.5 py-1.5 font-mono text-xs font-semibold ${
              fcu.apprArmed
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 bg-[#0b111a] text-slate-300'
            }`}
          >
            APPR
          </button>
        </div>
      </section>

      {/* Main Split Deck: 3D Flight Deck + Side-stick & Pedestal Controls */}
      {layoutMode !== 'efis' && (
        <section
          className={`grid gap-3 ${
            layoutMode === '3d' ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-[1.55fr_1fr]'
          }`}
        >
          <CockpitViewport
            cameraPreset={cameraPreset}
            onInspectControl={setInspectedControl}
            className={layoutMode === '3d' ? 'h-[540px]' : 'h-[304px]'}
          />

          {/* Side-stick & Pedestal Levers */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-[#121b29] p-2.5 sm:grid-cols-[172px_1fr]">
            {/* Side-stick X/Y Interactive Pad */}
            <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0b111a] p-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Side-stick</span>
                <span className="font-mono text-[10px] text-emerald-400">
                  {sys.flightControls.activeLaw}
                </span>
              </div>

              <div
                onPointerDown={handleStickPadPointer}
                onPointerMove={handleStickPadPointer}
                role="slider"
                aria-label="Side-stick Pitch and Roll Pad"
                aria-valuetext={`Pitch ${(stick.pitch * 100).toFixed(0)}%, Roll ${(stick.roll * 100).toFixed(0)}%`}
                tabIndex={0}
                className="relative my-1.5 h-28 w-full cursor-crosshair rounded border border-slate-700 bg-[#070c13]"
              >
                <div className="pointer-events-none absolute top-1/2 right-0 left-0 h-px bg-slate-800" />
                <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px bg-slate-800" />
                <div
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-400 bg-sky-500/40"
                  style={{
                    left: `${((stick.roll + 1) / 2) * 100}%`,
                    top: `${((1 - stick.pitch) / 2) * 100}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-1 text-[10px] font-mono whitespace-nowrap">
                <span className="text-slate-400 tabular-nums">
                  P {stick.pitch.toFixed(1)} / R {stick.roll.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'COCKPIT_SIDESTICK',
                      pitch: 0,
                      roll: 0,
                      rudderDeg: 0,
                    })
                  }
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                >
                  Center
                </button>
              </div>
            </div>

            {/* Pedestal Thrust, Flaps, Gear, Speedbrake & Engine Masters */}
            <div className="flex flex-col justify-between gap-2.5 text-xs">
              {/* Thrust Levers */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Thrust Levers</span>
                  <span className="font-mono text-emerald-400">
                    {eng1.detent} · N1 {eng1.n1Pct.toFixed(0)}% / {eng2.n1Pct.toFixed(0)}%
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {DETENT_STEPS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        simStore.dispatch({ type: 'SYS_PROP_CONTROL', detent: d })
                      }
                      className={`rounded py-1 font-mono text-[11px] font-semibold ${
                        eng1.detent === d
                          ? 'bg-sky-600 text-white'
                          : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Flap Lever */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Flaps Lever</span>
                  <span className="font-mono text-sky-400">
                    CONF {state.surfaces.flapConfig} ({state.surfaces.flapDeg.toFixed(0)}° / S {state.surfaces.slatDeg.toFixed(0)}°)
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {FLAP_STEPS.map((cfg) => (
                    <button
                      key={cfg}
                      type="button"
                      onClick={() =>
                        simStore.dispatch({ type: 'COCKPIT_FLAP_LEVER', flapConfig: cfg })
                      }
                      className={`rounded py-1 font-mono text-[11px] font-semibold ${
                        state.surfaces.flapConfig === cfg
                          ? 'bg-amber-600 text-white'
                          : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cfg}
                    </button>
                  ))}
                </div>
              </div>

              {/* ENG Masters, Gear, Speedbrake, Park Brake */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'SYS_PROP_CONTROL',
                      engineIndex: 0,
                      masterOn: !eng1.masterOn,
                    })
                  }
                  className={`rounded px-2 py-1.5 font-mono text-[11px] font-semibold ${
                    eng1.masterOn
                      ? 'bg-emerald-700/80 text-white'
                      : 'bg-[#0b111a] text-slate-400'
                  }`}
                >
                  ENG 1 {eng1.masterOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'SYS_PROP_CONTROL',
                      engineIndex: 1,
                      masterOn: !eng2.masterOn,
                    })
                  }
                  className={`rounded px-2 py-1.5 font-mono text-[11px] font-semibold ${
                    eng2.masterOn
                      ? 'bg-emerald-700/80 text-white'
                      : 'bg-[#0b111a] text-slate-400'
                  }`}
                >
                  ENG 2 {eng2.masterOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'SYS_GEAR_BRAKES',
                      target: 'gearLeverDown',
                    })
                  }
                  className={`rounded px-2 py-1.5 font-mono text-[11px] font-semibold ${
                    sys.gearBrakes.gearLeverDown
                      ? 'bg-emerald-600 text-white'
                      : 'bg-sky-700 text-white'
                  }`}
                >
                  GEAR {sys.gearBrakes.gearLeverDown ? 'DOWN' : 'UP'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'SYS_GEAR_BRAKES',
                      target: 'parkingBrake',
                    })
                  }
                  className={`rounded px-2 py-1.5 font-mono text-[11px] font-semibold ${
                    sys.gearBrakes.parkingBrakeOn
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#0b111a] text-slate-300'
                  }`}
                >
                  PRK BRK {sys.gearBrakes.parkingBrakeOn ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    simStore.dispatch({
                      type: 'COCKPIT_FLAP_LEVER',
                      flapConfig: state.surfaces.flapConfig,
                      spoilersFrac: state.surfaces.spoilersFrac > 0.1 ? 0 : 0.5,
                    })
                  }
                  className={`rounded px-2 py-1.5 font-mono text-[11px] font-semibold ${
                    state.surfaces.spoilersFrac > 0.1
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#0b111a] text-slate-300'
                  }`}
                >
                  SPD BRK {Math.round(state.surfaces.spoilersFrac * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const order = ['CRANK', 'NORM', 'IGN_START'] as const;
                    const next =
                      order[
                        (order.indexOf(sys.propulsion.modeSelector) + 1) % order.length
                      ];
                    simStore.dispatch({
                      type: 'SYS_PROP_CONTROL',
                      modeSelector: next,
                    });
                  }}
                  className="rounded bg-[#0b111a] px-2 py-1.5 font-mono text-[11px] text-sky-300 hover:bg-slate-800"
                >
                  {sys.propulsion.modeSelector}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Collapsible Overhead Quick Panel (Electrical, Fuel Pumps, Anti-Ice, Lights, ISIS & Rudder Trim) */}
      {showOvhdDrawer && (
        <section
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-[#121b29] p-3 md:grid-cols-2 xl:grid-cols-4"
          data-testid="overhead-quick-drawer"
        >
          {/* Electrical & APU */}
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Overhead · Electrical & APU
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
              {(
                [
                  { id: 'ovhd-bat1', label: 'BAT 1', active: sys.electrical.bat1On, action: () => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1' }) },
                  { id: 'ovhd-bat2', label: 'BAT 2', active: sys.electrical.bat2On, action: () => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2' }) },
                  { id: 'ovhd-extpwr', label: 'EXT PWR', active: sys.electrical.extPwrOn, action: () => { if (!sys.electrical.extPwrConnected) simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwrConnect', value: true }); simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr' }); } },
                  { id: 'ovhd-gen1', label: 'GEN 1', active: sys.electrical.gen1On, action: () => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'gen1' }) },
                  { id: 'ovhd-apugen', label: 'APU GEN', active: sys.electrical.apuGenOn, action: () => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'apuGen' }) },
                  { id: 'ovhd-gen2', label: 'GEN 2', active: sys.electrical.gen2On, action: () => simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'gen2' }) },
                  { id: 'ovhd-apu-master', label: 'APU MSTR', active: sys.apu.masterSwitch, action: () => simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'master' }) },
                  { id: 'ovhd-apu-start', label: 'APU STRT', active: sys.apu.startSwitch || sys.apu.avail, action: () => simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'start', value: true }) },
                  { id: 'ovhd-apu-bleed', label: 'APU BLD', active: sys.pneumatic.apuBleedSwitch, action: () => simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'bleed' }) },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setInspectedControl(item.id);
                    item.action();
                  }}
                  className={`rounded border px-1.5 py-1 font-semibold transition-colors ${
                    item.active
                      ? 'border-sky-500/60 bg-sky-600/25 text-sky-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fuel Pumps & Crossfeed */}
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Overhead · Fuel Pumps ({Math.round(state.massBalance.totalFuelKg)} kg)
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono">
              {(
                [
                  { id: 'ovhd-fuel-l1', label: 'L1', active: sys.fuel.pumpLeft1, target: 'pumpLeft1' },
                  { id: 'ovhd-fuel-l2', label: 'L2', active: sys.fuel.pumpLeft2, target: 'pumpLeft2' },
                  { id: 'ovhd-fuel-r1', label: 'R1', active: sys.fuel.pumpRight1, target: 'pumpRight1' },
                  { id: 'ovhd-fuel-r2', label: 'R2', active: sys.fuel.pumpRight2, target: 'pumpRight2' },
                  { id: 'ovhd-fuel-c1', label: 'C1', active: sys.fuel.pumpCenter1, target: 'pumpCenter1' },
                  { id: 'ovhd-fuel-c2', label: 'C2', active: sys.fuel.pumpCenter2, target: 'pumpCenter2' },
                  { id: 'ovhd-fuel-xfeed', label: 'X-FEED', active: sys.fuel.crossfeedOpen, target: 'crossfeed' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setInspectedControl(item.id);
                    simStore.dispatch({ type: 'SYS_FUEL_SWITCH', target: item.target });
                  }}
                  className={`rounded border px-1.5 py-1 font-semibold transition-colors ${
                    item.active
                      ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Anti-Ice & Exterior Lights */}
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Overhead · Anti-Ice & Exterior Lights
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono">
              {(
                [
                  { id: 'ovhd-antiice-wing', label: 'WING ICE', active: sys.antiIce.wing, onClick: () => simStore.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'wing' }) },
                  { id: 'ovhd-antiice-eng1', label: 'ENG1 ICE', active: sys.antiIce.eng1, onClick: () => simStore.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'eng1' }) },
                  { id: 'ovhd-antiice-eng2', label: 'ENG2 ICE', active: sys.antiIce.eng2, onClick: () => simStore.dispatch({ type: 'SYS_ANTI_ICE_SWITCH', target: 'eng2' }) },
                  { id: 'ovhd-pack2', label: 'PACK 2', active: sys.ecs.pack2Switch, onClick: () => simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pack2' }) },
                  { id: 'ovhd-lt-nav', label: 'NAV', active: sys.exteriorLights.nav, onClick: () => simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'nav' }) },
                  { id: 'ovhd-lt-beacon', label: 'BCN', active: sys.exteriorLights.beacon, onClick: () => simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'beacon' }) },
                  { id: 'ovhd-lt-strobe', label: 'STRB', active: sys.exteriorLights.strobe, onClick: () => simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'strobe' }) },
                  { id: 'ovhd-lt-land', label: 'LAND', active: sys.exteriorLights.landing, onClick: () => simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'landing' }) },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setInspectedControl(item.id);
                    item.onClick();
                  }}
                  className={`rounded border px-1.5 py-1 font-semibold transition-colors ${
                    item.active
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Standby ISIS & Pedestal Rudder Trim */}
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <span>Standby ISIS & Rudder Trim</span>
              <span className="font-mono text-amber-300 tabular-nums">
                {sys.flightControls.rudderTrimDeg.toFixed(1)}°
              </span>
            </div>
            <div className="flex items-center justify-between rounded border border-slate-800 bg-[#070c13] px-2.5 py-1.5 font-mono text-xs tabular-nums">
              <span className="text-emerald-300">
                {Math.round(state.kinematics.casKt)} KT
              </span>
              <span className="text-slate-300">
                P {state.kinematics.eulerDeg.pitch.toFixed(1)}° / R {state.kinematics.eulerDeg.roll.toFixed(1)}°
              </span>
              <span className="text-sky-300">
                {Math.round(state.atmosphere.altitudeFt)} FT
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => {
                  setInspectedControl('rudder-trim-left');
                  simStore.dispatch({
                    type: 'COCKPIT_SIDESTICK',
                    rudderTrimDeg: sys.flightControls.rudderTrimDeg - 1,
                  });
                }}
                className="rounded border border-slate-700 bg-slate-900 py-1 font-semibold text-slate-200 hover:bg-slate-800"
              >
                TRIM L
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedControl('rudder-trim-reset');
                  simStore.dispatch({
                    type: 'COCKPIT_SIDESTICK',
                    rudderTrimDeg: 0,
                  });
                }}
                className="rounded border border-emerald-500/40 bg-emerald-950/50 py-1 font-semibold text-emerald-300 hover:bg-emerald-900/50"
              >
                RESET
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedControl('rudder-trim-right');
                  simStore.dispatch({
                    type: 'COCKPIT_SIDESTICK',
                    rudderTrimDeg: sys.flightControls.rudderTrimDeg + 1,
                  });
                }}
                className="rounded border border-slate-700 bg-slate-900 py-1 font-semibold text-slate-200 hover:bg-slate-800"
              >
                TRIM R
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 3-Level Educational Control Feedback Card (Operational · Systems · Engineering) */}
      {activeKnowledge && (
        <section
          className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#121b29] px-3 py-2 text-xs lg:grid-cols-[200px_1fr_1fr_1fr]"
          data-testid="cockpit-knowledge-bar"
        >
          <div className="flex flex-col justify-center border-b border-slate-800 pb-1.5 lg:border-b-0 lg:border-r lg:pr-3 lg:pb-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-sky-400">
              {activeKnowledge.panel} Control
            </span>
            <span className="font-semibold text-white">{activeKnowledge.title}</span>
          </div>
          <div>
            <span className="block font-mono text-[10px] uppercase text-emerald-400">
              1 · Operational
            </span>
            <p className="text-slate-300">{activeKnowledge.operational}</p>
          </div>
          <div>
            <span className="block font-mono text-[10px] uppercase text-sky-400">
              2 · Systems
            </span>
            <p className="text-slate-300">{activeKnowledge.system}</p>
          </div>
          <div>
            <span className="block font-mono text-[10px] uppercase text-amber-400">
              3 · Engineering
            </span>
            <p className="text-slate-300">{activeKnowledge.engineering}</p>
          </div>
        </section>
      )}

      {/* 4-Display Airbus EFIS & ECAM Suite (PFD | ND | E/WD | SD) */}
      {layoutMode !== '3d' && (
        <section
          className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4"
          data-testid="efis-suite"
        >
          <PfdDisplay state={state} />
          <NdDisplay state={state} />
          <EwdDisplay state={state} />
          <SdDisplay state={state} />
        </section>
      )}
    </div>
  );
}
