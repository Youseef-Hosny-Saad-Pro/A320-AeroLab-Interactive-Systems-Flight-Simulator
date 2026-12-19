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
  IsolatedAirframePart,
  ScenarioId,
  ViewRenderMode,
} from '../../core/types/aircraft';
import { SCENARIO_PRESETS } from '../../data/variants/a320_214';
import { simStore } from '../../state/SimStore';

interface BottomControlDockProps {
  state: AircraftState;
}

const CAMERA_LABELS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'nose', label: 'Front' },
  { id: 'left-profile', label: 'Left' },
  { id: 'right-profile', label: 'Right' },
  { id: 'wing-flaps', label: 'Flaps' },
  { id: 'wingbox', label: 'Wingbox' },
  { id: 'nacelle', label: 'Engine' },
  { id: 'gear', label: 'Gear' },
  { id: 'empennage', label: 'Tail' },
  { id: 'planform', label: 'Top' },
];

const RENDER_MODES: Array<{ id: ViewRenderMode; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'edges', label: 'Edges' },
  { id: 'wireframe', label: 'Wire' },
  { id: 'xray', label: 'X-Ray' },
];

const ISOLATE_OPTIONS: Array<{ id: IsolatedAirframePart; label: string }> = [
  { id: 'all', label: 'All Parts' },
  { id: 'wing', label: 'Wings Only' },
  { id: 'fuselage', label: 'Fuselage' },
  { id: 'propulsion', label: 'Engines' },
  { id: 'gear', label: 'Landing Gear' },
  { id: 'empennage', label: 'Empennage' },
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

  const resumeRealActuators = () => {
    simStore.dispatch({ type: 'COCKPIT_FLAP_LEVER', flapConfig: state.surfaces.flapConfig });
    simStore.dispatch({
      type: 'SYS_PROP_CONTROL',
      tla: state.systems.propulsion.engines[0].tla,
    });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-4">
      <div className="pointer-events-auto mb-1 flex items-center gap-2">
        {state.surfaces.previewActive && (
          <button
            type="button"
            onClick={resumeRealActuators}
            className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-amber-500/70 bg-amber-950/90 px-3 py-1 font-mono text-[11px] font-semibold text-amber-300 hover:bg-amber-900 whitespace-nowrap shrink-0"
          >
            <span>PREVIEW ACTIVE</span>
            <span className="font-sans font-normal text-amber-200 underline">Resume Real Actuators</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/90 bg-[#121b29] px-3 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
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
      </div>

      {!collapsed && (
        <div className="pointer-events-auto w-full max-w-[1060px] rounded-xl border border-slate-700/90 bg-[#121b29]/95 px-3.5 py-2.5 shadow-2xl">
          {/* Row 1: Clock, Scenario & 10 Camera Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5">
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
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {Object.values(SCENARIO_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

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
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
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

          {/* Row 2: Render Modes, Isolation, Exploded Slider, Flaps & Overlays */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {/* Render Mode */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-900/90 p-0.5" role="group" aria-label="Render mode">
                {RENDER_MODES.map((m) => {
                  const active = state.viewOptions.renderMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        simStore.dispatch({
                          type: 'SET_VIEW_OPTIONS',
                          renderMode: m.id,
                        })
                      }
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <label className="sr-only" htmlFor="isolate-part-select">
                Isolate Aircraft Part
              </label>
              <select
                id="isolate-part-select"
                value={state.viewOptions.isolatedPart}
                onChange={(e) =>
                  simStore.dispatch({
                    type: 'SET_VIEW_OPTIONS',
                    isolatedPart: e.target.value as IsolatedAirframePart,
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {ISOLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[11px] text-slate-300">
                <span>Explode</span>
                <input
                  type="range"
                  aria-label="Exploded view separation"
                  min={0}
                  max={1}
                  step={0.02}
                  value={state.viewOptions.explodedFactor}
                  onChange={(e) =>
                    simStore.dispatch({
                      type: 'SET_VIEW_OPTIONS',
                      explodedFactor: Number(e.target.value),
                    })
                  }
                  className="h-1 w-16 accent-sky-500"
                />
                <span className="w-7 text-right font-mono tabular-nums text-sky-400">
                  {Math.round(state.viewOptions.explodedFactor * 100)}%
                </span>
              </label>
            </div>

            {/* Flaps */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">Flaps</span>
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-900/90 p-0.5">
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
                      className={`rounded-md px-1.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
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

            {/* Surface & Overlay Toggles */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'SET_SURFACE_PREVIEW',
                    gearExtended: state.surfaces.gearExtension < 0.5,
                  })
                }
                aria-pressed={state.surfaces.gearExtension >= 0.5}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.surfaces.gearExtension >= 0.5
                    ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {state.surfaces.gearExtension >= 0.5 ? 'Gear Dn' : 'Gear Up'}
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.surfaces.spoilersFrac > 0.1
                    ? 'border-amber-500/60 bg-amber-950/70 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Splrs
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showBodyAxes
                    ? 'border-sky-500 bg-sky-950/80 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Axes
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showDimensions
                    ? 'border-sky-500 bg-sky-950/80 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Datum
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.viewOptions.showAeroVectors
                    ? 'border-emerald-500 bg-emerald-950/80 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Vectors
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
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.systems.exteriorLights.landing || state.systems.exteriorLights.strobe
                    ? 'border-amber-500 bg-amber-950/80 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Lights
              </button>

              <button
                type="button"
                onClick={() => cockpitAudio.toggleEnabled()}
                aria-pressed={audioOn}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  audioOn
                    ? 'border-emerald-500 bg-emerald-950/80 text-emerald-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {audioOn ? (
                  <Volume2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{audioOn ? 'ON' : 'Audio'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
