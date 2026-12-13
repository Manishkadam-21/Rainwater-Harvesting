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
  monthlyFirstFlushLoss,
  recommendTankSize,
  tankToCaptureOverflow,
  feasibilityRating,
  paybackYears,
  tankerEquivalent,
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

test("water balance: gross = first flush + used + overflow + change in tank level", () => {
  const n = estimateHarvest(baseHouse).normalYear;
  const lhs = n.grossHarvestLitres;
  const rhs = n.firstFlushLossLitres + n.usedLitres + n.overflowLitres + (n.tankLevelEnd - n.tankLevelStart);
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

/* ---------- first flush ---------- */

test("first flush: zero mm loses nothing, so net equals gross", () => {
  const n = estimateHarvest({ ...baseHouse, firstFlushMm: 0 }).normalYear;
  assert.equal(n.firstFlushLossLitres, 0);
  assert.ok(Math.abs(n.netHarvestLitres - n.grossHarvestLitres) < 1e-9);
});

test("first flush: net harvest = gross - loss, and loss is positive by default", () => {
  const n = estimateHarvest(baseHouse).normalYear;
  assert.ok(n.firstFlushLossLitres > 0);
  assert.ok(Math.abs(n.netHarvestLitres - (n.grossHarvestLitres - n.firstFlushLossLitres)) < 1e-6);
});

test("first flush: a bigger discard never increases water used", () => {
  const used = (mm) => estimateHarvest({ ...baseHouse, firstFlushMm: mm }).normalYear.usedLitres;
  assert.ok(used(0) >= used(1));
  assert.ok(used(1) >= used(3));
});

test("first flush: loss in a month never exceeds that month's harvest", () => {
  const monthlyGross = SAMPLE_RAIN.map((mm) => 100 * mm * 0.8);
  const loss = monthlyFirstFlushLoss({ areaM2: 100, monthlyGross, rainfallMm: SAMPLE_RAIN, firstFlushMm: 5 });
  loss.forEach((l, i) => assert.ok(l <= monthlyGross[i] + 1e-9));
});

test("first flush: out-of-range value is rejected", () => {
  assert.throws(() => estimateHarvest({ ...baseHouse, firstFlushMm: -1 }), /first flush/i);
  assert.throws(() => estimateHarvest({ ...baseHouse, firstFlushMm: 10 }), /first flush/i);
});

/* ---------- groundwater recharge ---------- */

test("recharge: without a pit nothing is recharged", () => {
  const n = estimateHarvest({ ...baseHouse, rechargePit: false }).normalYear;
  assert.equal(n.rechargeLitres, 0);
  assert.equal(estimateHarvest(baseHouse).normalYear.rechargeLitres, 0);
});

test("recharge: with a pit, recharge = overflow x recharge efficiency", () => {
  const n = estimateHarvest({ ...baseHouse, people: 1, tankCapacityLitres: 1000, rechargePit: true }).normalYear;
  assert.ok(n.overflowLitres > 0);
  assert.ok(Math.abs(n.rechargeLitres - n.overflowLitres * 0.8) < 1e-6);
});

test("recharge: a pit does not change how much water is used at home", () => {
  const a = estimateHarvest({ ...baseHouse, people: 1, rechargePit: true }).normalYear.usedLitres;
  const b = estimateHarvest({ ...baseHouse, people: 1, rechargePit: false }).normalYear.usedLitres;
  assert.equal(a, b);
});

/* ---------- tank size recommender ---------- */

// 2 people use less than the roof collects in wet months, so a tank can help.
const smallHousehold = { ...baseHouse, people: 2 };

test("recommender: no tank is needed when demand beats the harvest every month", () => {
  assert.equal(recommendTankSize(baseHouse).recommendedLitres, 0);
});

test("recommender: curve starts at zero and never goes down", () => {
  const { curve } = recommendTankSize(smallHousehold);
  assert.equal(curve[0].capacityLitres, 0);
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i].usedLitres >= curve[i - 1].usedLitres - 1e-9);
  }
});

test("recommender: result is a multiple of 500 and inside the tested range", () => {
  const r = recommendTankSize(smallHousehold);
  assert.equal(r.recommendedLitres % 500, 0);
  assert.ok(r.recommendedLitres >= 0);
  assert.ok(r.recommendedLitres <= r.curve[r.curve.length - 1].capacityLitres);
});

test("recommender: beyond the recommended size, extra capacity gains little", () => {
  const r = recommendTankSize(smallHousehold);
  const used = (cap) => estimateHarvest({ ...smallHousehold, tankCapacityLitres: cap }).normalYear.usedLitres;
  const gain = (used(r.recommendedLitres + 5000) - used(r.recommendedLitres)) / 5000;
  assert.ok(gain < 0.2 + 0.05);
});

test("recommender: the recommended tank beats a tiny tank", () => {
  const r = recommendTankSize(smallHousehold);
  const used = (cap) => estimateHarvest({ ...smallHousehold, tankCapacityLitres: cap }).normalYear.usedLitres;
  assert.ok(r.recommendedLitres > 0);
  assert.ok(used(r.recommendedLitres) > used(0));
});

