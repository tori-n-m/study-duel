import type { Series, Problem } from "./common";

// [quantity, first input, second input, equation]. Each family tests a
// forward calculation, rearrangement and a change in one of the inputs.
type Relation = [string, string, string, "+" | "×"];
const models: Record<string, Relation[]> = {
  Physics: [
    ["Net force (N)", "mass (kg)", "acceleration (m/s²)", "×"],
    ["Distance (m)", "constant speed (m/s)", "time (s)", "×"],
    ["Momentum magnitude (kg·m/s)", "mass (kg)", "speed (m/s)", "×"],
    ["Impulse (N·s)", "constant force (N)", "duration (s)", "×"],
    [
      "Work by a parallel force (J)",
      "constant force (N)",
      "displacement along force (m)",
      "×",
    ],
    ["Energy transferred (J)", "constant power (W)", "time (s)", "×"],
    [
      "Final velocity (m/s)",
      "initial velocity (m/s)",
      "velocity change (m/s)",
      "+",
    ],
    [
      "Total series resistance (Ω)",
      "first resistance (Ω)",
      "second resistance (Ω)",
      "+",
    ],
    ["Voltage across a resistor (V)", "current (A)", "resistance (Ω)", "×"],
    ["Wave speed (m/s)", "frequency (Hz)", "wavelength (m)", "×"],
  ],
  "Financial Accounting": [
    ["Total assets ($)", "total liabilities ($)", "total equity ($)", "+"],
    ["Sales revenue ($)", "units sold", "price per unit ($)", "×"],
    [
      "Gross profit ($)",
      "operating income ($)",
      "operating expenses ($), assuming no other operating items",
      "+",
    ],
    ["Total cost ($)", "fixed cost ($)", "total variable cost ($)", "+"],
    [
      "Current assets ($)",
      "working capital ($)",
      "current liabilities ($)",
      "+",
    ],
    [
      "Equipment cost ($)",
      "book value ($)",
      "accumulated depreciation ($), no impairment",
      "+",
    ],
    ["Net sales ($)", "gross profit ($)", "cost of goods sold ($)", "+"],
    [
      "Total variable cost ($)",
      "units produced",
      "constant variable cost per unit ($)",
      "×",
    ],
    [
      "Total contribution margin ($)",
      "units sold",
      "contribution margin per unit ($)",
      "×",
    ],
    ["Ending cash ($)", "beginning cash ($)", "net increase in cash ($)", "+"],
  ],
  Macroeconomics: [
    [
      "Labor force (millions)",
      "employed (millions)",
      "unemployed (millions)",
      "+",
    ],
    ["Exports ($bn)", "net exports ($bn)", "imports ($bn)", "+"],
    [
      "Nominal output ($) in a single-good economy",
      "quantity produced",
      "current price ($)",
      "×",
    ],
    [
      "Real output ($) in a single-good economy",
      "quantity produced",
      "base-year price ($)",
      "×",
    ],
    [
      "GDP ($bn) in a closed economy",
      "private spending C + I ($bn)",
      "government purchases ($bn)",
      "+",
    ],
    ["Disposable income ($)", "consumption ($)", "personal saving ($)", "+"],
    [
      "Nominal GDP ($bn)",
      "population (millions)",
      "nominal GDP per person ($ thousands)",
      "×",
    ],
    [
      "Total expenditure ($bn) on domestic output",
      "domestic spending C + I + G ($bn)",
      "net exports ($bn)",
      "+",
    ],
    [
      "Government spending ($bn)",
      "government revenue ($bn)",
      "budget deficit ($bn)",
      "+",
    ],
    ["GDP ($bn)", "output per worker ($ thousands)", "workers (millions)", "×"],
  ],
  Chemistry: [
    ["Mass (g)", "amount (mol)", "molar mass (g/mol)", "×"],
    ["Mass number", "protons", "neutrons", "+"],
    ["Mass (g)", "density (g/mL)", "volume (mL)", "×"],
    ["Solute amount (mol)", "molarity (mol/L)", "solution volume (L)", "×"],
    [
      "Total pressure (kPa) in a two-gas ideal mixture",
      "first partial pressure (kPa)",
      "second partial pressure (kPa)",
      "+",
    ],
    ["Total atoms", "molecules", "atoms per molecule", "×"],
    [
      "Electrons in a negative ion",
      "atomic number",
      "extra electrons gained",
      "+",
    ],
    ["Solution mass (g)", "solvent mass (g)", "solute mass (g)", "+"],
    ["Heat absorbed (J)", "heat capacity (J/K)", "temperature rise (K)", "×"],
    [
      "Energy of a photon group (eV)",
      "number of photons",
      "energy per photon (eV)",
      "×",
    ],
  ],
};
// Different mistakes can give the same number. Keep three distinct
// alternatives and never let a distractor duplicate the correct answer.
function alternatives(
  answer: number,
  ...mistakes: number[]
): [number, number, number] {
  const choices = new Set(
    mistakes.filter((n) => n !== answer && n > 0 && Number.isSafeInteger(n)),
  );
  for (let offset = 1; choices.size < 3; offset++) choices.add(answer + offset);
  const [first, second, third] = choices;
  return [first, second, third];
}
function equations(list: Relation[]): Series {
  const set: Series = { Easy: [], Medium: [], Hard: [] };
  list.forEach(([z, x, y, op], j) => {
    const task =
      (level: number): Problem =>
      (i) => {
        const a = i + 2 + (j % 3),
          b = 2 + ((i * 3 + j) % 6);
        const c = op === "+" ? a + b : a * b;
        const formula = z + " = " + x + " " + op + " " + y + ".";
        if (level === 0)
          return [
            "Find " +
              z +
              ". Given " +
              x +
              " = " +
              a +
              " and " +
              y +
              " = " +
              b +
              ".",
            c,
            formula + " Compute " + a + " " + op + " " + b + " = " + c + ".",
            alternatives(
              c,
              op === "+" ? a * b : a + b,
              Math.abs(a - b),
              a,
              b,
              c + b,
            ),
          ];
        if (level === 1)
          return [
            "Find " +
              x +
              " if " +
              z +
              " = " +
              c +
              " and " +
              y +
              " = " +
              b +
              ".",
            a,
            formula +
              " Use " +
              c +
              (op === "+" ? " − " : " ÷ ") +
              b +
              " = " +
              a +
              ".",
            alternatives(a, op === "+" ? c + b : c - b, c, b, c + b, c * b),
          ];
        const delta = 1 + (i % 4);
        const d = op === "+" ? delta : delta * b;
        return [
          "Initially " +
            z +
            " = " +
            c +
            " and " +
            x +
            " = " +
            a +
            ". Keep " +
            y +
            " fixed. Find the new " +
            z +
            " if " +
            x +
            " rises to " +
            (a + delta) +
            ".",
          c + d,
          formula +
            ` Recover the fixed input: ${c} ${op === "+" ? "−" : "÷"} ${a} = ${b}.` +
            ` Substitute the new input: ${a + delta} ${op} ${b} = ${c + d}.`,
          alternatives(
            c + d,
            c,
            op === "+" ? c + delta * b : c + delta,
            d,
            a + delta,
            c + 2 * d,
          ),
        ];
      };
    set.Easy.push(task(0));
    set.Medium.push(task(1));
    set.Hard.push(task(2));
  });
  return set;
}
export const quantitative: Record<string, Series> = Object.fromEntries(
  Object.entries(models).map(([k, v]) => [k, equations(v)]),
);
quantitative.Programming = {
  Easy: [
    (i) => [
      "Python: " + (i + 12) + " - 4 * 2 = ?",
      i + 4,
      "Multiply 4 by 2 before subtracting.",
      [2 * (i + 8), i + 8, i + 12],
    ],
    (i) => [
      "What does len(range(" + i + ", " + (3 * i + 4) + ")) return?",
      2 * i + 4,
      "The start is included and the stop is excluded.",
      [2 * i + 5, 3 * i + 5, 2 * i + 3],
    ],
    (i) => [
      "Evaluate " + (7 * i + 2) + " // 7 in Python.",
      i,
      "Floor division discards the remainder of 2 here.",
      [i + 1, 7 * i + 2, i - 1],
    ],
    (i) => [
      "Evaluate " + (i + 1) + " ** 2 in Python.",
      (i + 1) ** 2,
      "The double asterisk raises a number to a power.",
      [i + 1, (i + 1) ** 3, i === 1 ? 1 : 2 * (i + 1)],
    ],
    (i) => [
      "What does sum([" + i + ", 4, 7]) return?",
      i + 11,
      "Add the three list entries.",
      [i + 4, i + 7, 11 + i + 1],
    ],
    (i) => [
      "Find len('ab' * " + i + ") in Python.",
      2 * i,
      "Repeating a two-character string multiplies its length by the count.",
      [i, 2 * i + 1, 2 * i + 2],
    ],
  ],
  Medium: [
    (i) => [
      "What does sum(range(" + (i + 2) + ")) return?",
      ((i + 1) * (i + 2)) / 2,
      "Add integers from 0 through " + (i + 1) + ".",
      [(i * (i + 1)) / 2, ((i + 2) * (i + 3)) / 2, 0],
    ],
    (i) => [
      "Evaluate (" + (i + 1) + " * 5 + 1) % 13 in Python.",
      (5 * (i + 1) + 1) % 13,
      "Divide " + (5 * (i + 1) + 1) + " by 13 and keep the remainder.",
      [1, 5, 12].map((d) => (5 * (i + 1) + 1 + d) % 13) as [
        number,
        number,
        number,
      ],
    ],
    (i) => [
      "Find list(range(1, " + (i + 8) + "))[-3].",
      i + 5,
      "The last item is " + (i + 7) + ". Move two positions back.",
      [i + 4, i + 6, i + 7],
    ],
    (i) => [
      "Evaluate len(list(range(" + (2 * i + 5) + "))[::2]).",
      i + 3,
      "Count the even integers starting at zero below " + (2 * i + 5) + ".",
      [i + 2, 2 * i + 5, i + 4],
    ],
    (i) => [
      "If f(x) returns 2*x+1, find f(f(" + i + ")).",
      4 * i + 3,
      "The first call returns " +
        (2 * i + 1) +
        ". Double it and add 1 to get " +
        (4 * i + 3) +
        ".",
      [2 * i + 1, 4 * i + 1, 4 * i + 2],
    ],
    (i) => [
      "Find int('" + i + "' + '3') in Python.",
      10 * i + 3,
      "The strings join to form '" +
        i +
        "3'. Converting this text gives " +
        (10 * i + 3) +
        ".",
      [i + 3, 10 * i, 10 * i + 30],
    ],
  ],
  Hard: [
    (i) => [
      "How many pairs does [(a,b) for a in range(" +
        i +
        ") for b in range(a)] contain?",
      (i * (i - 1)) / 2,
      "The inner counts sum from 0 through " + (i - 1) + ".",
      [(i * (i + 1)) / 2, i * i + 1, i * i + 2],
    ],
    (i) => [
      "Evaluate sum(x for x in range(" + (2 * i + 1) + ") if x % 2).",
      i * i,
      "The first " + i + " positive odd numbers sum to " + i + " squared.",
      [i * (i + 1), i * (i - 1), i * i + i + 1],
    ],
    (i) => [
      "Find sum([True, False, True] * " + i + ") in Python.",
      2 * i,
      "True counts as 1 and False as 0. Each repetition adds two.",
      [i, 3 * i, 0],
    ],
    (i) => [
      "Evaluate -" + (i * 4 + 1) + " // 4 in Python.",
      -i - 1,
      "The quotient is −" +
        i +
        ".25. Python rounds down to −" +
        (i + 1) +
        ", not toward zero.",
      [-i, i, i + 1],
    ],
    (i) => [
      "For f(n) = n + f(n-2) with f(0)=0, find f(" + 2 * i + ").",
      i * (i + 1),
      "Sum the even integers from 2 to " + 2 * i + ".",
      [(i * (i + 1)) / 2, 0, 2 * i * (i + 1)],
    ],
    (i) => [
      "Evaluate sum(map(len, ['a', 'abc'] * " + i + ")).",
      4 * i,
      "Each repeated pair has lengths 1 and 3.",
      [i, 2 * i, 3 * i],
    ],
  ],
};
