// harvest.js
// Core logic for the Rainwater Harvesting Feasibility & Awareness Tool.
// Pure functions only: inputs in, numbers out, no UI code.

import { CONFIG, SQFT_TO_SQM } from "./config.js";

const RESIDENCE_TYPES = ["house", "duplex", "flat"];
const AREA_UNITS = ["sqft", "sqm"];

/* ------------------------------------------------------------------ */
/* Area helpers                                                        */
/* ------------------------------------------------------------------ */

export function toSquareMetres(value, unit = "sqm") {
  return unit === "sqft" ? value * SQFT_TO_SQM : value;
}

// Rain is measured on a horizontal plane, so a sloped roof must be counted by
// its plan (ground-level) area. If the user measured along the slope, convert.
export function slopedToPlanArea(slopedAreaM2, slopeAngleDeg) {
  return slopedAreaM2 * Math.cos((slopeAngleDeg * Math.PI) / 180);
}

const isPositive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const isWholeAtLeast1 = (n) => Number.isInteger(n) && n >= 1;

// Returns a list of problems; an empty list means the input is usable.
export function validateInput(input, config = CONFIG) {
  const errors = [];

  if (!RESIDENCE_TYPES.includes(input.residenceType)) {
    errors.push("Residence type must be house, duplex or flat.");
  }
  if (input.areaUnit !== undefined && !AREA_UNITS.includes(input.areaUnit)) {
    errors.push("Area unit must be sqft or sqm.");
  }

  if (input.residenceType === "house" && !isPositive(input.roofArea)) {
    errors.push("Enter a roof area greater than zero.");
  }
  if (input.residenceType === "duplex") {
    const hasRoof = isPositive(input.roofArea);
    const hasBuiltUp = isPositive(input.builtUpArea);
    if (!hasRoof && !hasBuiltUp) {
      errors.push("Enter either the roof area or the total built-up area.");
    }
    if (!hasRoof && hasBuiltUp && input.floors !== undefined && !isWholeAtLeast1(input.floors)) {
      errors.push("Number of floors must be a whole number, 1 or more.");
    }
  }
  if (input.residenceType === "flat") {
    if (!isPositive(input.buildingRoofArea)) {
      errors.push("Enter the building's total roof area.");
    }
    if (!isWholeAtLeast1(input.numberOfFlats)) {
      errors.push("Number of flats must be a whole number, 1 or more.");
    }
  }

  if (input.measuredAlongSlope) {
    const a = input.slopeAngleDeg;
    if (typeof a !== "number" || !Number.isFinite(a) || a < 0 || a > 60) {
      errors.push("Enter the roof slope angle between 0 and 60 degrees.");
    }
  }

  if (!(input.roofType in config.runoffCoefficient)) {
    errors.push("Roof type must be one of: " + Object.keys(config.runoffCoefficient).join(", ") + ".");
  }
  if (!isWholeAtLeast1(input.people) || input.people > config.maxPeople) {
    errors.push("Number of people must be a whole number from 1 to " + config.maxPeople + ".");
  }
  if (!(input.waterSource in config.waterRatePerLitre)) {
    errors.push("Water source must be one of: " + Object.keys(config.waterRatePerLitre).join(", ") + ".");
  }
  if (typeof input.tankCapacityLitres !== "number" || !Number.isFinite(input.tankCapacityLitres) || input.tankCapacityLitres < 0) {
    errors.push("Tank capacity must be zero or more litres.");
  }

  if (input.firstFlushMm !== undefined && !(typeof input.firstFlushMm === "number" && Number.isFinite(input.firstFlushMm) && input.firstFlushMm >= 0 && input.firstFlushMm <= 5)) {
    errors.push("First flush must be between 0 and 5 mm.");
  }
  if (input.systemCostRupees !== undefined && !(typeof input.systemCostRupees === "number" && Number.isFinite(input.systemCostRupees) && input.systemCostRupees >= 0)) {
    errors.push("System cost must be zero or more rupees.");
  }
  if (input.rechargePit !== undefined && typeof input.rechargePit !== "boolean") {
    errors.push("Recharge pit must be true or false.");
  }

  const r = input.monthlyRainfallMm;
  if (!Array.isArray(r) || r.length !== 12 || r.some((x) => typeof x !== "number" || !Number.isFinite(x) || x < 0)) {
    errors.push("Monthly rainfall must be 12 non-negative numbers (Jan to Dec, in mm).");
  }

  return errors;
}