test("recommender: ignores the tank size in the input and rejects bad input", () => {
  const a = recommendTankSize({ ...baseHouse, tankCapacityLitres: 1 });
  const b = recommendTankSize({ ...baseHouse, tankCapacityLitres: 99999 });
  assert.equal(a.recommendedLitres, b.recommendedLitres);
  assert.throws(() => recommendTankSize({ ...baseHouse, people: 0 }), /people/i);
});

/* ---------- feasibility verdict, payback and impact ---------- */

test("feasibility: rating follows the cut-offs in config", () => {
  assert.equal(feasibilityRating(80), "high");
  assert.equal(feasibilityRating(50), "high");
  assert.equal(feasibilityRating(49.9), "moderate");
  assert.equal(feasibilityRating(20), "moderate");
  assert.equal(feasibilityRating(19.9), "low");
  assert.equal(feasibilityRating(0), "low");
});

test("feasibility: estimateHarvest returns a rating that matches demand covered", () => {
  const r = estimateHarvest(baseHouse);
  assert.equal(r.feasibility, feasibilityRating(r.normalYear.demandCoveredPercent));
  const bigRoofFewPeople = estimateHarvest({ ...baseHouse, roofArea: 300, people: 2 });
  assert.equal(bigRoofFewPeople.feasibility, "high");
  const tinyRoofManyPeople = estimateHarvest({ ...baseHouse, roofArea: 20, people: 10 });
  assert.equal(tinyRoofManyPeople.feasibility, "low");
});

test("payback: cost divided by yearly savings", () => {
  assert.equal(paybackYears(40000, 10000), 4);
  assert.equal(paybackYears(0, 10000), null);
  assert.equal(paybackYears(40000, 0), null);
  assert.equal(paybackYears(undefined, 10000), null);
});

test("payback: estimateHarvest needs a system cost to report it", () => {
  assert.equal(estimateHarvest(baseHouse).paybackYears, null);
  const r = estimateHarvest({ ...baseHouse, systemCostRupees: 40000 });
  assert.ok(Math.abs(r.paybackYears - 40000 / r.normalYear.savingsRupees) < 1e-9);
  assert.throws(() => estimateHarvest({ ...baseHouse, systemCostRupees: -5 }), /system cost/i);
});

test("tankers: water used converts to tanker deliveries", () => {
  assert.equal(tankerEquivalent(12000), 2);
  const r = estimateHarvest(baseHouse);
  assert.ok(Math.abs(r.tankerDeliveriesPerYear - r.normalYear.usedLitres / 6000) < 1e-9);
});

test("monthly results: 12 months, each with inflow, demand, supplied and overflow", () => {
  const m = estimateHarvest(baseHouse).normalYear.monthly;
  assert.equal(m.length, 12);
  m.forEach((x) => {
    assert.ok(x.inflow >= 0 && x.demand > 0 && x.supplied >= 0 && x.overflow >= 0);
    assert.ok(x.supplied <= x.demand + 1e-9);
  });
});

/* ---------- tank that keeps the overflow ---------- */

test("capture tank: overflow at that size is only the unavoidable surplus plus a small tolerance", () => {
  const r = tankToCaptureOverflow(smallHousehold);
  const net = estimateHarvest(smallHousehold).normalYear.netHarvestLitres;
  assert.ok(r.capacityLitres > 0);
  assert.ok(r.overflowAtCapacityLitres <= r.unavoidableOverflowLitres + net * 0.01 + 1e-6);
});

test("capture tank: it saves much more overflow than no tank", () => {
  const cap = tankToCaptureOverflow(smallHousehold).capacityLitres;
  const over = (c) => estimateHarvest({ ...smallHousehold, tankCapacityLitres: c }).normalYear.overflowLitres;
  assert.ok(over(cap) < over(0) * 0.1);
});

test("capture tank: a smaller tank would leave more overflow", () => {
  const cap = tankToCaptureOverflow(smallHousehold).capacityLitres;
  const over = (c) => estimateHarvest({ ...smallHousehold, tankCapacityLitres: c }).normalYear.overflowLitres;
  assert.ok(over(Math.max(0, cap - 5000)) > over(cap));
});

test("capture tank: needs no tank when demand beats the harvest every month", () => {
  const r = tankToCaptureOverflow(baseHouse);
  assert.equal(r.capacityLitres, 0);
  assert.equal(r.unavoidableOverflowLitres, 0);
});

test("capture tank: reports the surplus no tank can store when the roof collects more than is used", () => {
  const surplus = { ...baseHouse, roofArea: 300, people: 1 };
  const r = tankToCaptureOverflow(surplus);
  const n = estimateHarvest(surplus).normalYear;
  assert.ok(r.unavoidableOverflowLitres > 0);
  assert.ok(Math.abs(r.unavoidableOverflowLitres - (n.netHarvestLitres - n.annualDemandLitres)) < 1e-6);
  assert.ok(r.overflowAtCapacityLitres >= r.unavoidableOverflowLitres - 1e-6);
});

test("capture tank: result is a multiple of 500, ignores the tank in the input and rejects bad input", () => {
  const a = tankToCaptureOverflow({ ...smallHousehold, tankCapacityLitres: 1 });
  const b = tankToCaptureOverflow({ ...smallHousehold, tankCapacityLitres: 99999 });
  assert.equal(a.capacityLitres % 500, 0);
  assert.equal(a.capacityLitres, b.capacityLitres);
  assert.throws(() => tankToCaptureOverflow({ ...smallHousehold, people: 0 }), /people/i);
});
