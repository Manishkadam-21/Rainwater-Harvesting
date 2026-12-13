// config.js
// All assumptions live here so they can be edited without touching the logic.
//
// IMPORTANT: values marked PLACEHOLDER are rough starting points, not verified
// data. Replace them with figures from IMD (rainfall), your local water board
// (water rates) and real quotes before presenting results as accurate.

export const SQFT_TO_SQM = 0.09290304;

export const CONFIG = {
  // Share of rain that actually runs off the roof into the gutter.
  runoffCoefficient: {
    concrete: 0.8,
    tile: 0.8,
    metal: 0.85,
  },

  // Household water use per person per day (common planning benchmark).
  litresPerPersonPerDay: 135,

  // Fraction of household demand the harvested water is allowed to serve.
  // 1.0 = all uses (assumes treatment/filtering for drinking).
  // Lower it (e.g. 0.5) if you only count flushing, washing and gardening.
  usableDemandShare: 1.0,

  // Dry-year scenario: rainfall as a fraction of the average year.
  // PLACEHOLDER - check rainfall variability for your region.
  dryYearRainfallFactor: 0.75,

  // First flush: the first millimetres of rain in each event wash dust and
  // debris off the roof and are discarded before water goes to the tank.
  // PLACEHOLDER - typical guidance is 0.5 to 2 mm; confirm for your roof.
  firstFlushMm: 1,

  // Average rain per rain event (mm). Only monthly rainfall is available, so the
  // number of events in a month is estimated as monthly mm / this value.
  // PLACEHOLDER - replace if you have rainy-day counts.
  averageEventMm: 10,

  // Share of overflow sent to a recharge pit that actually reaches groundwater.
  // PLACEHOLDER - depends on soil and pit design.
  rechargeEfficiency: 0.8,

  // Tank recommender: stop growing the tank once one more litre of tank adds
  // less than this many litres of water used per year.
  minTankGainPerLitre: 0.2,

  // "Keep the overflow" tank size: the tank is big enough once the overflow is
  // within this share of the yearly harvest of the unavoidable surplus.
  overflowTolerance: 0.01,

  // Feasibility rating, from the share of yearly household demand the harvest covers.
  // PLACEHOLDER - these cut-offs are our own choice, not an official standard.
  feasibility: { highPercent: 50, moderatePercent: 20 },

  // Litres in one water-tanker delivery (matches the tanker rate above).
  tankerLitres: 6000,

  // Starting value for the system cost field (tank, pipes, filter, first-flush
  // diverter, installation) in rupees.
  // PLACEHOLDER - replace with real quotes from a local installer.
  defaultSystemCostRupees: 40000,

  // Headline figure is shown as a range of +/- this fraction, because roof
  // area, runoff and rainfall are all approximate.
  rangeSpread: 0.1,

  // Cost of water in rupees per litre.
  // PLACEHOLDER - SAMPLE values, replace with your local rates.
  waterRatePerLitre: {
    municipal: 0.02, // about Rs 20 per 1000 litres
    tanker: 0.15, // about Rs 900 for a 6000 litre tanker
  },

  // Sanity limits (only produce warnings, never block a result).
  warnBelowAreaM2: 5,
  warnAboveAreaM2: 5000,
  maxPeople: 50,

  daysInMonth: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
};
