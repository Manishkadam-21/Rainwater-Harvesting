# Rainwater Harvesting Feasibility & Awareness Tool

A web tool that estimates how much rooftop rainwater a Bengaluru home can collect and use each year, recommends a tank size, and explains how rainwater harvesting works.

![Screenshot of the Rainwater Harvesting tool](docs/screenshot.png)

## What it does

Enter your roof area, roof type and household size, and the tool shows:

- **Yearly harvest:** how much water falls on your roof, how much is lost to first flush, how much reaches the tank and how much you actually use, as a range because the inputs are approximate.
- **Feasibility verdict:** High, Moderate or Low potential, based on the share of your yearly water use the harvest covers.
- **Tank size recommender:** the tank size after which extra capacity stops helping, with a chart of water used against tank size.
- **First-flush loss:** the dirty first millimetres of each storm are discarded before the water reaches the tank.
- **Groundwater recharge:** the overflow from a full tank can go to a recharge pit, and the tool estimates how much reaches groundwater.
- **Overflow comparison:** shows how much water overflows with your tank and with the recommended tank, and how much no tank can store.
- **Cost and payback:** the years the savings take to repay the system cost, at tanker or municipal water rates.
- **Dry-year case:** the same calculation for a dry year, so the estimate is not oversold.
- **Month-by-month chart:** water reaching the tank against household demand, and the months you would still need other water.
- **Impact:** the result expressed as tanker loads of water.
- **Awareness section:** why harvesting matters, how a system works, do's and don'ts, Bengaluru's rules and an FAQ.
- **Day and night themes, optional light rain animation,** and a print or save-as-PDF report.

## How it works

The core formula is:

```
Water collected (litres) = roof area (m²) × rainfall (mm) × runoff coefficient
```

One millimetre of rain on one square metre is one litre. The runoff coefficient is the share of rain that reaches the gutter (0.8 for a concrete roof).

For each month the engine then:

1. Subtracts the **first flush** (the first few millimetres of each rain event, which wash dust and debris off the roof).
2. Runs a **tank simulation**: water comes in, the household uses some, the tank holds some, and the rest overflows. The year is repeated until the tank level settles, so January does not start from an empty tank.
3. Sends the overflow to **groundwater recharge** if a recharge pit is selected.
4. Repeats everything with a lower rainfall for the **dry-year** case.

The **tank recommender** tries tank sizes from 0 upwards and returns the smallest size after which each extra litre of tank adds less than 0.2 L of yearly water use.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | The web page: takes input, calls the engine, shows results |
| `harvest.js` | Calculation engine: area handling, tank simulation, first flush, recharge, tank recommender, verdict, payback |
| `config.js` | All assumptions in one place (runoff coefficients, water use, rates, thresholds) |
| `data.js` | Helpers that find a city and feed its rainfall data to the engine |
| `awareness.js` | Text content for the awareness section (editable data, no logic) |
| `data/bangalore-rainfall-1901-2024.csv` | Raw rainfall records |
| `data/rainfall.json` | Clean monthly rainfall data generated from the CSV |
| `scripts/build-data.js` | Cleans the CSV, reports data problems, works out monthly normals and the dry-year factor |
| `harvest.test.js`, `data.test.js`, `awareness.test.js` | Automated tests |

The engine uses plain functions with no screen code, so the same logic works in the browser and in Node.

## Running it

