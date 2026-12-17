import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cockpitAudio } from '../../audio/CockpitAudioEngine';
import type {
  AircraftState,
  CameraPresetId,
  FlapConfigId,
  ScenarioId,
} from '../../core/types/aircraft';
import { SCENARIO_PRESETS } from '../../data/variants/a320_214';
import { simStore } from '../../state/SimStore';

interface BottomControlDockProps {
  state: AircraftState;
}

const CAMERA_LABELS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'nose', label: 'Front' },
  { id: 'wing-flaps', label: 'Side & Flaps' },
  { id: 'empennage', label: 'Rear & Tail' },
  { id: 'nacelle', label: 'CFM56 Engine' },
  { id: 'planform', label: 'Planform' },
];

const FLAP_STEPS: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];

export function BottomControlDock({ state }: BottomControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [audioOn, setAudioOn] = useState(() => cockpitAudio.isEnabled());

  useEffect(() => cockpitAudio.subscribe(setAudioOn), []);

  const toggleRun = () => {
    simStore.dispatch({ type: 'SET_RUNNING', running: !state.clock.running });
  };

  const stepOnce = () => {
    simStore.dispatch({ type: 'SET_RUNNING', running: false });
    simStore.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-4">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/90 bg-[#121b29] px-3 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[960px] rounded-xl border border-slate-700/90 bg-[#121b29]/95 px-4 py-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
            {/* Simulation Clock Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleRun}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
              >
                {state.clock.running ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={stepOnce}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Step 0.1s</span>
              </button>

              <label className="sr-only" htmlFor="scenario-select">
                Flight Scenario
              </label>
              <select
                id="scenario-select"
                value={state.scenarioId}
                onChange={(e) =>
                  simStore.dispatch({
                    type: 'LOAD_SCENARIO',
                    scenarioId: e.target.value as ScenarioId,
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {Object.values(SCENARIO_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Camera Presets */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900/90 p-1">
              {CAMERA_LABELS.map((cam) => {
                const active = state.viewOptions.cameraPreset === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() =>
                      simStore.dispatch({
                        type: 'SET_VIEW_OPTIONS',
                        cameraPreset: cam.id,
                      })
                    }
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Surface & Engineering Inspection Controls */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                Flaps
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5">
                {FLAP_STEPS.map((cfg) => {
                  const active = state.surfaces.flapConfig === cfg;
                  return (
                    <button
                      key={cfg}
                      type="button"
                      onClick={() =>
                        simStore.dispatch({
                          type: 'SET_SURFACE_PREVIEW',
                          flapConfig: cfg,
                        })
                      }
                      className={`rounded-md px-2 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cfg}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_SURFACE_PREVIEW',
                    gearExtended: state.surfaces.gearExtension < 0.5,
                  })
                }
                aria-pressed={state.surfaces.gearExtension >= 0.5}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.surfaces.gearExtension >= 0.5
                    ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {state.surfaces.gearExtension >= 0.5 ? 'Gear Down' : 'Gear Up'}
              </button>

              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_SURFACE_PREVIEW',
                    spoilersFrac: state.surfaces.spoilersFrac > 0.1 ? 0 : 1,
                  })
                }
                aria-pressed={state.surfaces.spoilersFrac > 0.1}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.surfaces.spoilersFrac > 0.1
                    ? 'border-amber-500/60 bg-amber-950/70 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Spoilers {state.surfaces.spoilersFrac > 0.1 ? 'Deployed' : 'Retracted'}
              </button>

              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_VIEW_OPTIONS',
                    xrayMode: !state.viewOptions.xrayMode,
                  })
                }
                aria-pressed={state.viewOptions.xrayMode}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.xrayMode
                    ? 'border-sky-500 bg-sky-950/80 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                X-Ray Structure
              </button>

              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_VIEW_OPTIONS',
                    showBodyAxes: !state.viewOptions.showBodyAxes,
                  })
                }
                aria-pressed={state.viewOptions.showBodyAxes}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showBodyAxes
                    ? 'border-sky-500 bg-sky-950/80 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Body Axes
              </button>

              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_VIEW_OPTIONS',
                    showDimensions: !state.viewOptions.showDimensions,
                  })
                }
                aria-pressed={state.viewOptions.showDimensions}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showDimensions
                    ? 'border-sky-500 bg-sky-950/80 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Datum Lines
              </button>

              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_VIEW_OPTIONS',
                    showAeroVectors: !state.viewOptions.showAeroVectors,
                  })
                }
                aria-pressed={state.viewOptions.showAeroVectors}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showAeroVectors
                    ? 'border-emerald-500 bg-emerald-950/80 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Aero Vectors
              </button>

              <button
                type="button"
                onClick={() => {
                  const anyOn =
                    state.systems.exteriorLights.landing ||
                    state.systems.exteriorLights.strobe;
                  simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'nav', value: true });
                  simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'beacon', value: true });
                  simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'strobe', value: !anyOn });
                  simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'landing', value: !anyOn });
                  simStore.dispatch({ type: 'SYS_LIGHT_SWITCH', target: 'taxi', value: !anyOn });
                }}
                aria-pressed={
                  state.systems.exteriorLights.landing || state.systems.exteriorLights.strobe
                }
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.systems.exteriorLights.landing || state.systems.exteriorLights.strobe
                    ? 'border-amber-500 bg-amber-950/80 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Ext Lights
              </button>

              <button
                type="button"
                onClick={() => cockpitAudio.toggleEnabled()}
                aria-pressed={audioOn}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  audioOn
                    ? 'border-emerald-500 bg-emerald-950/80 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {audioOn ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{audioOn ? 'Audio ON' : 'Audio'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
