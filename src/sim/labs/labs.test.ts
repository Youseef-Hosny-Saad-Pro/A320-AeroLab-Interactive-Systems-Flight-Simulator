import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENGINEERING_EXPERIMENTS, exportExperimentCsv } from './experimentsCatalog';
import { analyzeTurbofanCycle, sweepPropulsionVsAltitude } from './propulsionLab';
import { analyzeAirframeStructures } from './structuresLab';

describe('Phase 6 — Engineering Laboratories Pure Physics Engines', () => {
  it('catalogs all 22 numbered experiments across 6 aerospace subjects', () => {
    assert.equal(ENGINEERING_EXPERIMENTS.length, 22);
    const numbers = ENGINEERING_EXPERIMENTS.map((e) => e.number);
    for (let i = 1; i <= 22; i++) {
      assert.ok(numbers.includes(i), `Missing experiment #${i}`);
    }

    const subjects = new Set(ENGINEERING_EXPERIMENTS.map((e) => e.subject));
    assert.equal(subjects.size, 6);
  });

  it('executes every experiment returning finite datasets and valid CSV exports', () => {
    for (const exp of ENGINEERING_EXPERIMENTS) {
      const result = exp.run({
        altitudeFt: exp.sweep.defaultConstAltitudeFt,
        massKg: exp.sweep.defaultConstMassKg,
        flapConfig: exp.sweep.defaultFlapConfig,
        minVal: exp.sweep.min,
        maxVal: exp.sweep.max,
      });

      assert.ok(result.points.length >= 10, `Exp #${exp.number} should generate >= 10 samples`);
      for (const pt of result.points) {
        assert.ok(Number.isFinite(pt.x), `Exp #${exp.number} finite x`);
        assert.ok(Number.isFinite(pt.primaryY), `Exp #${exp.number} finite primaryY`);
        assert.ok(Number.isFinite(pt.secondaryY), `Exp #${exp.number} finite secondaryY`);
        assert.ok(Number.isFinite(pt.tertiaryVal), `Exp #${exp.number} finite tertiaryVal`);
      }

      const csv = exportExperimentCsv(exp, result);
      const lines = csv.split('\n');
      assert.equal(lines.length, result.points.length + 1);
    }
  });

  it('models CFM56-5B4/3 Brayton cycle stations, bypass dominance, and bleed penalties', () => {
    const cleanCruise = analyzeTurbofanCycle({
      n1Pct: 84.5,
      altitudeFt: 35000,
      mach: 0.78,
      deltaIsaC: 0,
      bleedExtractionOn: false,
    });
    const bleedCruise = analyzeTurbofanCycle({
      n1Pct: 84.5,
      altitudeFt: 35000,
      mach: 0.78,
      deltaIsaC: 0,
      bleedExtractionOn: true,
    });

    const t0 = cleanCruise.stations.find((s) => s.stationId === '0')!.tempK;
    const t2 = cleanCruise.stations.find((s) => s.stationId === '2')!.tempK;
    const t4 = cleanCruise.stations.find((s) => s.stationId === '4')!.tempK;
    const t5 = cleanCruise.stations.find((s) => s.stationId === '5')!.tempK;

    assert.ok(t2 > t0, 'Ram recovery increases temperature T2 > T0');
    assert.ok(t4 > t5 && t5 > t2, 'Turbine inlet T4 > Exhaust T5 > Inlet T2');
    assert.ok(
      cleanCruise.bypassThrustSharePct >= 72 && cleanCruise.bypassThrustSharePct <= 85,
      'High-bypass turbofan produces 72-85% of thrust from cold stream',
    );
    assert.ok(bleedCruise.egtC > cleanCruise.egtC, 'Bleed extraction raises EGT');
    assert.ok(bleedCruise.tsfcMgPerNs > cleanCruise.tsfcMgPerNs, 'Bleed extraction worsens TSFC');

    const altSweep = sweepPropulsionVsAltitude({
      n1Pct: 88,
      mach: 0.78,
      deltaIsaC: 0,
      bleedExtractionOn: true,
    });
    assert.ok(altSweep.length >= 10);
    assert.ok(altSweep[0].thrustKn > altSweep[altSweep.length - 1].thrustKn, 'Thrust lapses with altitude');
  });

  it('models wing bending moment, wing-fuel inertial relief, and fuselage hoop stress', () => {
    const cruise1g = analyzeAirframeStructures({
      totalMassKg: 66000,
      fuelPerWingKg: 4500,
      loadFactorNz: 1.0,
      cabinDiffPsi: 8.06,
    });
    const pullUp25g = analyzeAirframeStructures({
      totalMassKg: 66000,
      fuelPerWingKg: 4500,
      loadFactorNz: 2.5,
      cabinDiffPsi: 8.06,
    });
    const dryWing25g = analyzeAirframeStructures({
      totalMassKg: 66000,
      fuelPerWingKg: 0,
      loadFactorNz: 2.5,
      cabinDiffPsi: 8.06,
    });

    assert.equal(cruise1g.stations.length, 25);
    assert.ok(pullUp25g.rootMomentMnM > cruise1g.rootMomentMnM * 2.2);
    assert.ok(
      pullUp25g.rootMomentMnM < pullUp25g.rootMomentDryWingMnM,
      'Wing fuel provides inertial bending moment relief',
    );
    assert.ok(
      dryWing25g.rootMomentMnM > pullUp25g.rootMomentMnM,
      'Dry wing MZFW configuration yields higher root bending moment at equal total mass',
    );
    assert.ok(
      Math.abs(cruise1g.fuselageHoopStressMpa - cruise1g.fuselageAxialStressMpa * 2) <= 0.2,
      'Thin-wall cylinder hoop stress = 2 * axial stress',
    );
    assert.ok(cruise1g.fuselageHoopStressMpa > 55 && cruise1g.fuselageHoopStressMpa < 70);
    assert.ok(Number.isFinite(cruise1g.peakTwistDeg) && Number.isFinite(cruise1g.stations[0].torqueKnM));
    assert.ok(Math.abs(pullUp25g.peakTwistDeg) > Math.abs(cruise1g.peakTwistDeg));
  });
});
