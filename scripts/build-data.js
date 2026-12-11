// scripts/build-data.js
// Converts the rainfall CSV into the clean JSON file the site reads.
//
// Usage:
//   node scripts/build-data.js data/bangalore-rainfall-1901-2024.csv data/rainfall.json
//
// What it does:
//   - reads yearly rows (1901...) and the "LPA" (long period average) rows
//   - skips incomplete years (for example 2024, which stops in September)
//   - uses the "LPA (1991-2020)" row as the monthly normal for the site
//   - works out a dry-year factor from the real yearly totals
//   - prints every data problem it finds and saves them in the JSON file

import fs from "node:fs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
const NORMAL_ROW_LABEL = "LPA (1991-2020)";
const STATS_FROM = 1991;
const STATS_TO = 2020;
const TOLERANCE_MM = 1; // allowed gap between sum of months and the Total column

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error("Usage: node scripts/build-data.js <input.csv> <output.json>");
  process.exit(1);
}

const fail = (msg) => {
  console.error("ERROR: " + msg);
  process.exit(1);
};
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;
const toNum = (s) => (s === undefined || s === "" || Number.isNaN(Number(s)) ? null : Number(s));

// Linear-interpolated quantile of a sorted array (q between 0 and 1).
function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/* ---------- read the CSV ---------- */

const text = fs.readFileSync(inputPath, "utf8").replace(/^\uFEFF/, "");
const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
// Removes spaces, tabs and stray quotes around a cell (the source file has one such cell).
// Note: this simple reader assumes no cell contains a comma, which is true for this file.
const clean = (s) => s.trim().replace(/^"|"$/g, "").trim();
const header = lines[0].split(",").map(clean);
const col = Object.fromEntries(header.map((h, i) => [h, i]));
for (const needed of ["Year", ...MONTHS, "Total"]) {
  if (!(needed in col)) fail("Missing column in CSV: " + needed);
}

const years = [];
const lpaRows = {};
const dataQuality = [];

for (const line of lines.slice(1)) {
  const cells = line.split(",").map(clean);
  if (cells.length !== header.length) fail("Row has the wrong number of columns: " + line);
  const label = cells[col.Year];
  const months = MONTHS.map((m) => toNum(cells[col[m]]));
  const total = toNum(cells[col.Total]);

  if (/^\d{4}$/.test(label)) {
    years.push({ year: Number(label), months, total });
  } else if (label.startsWith("LPA")) {
    lpaRows[label] = { months, total };
  }
}

/* ---------- check the data ---------- */

const seen = new Set();
for (const y of years) {
  if (seen.has(y.year)) fail("Duplicate year in CSV: " + y.year);
  seen.add(y.year);
}

const completeYears = [];
for (const y of years) {
  const missing = MONTHS.filter((_, i) => y.months[i] === null);
  if (missing.length > 0) {
    dataQuality.push(`${y.year}: incomplete (no data for ${missing.join(", ")}), excluded from all calculations.`);
    continue;
  }
  if (y.months.some((v) => v < 0)) fail("Negative rainfall value in year " + y.year);
  const monthSum = sum(y.months);
  if (y.total !== null && Math.abs(monthSum - y.total) > TOLERANCE_MM) {
    dataQuality.push(
      `${y.year}: the 12 months add up to ${round1(monthSum)} mm but the Total column says ${y.total} mm. ` +
        `Check the source. This script uses the sum of the months.`
    );
  }
  completeYears.push({ year: y.year, months: y.months, annual: monthSum });
}

for (const [label, row] of Object.entries(lpaRows)) {
  if (row.months.some((v) => v === null || v < 0)) fail("Bad monthly values in row: " + label);
  const monthSum = sum(row.months);
  if (row.total !== null && Math.abs(monthSum - row.total) > TOLERANCE_MM) {
    dataQuality.push(
      `${label}: the 12 months add up to ${round1(monthSum)} mm but its Total says ${row.total} mm ` +
        `(gap of ${round1(Math.abs(monthSum - row.total))} mm).`
    );
  }
}

/* ---------- build the city record ---------- */

const normalRow = lpaRows[NORMAL_ROW_LABEL];
if (!normalRow) fail(`Row "${NORMAL_ROW_LABEL}" not found in the CSV.`);

const statYears = completeYears.filter((y) => y.year >= STATS_FROM && y.year <= STATS_TO);
if (statYears.length === 0) fail("No complete years found for the dry-year statistics.");
const annuals = statYears.map((y) => y.annual).sort((a, b) => a - b);
const meanAnnual = sum(annuals) / annuals.length;
const p10Annual = quantile(annuals, 0.1);

const city = {
  id: "bengaluru",
  name: "Bengaluru",
  aliases: ["Bangalore"],
  state: "Karnataka",
  monthlyNormalMm: normalRow.months,
  annualNormalMm: round1(sum(normalRow.months)),
  reportedAnnualNormalMm: normalRow.total,
  normalPeriod: "1991-2020",
  normalSource: `"${NORMAL_ROW_LABEL}" row of the supplied CSV`,
  dryYearFactor: round2(p10Annual / meanAnnual),
  dryYearBasis: `10th-percentile yearly total divided by the mean, from ${statYears.length} complete years (${STATS_FROM}-${STATS_TO})`,
  stats: {
    yearsUsed: statYears.length,
    meanAnnualMm: round1(meanAnnual),
    tenthPercentileAnnualMm: round1(p10Annual),
    driestYearMm: round1(annuals[0]),
    wettestYearMm: round1(annuals[annuals.length - 1]),
  },
  station: "UNKNOWN - confirm which station and agency the CSV came from before submitting",
};

const output = {
  meta: {
    description: "Monthly rainfall normals used by the Rainwater Harvesting Feasibility & Awareness Tool",
    units: "mm",
    months: MONTHS,
    sourceFile: inputPath,
    yearsInSource: `${Math.min(...years.map((y) => y.year))}-${Math.max(...years.map((y) => y.year))}`,
    generatedOn: new Date().toISOString().slice(0, 10),
    dataQuality,
  },
  cities: [city],
};

// Keep arrays of numbers on one line so the file is easy to read and edit.
const json = JSON.stringify(output, null, 2).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, inner) => "[" + inner.replace(/\s+/g, " ") + "]");
fs.writeFileSync(outputPath, json + "\n");

/* ---------- report ---------- */

console.log(`Wrote ${outputPath}`);
console.log(`Complete years used for statistics: ${statYears.length} (${STATS_FROM}-${STATS_TO})`);
console.log(`Monthly normal sums to ${city.annualNormalMm} mm (CSV says ${city.reportedAnnualNormalMm} mm)`);
console.log(`Dry-year factor: ${city.dryYearFactor}`);
if (dataQuality.length > 0) {
  console.log("\nData problems found:");
  dataQuality.forEach((p) => console.log(" - " + p));
}
