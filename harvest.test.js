// harvest.test.js
// Run with:  npm test   (needs Node 18 or newer)

import test from "node:test";
import assert from "node:assert/strict";
import {
  toSquareMetres,
  slopedToPlanArea,
  resolveRoofArea,
  simulateTank,
  roundRange,
  estimateHarvest,
} from "./harvest.js";

// SAMPLE rainfall, 12 months, adds up to exactly 900 mm. Not real city data.
const SAMPLE_RAIN = [5, 5, 10, 25, 60, 150, 200, 200, 150, 70, 20, 5];

const baseHouse = {
  residenceType: "house",
  areaUnit: "sqm",
  roofArea: 100,
  roofType: "concrete",
  people: 4,
  waterSource: "tanker",
  tankCapacityLitres: 20000,
  monthlyRainfallMm: SAMPLE_RAIN,
};

const sum = (arr) => arr.reduce((a, b) => a + b, 0);

test("sanity check: 100 m2, 900 mm, concrete roof gives 72,000 litres gross", () => {
  assert.equal(sum(SAMPLE_RAIN), 900);
  const r = estimateHarvest(baseHouse);
  assert.ok(Math.abs(r.normalYear.grossHarvestLitres - 72000) < 1e-6);
});

test("sq ft converts to square metres", () => {
  assert.ok(Math.abs(toSquareMetres(1076.391, "sqft") - 100) < 0.01);
  assert.equal(toSquareMetres(100, "sqm"), 100);
});

test("sloped area converts to plan area", () => {
  assert.ok(Math.abs(slopedToPlanArea(100, 30) - 86.6025) < 0.001);
  assert.equal(slopedToPlanArea(100, 0), 100);
});

test("duplex: roof area estimated from built-up area and floors", () => {
  const r = resolveRoofArea({
    residenceType: "duplex",
    areaUnit: "sqft",
    builtUpArea: 2000,
    floors: 2,
  });
  assert.ok(Math.abs(r.areaM2 - toSquareMetres(1000, "sqft")) < 1e-9);
  assert.equal(r.approximate, true);
});

test("flat: roof area is split between flats and building total is reported", () => {
  const r = estimateHarvest({
    ...baseHouse,
    residenceType: "flat",
    roofArea: undefined,
    buildingRoofArea: 1000,
    numberOfFlats: 20,
  });
  assert.ok(Math.abs(r.roofAreaM2 - 50) < 1e-9);
  assert.ok(Math.abs(r.buildingGrossHarvestLitres - 1000 * 900 * 0.8) < 1e-6);
});

test("water used never exceeds household demand", () => {
  const r = estimateHarvest({
    ...baseHouse,
    roofArea: 2000, // huge roof
    people: 1, // tiny household
    tankCapacityLitres: 1000000,
  });
  assert.ok(r.normalYear.usedLitres <= r.normalYear.annualDemandLitres + 1e-6);
  assert.ok(r.normalYear.demandCoveredPercent <= 100 + 1e-9);
});

test("water balance: gross = used + overflow + change in tank level", () => {
  const n = estimateHarvest(baseHouse).normalYear;
  const lhs = n.grossHarvestLitres;
  const rhs = n.usedLitres + n.overflowLitres + (n.tankLevelEnd - n.tankLevelStart);
  assert.ok(Math.abs(lhs - rhs) < 1e-6);
});

test("a bigger tank never reduces the water used", () => {
  const small = estimateHarvest({ ...baseHouse, tankCapacityLitres: 0 }).normalYear.usedLitres;
  const medium = estimateHarvest({ ...baseHouse, tankCapacityLitres: 10000 }).normalYear.usedLitres;
  const large = estimateHarvest({ ...baseHouse, tankCapacityLitres: 50000 }).normalYear.usedLitres;
  assert.ok(medium >= small);
  assert.ok(large >= medium);
});

test("tank simulation: no tank means only same-month use", () => {
  const sim = simulateTank({
    monthlyInflow: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    monthlyDemand: Array(12).fill(40),
    capacity: 0,
  });
  assert.equal(sim.months[0].supplied, 40);
  assert.equal(sim.months[0].overflow, 60);
  assert.equal(sim.months[1].supplied, 0);
});

test("dry year gives less than or equal water than a normal year", () => {
  const r = estimateHarvest(baseHouse);
  assert.ok(r.dryYear.grossHarvestLitres < r.normalYear.grossHarvestLitres);
  assert.ok(r.dryYear.usedLitres <= r.normalYear.usedLitres);
});

test("headline range contains the estimate and is rounded", () => {
  const r = estimateHarvest(baseHouse);
  const { low, high } = r.headlineRangeLitres;
  assert.ok(low <= r.normalYear.usedLitres && r.normalYear.usedLitres <= high);
  assert.deepEqual(roundRange(72314), { low: 65000, high: 80000 });
  assert.deepEqual(roundRange(0), { low: 0, high: 0 });
});

test("savings use the chosen water source rate", () => {
  const tanker = estimateHarvest({ ...baseHouse, waterSource: "tanker" }).normalYear;
  const municipal = estimateHarvest({ ...baseHouse, waterSource: "municipal" }).normalYear;
  assert.ok(tanker.savingsRupees > municipal.savingsRupees);
  assert.ok(Math.abs(municipal.savingsRupees - municipal.usedLitres * 0.02) < 1e-6);
});

test("invalid input is rejected with clear messages", () => {
  assert.throws(() => estimateHarvest({ ...baseHouse, roofArea: 0 }), /roof area/i);
  assert.throws(() => estimateHarvest({ ...baseHouse, roofArea: -50 }), /roof area/i);
  assert.throws(() => estimateHarvest({ ...baseHouse, people: 0 }), /people/i);
  assert.throws(() => estimateHarvest({ ...baseHouse, monthlyRainfallMm: [1, 2, 3] }), /12/);
  assert.throws(() => estimateHarvest({ ...baseHouse, roofType: "thatch" }), /roof type/i);
  assert.throws(() => estimateHarvest({ ...baseHouse, tankCapacityLitres: -1 }), /tank/i);
});

test("unusual roof sizes give a warning, not an error", () => {
  const r = estimateHarvest({ ...baseHouse, roofArea: 2 });
  assert.ok(r.warnings.length > 0);
});