// Works out the roof area (m2, plan area) that belongs to this household.
export function resolveRoofArea(input) {
  const unit = input.areaUnit ?? "sqm";
  const notes = [];
  let approximate = false;
  let areaM2;
  let buildingAreaM2 = null;

  if (input.residenceType === "house") {
    areaM2 = toSquareMetres(input.roofArea, unit);
  } else if (input.residenceType === "duplex") {
    if (isPositive(input.roofArea)) {
      areaM2 = toSquareMetres(input.roofArea, unit);
    } else {
      const floors = input.floors ?? 2;
      areaM2 = toSquareMetres(input.builtUpArea, unit) / floors;
      approximate = true;
      notes.push("Roof area estimated as built-up area divided by number of floors. This is approximate.");
    }
  } else {
    buildingAreaM2 = toSquareMetres(input.buildingRoofArea, unit);
    areaM2 = buildingAreaM2 / input.numberOfFlats;
    notes.push("Roof is shared property: this is your flat's share. Installing a system usually needs your housing society's approval.");
  }

  if (input.measuredAlongSlope) {
    areaM2 = slopedToPlanArea(areaM2, input.slopeAngleDeg);
    if (buildingAreaM2 !== null) {
      buildingAreaM2 = slopedToPlanArea(buildingAreaM2, input.slopeAngleDeg);
    }
    notes.push("Roof area converted from sloped surface to plan (horizontal) area.");
  }

  return { areaM2, buildingAreaM2, approximate, notes };
}

/* ------------------------------------------------------------------ */
/* Tank simulation (month by month)                                    */
/* ------------------------------------------------------------------ */

// Month-by-month water balance:
//   available = tank level + inflow
//   supplied  = min(available, demand)      <- never exceeds household demand
//   overflow  = whatever does not fit in the tank
// The year is repeated until the tank level settles, so January does not
// wrongly start from an empty tank.
//
// Limitation: monthly data hides single heavy downpours, so real overflow can
// be higher than shown. Treat the result as an estimate.
export function simulateTank({ monthlyInflow, monthlyDemand, capacity }) {
  let level = 0;
  let report = [];
  let levelStart = 0;

  for (let cycle = 0; cycle < 10; cycle++) {
    levelStart = level;
    report = [];
    for (let m = 0; m < 12; m++) {
      const available = level + monthlyInflow[m];
      const supplied = Math.min(available, monthlyDemand[m]);
      const remaining = available - supplied;
      const overflow = Math.max(0, remaining - capacity);
      level = remaining - overflow;
      report.push({
        inflow: monthlyInflow[m],
        demand: monthlyDemand[m],
        supplied,
        overflow,
        tankEnd: level,
      });
    }
    if (Math.abs(level - levelStart) < 0.5) break;
  }

  return { months: report, levelStart, levelEnd: level };
}

/* ------------------------------------------------------------------ */
/* Range instead of false precision                                    */
/* ------------------------------------------------------------------ */

// Rounds to 2 significant figures: low rounds down, high rounds up.
export function roundRange(value, spread = CONFIG.rangeSpread) {
  if (!(value > 0)) return { low: 0, high: 0 };
  const step = (v) => Math.pow(10, Math.floor(Math.log10(v)) - 1);
  const lowRaw = value * (1 - spread);
  const highRaw = value * (1 + spread);
  const lowStep = step(lowRaw);
  const highStep = step(highRaw);
  return {
    low: Math.floor(lowRaw / lowStep) * lowStep,
    high: Math.ceil(highRaw / highStep) * highStep,
  };
}

