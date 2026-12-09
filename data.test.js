// data.test.js
// Checks the generated data/rainfall.json and the helpers in data.js.
// Run with:  npm test

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateCityData, findCity, inputWithCity, configForCity } from "./data.js";
import { estimateHarvest } from "./harvest.js";

const data = JSON.parse(fs.readFileSync(new URL("./data/rainfall.json", import.meta.url), "utf8"));

const house = {
  residenceType: "house",
  areaUnit: "sqm",
  roofArea: 100,
  roofType: "concrete",
  people: 4,
  waterSource: "tanker",
  tankCapacityLitres: 20000,
};

test("data file passes validation", () => {
  assert.deepEqual(validateCityData(data), []);
});

test("city is found by name, alias and id, ignoring case and spaces", () => {
  assert.equal(findCity(data, "Bengaluru").id, "bengaluru");
  assert.equal(findCity(data, "  bangalore ").id, "bengaluru");
  assert.equal(findCity(data, "BENGALURU").id, "bengaluru");
});

test("unknown or empty city returns null", () => {
  assert.equal(findCity(data, "Atlantis"), null);
  assert.equal(findCity(data, ""), null);
  assert.equal(findCity(data, undefined), null);
});

test("validation catches broken data", () => {
  assert.ok(validateCityData({ cities: [] }).length > 0);
  const broken = { cities: [{ id: "x", name: "X", monthlyNormalMm: [1, 2, 3], dryYearFactor: 0.7 }] };
  assert.ok(validateCityData(broken).some((e) => /12/.test(e)));
  const badFactor = {
    cities: [{ id: "x", name: "X", monthlyNormalMm: Array(12).fill(10), dryYearFactor: 1.5 }],
  };
  assert.ok(validateCityData(badFactor).some((e) => /dryYearFactor/.test(e)));
});

test("Bengaluru normal rainfall looks sensible", () => {
  const c = findCity(data, "Bangalore");
  assert.equal(c.monthlyNormalMm.length, 12);
  assert.ok(c.annualNormalMm > 900 && c.annualNormalMm < 1300);
  // September is the wettest month in this data and January among the driest.
  assert.equal(Math.max(...c.monthlyNormalMm), c.monthlyNormalMm[8]);
  assert.ok(c.monthlyNormalMm[0] < 5);
  assert.ok(c.dryYearFactor > 0.5 && c.dryYearFactor < 0.9);
});

test("end to end: 100 m2 concrete roof gives gross harvest = area x annual rainfall x 0.8", () => {
  const city = findCity(data, "Bangalore");
  const result = estimateHarvest(inputWithCity(house, city), configForCity(city));
  const expected = 100 * city.annualNormalMm * 0.8;
  assert.ok(Math.abs(result.normalYear.grossHarvestLitres - expected) < 1e-6);
});

test("dry year uses the city's own factor", () => {
  const city = findCity(data, "Bangalore");
  const result = estimateHarvest(inputWithCity(house, city), configForCity(city));
  const ratio = result.dryYear.grossHarvestLitres / result.normalYear.grossHarvestLitres;
  assert.ok(Math.abs(ratio - city.dryYearFactor) < 1e-9);
});

test("the data file records the problems found in the source CSV", () => {
  const notes = data.meta.dataQuality.join(" ");
  assert.match(notes, /2024/);
  assert.match(notes, /2022/);
});
