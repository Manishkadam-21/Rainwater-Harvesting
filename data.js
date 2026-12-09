// data.js
// Helpers for working with the rainfall data file (data/rainfall.json).
// Pure functions with no file access, so they work in the browser and in Node.
//
// Typical use on the site:
//   const data = await (await fetch("data/rainfall.json")).json();
//   const city = findCity(data, userTypedName);
//   const result = estimateHarvest(
//     inputWithCity(formValues, city),
//     configForCity(city)
//   );

import { CONFIG } from "./config.js";

const isMonthlyArray = (r) =>
  Array.isArray(r) && r.length === 12 && r.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0);

// Returns a list of problems; an empty list means the data file is usable.
export function validateCityData(data) {
  const errors = [];
  if (!data || !Array.isArray(data.cities) || data.cities.length === 0) {
    return ["Data file has no cities."];
  }
  const ids = new Set();
  for (const c of data.cities) {
    const label = c && c.name ? c.name : "(unnamed city)";
    if (!c || typeof c.id !== "string" || c.id === "") errors.push(`${label}: missing id.`);
    else if (ids.has(c.id)) errors.push(`${label}: duplicate id "${c.id}".`);
    else ids.add(c.id);
    if (!c || typeof c.name !== "string" || c.name === "") errors.push(`${label}: missing name.`);
    if (!c || !isMonthlyArray(c.monthlyNormalMm)) {
      errors.push(`${label}: monthlyNormalMm must be 12 non-negative numbers.`);
    } else if (typeof c.annualNormalMm === "number") {
      const total = c.monthlyNormalMm.reduce((a, b) => a + b, 0);
      if (Math.abs(total - c.annualNormalMm) > 0.5) {
        errors.push(`${label}: monthly values add up to ${total.toFixed(1)} but annualNormalMm is ${c.annualNormalMm}.`);
      }
    }
    if (!c || typeof c.dryYearFactor !== "number" || c.dryYearFactor <= 0 || c.dryYearFactor > 1) {
      errors.push(`${label}: dryYearFactor must be a number above 0 and up to 1.`);
    }
  }
  return errors;
}

// Finds a city by id, name or alias (ignores capital letters and extra spaces).
export function findCity(data, query) {
  if (typeof query !== "string") return null;
  const q = query.trim().toLowerCase();
  if (q === "") return null;
  return (
    data.cities.find(
      (c) => c.id.toLowerCase() === q || c.name.toLowerCase() === q || (c.aliases || []).some((a) => a.toLowerCase() === q)
    ) || null
  );
}

// Adds the city's 12 monthly rainfall values to the form input.
export function inputWithCity(input, city) {
  return { ...input, monthlyRainfallMm: city.monthlyNormalMm };
}

// Uses the city's own dry-year factor instead of the default in config.js.
export function configForCity(city, config = CONFIG) {
  return { ...config, dryYearRainfallFactor: city.dryYearFactor };
}