// Smallest tank that stores (nearly) all the water the household can use later,
// instead of sending the overflow to a recharge pit. Some surplus can never be
// stored: if the roof collects more in a year than the household uses, the extra
// overflows whatever the tank size. That unavoidable part is reported separately.
// tankCapacityLitres in the input is ignored.
export function tankToCaptureOverflow(input, config = CONFIG) {
  const full = { ...input, tankCapacityLitres: 0 };
  const errors = validateInput(full, config);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const roof = resolveRoofArea(full);
  const s = prepareScenario({
    areaM2: roof.areaM2,
    runoff: config.runoffCoefficient[full.roofType],
    rainfallMm: full.monthlyRainfallMm,
    input: full,
    config,
  });

  const net = sum(s.monthlyNet);
  const unavoidableOverflowLitres = Math.max(0, net - sum(s.monthlyDemand));
  const target = unavoidableOverflowLitres + net * config.overflowTolerance;
  const overflowAt = (cap) =>
    simulateTank({ monthlyInflow: s.monthlyNet, monthlyDemand: s.monthlyDemand, capacity: cap }).months.reduce(
      (a, m) => a + m.overflow,
      0
    );

  let capacityLitres = 0;
  if (overflowAt(0) > target) {
    let lo = 0;
    let hi = Math.max(net, 1); // overflow never goes up when the tank gets bigger
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (overflowAt(mid) <= target) hi = mid;
      else lo = mid;
    }
    capacityLitres = Math.ceil(hi / 500) * 500;
  }

  return { capacityLitres, unavoidableOverflowLitres, overflowAtCapacityLitres: overflowAt(capacityLitres) };
}

/* ------------------------------------------------------------------ */
/* Verdict, payback and impact                                         */
/* ------------------------------------------------------------------ */

// "high", "moderate" or "low", from the share of yearly demand the harvest covers.
export function feasibilityRating(demandCoveredPercent, config = CONFIG) {
  const { highPercent, moderatePercent } = config.feasibility;
  if (demandCoveredPercent >= highPercent) return "high";
  if (demandCoveredPercent >= moderatePercent) return "moderate";
  return "low";
}

// Years of savings needed to repay the system. null when there is no cost or no savings.
export function paybackYears(systemCostRupees, yearlySavingsRupees) {
  if (!(systemCostRupees > 0) || !(yearlySavingsRupees > 0)) return null;
  return systemCostRupees / yearlySavingsRupees;
}

// How many tanker deliveries the used water is equal to.
export function tankerEquivalent(litres, config = CONFIG) {
  return litres / config.tankerLitres;
}

/* ------------------------------------------------------------------ */
/* Main entry point                                                    */
/* ------------------------------------------------------------------ */

const sum = (arr) => arr.reduce((a, b) => a + b, 0);

// Water lost to first flush each month (litres). The first firstFlushMm of every
// rain event is discarded. Events per month are estimated from monthly rainfall
// (capped at the days in the month), and the loss can never exceed the month's harvest.
export function monthlyFirstFlushLoss({ areaM2, monthlyGross, rainfallMm, firstFlushMm, config = CONFIG }) {
  return rainfallMm.map((mm, i) => {
    const events = Math.min(mm / config.averageEventMm, config.daysInMonth[i]);
    return Math.min(monthlyGross[i], areaM2 * firstFlushMm * events);
  });
}

function prepareScenario({ areaM2, runoff, rainfallMm, input, config }) {
  const monthlyGross = rainfallMm.map((mm) => areaM2 * mm * runoff); // 1 mm on 1 m2 = 1 litre
  const firstFlushMm = input.firstFlushMm ?? config.firstFlushMm;
  const monthlyLoss = monthlyFirstFlushLoss({ areaM2, monthlyGross, rainfallMm, firstFlushMm, config });
  const monthlyNet = monthlyGross.map((g, i) => g - monthlyLoss[i]);
  const dailyDemand = input.people * config.litresPerPersonPerDay * config.usableDemandShare;
  const monthlyDemand = config.daysInMonth.map((d) => dailyDemand * d);
  return { monthlyGross, monthlyLoss, monthlyNet, dailyDemand, monthlyDemand };
}

