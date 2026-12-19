import { useEffect, useState } from 'react';
import type { WorkspaceId } from './core/types/aircraft';
import { simStore, useAircraftState } from './state/SimStore';
import { BottomControlDock } from './ui/components/BottomControlDock';
import { LessonCompanionHud } from './ui/components/LessonCompanionHud';
import { TelemetryOverlay } from './ui/components/TelemetryOverlay';
import { ViewportCanvas } from './ui/components/ViewportCanvas';
import { AircraftStructureWorkspace } from './ui/workspaces/AircraftStructureWorkspace';
import { CockpitWorkspace } from './ui/workspaces/CockpitWorkspace';
import { EngineeringLabWorkspace } from './ui/workspaces/EngineeringLabWorkspace';
import { FlightDynamicsWorkspace } from './ui/workspaces/FlightDynamicsWorkspace';
import { FlightTrainingWorkspace } from './ui/workspaces/FlightTrainingWorkspace';
import { IsaMassWorkspace } from './ui/workspaces/IsaMassWorkspace';
import { PropulsionLabWorkspace } from './ui/workspaces/PropulsionLabWorkspace';
import { ReferenceWorkspace } from './ui/workspaces/ReferenceWorkspace';
import { SystemsLabWorkspace } from './ui/workspaces/SystemsLabWorkspace';
import { TrainingProgressWorkspace } from './ui/workspaces/TrainingProgressWorkspace';
import { WorkspacesDirectory } from './ui/workspaces/WorkspacesDirectory';

type ActiveViewId = WorkspaceId | 'directory';

const TOP_NAV_ITEMS: Array<{ id: ActiveViewId; label: string }> = [
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'airframe', label: '3D Aircraft' },
  { id: 'aircraft-systems', label: 'Systems Lab' },
  { id: 'aircraft-performance', label: 'ISA & Mass' },
  { id: 'directory', label: 'Workspaces' },
];

export default function App() {
  const [workspace, setWorkspace] = useState<ActiveViewId>('cockpit');
  const aircraftState = useAircraftState();

  useEffect(() => {
    if (workspace === 'cockpit' || workspace === 'airframe') return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      simStore.tickFromRenderLoop(dt, now);
    }, 80);
    return () => window.clearInterval(id);
  }, [workspace]);

  const handleReset = () => {
    simStore.dispatch({ type: 'LOAD_SCENARIO', scenarioId: 'cold-dark-apron' });
    simStore.dispatch({
      type: 'SET_VIEW_OPTIONS',
      cameraPreset: 'overview',
      xrayMode: false,
      renderMode: 'solid',
      explodedFactor: 0,
      isolatedPart: 'all',
      showBodyAxes: false,
      showDimensions: false,
      showAeroVectors: false,
    });
  };

  const showDirectory = workspace === 'directory';

  const directoryWorkspaces: ActiveViewId[] = [
    'directory',
    'aerodynamics-lab',
    'flight-training',
    'training-progress',
    'technical-reference',
    'engineering-lab',
    'propulsion-lab',
    'aircraft-structure',
  ];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b111a] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-800 bg-[#0d1521] px-6">
        <button
          type="button"
          onClick={() => setWorkspace('cockpit')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          A320 AeroLab
        </button>

        <nav
          aria-label="Primary Workspaces"
          className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
        >
          {TOP_NAV_ITEMS.map((item) => {
            const active =
              workspace === item.id ||
              (item.id === 'directory' && directoryWorkspaces.includes(workspace));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-sky-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            Reset Aircraft
          </button>
        </div>
      </header>

      {workspace !== 'directory' && (
        <LessonCompanionHud
          aircraftState={aircraftState}
          activeWorkspace={workspace}
          onSelectWorkspace={(ws) => setWorkspace(ws)}
        />
      )}

      <main
        className="relative flex-1 overflow-y-auto"
        data-workspace={workspace}
        data-scenario={aircraftState.scenarioId}
        data-running={aircraftState.clock.running ? 'true' : 'false'}
      >
        {workspace === 'cockpit' && (
          <CockpitWorkspace
            state={aircraftState}
            onOpenAeroLab={() => setWorkspace('aerodynamics-lab')}
            onOpenTraining={() => setWorkspace('flight-training')}
          />
        )}

        {workspace === 'airframe' && (
          <div className="relative h-full w-full">
            <ViewportCanvas />
            <TelemetryOverlay state={aircraftState} />
            <BottomControlDock state={aircraftState} />
          </div>
        )}

        {workspace === 'aircraft-systems' && (
          <SystemsLabWorkspace state={aircraftState} />
        )}

        {workspace === 'aircraft-performance' && (
          <IsaMassWorkspace state={aircraftState} />
        )}

        {workspace === 'aerodynamics-lab' && (
          <FlightDynamicsWorkspace state={aircraftState} />
        )}

        {workspace === 'flight-training' && (
          <FlightTrainingWorkspace
            state={aircraftState}
            onSelectWorkspace={(ws) => setWorkspace(ws)}
          />
        )}

        {workspace === 'training-progress' && (
          <TrainingProgressWorkspace
            onSelectWorkspace={(ws) => setWorkspace(ws)}
          />
        )}

        {workspace === 'engineering-lab' && (
          <EngineeringLabWorkspace state={aircraftState} />
        )}

        {workspace === 'propulsion-lab' && (
          <PropulsionLabWorkspace state={aircraftState} />
        )}

        {workspace === 'aircraft-structure' && (
          <AircraftStructureWorkspace state={aircraftState} />
        )}

        {workspace === 'technical-reference' && <ReferenceWorkspace />}

        {showDirectory && (
          <WorkspacesDirectory
            activeWorkspace={workspace}
            onSelectWorkspace={(ws) => setWorkspace(ws)}
          />
        )}
      </main>
    </div>
  );
}
