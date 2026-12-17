import { useEffect, useRef, useState } from 'react';
import type {
  AircraftState,
  CockpitCameraId,
  FlapConfigId,
  NdMode,
  NdRangeNm,
  ThrustDetent,
} from '../../core/types/aircraft';
import { simStore } from '../../state/SimStore';
import type {
  CockpitControlId,
  CockpitInteractiveHit,
} from '../../viz3d/A320CockpitRig';
import { CockpitViewportEngine } from '../../viz3d/CockpitViewportEngine';

const ND_MODES: NdMode[] = ['ROSE_NAV', 'ARC', 'PLAN', 'VOR'];
const ND_RANGES: NdRangeNm[] = [10, 20, 40, 80, 160, 320];
const FLAP_STEPS: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];
const DETENT_STEPS: ThrustDetent[] = ['IDLE', 'CL', 'FLX', 'TOGA'];

function dispatchCockpitHit(controlId: CockpitControlId, state: AircraftState): void {
  const sys = state.systems;
  const fcu = sys.avionics.fcu;

  switch (controlId) {
    case 'ovhd-bat1':
      simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat1' });
      break;
    case 'ovhd-bat2':
      simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'bat2' });
      break;
    case 'ovhd-extpwr':
      if (!sys.electrical.extPwrConnected) {
        simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwrConnect', value: true });
      }
      simStore.dispatch({ type: 'SYS_ELEC_SWITCH', target: 'extPwr' });
      break;
    case 'ovhd-apu-master':
      simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'master' });
      break;
    case 'ovhd-apu-start':
      simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'start', value: true });
      break;
    case 'ovhd-apu-bleed':
      simStore.dispatch({ type: 'SYS_APU_SWITCH', target: 'bleed' });
      break;
    case 'ovhd-pack1':
      simStore.dispatch({ type: 'SYS_ECS_SWITCH', target: 'pack1' });
      break;
    case 'ovhd-adiru1':
      simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1' });
      break;
    case 'fcu-fd':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { fdOn: !fcu.fdOn } });
      break;
    case 'fcu-ls':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { lsOn: !fcu.lsOn } });
      break;
    case 'fcu-ap1':
      simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'ap1' });
      break;
    case 'fcu-athr':
      simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'athr' });
      break;
    case 'fcu-loc':
      simStore.dispatch({
        type: 'COCKPIT_FCU_CONTROL',
        patch: { locArmed: !fcu.locArmed },
      });
      break;
    case 'fcu-appr':
      simStore.dispatch({
        type: 'COCKPIT_FCU_CONTROL',
        patch: { apprArmed: !fcu.apprArmed },
      });
      break;
    case 'fcu-nd-mode': {
      const next = ND_MODES[(ND_MODES.indexOf(fcu.ndMode) + 1) % ND_MODES.length];
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { ndMode: next } });
      break;
    }
    case 'fcu-nd-range': {
      const next = ND_RANGES[(ND_RANGES.indexOf(fcu.ndRangeNm) + 1) % ND_RANGES.length];
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { ndRangeNm: next } });
      break;
    }
    case 'gear-lever':
      simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'gearLeverDown' });
      break;
    case 'thrust-levers': {
      const cur = sys.propulsion.engines[0].detent;
      const idx = DETENT_STEPS.indexOf(cur);
      const next = DETENT_STEPS[(idx + 1) % DETENT_STEPS.length];
      simStore.dispatch({ type: 'SYS_PROP_CONTROL', detent: next });
      break;
    }
    case 'eng1-master':
      simStore.dispatch({
        type: 'SYS_PROP_CONTROL',
        engineIndex: 0,
        masterOn: !sys.propulsion.engines[0].masterOn,
      });
      break;
    case 'eng2-master':
      simStore.dispatch({
        type: 'SYS_PROP_CONTROL',
        engineIndex: 1,
        masterOn: !sys.propulsion.engines[1].masterOn,
      });
      break;
    case 'eng-mode': {
      const order = ['CRANK', 'NORM', 'IGN_START'] as const;
      const next =
        order[(order.indexOf(sys.propulsion.modeSelector) + 1) % order.length];
      simStore.dispatch({ type: 'SYS_PROP_CONTROL', modeSelector: next });
      break;
    }
    case 'flap-lever': {
      const next =
        FLAP_STEPS[(FLAP_STEPS.indexOf(state.surfaces.flapConfig) + 1) % FLAP_STEPS.length];
      simStore.dispatch({ type: 'COCKPIT_FLAP_LEVER', flapConfig: next });
      break;
    }
    case 'speedbrake-lever': {
      const next = state.surfaces.spoilersFrac > 0.1 ? 0 : 0.5;
      simStore.dispatch({
        type: 'COCKPIT_FLAP_LEVER',
        flapConfig: state.surfaces.flapConfig,
        spoilersFrac: next,
      });
      break;
    }
    case 'park-brake':
      simStore.dispatch({ type: 'SYS_GEAR_BRAKES', target: 'parkingBrake' });
      break;
    case 'ecp-eng':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { sdPage: 'ENG' } });
      break;
    case 'ecp-elec':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { sdPage: 'ELEC' } });
      break;
    case 'ecp-hyd':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { sdPage: 'HYD' } });
      break;
    case 'ecp-fctl':
      simStore.dispatch({ type: 'COCKPIT_FCU_CONTROL', patch: { sdPage: 'FCTL' } });
      break;
  }
}

interface CockpitViewportProps {
  cameraPreset: CockpitCameraId;
  className?: string;
}

export function CockpitViewport({ cameraPreset, className = '' }: CockpitViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CockpitViewportEngine | null>(null);
  const [hoveredHit, setHoveredHit] = useState<CockpitInteractiveHit | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new CockpitViewportEngine({
      container,
      getState: simStore.getSnapshot,
      onTickSim: simStore.tickFromRenderLoop,
      onHoverControl: setHoveredHit,
      onActivateControl: (controlId) => {
        const snapshot = simStore.getSnapshot();
        dispatchCockpitHit(controlId, snapshot);
        setLastAction(controlId.toUpperCase());
      },
      onContextLost: setContextLost,
    });
    engineRef.current = engine;

    const observer = new ResizeObserver(() => engine.resize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-800 bg-[#0d1521] ${className}`}
      data-testid="cockpit-viewport-wrapper"
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        data-testid="cockpit-canvas"
      />

      {/* Non-blurred lightweight HUD label showing raycasted 3D control or drag hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 text-xs">
        <div className="rounded-md border border-slate-700/80 bg-[#0b111a]/90 px-2.5 py-1 text-slate-200">
          {hoveredHit ? (
            <span className="font-mono text-sky-300">
              Click 3D Control · {hoveredHit.label}
            </span>
          ) : (
            <span className="text-slate-400">
              Drag to look · Click 3D levers, FCU, gear, or overhead switches
            </span>
          )}
        </div>
        {lastAction && (
          <div className="rounded-md border border-emerald-500/40 bg-[#0b111a]/90 px-2 py-1 font-mono text-[11px] text-emerald-300">
            ACTUATED · {lastAction}
          </div>
        )}
      </div>

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0b111a]/90 text-xs text-slate-300">
          3D Flight Deck context paused — restoring…
        </div>
      )}
    </div>
  );
}
