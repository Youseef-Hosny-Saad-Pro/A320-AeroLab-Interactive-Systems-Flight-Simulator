import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { AircraftState, WorkspaceId } from '../../core/types/aircraft';
import { getTrainingModule } from '../../sim/training/curriculum';
import { buildInstructorBrief } from '../../sim/training/instructorEngine';
import { trainingStore, useTrainingState } from '../../state/TrainingStore';

interface LessonCompanionHudProps {
  aircraftState: AircraftState;
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (ws: WorkspaceId) => void;
}

export function LessonCompanionHud({
  aircraftState,
  activeWorkspace,
  onSelectWorkspace,
}: LessonCompanionHudProps) {
  const session = useTrainingState();
  const [hintOpen, setHintOpen] = useState(false);

  if (
    !session.activeModuleId ||
    activeWorkspace === 'flight-training' ||
    activeWorkspace === 'training-progress'
  ) {
    return null;
  }

  const mod = getTrainingModule(session.activeModuleId);
  if (!mod) return null;
  const prog = session.modules[mod.id];
  if (!prog || prog.status === 'not-started') return null;

  const isCompleted = prog.status === 'completed';
  const stepIndex = Math.min(session.activeStepIndex, mod.steps.length - 1);
  const currentStep = mod.steps[stepIndex];
  const brief = buildInstructorBrief(aircraftState, session);

  return (
    <div
      className="z-20 border-b border-slate-800 bg-[#0d1828] px-6 py-2"
      data-testid="lesson-companion-bar"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 text-xs">
          <span className="font-mono font-semibold text-sky-400 whitespace-nowrap">
            Module {mod.letter}
          </span>
          {isCompleted ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Module Complete ({prog.lastScore}%)
            </span>
          ) : (
            <span className="truncate text-slate-200">
              <strong className="font-semibold text-white">
                Step {stepIndex + 1}/{mod.steps.length}: {currentStep.title}
              </strong>{' '}
              · {currentStep.instruction}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHintOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0b111a] px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Instructor</span>
            {hintOpen ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('flight-training')}
            className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            Open Training
          </button>

          <button
            type="button"
            aria-label="Close active lesson bar"
            onClick={() => trainingStore.stopActiveLesson()}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {hintOpen && (
        <div className="mx-auto mt-2 grid max-w-[1440px] grid-cols-1 gap-2 border-t border-slate-800/80 pt-2 text-xs md:grid-cols-3">
          <div className="rounded bg-[#0b111a] p-2.5">
            <div className="font-semibold text-sky-400">Operational</div>
            <p className="mt-0.5 text-slate-300">{brief.layers.operational}</p>
          </div>
          <div className="rounded bg-[#0b111a] p-2.5">
            <div className="font-semibold text-emerald-400">Systems</div>
            <p className="mt-0.5 text-slate-300">{brief.layers.systems}</p>
          </div>
          <div className="rounded bg-[#0b111a] p-2.5">
            <div className="font-semibold text-amber-400">Engineering</div>
            <p className="mt-0.5 text-slate-300">{brief.layers.engineering}</p>
          </div>
        </div>
      )}
    </div>
  );
}
