import type { AircraftState } from '../../../core/types/aircraft';

interface EwdDisplayProps {
  state: AircraftState;
}

function N1Dial({
  label,
  n1Pct,
  egtC,
  n2Pct,
  ffKgSec,
  phase,
}: {
  label: string;
  n1Pct: number;
  egtC: number;
  n2Pct: number;
  ffKgSec: number;
  phase: string;
}) {
  const frac = Math.min(1, Math.max(0, n1Pct / 105));
  const arcLen = 152;
  const dashOffset = arcLen * (1 - frac);

  return (
    <div className="flex flex-col items-center rounded border border-slate-800 bg-[#0b111a] px-2 py-1.5">
      <div className="flex w-full items-center justify-between text-[10px] text-slate-400">
        <span>{label}</span>
        <span className={phase === 'RUNNING' ? 'text-emerald-400' : 'text-amber-400'}>
          {phase}
        </span>
      </div>
      <svg viewBox="0 0 110 66" className="h-[58px] w-[104px]">
        <path
          d="M 16 56 A 40 40 0 1 1 94 56"
          fill="none"
          stroke="#1e293b"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M 16 56 A 40 40 0 1 1 94 56"
          fill="none"
          stroke={n1Pct > 96 ? '#f59e0b' : '#22c55e'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={dashOffset}
        />
        <text
          x="55"
          y="46"
          textAnchor="middle"
          fill="#22c55e"
          fontSize="14"
          fontWeight="bold"
          fontFamily="monospace"
        >
          {n1Pct.toFixed(1)}%
        </text>
      </svg>
      <div className="grid w-full grid-cols-3 gap-1 text-center text-[10px] tabular-nums">
        <div>
          <div className="text-[9px] text-slate-500">EGT</div>
          <div className={egtC > 900 ? 'text-amber-400' : 'text-emerald-400'}>
            {Math.round(egtC)}°
          </div>
        </div>
        <div>
          <div className="text-[9px] text-slate-500">N2</div>
          <div className="text-emerald-400">{n2Pct.toFixed(0)}%</div>
        </div>
        <div>
          <div className="text-[9px] text-slate-500">FF</div>
          <div className="text-emerald-400">{(ffKgSec * 3600).toFixed(0)}</div>
        </div>
      </div>
    </div>
  );
}

export function EwdDisplay({ state }: EwdDisplayProps) {
  const { avionics, propulsion } = state.systems;

  if (!avionics.ewdPowered) {
    return (
      <div
        className="flex h-[292px] flex-col items-center justify-center rounded-lg border border-slate-700 bg-[#05080d] p-4 font-mono"
        data-testid="ewd-display"
        data-powered="false"
      >
        <div className="text-xs font-semibold tracking-wider text-slate-500">
          ECAM E/WD · UPPER DU
        </div>
        <div className="mt-2 text-sm text-amber-400">DISPLAY UNPOWERED</div>
      </div>
    );
  }

  return (
    <div
      className="flex h-[292px] flex-col justify-between rounded-lg border border-slate-700 bg-[#060a10] p-2 font-mono select-none"
      data-testid="ewd-display"
      data-powered="true"
    >
      {/* Twin CFM56 Primary Parameters */}
      <div className="grid grid-cols-2 gap-2">
        <N1Dial
          label="ENG 1"
          n1Pct={propulsion.engines[0].n1Pct}
          egtC={propulsion.engines[0].egtC}
          n2Pct={propulsion.engines[0].n2Pct}
          ffKgSec={propulsion.engines[0].fuelFlowKgSec}
          phase={propulsion.engines[0].phase}
        />
        <N1Dial
          label="ENG 2"
          n1Pct={propulsion.engines[1].n1Pct}
          egtC={propulsion.engines[1].egtC}
          n2Pct={propulsion.engines[1].n2Pct}
          ffKgSec={propulsion.engines[1].fuelFlowKgSec}
          phase={propulsion.engines[1].phase}
        />
      </div>

      {/* FOB & Slats/Flaps Configuration Indicator */}
      <div className="flex items-center justify-between rounded border border-slate-800 bg-[#0b111a] px-2 py-1 text-[10.5px] tabular-nums">
        <div>
          <span className="text-slate-400">FOB </span>
          <span className="font-bold text-emerald-400">
            {Math.round(state.massBalance.totalFuelKg)} KG
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-sky-400">S {state.surfaces.slatDeg.toFixed(0)}°</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-bold text-emerald-400">
            CONF {state.surfaces.flapConfig}
          </span>
          <span className="text-sky-400">F {state.surfaces.flapDeg.toFixed(0)}°</span>
        </div>
      </div>

      {/* ECAM Warning / Caution / Memo Zone */}
      <div className="h-[80px] overflow-y-auto rounded border border-slate-800 bg-[#090e16] p-1.5">
        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
          <span>ECAM WARNINGS & MEMOS</span>
          <span>{avionics.alerts.length} ACTIVE</span>
        </div>
        {avionics.alerts.length === 0 ? (
          <div className="text-xs text-emerald-400">NO ACTIVE WARNINGS · NORMAL OPS</div>
        ) : (
          <ul className="space-y-1 text-[11px] leading-snug">
            {avionics.alerts.map((alert) => (
              <li
                key={alert.id}
                className={
                  alert.level === 'WARNING'
                    ? 'font-bold text-red-400'
                    : alert.level === 'CAUTION'
                      ? 'font-semibold text-amber-400'
                      : 'text-emerald-400'
                }
              >
                [{alert.system}] {alert.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
