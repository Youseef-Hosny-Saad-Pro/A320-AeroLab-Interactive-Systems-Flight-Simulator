import {
  computeAtmosphere,
  computeDynamicPressurePa,
  knotsToMps,
  metersToFeet,
  mpsToKnots,
  tasToCasKt,
} from '../../core/atmosphere/isa';
import {
  quatConjugate,
  quatFromEuler,
  quatMultiply,
  quatNormalize,
  quatToEuler,
  rotateVecByQuat,
} from '../../core/math/quat';
import { clamp } from '../../core/math/vec3';
import type {
  AircraftState,
  FlightDynamicsState,
} from '../../core/types/aircraft';
import { A320_214_PROFILE } from '../../data/variants/a320_214';
import { computeAerodynamics, computeLevelTrim } from './aeroModel';

const G0 = 9.80665;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MPS_TO_FPM = 196.850394;

export function createInitialFlightDynamicsState(
  stateWithoutDynamics: Omit<AircraftState, 'flightDynamics'>,
): FlightDynamicsState {
  const { atmosphere, kinematics, massBalance, surfaces, systems } = stateWithoutDynamics;
  const trim = kinematics.onGround
    ? { alphaDeg: 0, thsTrimDeg: 0 }
    : computeLevelTrim({
        massKg: massBalance.totalMassKg,
        dynamicPressurePa: kinematics.dynamicPressurePa,
        mach: kinematics.mach,
        flapDeg: surfaces.flapDeg,
        slatDeg: surfaces.slatDeg,
        gearExtension: surfaces.gearExtension,
        cgPercentMac: massBalance.cgPercentMac,
      });

  const aero = computeAerodynamics({
    alphaDeg: kinematics.onGround ? 0 : trim.alphaDeg,
    betaDeg: 0,
    tasMps: knotsToMps(kinematics.tasKt),
    mach: kinematics.mach,
    dynamicPressurePa: kinematics.dynamicPressurePa,
    altitudeAglM: kinematics.onGround ? 0 : atmosphere.altitudeM,
    flapDeg: surfaces.flapDeg,
    slatDeg: surfaces.slatDeg,
    gearExtension: surfaces.gearExtension,
    spoilersFrac: surfaces.spoilersFrac,
    elevatorDeg: surfaces.elevatorDeg,
    aileronLeftDeg: surfaces.aileronLeftDeg,
    aileronRightDeg: surfaces.aileronRightDeg,
    rudderDeg: surfaces.rudderDeg,
    thsTrimDeg: trim.thsTrimDeg,
    cgPercentMac: massBalance.cgPercentMac,
    massKg: massBalance.totalMassKg,
    thrustN: systems.propulsion.totalThrustKn * 1000,
    bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
    alphaProtActive: false,
    highSpeedProtActive: false,
  });

  const groundElevationM = kinematics.onGround ? atmosphere.altitudeM : 0;

  return {
    physicsEnabled: true,
    bodyRatesDegPerSec: { p: 0, q: 0, r: 0 },
    flightPathAngleDeg: kinematics.onGround
      ? 0
      : kinematics.eulerDeg.pitch - trim.alphaDeg,
    verticalSpeedFpm: 0,
    groundSpeedKt: kinematics.tasKt,
    betaDeg: 0,
    thsTrimDeg: trim.thsTrimDeg,
    groundElevationM,
    groundReactionN: kinematics.onGround ? massBalance.totalMassKg * G0 : 0,
    runwayDistanceM: 0,
    aero: aero.state,
  };
}

/**
 * Steps 6-DoF rigid-body flight dynamics, Airbus FBW laws, autopilot/autothrust outer loops,
 * and runway landing gear physics forward by dt (typically 1/60s).
 */
