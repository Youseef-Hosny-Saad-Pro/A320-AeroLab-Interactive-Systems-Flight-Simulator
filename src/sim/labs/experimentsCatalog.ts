import { casToTasKt, computeAtmosphere, knotsToMps } from '../../core/atmosphere/isa';
import { clamp } from '../../core/math/vec3';
import type { FlapConfigId } from '../../core/types/aircraft';
import { A320_214_PROFILE, FLAP_SCHEDULE } from '../../data/variants/a320_214';
import { computeAerodynamics, computeLevelTrim } from '../dynamics/aeroModel';

export type ExperimentSubject =
  | 'Fluid Mechanics'
  | 'Aerodynamics'
  | 'Flight Mechanics'
  | 'Propulsion & Thermo'
  | 'Aircraft Performance'
  | 'Aircraft Structures';

export interface ExperimentSweepConfig {
  paramLabel: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultConstAltitudeFt: number;
  defaultConstMassKg: number;
  defaultFlapConfig: FlapConfigId;
}

export interface ExperimentPoint {
  x: number;
  primaryY: number;
  secondaryY: number;
  tertiaryVal: number;
}

export interface ExperimentResult {
  points: ExperimentPoint[];
  primaryLabel: string;
  primaryUnit: string;
  secondaryLabel: string;
  secondaryUnit: string;
  tertiaryLabel: string;
  tertiaryUnit: string;
}

export interface EngineeringExperimentDef {
  id: string;
  number: number;
  title: string;
  subject: ExperimentSubject;
  priority: 'Core' | 'Intermediate' | 'Advanced';
  objective: string;
  background: string;
  independentVar: string;
  dependentVars: string;
  conclusion: string;
  sweep: ExperimentSweepConfig;
  run: (opts: {
    altitudeFt: number;
    massKg: number;
    flapConfig: FlapConfigId;
    minVal: number;
    maxVal: number;
  }) => ExperimentResult;
}

const G0 = 9.80665;
const S_WING = A320_214_PROFILE.dimensions.wingAreaM2.value;

function makeRange(min: number, max: number, count = 19): number[] {
  const arr: number[] = [];
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const span = Math.max(1e-6, hi - lo);
  for (let i = 0; i < count; i++) {
    arr.push(Number((lo + (span * i) / (count - 1)).toFixed(3)));
  }
  return arr;
}

