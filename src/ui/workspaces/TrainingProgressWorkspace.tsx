import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { WorkspaceId } from '../../core/types/aircraft';
import { TRAINING_MODULES, getTrainingModule } from '../../sim/training/curriculum';
import { serializeTrainingProgress } from '../../sim/training/trainingEngine';
import { trainingStore, useTrainingState } from '../../state/TrainingStore';

interface TrainingProgressWorkspaceProps {
  onSelectWorkspace: (ws: WorkspaceId) => void;
}

export function TrainingProgressWorkspace({
  onSelectWorkspace,
}: TrainingProgressWorkspaceProps) {
  const session = useTrainingState();
  const [confirmReset, setConfirmReset] = useState(false);

  const records = TRAINING_MODULES.map((mod) => ({
    mod,
    rec: session.modules[mod.id],
  }));

  const completedModules = records.filter((r) => r.rec?.status === 'completed');
  const totalStepsVerified = records.reduce(
    (sum, r) => sum + (r.rec?.completedStepIds.length ?? 0),
    0,
  );
  const totalStepsPossible = TRAINING_MODULES.reduce((sum, m) => sum + m.steps.length, 0);
  const totalMistakes = records.reduce((sum, r) => sum + (r.rec?.mistakes.length ?? 0), 0);
  const avgScore =
    completedModules.length > 0
      ? Math.round(
          completedModules.reduce((sum, r) => sum + (r.rec?.bestScore ?? 0), 0) /
            completedModules.length,
        )
      : 0;

  const exportUrl = `data:application/json;charset=utf-8,${encodeURIComponent(
    serializeTrainingProgress(session),
  )}`;

  const handleLaunch = (moduleId: string) => {
    trainingStore.startModule(moduleId, true);
    onSelectWorkspace('flight-training');
  };

  return (
    <div
      className="mx-auto max-w-[1320px] space-y-5 p-5"
      data-testid="training-progress-workspace"
    >
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#121b29] px-5 py-4">
        <div>
          <div className="text-xs text-slate-400">
            Offline Competency Record · Stored Locally in Browser
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Training Progress &amp; Mastery Ledger
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportUrl}
            download="a320-aerolab-training-progress.json"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </a>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-950/50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Ledger</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  trainingStore.resetAllProgress();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onSelectWorkspace('flight-training')}
            className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            Back to Training
          </button>
        </div>
      </section>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4 font-mono tabular-nums">
        <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
          <div className="font-sans text-xs text-slate-400">Modules Completed</div>
          <div className="mt-1 text-2xl font-bold text-emerald-400">
            {completedModules.length} / {TRAINING_MODULES.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
          <div className="font-sans text-xs text-slate-400">Average Mastery Score</div>
          <div className="mt-1 text-2xl font-bold text-sky-400">
            {completedModules.length > 0 ? `${avgScore}%` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
          <div className="font-sans text-xs text-slate-400">Steps Verified</div>
          <div className="mt-1 text-2xl font-bold text-white">
            {totalStepsVerified} / {totalStepsPossible}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
          <div className="font-sans text-xs text-slate-400">Mistakes Flagged</div>
          <div className="mt-1 text-2xl font-bold text-amber-400">{totalMistakes}</div>
        </div>
      </section>

      {/* Full Modules A-H Ledger Table */}
      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-5">
        <h2 className="border-b border-slate-800 pb-3 font-display text-base font-semibold text-white">
          Curriculum Mastery Matrix (Modules A–H)
        </h2>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Module</th>
                <th className="py-2.5 pr-4 font-medium">Domain</th>
                <th className="py-2.5 pr-4 font-medium">Prerequisites</th>
                <th className="py-2.5 pr-4 font-medium">Steps</th>
                <th className="py-2.5 pr-4 font-medium">Best Score</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {records.map(({ mod, rec }) => {
                const status = rec?.status ?? 'not-started';
                const prereqText =
                  mod.prerequisiteIds.length > 0
                    ? mod.prerequisiteIds
                        .map((id) => `Mod ${getTrainingModule(id)?.letter ?? id}`)
                        .join(', ')
                    : 'None';
                return (
                  <tr key={mod.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">
                        Module {mod.letter} · {mod.title}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">{mod.category}</td>
                    <td className="py-3 pr-4 text-slate-400">{prereqText}</td>
                    <td className="py-3 pr-4 font-mono text-slate-200 tabular-nums">
                      {rec?.completedStepIds.length ?? 0} / {mod.steps.length}
                    </td>
                    <td className="py-3 pr-4 font-mono font-semibold text-sky-400 tabular-nums">
                      {rec && rec.bestScore > 0 ? `${rec.bestScore}%` : '—'}
                    </td>
                    <td className="py-3 pr-4">
                      {status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          COMPLETED
                        </span>
                      ) : status === 'in-progress' ? (
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-400">
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          IN PROGRESS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                          <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                          NOT STARTED
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleLaunch(mod.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0b111a] px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        {status === 'completed' ? (
                          <>
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Replay</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>Launch</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