export function stepFlightDynamics(state: AircraftState, dt: number): void {
  const fd = state.flightDynamics;
  const kin = state.kinematics;
  const sys = state.systems;
  const surf = state.surfaces;
  const mb = state.massBalance;
  const fc = sys.flightControls;
  const fcu = sys.avionics.fcu;
  const massKg = Math.max(30000, mb.totalMassKg);

  // Instantaneous aerodynamic state update even if flight path is frozen (Bench Mode)
  if (!fd.physicsEnabled || dt <= 0) {
    const tasMps = knotsToMps(kin.tasKt);
    const aglM = kin.onGround ? 0 : Math.max(0, state.atmosphere.altitudeM - fd.groundElevationM);
    const aeroEval = computeAerodynamics({
      alphaDeg: kin.alphaDeg,
      betaDeg: fd.betaDeg,
      tasMps,
      mach: kin.mach,
      dynamicPressurePa: kin.dynamicPressurePa,
      altitudeAglM: aglM,
      flapDeg: surf.flapDeg,
      slatDeg: surf.slatDeg,
      gearExtension: surf.gearExtension,
      spoilersFrac: surf.spoilersFrac,
      elevatorDeg: surf.elevatorDeg,
      aileronLeftDeg: surf.aileronLeftDeg,
      aileronRightDeg: surf.aileronRightDeg,
      rudderDeg: surf.rudderDeg,
      thsTrimDeg: fd.thsTrimDeg,
      cgPercentMac: mb.cgPercentMac,
      massKg,
      thrustN: sys.propulsion.totalThrustKn * 1000,
      bodyRatesRadPerSec: { p: 0, q: 0, r: 0 },
      alphaProtActive: false,
      highSpeedProtActive: false,
    });
    fd.aero = aeroEval.state;
    if (!fd.physicsEnabled) {
      fd.verticalSpeedFpm = 0;
    }
    fd.groundSpeedKt = kin.tasKt;
    fd.groundReactionN = kin.onGround ? massKg * G0 : 0;
    return;
  }

  // 1. Autothrust (A/THR) Speed / Mach / Climb outer loop
  if (sys.avionics.athrEngaged && sys.propulsion.engines.some((e) => e.phase === 'RUNNING')) {
    const maxDetentTla = 0.72; // A/THR capped at CL detent in normal ops
    const altErr = fcu.selectedAltFt - state.atmosphere.altitudeFt;
    let targetTla = 0.5;
    if (!kin.onGround && Math.abs(altErr) > 350 && !fcu.altManaged && fcu.vsFpm === 0) {
      targetTla = altErr > 0 ? maxDetentTla : 0.04;
    } else {
      const targetCas = fcu.machMode
        ? kin.casKt * (fcu.selectedMach / Math.max(0.25, kin.mach || 0.78))
        : fcu.selectedSpdKt;
      const spdErrKt = targetCas - kin.casKt;
      const totalThrustMaxN = Math.max(
        20000,
        2 *
          A320_214_PROFILE.propulsion.slsMaxThrustKn.value *
          1000 *
          Math.pow(state.atmosphere.densityRatioSigma, 0.72) *
          Math.max(0.55, 1 - 0.18 * kin.mach),
      );
      const thrustFrac = clamp(fd.aero.dragN / totalThrustMaxN, 0.015, 0.98);
      const n1RatioNeeded = Math.pow(thrustFrac, 1 / 2.35);
      const baseTla = clamp((n1RatioNeeded * 98.5 - 19.5) / 79.0, 0.04, 0.85);
      targetTla = clamp(baseTla + spdErrKt * 0.018, 0.02, maxDetentTla);
    }
    for (const eng of sys.propulsion.engines) {
      if (eng.phase === 'RUNNING' && !eng.reverseSelected) {
        eng.tla = eng.tla + (targetTla - eng.tla) * Math.min(1, 1.8 * dt);
      }
    }
  }

  // 2. Autopilot (AP1) & Fly-by-Wire Control Laws -> Elevator, Aileron, Rudder, THS
  const hydAvail = fc.activeLaw !== 'MECH_BACKUP';
  const normalLaw = fc.activeLaw === 'NORMAL';
  const alternateOrDirect = fc.activeLaw === 'ALTERNATE' || fc.activeLaw === 'DIRECT';

  let pitchCmd = fc.sidestick.pitch;
  let rollCmd = fc.sidestick.roll;

  // Autopilot disconnects automatically if pilot applies strong sidestick input (>0.35)
  if (sys.avionics.ap1Engaged && (Math.abs(pitchCmd) > 0.35 || Math.abs(rollCmd) > 0.35)) {
    sys.avionics.ap1Engaged = false;
  }

  if (sys.avionics.ap1Engaged && !kin.onGround && normalLaw) {
    const altErrFt = fcu.selectedAltFt - state.atmosphere.altitudeFt;
    const targetVsFpm =
      Math.abs(altErrFt) <= 150
        ? clamp(altErrFt * 3.0, -400, 400)
        : !fcu.altManaged && fcu.vsFpm !== 0
          ? fcu.vsFpm
          : clamp(altErrFt * 1.4, -2400, 2400);
    const vsErrFpm = targetVsFpm - fd.verticalSpeedFpm;
    const targetPitchDeg = clamp(kin.alphaDeg + (targetVsFpm / Math.max(80, kin.tasKt)) * 0.57, -12, 16);
    const pitchErr = targetPitchDeg - kin.eulerDeg.pitch;
    pitchCmd = clamp(pitchErr * 0.08 + vsErrFpm * 0.00022, -0.55, 0.55);

    const hdgErr = ((((fcu.selectedHdgDeg - kin.eulerDeg.yaw) % 360) + 540) % 360) - 180;
    const targetBankDeg = clamp(hdgErr * 1.2, -25, 25);
    const bankErr = targetBankDeg - kin.eulerDeg.roll;
    rollCmd = clamp(bankErr * 0.045, -0.45, 0.45);
  }

  // Envelope Protections under Normal Law
  let alphaProtActive = false;
  let highSpeedProtActive = false;
  const stallAlpha = fd.aero.stallAlphaDeg || 14.5;
  const alphaProtThreshold = stallAlpha - 3.6;
  const alphaMaxLimit = stallAlpha - 2.1;

  if (normalLaw && !kin.onGround) {
    if (kin.alphaDeg >= alphaProtThreshold && pitchCmd > -0.15) {
      alphaProtActive = true;
    }
    if (
      (kin.casKt > A320_214_PROFILE.operatingLimits.vmoKt.value + 4 ||
        kin.mach > A320_214_PROFILE.operatingLimits.mmoMach.value + 0.01) &&
      pitchCmd <= 0
    ) {
      highSpeedProtActive = true;
      pitchCmd = Math.max(pitchCmd, 0.28);
    }
  }

  // Convert control commands into actual surface deflections
  const qRateDeg = fd.bodyRatesDegPerSec.q;
  const pRateDeg = fd.bodyRatesDegPerSec.p;
  if (hydAvail) {
    if (normalLaw && !kin.onGround) {
      // High-AoA smooth blend into Alpha-Demand law so stick aft never overshoots into stall
      const alphaBlend = clamp((kin.alphaDeg - (alphaProtThreshold - 2.2)) / 2.2, 0, 1);
      const targetNz = 1.0 + pitchCmd * 1.15;
      const nzErr = targetNz - fd.aero.loadFactorNz;
      const nzElevDeg = -nzErr * 10.5 + qRateDeg * 0.45 - pitchCmd * 7.5;

      const targetAlpha =
        alphaProtThreshold + clamp(pitchCmd, 0, 1) * (alphaMaxLimit - alphaProtThreshold);
      const alphaErr = targetAlpha - kin.alphaDeg;
      const alphaElevDeg = -alphaErr * 2.8 + qRateDeg * 1.85;

      surf.elevatorDeg = clamp(
        nzElevDeg * (1 - alphaBlend) + alphaElevDeg * alphaBlend,
        -24,
        16,
      );
      if (!alphaProtActive) {
        // Auto-trim slowly relieves steady elevator deflection via THS outside alpha prot
        fd.thsTrimDeg = clamp(fd.thsTrimDeg + surf.elevatorDeg * 0.16 * dt, -13.5, 4.0);
      }

      // Roll-rate command + 33° bank protection (+rollCmd = right wing down = +aileronLeftDeg)
      const targetRollRateDeg =
        Math.abs(rollCmd) > 0.04
          ? rollCmd * 18
          : Math.abs(kin.eulerDeg.roll) > 33
            ? -Math.sign(kin.eulerDeg.roll) * 8
            : 0;
      const pErr = targetRollRateDeg - pRateDeg;
      surf.aileronLeftDeg = clamp(pErr * 0.9 + rollCmd * 8, -24, 24);
      surf.aileronRightDeg = -surf.aileronLeftDeg;
      // Turn coordination damper + persistent rudder trim offset
      surf.rudderDeg = clamp(fc.rudderTrimDeg - fd.betaDeg * 1.4, -22, 22);
    } else {
      // Ground rotation or Direct / Alternate law: proportional surface deflection
      const auth = fc.activeLaw === 'ALTERNATE' ? 0.85 : 1.0;
      surf.elevatorDeg = clamp(-pitchCmd * 24 * auth, -28, 17);
      surf.aileronLeftDeg = clamp(rollCmd * 22 * auth, -25, 25);
      surf.aileronRightDeg = -surf.aileronLeftDeg;
      if (alternateOrDirect && !kin.onGround) {
        // Maintain gentle yaw damping unless in pure Direct
        surf.rudderDeg =
          fc.activeLaw === 'ALTERNATE'
            ? clamp(fc.rudderTrimDeg - fd.betaDeg * 0.8, -22, 22)
            : clamp(fc.rudderTrimDeg, -25, 25);
      } else {
        surf.rudderDeg = clamp(fc.rudderTrimDeg, -25, 25);
      }
    }
  } else {
    // Mechanical Backup: only THS & rudder respond manually
    fd.thsTrimDeg = clamp(fd.thsTrimDeg - pitchCmd * 2.8 * dt, -13.5, 4.0);
    surf.rudderDeg = clamp(fc.rudderTrimDeg + rollCmd * 18, -25, 25);
  }

  // 3. Body Frame Velocities, Euler/Quat, Inertia & Aerodynamics
  const vBody = kin.velocityBodyMps;
  let u = vBody.x;
  let v = vBody.y;
  let w = vBody.z;
  let p = fd.bodyRatesDegPerSec.p * DEG_TO_RAD;
  let q = fd.bodyRatesDegPerSec.q * DEG_TO_RAD;
  let r = fd.bodyRatesDegPerSec.r * DEG_TO_RAD;

  const tasMps = Math.hypot(u, v, w);
  const tasKt = mpsToKnots(tasMps);
  const atm = state.atmosphere;
  const qBar = computeDynamicPressurePa(tasKt, atm.densityKgM3);
  const alphaDeg =
    tasMps > 2 ? clamp(Math.atan2(w, Math.max(0.5, u)) * RAD_TO_DEG, -25, 35) : kin.eulerDeg.pitch;
  const betaDeg = tasMps > 3 ? clamp(Math.asin(clamp(v / tasMps, -1, 1)) * RAD_TO_DEG, -30, 30) : 0;
  const mach = tasMps / atm.speedOfSoundMps;

  const thrustN = sys.propulsion.totalThrustKn * 1000;
  const groundNedZ = -fd.groundElevationM;
  const altitudeAglM = Math.max(0, groundNedZ - kin.positionNedM.z);

  const aeroEval = computeAerodynamics({
    alphaDeg,
    betaDeg,
    tasMps,
    mach,
    dynamicPressurePa: qBar,
    altitudeAglM,
    flapDeg: surf.flapDeg,
    slatDeg: surf.slatDeg,
    gearExtension: surf.gearExtension,
    spoilersFrac: surf.spoilersFrac,
    elevatorDeg: surf.elevatorDeg,
    aileronLeftDeg: surf.aileronLeftDeg,
    aileronRightDeg: surf.aileronRightDeg,
    rudderDeg: surf.rudderDeg,
    thsTrimDeg: fd.thsTrimDeg,
    cgPercentMac: mb.cgPercentMac,
    massKg,
    thrustN,
    bodyRatesRadPerSec: { p, q, r },
    alphaProtActive,
    highSpeedProtActive,
  });

  // 4. Wind-to-Body Aerodynamic Force + Gravity + Engine Thrust
  const alphaRad = alphaDeg * DEG_TO_RAD;
  const sinA = Math.sin(alphaRad);
  const cosA = Math.cos(alphaRad);
  const liftN = aeroEval.state.liftN;
  const dragN = aeroEval.state.dragN;

  let fx = thrustN + liftN * sinA - dragN * cosA;
  let fy = aeroEval.state.sideForceN;
  let fz = -liftN * cosA - dragN * sinA;

  // Transform NED gravity into body frame
  const qInv = quatConjugate(kin.orientation);
  const gBody = rotateVecByQuat({ x: 0, y: 0, z: G0 }, qInv);
  fx += massKg * gBody.x;
  fy += massKg * gBody.y;
  fz += massKg * gBody.z;

  // Moments of inertia scaled by mass ratio around 64 t nominal A320 [APPROX]
  const massRatio = massKg / 64000;
  const ixx = 1.45e6 * massRatio;
  const iyy = 3.15e6 * massRatio;
  const izz = 4.35e6 * massRatio;

  let rollMoment = aeroEval.momentsNm.l;
  let pitchMoment = aeroEval.momentsNm.m;
  let yawMoment = aeroEval.momentsNm.n;

  // 5. Ground Contact, Gear Reaction, Runway Friction, Brakes & Nose-Wheel Steering
  const wheelContact = kin.onGround || (altitudeAglM <= 0.15 && fz > 0);
  let groundReactionN = 0;

  if (wheelContact) {
    // Downward net aerodynamic/gravity load carried by gear struts
    const staticDownN = Math.max(0, massKg * G0 - liftN);
    groundReactionN = staticDownN;

    if (staticDownN > 10) {
      // Runway normal reaction prevents sinking below ground plane
      fz = Math.min(fz, 0);

      // Rolling + Braking friction force opposing forward speed u
      // Autobrake (RTO MAX or LO/MED) only engages when thrust levers are at IDLE or Reverse
      const gb = sys.gearBrakes;
      const thrustIdleOrRev = sys.propulsion.engines.every(
        (e) => e.tla <= 0.08 || e.reverseSelected,
      );
      const brakeCoeff = gb.parkingBrakeOn
        ? 0.45
        : !thrustIdleOrRev
          ? 0
          : gb.autobrake === 'MAX'
            ? 0.35
            : gb.autobrake === 'MED'
              ? 0.22
              : gb.autobrake === 'LO'
                ? 0.12
                : 0;
      const mu = 0.018 + brakeCoeff;
      const maxFrictionN = staticDownN * mu;

      if (Math.abs(u) < 0.25 && Math.abs(fx) <= maxFrictionN) {
        fx = 0;
        u = 0;
      } else {
        const dir = u >= 0 ? 1 : -1;
        fx -= dir * maxFrictionN;
      }

      // Lateral tire cornering stiffness suppresses sideslip on runway
      fy -= v * massKg * 4.2;

      // Ground attitude spring holds aircraft level at 0° roll & >=0° pitch on gear
      const eulerNow = quatToEuler(kin.orientation);
      const rollDegNow = eulerNow.roll * RAD_TO_DEG;
      const pitchDegNow = eulerNow.pitch * RAD_TO_DEG;
      rollMoment -= rollDegNow * 9.5e5 + p * 2.2e6;

      // Tricycle gear keeps fuselage level on runway until pilot pulls back to rotate (elevatorDeg < -3)
      if (pitchDegNow < 0 || (surf.elevatorDeg > -3.0 && pitchDegNow < 3.0)) {
        pitchMoment -= pitchDegNow * 2.8e6 + q * 4.2e6;
      }
      pitchMoment -= clamp(pitchDegNow, 0, 15) * 3.5e4; // tail-strike / main-gear bogie damping

      // Nose-wheel steering + rudder authority on ground (+rudderDeg = TE left = nose left = -yaw)
      if (gb.nwsAvailable && Math.abs(u) > 1.0) {
        yawMoment -= surf.rudderDeg * 1.4e4;
      }
    }
  }

  // 6. Integrate Linear & Angular Velocities + Quaternion Orientation
  const ax = fx / massKg - (q * w - r * v);
  const ay = fy / massKg - (r * u - p * w);
  const az = fz / massKg - (p * v - q * u);

  u += ax * dt;
  v += ay * dt;
  w += az * dt;

  // Angular accelerations
  p += (rollMoment / ixx) * dt;
  q += (pitchMoment / iyy) * dt;
  r += (yawMoment / izz) * dt;

  // Propagate quaternion q_dot = 0.5 * q * [0, p, q, r]
  const qSpin = { w: 0, x: p, y: q, z: r };
  const qDot = quatMultiply(kin.orientation, qSpin);
  const nextQuat = quatNormalize({
    w: kin.orientation.w + 0.5 * qDot.w * dt,
    x: kin.orientation.x + 0.5 * qDot.x * dt,
    y: kin.orientation.y + 0.5 * qDot.y * dt,
    z: kin.orientation.z + 0.5 * qDot.z * dt,
  });

  // Ground velocity in NED & integrate position
  const vNed = rotateVecByQuat({ x: u, y: v, z: w }, nextQuat);
  let nextN = kin.positionNedM.x + vNed.x * dt;
  let nextE = kin.positionNedM.y + vNed.y * dt;
  let nextD = kin.positionNedM.z + vNed.z * dt;

  let nextEuler = quatToEuler(nextQuat);
  let onGround = false;

  // Enforce ground plane boundary with oleo contact tolerance while weight-on-wheels
  if (nextD >= groundNedZ - (groundReactionN > 0 ? 0.08 : 0)) {
    if (groundReactionN > 0 || -vNed.z <= 0.25) {
      nextD = groundNedZ;
      onGround = true;
      if (vNed.z > 0) {
        // Zero downward sink velocity in body frame
        const clampedNed = { x: vNed.x, y: vNed.y, z: 0 };
        const clampedBody = rotateVecByQuat(clampedNed, quatConjugate(nextQuat));
        u = clampedBody.x;
        v = clampedBody.y;
        w = clampedBody.z;
      }
      // Clamp extreme negative ground pitch / roll
      const safePitch = clamp(nextEuler.pitch, -0.02, 0.28);
      const safeRoll = clamp(nextEuler.roll, -0.03, 0.03);
      nextEuler = { roll: safeRoll, pitch: safePitch, yaw: nextEuler.yaw };
    }
  } else {
    onGround = false;
  }

  // Re-build normalized quaternion if ground clamped pitch/roll
  const finalQuat = onGround
    ? quatFromEuler(nextEuler.roll, nextEuler.pitch, nextEuler.yaw)
    : nextQuat;

  const finalAltM = Math.max(0, -nextD);
  const finalAltFt = metersToFeet(finalAltM);
  const nextAtm = computeAtmosphere(finalAltFt, atm.deltaIsaC);
  const finalTasMps = Math.hypot(u, v, w);
  const finalTasKt = mpsToKnots(finalTasMps);
  const finalCasKt = tasToCasKt(finalTasKt, nextAtm);
  const finalMach = finalTasMps / nextAtm.speedOfSoundMps;
  const finalQBar = computeDynamicPressurePa(finalTasKt, nextAtm.densityKgM3);

  const yawDeg = ((nextEuler.yaw * RAD_TO_DEG) % 360 + 360) % 360;
  const pitchDeg = nextEuler.pitch * RAD_TO_DEG;
  const rollDeg = nextEuler.roll * RAD_TO_DEG;
  const finalAlphaDeg =
    finalTasMps > 2
      ? clamp(Math.atan2(w, Math.max(0.5, u)) * RAD_TO_DEG, -25, 35)
      : pitchDeg;
  const finalBetaDeg =
    finalTasMps > 3 ? clamp(Math.asin(clamp(v / finalTasMps, -1, 1)) * RAD_TO_DEG, -30, 30) : 0;

  // Commit Kinematics & FlightDynamics state
  kin.positionNedM = { x: nextN, y: nextE, z: -finalAltM };
  kin.velocityBodyMps = { x: u, y: v, z: w };
  kin.orientation = finalQuat;
  kin.eulerDeg = { roll: rollDeg, pitch: pitchDeg, yaw: yawDeg };
  kin.onGround = onGround;
  kin.tasKt = finalTasKt;
  kin.casKt = finalCasKt;
  kin.mach = finalMach;
  kin.dynamicPressurePa = finalQBar;
  kin.alphaDeg = finalAlphaDeg;
  state.atmosphere = nextAtm;

  const climbMps = -vNed.z;
  fd.verticalSpeedFpm = onGround ? 0 : climbMps * MPS_TO_FPM;
  fd.flightPathAngleDeg =
    finalTasMps > 5
      ? clamp(Math.asin(clamp(climbMps / finalTasMps, -1, 1)) * RAD_TO_DEG, -45, 45)
      : 0;
  fd.groundSpeedKt = mpsToKnots(Math.hypot(vNed.x, vNed.y));
  fd.betaDeg = finalBetaDeg;
  fd.bodyRatesDegPerSec = {
    p: p * RAD_TO_DEG,
    q: q * RAD_TO_DEG,
    r: r * RAD_TO_DEG,
  };
  fd.groundReactionN = onGround ? groundReactionN : 0;
  fd.runwayDistanceM = Math.hypot(nextN, nextE);
  fd.aero = aeroEval.state;

  // Keep unused scalar suppressed cleanly
  void nextE;
}