export const ENGINEERING_EXPERIMENTS: EngineeringExperimentDef[] = [
  {
    id: 'exp-01-airspeed-lift',
    number: 1,
    title: 'Effect of Airspeed on Lift & Dynamic Pressure',
    subject: 'Fluid Mechanics',
    priority: 'Core',
    objective: 'Verify quadratic dependence of aerodynamic Lift (L) and dynamic pressure (q̄) on True Airspeed at fixed angle of attack.',
    background: 'Bernoulli incompressible/compressible stagnation relationships yield q̄ = ½ρV², so Lift scales with V² for constant C_L.',
    independentVar: 'True Airspeed V_TAS (kt)',
    dependentVars: 'Lift L (kN), Dynamic Pressure q̄ (kPa)',
    conclusion: 'Doubling airspeed quadruples aerodynamic Lift and dynamic pressure at constant α and altitude.',
    sweep: { paramLabel: 'V_TAS', unit: 'kt', min: 110, max: 460, step: 15, defaultConstAltitudeFt: 10000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const points = makeRange(minVal, maxVal).map((vKt) => {
        const vMps = knotsToMps(vKt);
        const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
        const mach = vMps / atm.speedOfSoundMps;
        const res = computeAerodynamics({
          alphaDeg: 4.0, betaDeg: 0, tasMps: vMps, mach, dynamicPressurePa: qBar,
          altitudeAglM: 1000, flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0,
          spoilersFrac: 0, elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0,
          rudderDeg: 0, thsTrimDeg: 0, cgPercentMac: 27, massKg, thrustN: 50000,
          bodyRatesRadPerSec: { p: 0, q: 0, r: 0 }, alphaProtActive: false, highSpeedProtActive: false,
        });
        return {
          x: vKt,
          primaryY: Number((res.state.liftN / 1000).toFixed(1)),
          secondaryY: Number((qBar / 1000).toFixed(2)),
          tertiaryVal: Number(res.state.loadFactorNz.toFixed(2)),
        };
      });
      return {
        points,
        primaryLabel: 'Lift Force', primaryUnit: 'kN',
        secondaryLabel: 'Dynamic Pressure q̄', secondaryUnit: 'kPa',
        tertiaryLabel: 'Load Factor n_z', tertiaryUnit: 'g',
      };
    },
  },
  {
    id: 'exp-02-aoa-polar',
    number: 2,
    title: 'Angle of Attack Sweep, Flow Separation & Stall',
    subject: 'Aerodynamics',
    priority: 'Core',
    objective: 'Map linear lift slope C_Lα, parabolic drag buildup, and post-stall boundary-layer lift collapse past α_stall.',
    background: 'Attached airflow maintains linear C_L up to ~14–16° depending on slats; beyond α_stall separation destroys lift and spikes drag.',
    independentVar: 'Angle of Attack α (deg)',
    dependentVars: 'Lift Coefficient C_L, Drag Coefficient C_D',
    conclusion: 'Leading-edge slats delay α_stall by ~2.4° while post-stall operation causes severe L/D collapse.',
    sweep: { paramLabel: 'Angle of Attack α', unit: 'deg', min: -4, max: 24, step: 1, defaultConstAltitudeFt: 5000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(210);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 21).map((aDeg) => {
        const res = computeAerodynamics({
          alphaDeg: aDeg, betaDeg: 0, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
          altitudeAglM: 1000, flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0,
          spoilersFrac: 0, elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0,
          rudderDeg: 0, thsTrimDeg: 0, cgPercentMac: 27, massKg, thrustN: 50000,
          bodyRatesRadPerSec: { p: 0, q: 0, r: 0 }, alphaProtActive: false, highSpeedProtActive: false,
        });
        return {
          x: aDeg,
          primaryY: Number(res.state.cl.toFixed(3)),
          secondaryY: Number(res.state.cd.toFixed(4)),
          tertiaryVal: Number(res.state.liftToDrag.toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Lift Coeff C_L', primaryUnit: '',
        secondaryLabel: 'Drag Coeff C_D', secondaryUnit: '',
        tertiaryLabel: 'L/D Ratio', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-03-flap-config',
    number: 3,
    title: 'Fowler Flap & Slat Deployment vs L/D & Stall Speed',
    subject: 'Aerodynamics',
    priority: 'Core',
    objective: 'Quantify how flap configurations (0 -> FULL) shift C_L,max, approach stall speed V_S1g, and total drag at 160 kt.',
    background: 'Fowler flaps extend chord and camber for low-speed lift while adding profile drag for steeper stabilized approaches.',
    independentVar: 'Flap Deflection δ_f (deg)',
    dependentVars: 'Clean-Approach V_S1g (kt), Drag Force (kN)',
    conclusion: 'CONF FULL drops 1g stall speed ~25 kt lower than clean wing at the cost of +150% drag.',
    sweep: { paramLabel: 'Flap Deflection', unit: 'deg', min: 0, max: 40, step: 5, defaultConstAltitudeFt: 2500, defaultConstMassKg: 64000, defaultFlapConfig: '2' },
    run: ({ altitudeFt, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const vMps = knotsToMps(160);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 11).map((flapDeg) => {
        const slatDeg = flapDeg <= 0.1 ? 0 : flapDeg < 14 ? 18 : flapDeg < 25 ? 22 : 27;
        const clMaxRes = computeAerodynamics({
          alphaDeg: 14.2 + 2.4 * (slatDeg / 27), betaDeg: 0, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
          altitudeAglM: 800, flapDeg, slatDeg, gearExtension: 1, spoilersFrac: 0,
          elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0, rudderDeg: 0, thsTrimDeg: 0,
          cgPercentMac: 27, massKg, thrustN: 50000, bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
          alphaProtActive: false, highSpeedProtActive: false,
        });
        const trimRes = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach: vMps / atm.speedOfSoundMps,
          flapDeg, slatDeg, gearExtension: 1, cgPercentMac: 27,
        });
        const vsMps = Math.sqrt((2 * massKg * G0) / (atm.densityKgM3 * S_WING * Math.max(0.5, clMaxRes.state.cl)));
        return {
          x: flapDeg,
          primaryY: Number((vsMps / 0.514444).toFixed(1)),
          secondaryY: Number((trimRes.dragN / 1000).toFixed(1)),
          tertiaryVal: Number(clMaxRes.state.cl.toFixed(2)),
        };
      });
      return {
        points,
        primaryLabel: '1g Stall Speed V_S1g', primaryUnit: 'kt',
        secondaryLabel: 'Trimmed Drag (160 kt)', secondaryUnit: 'kN',
        tertiaryLabel: 'Peak C_L,max', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-04-mass-performance',
    number: 4,
    title: 'Aircraft Gross Mass vs Trim Alpha, Stall Speed & Drag',
    subject: 'Aircraft Performance',
    priority: 'Core',
    objective: 'Evaluate how increasing payload/fuel from OEW (42.6 t) to MTOW (77.0 t) raises required C_L, induced drag, and stall margin.',
    background: 'In 1g level flight L = W, so heavier gross weights demand higher α or airspeed, magnifying induced drag D_i ∝ W².',
    independentVar: 'Gross Mass (t)',
    dependentVars: 'Trim Drag at FL350 (kN), Clean V_S1g at SL (kt)',
    conclusion: 'Higher mass shifts optimal climb/cruise speeds upward and compresses high-altitude buffet margins.',
    sweep: { paramLabel: 'Gross Mass', unit: 't', min: 44, max: 77, step: 2, defaultConstAltitudeFt: 35000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const atmSl = computeAtmosphere(0, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(449);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 17).map((massTons) => {
        const massKg = massTons * 1000;
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach: vMps / atm.speedOfSoundMps,
          flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0, cgPercentMac: 27,
        });
        const vsKt = Math.sqrt((2 * massKg * G0) / (atmSl.densityKgM3 * S_WING * 1.48)) / 0.514444;
        return {
          x: massTons,
          primaryY: Number((trim.dragN / 1000).toFixed(2)),
          secondaryY: Number(vsKt.toFixed(1)),
          tertiaryVal: Number(trim.alphaDeg.toFixed(2)),
        };
      });
      return {
        points,
        primaryLabel: 'Cruise Drag', primaryUnit: 'kN',
        secondaryLabel: 'SL 1g Stall Speed', secondaryUnit: 'kt',
        tertiaryLabel: 'Trim AoA α', tertiaryUnit: 'deg',
      };
    },
  },
  {
    id: 'exp-05-thrust-accel',
    number: 5,
    title: 'Excess Thrust, Climb Gradient & Acceleration Power',
    subject: 'Flight Mechanics',
    priority: 'Core',
    objective: 'Compute excess thrust (T − D) and maximum steady climb rate across CAS from 150 to 340 kt at FL100.',
    background: 'Specific excess power P_s = V·(T − D)/W governs vertical climb rate V/S and energy acceleration potential.',
    independentVar: 'Calibrated Airspeed CAS (kt)',
    dependentVars: 'Max Climb Rate (fpm), Excess Thrust T−D (kN)',
    conclusion: 'Best climb rate V_y occurs where (T − D)·V is maximized near Green Dot / 250–280 kt CAS.',
    sweep: { paramLabel: 'CAS', unit: 'kt', min: 150, max: 340, step: 10, defaultConstAltitudeFt: 10000, defaultConstMassKg: 68000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const points = makeRange(minVal, maxVal, 19).map((casKt) => {
        const tasMps = knotsToMps(casKt / Math.sqrt(Math.max(0.25, atm.densityRatioSigma)));
        const mach = tasMps / atm.speedOfSoundMps;
        const qBar = 0.5 * atm.densityKgM3 * tasMps * tasMps;
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach,
          flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0, cgPercentMac: 27,
        });
        const mctPerEng = A320_214_PROFILE.propulsion.maxContinuousThrustKn.value;
        const availThrustKn = 2 * mctPerEng * Math.pow(atm.densityRatioSigma, 0.72) * Math.max(0.55, 1 - 0.18 * mach);
        const dragKn = trim.dragN / 1000;
        const excessKn = availThrustKn - dragKn;
        const rocFpm = ((excessKn * 1000 * tasMps) / (massKg * G0)) * 196.85;
        return {
          x: casKt,
          primaryY: Math.round(rocFpm),
          secondaryY: Number(excessKn.toFixed(1)),
          tertiaryVal: Number((trim.cl / Math.max(0.005, trim.cd)).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Climb Rate (MCT)', primaryUnit: 'fpm',
        secondaryLabel: 'Excess Thrust (T−D)', secondaryUnit: 'kN',
        tertiaryLabel: 'L/D Ratio', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-06-cg-stability',
    number: 6,
    title: 'Center of Gravity (%MAC) vs Static Margin & THS Trim',
    subject: 'Flight Mechanics',
    priority: 'Core',
    objective: 'Investigate longitudinal static stability stiffness C_mα and required horizontal stabilizer trim across CG 17%–41% MAC.',
    background: 'Static margin (x_NP − x_CG)/MAC shrinks as CG moves aft toward the ~42% MAC neutral point, reducing pitch stiffness.',
    independentVar: 'Center of Gravity (%MAC)',
    dependentVars: 'Static Pitch Stiffness |C_mα| (/rad), Required THS Trim (deg)',
    conclusion: 'Aft CG saves tail-down trim drag in cruise but progressively reduces natural longitudinal pitch stability.',
    sweep: { paramLabel: 'CG Position', unit: '%MAC', min: 17, max: 41, step: 2, defaultConstAltitudeFt: 35000, defaultConstMassKg: 68000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(449);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const mach = vMps / atm.speedOfSoundMps;
      const points = makeRange(minVal, maxVal, 17).map((cgPct) => {
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach,
          flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0, cgPercentMac: cgPct,
        });
        const sm = clamp((42 - cgPct) / 100, 0.01, 0.28);
        const cmAlphaAbs = sm * 5.2;
        return {
          x: cgPct,
          primaryY: Number(cmAlphaAbs.toFixed(3)),
          secondaryY: Number(trim.thsTrimDeg.toFixed(2)),
          tertiaryVal: Number((trim.dragN / 1000).toFixed(2)),
        };
      });
      return {
        points,
        primaryLabel: 'Stability |C_mα|', primaryUnit: '/rad',
        secondaryLabel: 'THS Trim Angle', secondaryUnit: 'deg',
        tertiaryLabel: 'Cruise Drag', tertiaryUnit: 'kN',
      };
    },
  },
  // Additional 16 experiments completing the 22-experiment catalog from Phase 0 §8
  {
    id: 'exp-07-isa-lapse',
    number: 7,
    title: 'ISA Atmospheric Pressure & Density Lapse (0–40,000 ft)',
    subject: 'Fluid Mechanics',
    priority: 'Core',
    objective: 'Map exponential tropospheric pressure and density drop up to the 36,089 ft tropopause isothermal shelf.',
    background: 'Standard lapse rate -6.5 K/km terminates at -56.5°C at 11 km, capping non-afterburning turbofan thrust ceilings.',
    independentVar: 'Pressure Altitude (ft)',
    dependentVars: 'Air Density ρ (kg/m³), Static Pressure (kPa)',
    conclusion: 'At FL350, ambient pressure falls below 24 kPa and air density drops to 31% of sea-level standard.',
    sweep: { paramLabel: 'Altitude', unit: 'ft', min: 0, max: 40000, step: 2500, defaultConstAltitudeFt: 0, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ minVal, maxVal }) => {
      const points = makeRange(minVal, maxVal, 17).map((alt) => {
        const atm = computeAtmosphere(alt, 0);
        return {
          x: Math.round(alt),
          primaryY: Number(atm.densityKgM3.toFixed(3)),
          secondaryY: Number((atm.pressurePa / 1000).toFixed(2)),
          tertiaryVal: Number(atm.temperatureC.toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Air Density ρ', primaryUnit: 'kg/m³',
        secondaryLabel: 'Static Pressure', secondaryUnit: 'kPa',
        tertiaryLabel: 'SAT Temp', tertiaryUnit: '°C',
      };
    },
  },
  {
    id: 'exp-08-compressibility',
    number: 8,
    title: 'Compressible Saint-Venant CAS vs TAS Divergence',
    subject: 'Fluid Mechanics',
    priority: 'Intermediate',
    objective: 'Measure the growing split between indicated 260 kt CAS and true airspeed V_TAS as altitude climbs to FL390.',
    background: 'Impact pressure pitot probes measure calibrated speed while aerodynamic distance covered depends on V_TAS ∝ V_CAS / √σ.',
    independentVar: 'Altitude (ft)',
    dependentVars: 'True Airspeed V_TAS (kt), Mach Number',
    conclusion: 'Constant 260 kt CAS accelerates from 260 kt TAS at SL to ~465 kt TAS (M0.81) near FL380.',
    sweep: { paramLabel: 'Altitude', unit: 'ft', min: 0, max: 39000, step: 2500, defaultConstAltitudeFt: 35000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ minVal, maxVal }) => {
      const points = makeRange(minVal, maxVal, 17).map((alt) => {
        const atm = computeAtmosphere(alt, 0);
        const tasKt = casToTasKt(260, atm);
        const mach = knotsToMps(tasKt) / atm.speedOfSoundMps;
        return {
          x: Math.round(alt),
          primaryY: Number(tasKt.toFixed(1)),
          secondaryY: Number(mach.toFixed(3)),
          tertiaryVal: Number((atm.speedOfSoundMps / 0.514444).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'TAS at 260 kt CAS', primaryUnit: 'kt',
        secondaryLabel: 'Mach Number', secondaryUnit: 'M',
        tertiaryLabel: 'Speed of Sound', tertiaryUnit: 'kt',
      };
    },
  },
  {
    id: 'exp-09-ground-effect',
    number: 9,
    title: 'Ground Effect Proximity Cushion & Induced Drag Drop',
    subject: 'Aerodynamics',
    priority: 'Intermediate',
    objective: 'Examine wingtip vortex suppression within one wingspan (34.1 m) above RWY 27L during flare & liftoff.',
    background: 'The runway plane constrains trailing wingtip downwash, lowering effective induced drag K by up to 36% near touchdown.',
    independentVar: 'Height AGL (m)',
    dependentVars: 'Induced Drag Reduction (%), Lift Cushion Boost (%)',
    conclusion: 'Entering ground effect below 10 m AGL increases L/D sharply, explaining float during excess-speed landings.',
    sweep: { paramLabel: 'Height AGL', unit: 'm', min: 0, max: 35, step: 2, defaultConstAltitudeFt: 85, defaultConstMassKg: 64000, defaultFlapConfig: 'FULL' },
    run: ({ flapConfig, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(85, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(142);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const freeAir = computeAerodynamics({
        alphaDeg: 4.5, betaDeg: 0, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
        altitudeAglM: 100, flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 1, spoilersFrac: 0,
        elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0, rudderDeg: 0, thsTrimDeg: 0, cgPercentMac: 27, massKg,
        thrustN: 40000, bodyRatesRadPerSec: { p: 0, q: 0, r: 0 }, alphaProtActive: false, highSpeedProtActive: false,
      });
      const points = makeRange(minVal, maxVal, 18).map((hM) => {
        const res = computeAerodynamics({
          alphaDeg: 4.5, betaDeg: 0, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
          altitudeAglM: hM, flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 1, spoilersFrac: 0,
          elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0, rudderDeg: 0, thsTrimDeg: 0, cgPercentMac: 27, massKg,
          thrustN: 40000, bodyRatesRadPerSec: { p: 0, q: 0, r: 0 }, alphaProtActive: false, highSpeedProtActive: false,
        });
        const gePct = res.state.groundEffectFactor * 100;
        const ldGainPct = ((res.state.liftToDrag - freeAir.state.liftToDrag) / freeAir.state.liftToDrag) * 100;
        return {
          x: Number(hM.toFixed(1)),
          primaryY: Number(ldGainPct.toFixed(1)),
          secondaryY: Number(gePct.toFixed(1)),
          tertiaryVal: Number(res.state.liftToDrag.toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'L/D Cushion Gain', primaryUnit: '%',
        secondaryLabel: 'Ground Effect Factor', secondaryUnit: '%',
        tertiaryLabel: 'Effective L/D', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-10-coffin-corner',
    number: 10,
    title: 'High-Altitude Compressibility & Wave Drag Rise (Mach 0.65–0.85)',
    subject: 'Aerodynamics',
    priority: 'Intermediate',
    objective: 'Identify transonic drag divergence above Mach 0.77 where shockwave formation steeply degrades L/D.',
    background: 'Above critical Mach M_crit, local supersonic pockets on the upper wing trigger wave drag proportional to (M − 0.77)².',
    independentVar: 'Mach Number',
    dependentVars: 'Aerodynamic L/D Ratio, Total Drag (kN)',
    conclusion: 'Long-range cruise sits near M0.76–0.78 just below steep transonic drag divergence.',
    sweep: { paramLabel: 'Mach', unit: 'M', min: 0.62, max: 0.85, step: 0.02, defaultConstAltitudeFt: 35000, defaultConstMassKg: 68000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const points = makeRange(minVal, maxVal, 17).map((mach) => {
        const vMps = mach * atm.speedOfSoundMps;
        const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach, flapDeg: 0, slatDeg: 0, gearExtension: 0, cgPercentMac: 27,
        });
        return {
          x: Number(mach.toFixed(3)),
          primaryY: Number((trim.cl / Math.max(0.005, trim.cd)).toFixed(2)),
          secondaryY: Number((trim.dragN / 1000).toFixed(1)),
          tertiaryVal: Number(trim.cd.toFixed(4)),
        };
      });
      return {
        points,
        primaryLabel: 'Cruise L/D', primaryUnit: '',
        secondaryLabel: 'Total Drag', secondaryUnit: 'kN',
        tertiaryLabel: 'Drag Coeff C_D', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-11-bank-load-factor',
    number: 11,
    title: 'Coordinated Turn Bank Angle vs Load Factor & Stall Speed',
    subject: 'Flight Mechanics',
    priority: 'Core',
    objective: 'Compute n_z = 1 / cos(φ) and accelerated stall speed V_S = V_S1g · √n_z from 0° to 60° bank.',
    background: 'Sustaining level altitude in a turn requires vertical lift L·cos(φ) = W, raising wing loading non-linearly.',
    independentVar: 'Bank Angle φ (deg)',
    dependentVars: 'Load Factor n_z (g), Turn Stall Speed Multiplier',
    conclusion: 'At 60° bank, load factor hits 2.00 g and stall speed increases by 41.4% (√2).',
    sweep: { paramLabel: 'Bank Angle φ', unit: 'deg', min: 0, max: 60, step: 5, defaultConstAltitudeFt: 10000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ minVal, maxVal }) => {
      const points = makeRange(minVal, maxVal, 17).map((phi) => {
        const nz = 1 / Math.cos((clamp(phi, 0, 75) * Math.PI) / 180);
        return {
          x: phi,
          primaryY: Number(nz.toFixed(3)),
          secondaryY: Number(Math.sqrt(nz).toFixed(3)),
          tertiaryVal: Number((150 * Math.sqrt(nz)).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Load Factor n_z', primaryUnit: 'g',
        secondaryLabel: 'Stall Speed Factor √n_z', secondaryUnit: '×',
        tertiaryLabel: 'Sample Stall (150kt base)', tertiaryUnit: 'kt',
      };
    },
  },
  {
    id: 'exp-12-gear-drag',
    number: 12,
    title: 'Landing Gear Extension Drag & Climb Penalty',
    subject: 'Aircraft Performance',
    priority: 'Intermediate',
    objective: 'Measure parasitic drag rise and second-segment climb gradient degradation across gear retraction 0%–100%.',
    background: 'Extended oleo struts and doors add ΔC_D0 ≈ 0.021, roughly doubling clean profile drag.',
    independentVar: 'Gear Extension (%)',
    dependentVars: 'Approach Drag at 165 kt (kN), L/D Ratio',
    conclusion: 'Prompt gear retraction after positive climb cuts drag by ~25–30%, protecting OEI climb gradients.',
    sweep: { paramLabel: 'Gear Extension', unit: '%', min: 0, max: 100, step: 10, defaultConstAltitudeFt: 1500, defaultConstMassKg: 66000, defaultFlapConfig: '1+F' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(165);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 11).map((pct) => {
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach: vMps / atm.speedOfSoundMps,
          flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: pct / 100, cgPercentMac: 27,
        });
        return {
          x: pct,
          primaryY: Number((trim.dragN / 1000).toFixed(2)),
          secondaryY: Number((trim.cl / trim.cd).toFixed(2)),
          tertiaryVal: Number(trim.cd.toFixed(4)),
        };
      });
      return {
        points,
        primaryLabel: 'Total Drag', primaryUnit: 'kN',
        secondaryLabel: 'L/D Ratio', secondaryUnit: '',
        tertiaryLabel: 'Drag Coeff C_D', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-13-spoiler-brake',
    number: 13,
    title: 'Speedbrake / Ground Spoiler Lift Dump & Drag',
    subject: 'Aerodynamics',
    priority: 'Intermediate',
    objective: 'Compare lift loss (-ΔC_L) and drag surge (+ΔC_D) across 0%–100% spoiler deployment.',
    background: 'Flight spoilers steepen descent without exceeding VMO; ground spoilers dump wing lift onto main wheels for braking.',
    independentVar: 'Spoiler Extension (%)',
    dependentVars: 'Drag Force at 240 kt (kN), Aerodynamic Lift (kN)',
    conclusion: 'Full spoilers cut C_L while tripling profile drag, transferring aircraft weight onto landing gear brakes.',
    sweep: { paramLabel: 'Spoiler Extension', unit: '%', min: 0, max: 100, step: 10, defaultConstAltitudeFt: 5000, defaultConstMassKg: 64000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, flapConfig, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const sched = FLAP_SCHEDULE[flapConfig];
      const vMps = knotsToMps(240);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 11).map((pct) => {
        const res = computeAerodynamics({
          alphaDeg: 3.0, betaDeg: 0, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
          altitudeAglM: 500, flapDeg: sched.flapDeg, slatDeg: sched.slatDeg, gearExtension: 0, spoilersFrac: pct / 100,
          elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0, rudderDeg: 0, thsTrimDeg: 0, cgPercentMac: 27, massKg,
          thrustN: 0, bodyRatesRadPerSec: { p: 0, q: 0, r: 0 }, alphaProtActive: false, highSpeedProtActive: false,
        });
        return {
          x: pct,
          primaryY: Number((res.state.dragN / 1000).toFixed(1)),
          secondaryY: Number((res.state.liftN / 1000).toFixed(1)),
          tertiaryVal: Number(res.state.liftToDrag.toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Drag Force', primaryUnit: 'kN',
        secondaryLabel: 'Lift Force', secondaryUnit: 'kN',
        tertiaryLabel: 'L/D Ratio', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-14-hotday-thrust',
    number: 14,
    title: 'Hot-Day ΔISA Temperature vs CFM56 Takeoff Thrust',
    subject: 'Propulsion & Thermo',
    priority: 'Core',
    objective: 'Determine static takeoff thrust lapse as ambient runway temperature rises from ISA -15°C to ISA +35°C.',
    background: 'Higher inlet temperature T₀ lowers density ρ = P/(R·T) and approaches EGT redline, forcing flat-rated thrust derate.',
    independentVar: 'ΔISA Deviation (°C)',
    dependentVars: 'Dual-Engine SLS Thrust (kN), TOGA EGT (°C)',
    conclusion: 'A +30°C hot runway reduces air density ~10%, cutting available takeoff thrust and elongating takeoff roll.',
    sweep: { paramLabel: 'ΔISA Deviation', unit: '°C', min: -15, max: 35, step: 5, defaultConstAltitudeFt: 85, defaultConstMassKg: 72000, defaultFlapConfig: '1+F' },
    run: ({ altitudeFt, minVal, maxVal }) => {
      const slsMax = A320_214_PROFILE.propulsion.slsMaxThrustKn.value;
      const points = makeRange(minVal, maxVal, 11).map((dIsa) => {
        const atm = computeAtmosphere(altitudeFt, dIsa);
        const thrustKn = 2 * slsMax * Math.pow(atm.densityRatioSigma, 0.72);
        const egtC = clamp(410 + 430 + (atm.temperatureC - 15) * 0.65, 320, 935);
        return {
          x: dIsa,
          primaryY: Number(thrustKn.toFixed(1)),
          secondaryY: Number(egtC.toFixed(1)),
          tertiaryVal: Number(atm.densityKgM3.toFixed(3)),
        };
      });
      return {
        points,
        primaryLabel: 'Total TOGA Thrust', primaryUnit: 'kN',
        secondaryLabel: 'Predicted EGT', secondaryUnit: '°C',
        tertiaryLabel: 'Ambient Density ρ', tertiaryUnit: 'kg/m³',
      };
    },
  },
  {
    id: 'exp-15-breguet-range',
    number: 15,
    title: 'Cruise Speed vs Specific Air Range (SAR)',
    subject: 'Aircraft Performance',
    priority: 'Advanced',
    objective: 'Locate Maximum Range Cruise (MRC) vs Long Range Cruise (LRC) across Mach 0.66–0.83 at FL350.',
    background: 'Specific Air Range SAR = V_TAS / W_f combines aerodynamic L/D with turbofan TSFC and compressibility rise.',
    independentVar: 'Cruise Mach',
    dependentVars: 'Specific Air Range (NM / 100 kg), Fuel Flow (kg/h)',
    conclusion: 'Flying faster than MRC into wave drag rapidly increases fuel burn per nautical mile.',
    sweep: { paramLabel: 'Mach', unit: 'M', min: 0.66, max: 0.83, step: 0.02, defaultConstAltitudeFt: 35000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const points = makeRange(minVal, maxVal, 15).map((mach) => {
        const vMps = mach * atm.speedOfSoundMps;
        const vKt = vMps / 0.514444;
        const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach, flapDeg: 0, slatDeg: 0, gearExtension: 0, cgPercentMac: 27,
        });
        const tsfcMgPerNs = 14.8 + 4.8 * mach; // ~18.5 mg/(N*s) at M0.78 [APPROX]
        const ffKgPerHr = (trim.dragN * tsfcMgPerNs * 1e-6) * 3600;
        const sarNmPer100Kg = (vKt / Math.max(100, ffKgPerHr)) * 100;
        return {
          x: Number(mach.toFixed(3)),
          primaryY: Number(sarNmPer100Kg.toFixed(2)),
          secondaryY: Math.round(ffKgPerHr),
          tertiaryVal: Number((trim.cl / trim.cd).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Specific Air Range', primaryUnit: 'NM/100kg',
        secondaryLabel: 'Total Fuel Flow', secondaryUnit: 'kg/h',
        tertiaryLabel: 'L/D Ratio', tertiaryUnit: '',
      };
    },
  },
  {
    id: 'exp-16-n1-thrust-curve',
    number: 16,
    title: 'High-Bypass Fan N1 (%) vs Non-Linear Thrust & Fuel Flow',
    subject: 'Propulsion & Thermo',
    priority: 'Core',
    objective: 'Map the CFM56-5B4/3 N1²·³⁵ thrust law across idle (20% N1) to TOGA (98.5% N1).',
    background: 'Because fan mass flow and jet velocity increment both scale with N1, the final 20% N1 delivers nearly half of peak thrust.',
    independentVar: 'Fan Speed N1 (%)',
    dependentVars: 'Single-Engine Static Thrust (kN), Fuel Flow (kg/s)',
    conclusion: 'Small N1 adjustments above 80% produce dramatic thrust changes during approach go-around or takeoff.',
    sweep: { paramLabel: 'N1 Speed', unit: '%', min: 20, max: 98.5, step: 5, defaultConstAltitudeFt: 0, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const slsMax = A320_214_PROFILE.propulsion.slsMaxThrustKn.value;
      const idleFf = A320_214_PROFILE.propulsion.idleFuelFlowKgSec.value;
      const togaFf = A320_214_PROFILE.propulsion.togaFuelFlowKgSec.value;
      const points = makeRange(minVal, maxVal, 17).map((n1) => {
        const ratio = clamp(n1 / 98.5, 0, 1.02);
        const thrustKn = slsMax * Math.pow(ratio, 2.35) * Math.pow(atm.densityRatioSigma, 0.72);
        const ff = (idleFf + (togaFf - idleFf) * Math.pow(ratio, 2.1)) * Math.max(0.28, Math.pow(atm.densityRatioSigma, 0.75));
        return {
          x: Number(n1.toFixed(1)),
          primaryY: Number(thrustKn.toFixed(1)),
          secondaryY: Number(ff.toFixed(3)),
          tertiaryVal: Number((thrustKn / Math.max(0.05, ff)).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Engine Thrust', primaryUnit: 'kN',
        secondaryLabel: 'Fuel Flow', secondaryUnit: 'kg/s',
        tertiaryLabel: 'Thrust / FF Ratio', tertiaryUnit: 'kN·s/kg',
      };
    },
  },
  {
    id: 'exp-17-glide-endurance',
    number: 17,
    title: 'Dual Engine Out Best Glide Speed & Descent Rate',
    subject: 'Aircraft Performance',
    priority: 'Intermediate',
    objective: 'Locate minimum sink rate speed vs best L/D glide distance speed (Green Dot) from 160 to 300 kt.',
    background: 'All-engines-out glide ratio equals L/D; flying Green Dot (~210–225 kt) maximizes horizontal glide range (~16.5:1).',
    independentVar: 'CAS (kt)',
    dependentVars: 'Glide Ratio (L/D), Sink Rate (fpm)',
    conclusion: 'Best glide distance (~16.5 NM per 6,000 ft) sits right at Green Dot minimum-drag speed.',
    sweep: { paramLabel: 'CAS', unit: 'kt', min: 155, max: 300, step: 10, defaultConstAltitudeFt: 15000, defaultConstMassKg: 64000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const points = makeRange(minVal, maxVal, 16).map((casKt) => {
        const tasMps = knotsToMps(casKt / Math.sqrt(atm.densityRatioSigma));
        const qBar = 0.5 * atm.densityKgM3 * tasMps * tasMps;
        const trim = computeLevelTrim({
          massKg, dynamicPressurePa: qBar, mach: tasMps / atm.speedOfSoundMps,
          flapDeg: 0, slatDeg: 0, gearExtension: 0, cgPercentMac: 27,
        });
        const ld = trim.cl / Math.max(0.005, trim.cd);
        const sinkFpm = (tasMps / ld) * 196.85;
        return {
          x: casKt,
          primaryY: Number(ld.toFixed(2)),
          secondaryY: Math.round(sinkFpm),
          tertiaryVal: Number((trim.dragN / 1000).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Glide Ratio L/D', primaryUnit: ':1',
        secondaryLabel: 'Sink Rate', secondaryUnit: 'fpm',
        tertiaryLabel: 'Glide Drag', tertiaryUnit: 'kN',
      };
    },
  },
  {
    id: 'exp-18-sideslip-rudder',
    number: 18,
    title: 'Lateral-Directional Weathercock Stability & Sideslip',
    subject: 'Flight Mechanics',
    priority: 'Advanced',
    objective: 'Measure restoring yaw moment N and dihedral roll coupling across sideslip angles β = -15° to +15°.',
    background: 'Vertical stabilizer weathercock stiffness C_nβ > 0 aligns nose into relative wind; wing sweep/dihedral gives negative C_lβ.',
    independentVar: 'Sideslip Angle β (deg)',
    dependentVars: 'Restoring Yaw Moment (MN·m), Dihedral Roll Moment (kN·m)',
    conclusion: 'Positive C_nβ naturally weathercocks the tail while dihedral rolls the aircraft away from sideslip.',
    sweep: { paramLabel: 'Sideslip β', unit: 'deg', min: -15, max: 15, step: 2, defaultConstAltitudeFt: 10000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ altitudeFt, massKg, minVal, maxVal }) => {
      const atm = computeAtmosphere(altitudeFt, 0);
      const vMps = knotsToMps(240);
      const qBar = 0.5 * atm.densityKgM3 * vMps * vMps;
      const points = makeRange(minVal, maxVal, 17).map((betaDeg) => {
        const res = computeAerodynamics({
          alphaDeg: 3.5, betaDeg, tasMps: vMps, mach: vMps / atm.speedOfSoundMps, dynamicPressurePa: qBar,
          altitudeAglM: 2000, flapDeg: 0, slatDeg: 0, gearExtension: 0, spoilersFrac: 0,
          elevatorDeg: 0, aileronLeftDeg: 0, aileronRightDeg: 0, rudderDeg: 0, thsTrimDeg: 0,
          cgPercentMac: 27, massKg, thrustN: 50000, bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
          alphaProtActive: false, highSpeedProtActive: false,
        });
        return {
          x: betaDeg,
          primaryY: Number((res.momentsNm.n / 1e6).toFixed(3)),
          secondaryY: Number((res.momentsNm.l / 1e3).toFixed(1)),
          tertiaryVal: Number((res.state.sideForceN / 1000).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Yaw Moment N', primaryUnit: 'MN·m',
        secondaryLabel: 'Roll Moment L', secondaryUnit: 'kN·m',
        tertiaryLabel: 'Side Force Y', tertiaryUnit: 'kN',
      };
    },
  },
  {
    id: 'exp-19-wing-bending-relief',
    number: 19,
    title: 'Wing Fuel Inertial Bending Moment Relief',
    subject: 'Aircraft Structures',
    priority: 'Core',
    objective: 'Compare wing root bending moment M_root under 2.5g maneuver load as wing tank fuel varies from 0 to 6,200 kg/wing.',
    background: 'Distributed wing tank mass pulls downward on the outboard wing box, directly opposing upward aerodynamic lift bending.',
    independentVar: 'Fuel per Wing (kg)',
    dependentVars: 'Root Bending Moment at 2.5g (MN·m), Tip Deflection (m)',
    conclusion: 'Zero fuel in outer wings at heavy fuselage payload yields highest structural spar stress (driving MZFW limits).',
    sweep: { paramLabel: 'Fuel per Wing', unit: 'kg', min: 0, max: 6200, step: 500, defaultConstAltitudeFt: 15000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ massKg, minVal, maxVal }) => {
      const nz = 2.5;
      const halfSpan = 17.05;
      const points = makeRange(minVal, maxVal, 15).map((fuelPerWingKg) => {
        const halfLiftN = 0.5 * massKg * G0 * nz;
        const liftMomentArm = 0.43 * halfSpan;
        const engineRelief = 2400 * G0 * nz * 5.75;
        const wingStructRelief = 4600 * G0 * nz * 6.8;
        const fuelRelief = fuelPerWingKg * G0 * nz * 6.6;
        const rootMomentMnM = (halfLiftN * liftMomentArm - engineRelief - wingStructRelief - fuelRelief) / 1e6;
        const tipDeflM = rootMomentMnM * 0.19;
        return {
          x: Math.round(fuelPerWingKg),
          primaryY: Number(rootMomentMnM.toFixed(3)),
          secondaryY: Number(tipDeflM.toFixed(2)),
          tertiaryVal: Number((rootMomentMnM * 52).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Root Moment (2.5g)', primaryUnit: 'MN·m',
        secondaryLabel: 'Wingtip Deflection', secondaryUnit: 'm',
        tertiaryLabel: 'Root Spar Stress', tertiaryUnit: 'MPa',
      };
    },
  },
  {
    id: 'exp-20-hoop-stress',
    number: 20,
    title: 'Cabin Pressurization ΔP vs Fuselage Hoop & Axial Stress',
    subject: 'Aircraft Structures',
    priority: 'Core',
    objective: 'Compute thin-walled cylindrical fuselage skin hoop stress σ_θ = ΔP·R/t from 0 to 8.5 psi differential pressure.',
    background: 'At FL390 with an 8,000 ft cabin, ΔP reaches ~8.06 psi; circumferential hoop stress is twice longitudinal axial stress.',
    independentVar: 'Differential Pressure ΔP (psi)',
    dependentVars: 'Hoop Stress σ_θ (MPa), Axial Stress σ_z (MPa)',
    conclusion: 'Cylindrical fuselage fatigue life is governed by pressurization ΔP cycles reaching ~62 MPa hoop skin tension.',
    sweep: { paramLabel: 'Cabin ΔP', unit: 'psi', min: 0, max: 8.5, step: 0.5, defaultConstAltitudeFt: 35000, defaultConstMassKg: 66000, defaultFlapConfig: '0' },
    run: ({ minVal, maxVal }) => {
      const radiusM = 1.975;
      const skinThicknessM = 0.0018;
      const points = makeRange(minVal, maxVal, 18).map((psi) => {
        const pa = psi * 6894.76;
        const hoopMpa = (pa * radiusM) / skinThicknessM / 1e6;
        const axialMpa = hoopMpa * 0.5;
        return {
          x: Number(psi.toFixed(2)),
          primaryY: Number(hoopMpa.toFixed(2)),
          secondaryY: Number(axialMpa.toFixed(2)),
          tertiaryVal: Number((hoopMpa / 310 * 100).toFixed(1)),
        };
      });
      return {
        points,
        primaryLabel: 'Hoop Stress σ_θ', primaryUnit: 'MPa',
        secondaryLabel: 'Axial Stress σ_z', secondaryUnit: 'MPa',
        tertiaryLabel: '2024-T3 Yield %', tertiaryUnit: '%',
      };
    },
  },
  {
    id: 'exp-21-takeoff-roll',
    number: 21,
    title: 'Runway Takeoff Roll Distance vs Gross Weight',
    subject: 'Aircraft Performance',
    priority: 'Intermediate',
    objective: 'Estimate ground roll distance up to Vr = 140 kt across gross mass 50–77 t under sea-level TOGA thrust.',
    background: 'Required kinetic energy ½mVr² scales with mass while net acceleration (T − D − μW)/m drops simultaneously.',
    independentVar: 'Takeoff Mass (t)',
    dependentVars: 'Ground Roll to Vr (m), Takeoff V2 Speed (kt)',
    conclusion: 'Increasing mass from 55 t to 77 t increases runway distance nonlinearly (~75% longer roll).',
    sweep: { paramLabel: 'Takeoff Mass', unit: 't', min: 50, max: 77, step: 3, defaultConstAltitudeFt: 0, defaultConstMassKg: 70000, defaultFlapConfig: '1+F' },
    run: ({ minVal, maxVal }) => {
      const slsDualN = 2 * A320_214_PROFILE.propulsion.slsMaxThrustKn.value * 1000 * 0.92;
      const points = makeRange(minVal, maxVal, 10).map((massTons) => {
        const massKg = massTons * 1000;
        const vrMps = 62 * Math.sqrt(massTons / 60);
        const avgNetN = slsDualN - 0.02 * massKg * G0 - 18000;
        const avgAccel = avgNetN / massKg;
        const distM = (vrMps * vrMps) / (2 * Math.max(1.0, avgAccel));
        const v2Kt = (vrMps / 0.514444) + 6;
        return {
          x: massTons,
          primaryY: Math.round(distM),
          secondaryY: Number(v2Kt.toFixed(1)),
          tertiaryVal: Number(avgAccel.toFixed(2)),
        };
      });
      return {
        points,
        primaryLabel: 'Ground Roll Distance', primaryUnit: 'm',
        secondaryLabel: 'V2 Safety Speed', secondaryUnit: 'kt',
        tertiaryLabel: 'Avg Acceleration', tertiaryUnit: 'm/s²',
      };
    },
  },
  {
    id: 'exp-22-brake-energy',
    number: 22,
    title: 'Rejected Takeoff / Landing Brake Energy vs Speed',
    subject: 'Propulsion & Thermo',
    priority: 'Intermediate',
    objective: 'Measure carbon brake kinetic energy absorption (MJ) & rotor temperature rise across braking entry speeds 80–170 kt.',
    background: 'Kinetic energy ½mV² rises quadratically with groundspeed, risking brake thermal fade during high-weight RTOs.',
    independentVar: 'Brake Application Speed (kt)',
    dependentVars: 'Absorbed Energy (MJ), Peak Brake Temp (°C)',
    conclusion: 'Aborting takeoff at 160 kt dissipates 4× the heat energy of an 80 kt abort.',
    sweep: { paramLabel: 'Groundspeed', unit: 'kt', min: 80, max: 170, step: 10, defaultConstAltitudeFt: 0, defaultConstMassKg: 72000, defaultFlapConfig: '1+F' },
    run: ({ massKg, minVal, maxVal }) => {
      const points = makeRange(minVal, maxVal, 10).map((vKt) => {
        const vMps = knotsToMps(vKt);
        const energyMj = (0.5 * massKg * vMps * vMps * 0.72) / 1e6; // ~72% to wheel brakes
        const tempC = 65 + energyMj * 9.5;
        return {
          x: vKt,
          primaryY: Number(energyMj.toFixed(1)),
          secondaryY: Math.round(tempC),
          tertiaryVal: Math.round((vMps * vMps) / (2 * 4.2)),
        };
      });
      return {
        points,
        primaryLabel: 'Brake Energy', primaryUnit: 'MJ',
        secondaryLabel: 'Estimated Brake Temp', secondaryUnit: '°C',
        tertiaryLabel: 'Stopping Dist (0.43g)', tertiaryUnit: 'm',
      };
    },
  },
];

export function exportExperimentCsv(
  exp: EngineeringExperimentDef,
  res: ExperimentResult,
): string {
  const header = [
    `${exp.sweep.paramLabel} (${exp.sweep.unit})`,
    `${res.primaryLabel} (${res.primaryUnit})`,
    `${res.secondaryLabel} (${res.secondaryUnit})`,
    `${res.tertiaryLabel} (${res.tertiaryUnit})`,
  ].join(',');
  const rows = res.points.map((p) =>
    [p.x, p.primaryY, p.secondaryY, p.tertiaryVal].join(','),
  );
  return [header, ...rows].join('\n');
}
