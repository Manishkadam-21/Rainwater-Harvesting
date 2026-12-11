// awareness.js
// Plain-language content for the "Awareness" half of the tool.
// It is data only, so it can be edited without touching any logic, and the page
// (index.html) turns it into sections. Add your own researched points here.
//
// The rules section is paraphrased from news reports, not from the Act itself.
// Check it against BWSSB before presenting it as current.

export const AWARENESS = {
  title: "Rainwater harvesting in a nutshell",
  intro:
    "Rain falls on your roof for free. Harvesting means catching it in a tank for later use, or guiding it into the ground, instead of letting it run into the drain.",

  why: [
    "Most of Bengaluru’s rain falls in a few wet months (September and October are the wettest in the data this tool uses), but people need water all year. A tank moves wet-season water into the dry months.",
    "Harvested water can replace part of the water you would otherwise buy from tankers or pull from a borewell.",
    "Overflow sent to a recharge pit tops up groundwater instead of flooding the street.",
  ],

  steps: [
    "Rain falls on the roof, which is the catchment.",
    "Gutters and pipes carry the water down.",
    "A first-flush diverter throws away the first, dirtiest water of each storm.",
    "A filter removes leaves and silt before the water enters the tank.",
    "The tank or sump stores the water. When it is full, the overflow goes to a recharge pit or well that feeds groundwater.",
  ],

  dos: [
    "Clean the roof, gutters and filter before every monsoon.",
    "Fit a first-flush diverter and a mesh at the pipe inlet.",
    "Keep the tank covered and dark, with fine mesh on every opening so mosquitoes cannot breed in it.",
    "Send overflow to a recharge pit so it does not run off.",
    "Treat the water (filter and disinfect or boil) before drinking it.",
  ],

  donts: [
    "Don’t drink stored rainwater untreated.",
    "Don’t connect the tank to your drinking-water line without treatment.",
    "Don’t collect from a roof with a toxic coating or asbestos sheets if you plan to drink the water.",
    "Don’t leave an uncovered tank standing through dry weeks.",
    "Don’t let overflow run into the sewer when it could recharge the ground.",
  ],

  rules: {
    summary:
      "Under the Bangalore Water Supply and Sewerage (Amendment) Act, 2009, rainwater harvesting became compulsory for many buildings in Bengaluru. News reports say new houses on sites of 30 × 40 ft and above must either store rainwater or recharge groundwater, and that later changes extended the requirement to larger, older buildings. Fines for buildings that do not comply have also been reported.",
    verify:
      "The site-size limits have been amended more than once and the reports differ, so confirm the current rules with BWSSB before you build. BWSSB also runs a rainwater harvesting theme park in Jayanagar that shows working systems.",
    lastChecked: "December 2026",
    sources: [
      {
        title: "Down To Earth: Rainwater harvesting takes centre stage in Bengaluru’s water crisis",
        url: "https://www.downtoearth.org.in/amp/story/water/rainwater-harvesting-takes-centre-stage-in-bengalurus-water-crisis",
      },
      {
        title: "The Hindu: Over 39,000 residential buildings regularly fined by BWSSB",
        url: "https://www.pressreader.com/india/the-hindu-bangalore-9WW1/20240321/281556590815663",
      },
      {
        title: "Deccan Herald: Assembly passes bill making rainwater harvesting a must for large properties",
        url: "https://www.deccanherald.com/state/karnataka-assembly-passes-bill-making-rainwater-harvesting-infrastructure-must-for-large-properties-1031139.html",
      },
    ],
  },

  faq: [
    {
      q: "Is harvested rainwater safe to drink?",
      a: "Not as it comes off the roof. It needs filtering and disinfection first. Many households use it only for washing, flushing and gardening, which is why the tool lets you think about demand and treatment separately.",
    },
    {
      q: "Can I do this in a flat?",
      a: "The roof is shared property, so the society usually has to approve and plan the system. The tool’s engine can split a building’s roof between flats, but this page currently models a single house roof.",
    },
    {
      q: "What if there is a dry year?",
      a: "The tool also shows a dry-year result, based on a dry year of the kind that happens roughly one year in ten in the 1991–2020 data. Plan around that number, not only the average.",
    },
    {
      q: "How much does a system cost?",
      a: "It depends on tank size, piping and filters, so get quotes from local installers. The cost in the form is only a placeholder.",
    },
    {
      q: "Why does the tool recommend a tank size?",
      a: "A bigger tank stores more wet-season water, but only up to a point. The recommended size is where each extra litre of tank adds very little yearly water, so you do not pay for capacity that sits empty.",
    },
  ],
};
