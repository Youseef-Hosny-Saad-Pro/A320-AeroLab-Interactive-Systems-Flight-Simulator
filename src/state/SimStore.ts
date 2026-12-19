import { useSyncExternalStore } from 'react';
import { cockpitAudio } from '../audio/CockpitAudioEngine';
import type { AircraftState, SimCommand } from '../core/types/aircraft';
import { SimulationKernel } from '../sim/SimulationKernel';

class SimStore {
  public readonly kernel: SimulationKernel;
  private listeners = new Set<() => void>();
  private snapshot: AircraftState;
  private lastUiNotifyMs = 0;
  private readonly uiIntervalMs = 66; // ~15 Hz UI subscription cap

  constructor() {
    this.kernel = new SimulationKernel('cold-dark-apron');
    this.snapshot = this.cloneSnapshot(this.kernel.getState());
  }

  public getSnapshot = (): AircraftState => {
    return this.snapshot;
  };

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public dispatch = (cmd: SimCommand): void => {
    this.kernel.dispatch(cmd);
    this.publishSnapshot(true);
    if (cmd.type !== 'STEP_SIM' && cmd.type !== 'SET_VIEW_OPTIONS') {
      cockpitAudio.playSwitchClick();
    }
  };

  public tickFromRenderLoop = (elapsedSec: number, nowMs: number): void => {
    this.kernel.advanceFrame(elapsedSec);
    cockpitAudio.syncFromState(this.kernel.getState(), nowMs);
    if (nowMs - this.lastUiNotifyMs >= this.uiIntervalMs) {
      this.publishSnapshot(false, nowMs);
    }
  };

  private publishSnapshot(immediate: boolean, nowMs = performance.now()): void {
    if (!immediate && nowMs - this.lastUiNotifyMs < this.uiIntervalMs) {
      return;
    }
    this.lastUiNotifyMs = nowMs;
    this.snapshot = this.cloneSnapshot(this.kernel.getState());
    for (const listener of this.listeners) {
      listener();
    }
  }

  private cloneSnapshot(s: AircraftState): AircraftState {
    const sys = s.systems;
    const b = sys.electrical.buses;
    return {
      ...s,
      clock: { ...s.clock },
      atmosphere: { ...s.atmosphere },
      environment: { ...s.environment },
      kinematics: {
        ...s.kinematics,
        positionNedM: { ...s.kinematics.positionNedM },
        velocityBodyMps: { ...s.kinematics.velocityBodyMps },
        orientation: { ...s.kinematics.orientation },
        eulerDeg: { ...s.kinematics.eulerDeg },
      },
      massBalance: { ...s.massBalance },
      surfaces: {
        ...s.surfaces,
        n1Percent: [s.surfaces.n1Percent[0], s.surfaces.n1Percent[1]],
      },
      systems: {
        electrical: {
          ...sys.electrical,
          buses: {
            AC1: { ...b.AC1 },
            AC2: { ...b.AC2 },
            AC_ESS: { ...b.AC_ESS },
            AC_ESS_SHED: { ...b.AC_ESS_SHED },
            DC1: { ...b.DC1 },
            DC2: { ...b.DC2 },
            DC_BAT: { ...b.DC_BAT },
            DC_ESS: { ...b.DC_ESS },
          },
        },
        apu: { ...sys.apu },
        fuel: { ...sys.fuel },
        pneumatic: {
          ...sys.pneumatic,
          starterAirAvailable: [
            sys.pneumatic.starterAirAvailable[0],
            sys.pneumatic.starterAirAvailable[1],
          ],
        },
        ecs: { ...sys.ecs },
        hydraulic: { ...sys.hydraulic },
        propulsion: {
          ...sys.propulsion,
          engines: [
            { ...sys.propulsion.engines[0] },
            { ...sys.propulsion.engines[1] },
          ],
        },
        flightControls: {
          ...sys.flightControls,
          sidestick: { ...sys.flightControls.sidestick },
        },
        gearBrakes: {
          ...sys.gearBrakes,
          brakeTempC: [sys.gearBrakes.brakeTempC[0], sys.gearBrakes.brakeTempC[1]],
        },
        avionics: {
          ...sys.avionics,
          fcu: { ...sys.avionics.fcu },
          alerts: sys.avionics.alerts.map((a) => ({ ...a })),
        },
        exteriorLights: { ...sys.exteriorLights },
        antiIce: { ...sys.antiIce },
        doors: { ...sys.doors },
        faults: { ...sys.faults },
      },
      flightDynamics: {
        ...s.flightDynamics,
        bodyRatesDegPerSec: { ...s.flightDynamics.bodyRatesDegPerSec },
        aero: { ...s.flightDynamics.aero },
      },
      viewOptions: { ...s.viewOptions },
    };
  }
}

export const simStore = new SimStore();

export function useAircraftState(): AircraftState {
  return useSyncExternalStore(simStore.subscribe, simStore.getSnapshot);
}
