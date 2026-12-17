import { useEffect, useRef, useState } from 'react';
import { simStore } from '../../state/SimStore';
import { ViewportEngine } from '../../viz3d/ViewportEngine';

export function ViewportCanvas() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViewportEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ViewportEngine({
      container,
      getState: () => simStore.kernel.getState(),
      onTickSim: (elapsedSec, nowMs) => simStore.tickFromRenderLoop(elapsedSec, nowMs),
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    const observer = new ResizeObserver(() => {
      engine.resize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0d1521]">
      <div
        ref={mountRef}
        data-testid="a320-webgl-viewport"
        className="h-full w-full"
      />
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0d1521] p-6 text-center">
          <div className="max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              WebGL Context Interrupted
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              The graphics context was temporarily suspended by the browser. Reload or switch workspaces to restore the 3D airframe view.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
