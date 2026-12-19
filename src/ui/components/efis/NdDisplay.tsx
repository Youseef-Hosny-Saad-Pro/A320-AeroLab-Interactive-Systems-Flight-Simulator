import type { AircraftState } from '../../../core/types/aircraft';
import { computeEfisTelemetry, computeNdWaypoints } from '../../../sim/avionics/efis';

interface NdDisplayProps {
  state: AircraftState;
}

export function NdDisplay({ state }: NdDisplayProps) {
  const { avionics } = state.systems;
  const fcu = avionics.fcu;
  const efis = computeEfisTelemetry(state);

  if (!avionics.ndCaptPowered) {
    return (
      <div
        className="flex h-[292px] flex-col items-center justify-center rounded-lg border border-slate-700 bg-[#05080d] p-4 font-mono"
        data-testid="nd-display"
        data-powered="false"
      >
        <div className="text-xs font-semibold tracking-wider text-slate-500">
          CAPT ND · DU 2
        </div>
        <div className="mt-2 text-sm text-amber-400">
          MAP NOT AVAIL · AC ESS SHED OFF
        </div>
      </div>
    );
  }

  const rangeNm = fcu.ndRangeNm;
  const cx = 120;
  const cy = fcu.ndMode === 'ARC' ? 168 : 112;
  const radius = fcu.ndMode === 'ARC' ? 128 : 82;

  const hdgRad = ((efis.headingDeg - 90) * Math.PI) / 180;
  const bugAngleDeg = fcu.selectedHdgDeg - efis.headingDeg;

  const liveWaypoints = computeNdWaypoints(state);
  const waypointPoints = liveWaypoints.map((wp) => {
    const relDeg = fcu.ndMode === 'PLAN' ? wp.bearingDeg : wp.bearingDeg - efis.headingDeg;
    const rad = ((relDeg - 90) * Math.PI) / 180;
    const r = Math.min(1.05, wp.distNm / rangeNm) * radius;
    return {
      ...wp,
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r,
    };
  });

  const activeWp =
    state.scenarioId === 'approach-conf2'
      ? liveWaypoints[0]
      : liveWaypoints.find((w) => w.id === 'NARAK') ?? liveWaypoints[1];
  const polyPoints = waypointPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div
      className="flex h-[292px] flex-col justify-between rounded-lg border border-slate-700 bg-[#060a10] p-2 font-mono select-none"
      data-testid="nd-display"
      data-powered="true"
      data-nd-mode={fcu.ndMode}
      data-nd-range={fcu.ndRangeNm}
    >
      {/* Top Bar: Live GS / TAS / Wind / Active Waypoint */}
      <div className="flex items-start justify-between text-[10px] leading-tight tabular-nums">
        <div>
          <div className="text-slate-400">
            GS <span className="font-bold text-emerald-400">{Math.round(state.flightDynamics.groundSpeedKt)}</span>{' '}
            TAS <span className="font-bold text-emerald-400">{Math.round(state.kinematics.tasKt)}</span>
          </div>
          <div className="mt-0.5 text-emerald-400">
            {String(state.environment.windDirDeg).padStart(3, '0')}° / {Math.round(state.environment.windKt)} KT{' '}
            <span className="text-slate-500">· {fcu.ndMode}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="font-bold text-emerald-400">{activeWp.id}</div>
          <div className="text-sky-400">
            {activeWp.distNm.toFixed(1)} NM · {activeWp.altConstraint ?? '—'}
          </div>
        </div>
      </div>

      {/* Compass Rose / Arc + Synthetic Route */}
      <div className="relative flex-1 overflow-hidden">
        {!efis.navValid ? (
          <div className="flex h-full flex-col items-center justify-center">
            <span className="border border-amber-500 px-2 py-0.5 text-xs font-bold text-amber-400">
              MAP NOT AVAIL
            </span>
            <span className="mt-1 text-[10px] text-slate-400">ADIRU NOT ALIGNED</span>
          </div>
        ) : (
          <svg viewBox="0 0 240 205" className="h-full w-full">
            {/* Range rings */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#475569"
              strokeWidth="1.2"
            />
            <circle
              cx={cx}
              cy={cy}
              r={radius * 0.5}
              fill="none"
              stroke="#334155"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text x={cx - radius + 6} y={cy - 4} fill="#38bdf8" fontSize="9">
              {rangeNm / 2}
            </text>
            <text x={cx - radius - 2} y={cy - radius * 0.55} fill="#38bdf8" fontSize="9">
              {rangeNm}
            </text>

            {/* Cardinal Ticks */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rel = fcu.ndMode === 'PLAN' ? deg : deg - efis.headingDeg;
              const rad = ((rel - 90) * Math.PI) / 180;
              const x1 = cx + Math.cos(rad) * (radius - 5);
              const y1 = cy + Math.sin(rad) * (radius - 5);
              const x2 = cx + Math.cos(rad) * radius;
              const y2 = cy + Math.sin(rad) * radius;
              const tx = cx + Math.cos(rad) * (radius - 13);
              const ty = cy + Math.sin(rad) * (radius - 13) + 3;
              return (
                <g key={deg}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#94a3b8" strokeWidth="1.2" />
                  <text
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="8"
                  >
                    {String(Math.round(deg / 10)).padStart(2, '0')}
                  </text>
                </g>
              );
            })}

            {/* Selected Heading Bug */}
            <g transform={`translate(${cx}, ${cy}) rotate(${fcu.ndMode === 'PLAN' ? fcu.selectedHdgDeg : bugAngleDeg})`}>
              <polygon
                points={`0,${-radius - 2} -4,${-radius - 9} 4,${-radius - 9}`}
                fill={fcu.hdgManaged ? '#22c55e' : '#38bdf8'}
              />
            </g>

            {/* Flight Plan Polyline (LFBO -> TOU -> NARAK -> FJR -> LFML) */}
            <polyline
              points={polyPoints}
              fill="none"
              stroke={fcu.hdgManaged ? '#22c55e' : '#22c55e'}
              strokeDasharray={fcu.hdgManaged ? undefined : '5 3'}
              strokeWidth="2"
            />
            {waypointPoints.map((wp) => (
              <g key={wp.id}>
                <polygon
                  points={`${wp.x},${wp.y - 4} ${wp.x + 4},${wp.y} ${wp.x},${wp.y + 4} ${wp.x - 4},${wp.y}`}
                  fill="#060a10"
                  stroke="#e879f9"
                  strokeWidth="1.4"
                />
                <text x={wp.x + 6} y={wp.y + 3} fill="#22c55e" fontSize="8">
                  {wp.id}
                </text>
              </g>
            ))}

            {/* Aircraft Delta Symbol */}
            <path
              d={`M ${cx} ${cy - 8} V ${cy + 8} M ${cx - 8} ${cy + 1} H ${cx + 8} M ${cx - 4} ${cy + 6} H ${cx + 4}`}
              stroke="#facc15"
              strokeWidth="2.4"
            />
            {fcu.ndMode === 'VOR' && (
              <line
                x1={cx}
                y1={cy}
                x2={cx + Math.cos(hdgRad) * radius}
                y2={cy + Math.sin(hdgRad) * radius}
                stroke="#38bdf8"
                strokeDasharray="3 3"
                strokeWidth="1.2"
              />
            )}
          </svg>
        )}
      </div>

      {/* Bottom VOR/ADF Status Footer */}
      <div className="flex items-center justify-between border-t border-slate-800 pt-1 text-[9px] text-slate-400">
        <span>VOR1 TOU 117.70</span>
        <span className="text-emerald-400">GPS PRIMARY</span>
        <span>VOR2 FJR 114.45</span>
      </div>
    </div>
  );
}