function runScenario({ areaM2, runoff, rainfallMm, input, config }) {
  const { monthlyGross, monthlyLoss, monthlyNet, dailyDemand, monthlyDemand } = prepareScenario({
    areaM2,
    runoff,
    rainfallMm,
    input,
    config,
  });
  const annualDemand = sum(monthlyDemand);

  const sim = simulateTank({
    monthlyInflow: monthlyNet,
    monthlyDemand,
    capacity: input.tankCapacityLitres,
  });

  const grossLitres = sum(monthlyGross);
  const firstFlushLossLitres = sum(monthlyLoss);
  const usedLitres = sim.months.reduce((a, m) => a + m.supplied, 0);
  const overflowLitres = sim.months.reduce((a, m) => a + m.overflow, 0);

  return {
    annualRainfallMm: sum(rainfallMm),
    grossHarvestLitres: grossLitres,
    firstFlushLossLitres,
    netHarvestLitres: grossLitres - firstFlushLossLitres,
    usedLitres,
    overflowLitres,
    // Overflow only recharges groundwater if a recharge pit is installed.
    rechargeLitres: input.rechargePit === true ? overflowLitres * config.rechargeEfficiency : 0,
    annualDemandLitres: annualDemand,
    demandCoveredPercent: annualDemand > 0 ? (usedLitres / annualDemand) * 100 : 0,
    daysOfWaterCovered: dailyDemand > 0 ? usedLitres / dailyDemand : 0,
    savingsRupees: usedLitres * config.waterRatePerLitre[input.waterSource],
    tankLevelStart: sim.levelStart,
    tankLevelEnd: sim.levelEnd,
    monthly: sim.months,
  };
}

/* ------------------------------------------------------------------ */
/* Tank size recommender                                               */
/* ------------------------------------------------------------------ */

// Tries tank sizes from 0 upwards (normal-year rainfall) and returns the smallest
// size after which one more litre of tank adds less than config.minTankGainPerLitre
// litres of yearly water use. tankCapacityLitres in the input is ignored.
export function recommendTankSize(input, config = CONFIG) {
  const full = { ...input, tankCapacityLitres: 0 };
  const errors = validateInput(full, config);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const roof = resolveRoofArea(full);
  const s = prepareScenario({
    areaM2: roof.areaM2,
    runoff: config.runoffCoefficient[full.roofType],
    rainfallMm: full.monthlyRainfallMm,
    input: full,
    config,
  });

  const top = Math.max(2000, Math.min(sum(s.monthlyNet), 300000));
  const stepLitres = Math.max(250, Math.ceil(top / 120 / 250) * 250);
  const curve = [];
  for (let c = 0; c <= top + stepLitres; c += stepLitres) {
    const sim = simulateTank({ monthlyInflow: s.monthlyNet, monthlyDemand: s.monthlyDemand, capacity: c });
    curve.push({ capacityLitres: c, usedLitres: sim.months.reduce((a, m) => a + m.supplied, 0) });
  }

  let recommended = curve[curve.length - 1].capacityLitres;
  for (let i = 0; i < curve.length - 1; i++) {
    const gainPerLitre = (curve[i + 1].usedLitres - curve[i].usedLitres) / stepLitres;
    if (gainPerLitre < config.minTankGainPerLitre) {
      recommended = curve[i].capacityLitres;
      break;
    }
  }

  return { recommendedLitres: Math.round(recommended / 500) * 500, stepLitres, curve };
}

export function estimateHarvest(input, config = CONFIG) {
  const errors = validateInput(input, config);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  const roof = resolveRoofArea(input);
  const warnings = [];
  if (roof.areaM2 < config.warnBelowAreaM2) {
    warnings.push("This roof area is unusually small. Please double-check the number.");
  }
  if (roof.areaM2 > config.warnAboveAreaM2) {
    warnings.push("This roof area is unusually large. Please double-check the number and unit.");
  }

  const runoff = config.runoffCoefficient[input.roofType];
  const common = { areaM2: roof.areaM2, runoff, input, config };

  const normalYear = runScenario({ ...common, rainfallMm: input.monthlyRainfallMm });
  const dryYear = runScenario({
    ...common,
    rainfallMm: input.monthlyRainfallMm.map((mm) => mm * config.dryYearRainfallFactor),
  });

  const result = {
    roofAreaM2: roof.areaM2,
    roofAreaIsApproximate: roof.approximate,
    runoffCoefficient: runoff,
    normalYear,
    dryYear,
    headlineRangeLitres: roundRange(normalYear.usedLitres, config.rangeSpread),
    feasibility: feasibilityRating(normalYear.demandCoveredPercent, config),
    tankerDeliveriesPerYear: tankerEquivalent(normalYear.usedLitres, config),
    // null unless the input has a system cost (and the harvest saves some money).
    paybackYears: paybackYears(input.systemCostRupees, normalYear.savingsRupees),
    notes: roof.notes,
    warnings,
  };

  if (roof.buildingAreaM2 !== null) {
    result.buildingGrossHarvestLitres = roof.buildingAreaM2 * normalYear.annualRainfallMm * runoff;
  }

  return result;
}