You need [Node.js](https://nodejs.org) 18 or newer.

**Run the tests**

```
npm test
```

**Open the web page.** Browsers block module imports and file loading on `file://` pages, so serve the folder with a local server. Either:

- install the **Live Server** extension in VS Code, right-click `index.html` and choose *Open with Live Server*, or
- run `npm run serve` and open `http://localhost:8000` (needs Python; on Windows you may need to change `python3` to `python` in `package.json`).

**Rebuild the data file from the CSV** (optional)

```
npm run build-data
```

This prints any data problems it finds in the CSV.

## Data

- **Rainfall:** monthly records for Bengaluru, 1901–2024, in `data/bangalore-rainfall-1901-2024.csv`.
- **Monthly normal:** the "LPA (1991-2020)" row, which gives about 1,074 mm a year.
- **Dry-year factor:** 0.65, worked out as the 10th-percentile yearly total divided by the mean, from the 30 complete years 1991–2020.
- **Data problems found and handled:** 2024 is incomplete and 1950 is missing December, so both are excluded; the 2022 total column does not match its months (the script uses the sum of the months); the monthly values of the long-period-average rows differ slightly from their reported totals.
- **Source station:** not yet confirmed. The `station` field in `data/rainfall.json` is marked `UNKNOWN`, so confirm the agency and station before relying on the data.

## Assumptions

The values below are in `config.js`. Those marked **placeholder** are rough starting points, not verified data, and should be replaced with sourced figures.

| Assumption | Value | Status |
|---|---|---|
| Runoff coefficient | 0.8 concrete, 0.8 tile, 0.85 metal | Placeholder |
| Water use | 135 litres per person per day | Common planning benchmark |
| Water price | ₹0.02 per litre municipal, ₹0.15 per litre tanker | Placeholder |
| First flush discarded | 1 mm per rain event | Placeholder |
| Average rain per event | 10 mm (used to estimate the number of events from monthly rainfall) | Placeholder |
| Recharge efficiency | 80% of overflow sent to a pit reaches groundwater | Placeholder |
| Tank recommender threshold | Stop when 1 L more tank adds under 0.2 L of yearly use | Our own choice |
| Feasibility cut-offs | High at 50% or more of demand covered, Moderate at 20% or more | Our own choice |
| Tanker size | 6,000 litres | Placeholder |
| System cost | ₹40,000 | Placeholder |
| Result range | ±10% around the estimate | Our own choice |

## Limitations

- It uses **monthly** rainfall, which hides single heavy downpours, so real overflow can be higher than shown.
- The number of rain events per month is **estimated**, so first-flush loss is approximate.
- The page covers **Bengaluru** and a **single house roof**. The engine also supports duplexes and flats, but the form does not.
- It estimates quantity only. It does not cover water quality, treatment or structural design, so it is not an engineering design tool.
- The Bengaluru rules in the awareness section are paraphrased from news reports. Site-size limits have been amended more than once, so confirm the current rules with BWSSB.

## Testing

`npm test` runs the automated tests. They cover the water balance, input validation, unit and slope conversion, tank behaviour, first flush, recharge, the tank recommender, the verdict, payback, the data file and the awareness content.

## Team

- Mayank Raj
  Contribution:
  - Added the web interface, with a day and night theme and an optional rain animation
  - Added first-flush loss and groundwater recharge to the calculation
  - Added the tank size recommender, which finds the size where extra capacity stops helping
  - Added the feasibility verdict, cost and payback, the monthly chart, the tanker-loads figure and the print report
  - Wrote the awareness section content and the new automated tests
  - Tested the tool, fixed the setup problems and integrated everything into the repository

- Manish Kadam (GitHub: Manishkadam-21)
  Contribution:
  - Built the core calculation engine: roof area, runoff, sloped roofs and the month-by-month tank simulation
  - Built the rainfall data pipeline, including the script that cleans the CSV, flags data problems and works out the dry-year factor
  - Wrote the original automated tests
  - Set up the project structure and the shared repository

<!-- Suggested split: the core calculation engine, data pipeline and original tests were built first; the web interface, first-flush loss, groundwater recharge, tank recommender, feasibility verdict, payback, monthly chart, awareness section, themes and print report were added afterwards. Edit this to match what each of you actually did. -->

## Sources for the awareness section

- [Down To Earth: Rainwater harvesting takes centre stage in Bengaluru's water crisis](https://www.downtoearth.org.in/amp/story/water/rainwater-harvesting-takes-centre-stage-in-bengalurus-water-crisis)
- [The Hindu: Over 39,000 residential buildings regularly fined by BWSSB](https://www.pressreader.com/india/the-hindu-bangalore-9WW1/20240321/281556590815663)
- [Deccan Herald: Assembly passes bill making rainwater harvesting a must for large properties](https://www.deccanherald.com/state/karnataka-assembly-passes-bill-making-rainwater-harvesting-infrastructure-must-for-large-properties-1031139.html)
