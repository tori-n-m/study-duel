import { surveyCourses } from "./survey";
import { collegeCourses } from "./college";
import { deck, shuffle } from "./game";

// Each row has a prompt, the answer, three distractors and a teaching note.
// Shuffle choices once when the database is seeded.
export function courseCards(rows: string) {
  return deck.parse(
    rows
      .trim()
      .split("\n")
      .map((row) => {
        const [prompt, correct, a, b, c, why] = row.trim().split("|");
        const choices = shuffle([correct, a, b, c]);
        return { prompt, answer: choices.indexOf(correct), choices, why };
      }),
  );
}

export const courses = [
  ...collegeCourses,
  ...surveyCourses,
  [
    "Biology",
    "Cell biology",
    `
Which organelle produces most ATP during aerobic respiration in animal cells?|Mitochondrion|Nucleus|Golgi apparatus|Lysosome|The inner mitochondrial membrane hosts the electron transport chain and ATP synthase.
What happens to a red blood cell in pure water?|It swells|It shrinks|It divides|It forms a cell wall|Water enters by osmosis because the cell contains more dissolved solutes.
Where is a chain of amino acids assembled from an mRNA template?|Ribosome|Vacuole|Centrosome|Lysosome|A ribosome reads mRNA codons and joins amino acids during translation.
What forms the main barrier between a cell and its surroundings?|Phospholipid bilayer|Cellulose fibers|Chromosome pairs|RNA strands|The membrane has two lipid layers with water-repelling tails facing inward.
A plant cell cannot capture light energy. Which structure is most directly affected?|Chloroplast|Nucleus|Vacuole|Ribosome|Chloroplasts contain pigments that absorb light for photosynthesis.
Which process pumps ions against their electrochemical gradient?|Active transport|Simple diffusion|Osmosis|Facilitated diffusion|Moving uphill requires an energy source such as ATP or another ion gradient.
Which structure sorts and packages proteins for export?|Golgi apparatus|Nucleolus|Cell wall|Centrosome|The Golgi modifies proteins and directs them into transport vesicles.
Which feature distinguishes bacteria from animal cells?|No membrane-bound nucleus|No DNA|No ribosomes|No plasma membrane|Bacteria are prokaryotes with DNA in a nucleoid rather than an enclosed nucleus.`,
  ],
  [
    "Calculus",
    "Derivatives",
    `
What is the derivative of x³?|3x²|x²|3x|x⁴/4|Multiply by the exponent and subtract one from it.
If f(x) = 5x + 7, what is f′(2)?|5|17|7|10|A line has constant slope. The intercept contributes zero.
What is the derivative of sin x in radians?|cos x|−cos x|−sin x|tan x|The rate of change of sine is cosine for radian inputs.
If f(x) = (2x + 1)², find f′(x).|4(2x + 1)|2(2x + 1)|4x|2x + 1|The chain rule multiplies the outer derivative by the inner derivative of 2.
What is the slope of y = x² at x = −3?|−6|6|9|−3|Evaluate 2x at −3 to get −6.
Which rule directly differentiates x² cos x as written?|Product rule|Quotient rule|Power rule alone|Constant rule|Both factors depend on x. Differentiate each in turn while keeping the other.
What is the derivative of eˣ?|eˣ|xeˣ|1/x|e|The natural exponential function equals its own derivative.
What is the derivative of 1/x for x ≠ 0?|−1/x²|1/x²|ln x|−x|Write the expression as x to the power −1 and apply the power rule.`,
  ],
  [
    "Chemistry",
    "Atoms & bonding",
    `
An atom has 8 protons and 10 neutrons. What is its mass number?|18|8|10|2|Mass number counts protons plus neutrons.
Which particle count determines the identity of an element?|Protons|Neutrons|Electrons|Valence electrons|Atomic number is the number of protons.
A neutral atom loses two electrons. What is its charge?|+2|−2|0|+1|Removing two negative charges leaves two excess positive charges.
Two isotopes of carbon differ in their number of what?|Neutrons|Protons|Nuclei per atom|Atomic numbers|Carbon always has six protons. Its isotopes have different neutron counts.
What holds sodium and chloride ions together in a salt crystal?|Electrostatic attraction|Hydrogen bonds|Shared electron pairs|Nuclear fusion|Oppositely charged ions attract throughout an ionic lattice.
Which bond involves sharing a pair of electrons?|Single covalent bond|Ionic bond|Hydrogen bond|Dipole attraction|A single covalent bond is one shared electron pair.
How many valence electrons does a neutral oxygen atom have in its ground state?|6|8|2|16|Oxygen has two electrons in its first shell and six in the second.
Which molecule has polar bonds but no net dipole?|CO₂|H₂O|NH₃|HCl|The two equal bond dipoles in linear carbon dioxide cancel.`,
  ],
  [
    "Statistics",
    "Describing data",
    `
What is the median of 2, 3, 5, 10?|4|5|3|8|Average the two middle values, 3 and 5.
What is the mean of 3, 6 and 12?|7|6|9|21|Divide their sum of 21 by three.
Which measure of center is more resistant to extreme values than the mean?|Median|Range|Variance|Standard deviation|The median depends on position in the sorted data.
If Q1 = 8 and Q3 = 23, what is the interquartile range?|15|31|8|23|Subtract the lower quartile from the upper quartile.
Which graph groups a quantitative variable into intervals?|Histogram|Pie chart|Scatterplot|Two-way table|The height of a bar can represent the count in each interval.
What is the standard deviation of 4, 4, 4, 4?|0|1|4|16|Every observation equals the mean so all deviations are zero.
Adding five to every observation leaves which statistic unchanged?|Standard deviation|Mean|Median|Maximum|All values shift by the same amount so the spread stays constant.
A survey only samples people at a gym. What threatens a claim about all residents?|Selection bias|A large sample|Random assignment|A placebo effect|People who never visit the gym are excluded from the sampling frame.`,
  ],
  [
    "Economics",
    "Supply & demand",
    `
If demand rises and supply stays fixed, what happens to equilibrium price on standard sloping curves?|It rises|It falls|It must stay fixed|It becomes zero|More demand at the old price creates upward pressure on price.
A price ceiling below equilibrium typically causes what?|Shortage|Surplus|Higher supply|Lower demand|Quantity demanded exceeds quantity supplied at the capped price.
What is the opportunity cost of a choice?|The best alternative forgone|All lost alternatives combined|The money already spent|The accounting profit|Opportunity cost is the value of the next best option given up.
If tea and coffee are substitutes, what does a rise in coffee prices do to tea demand, all else equal?|Raises it|Lowers it|Eliminates it|Leaves it fixed by definition|Some buyers switch to the relatively cheaper tea.
Which change shifts a supply curve to the right, all else equal?|Lower input costs|Higher input costs|A higher price of the good itself|Fewer sellers|Lower production costs make suppliers willing to sell more at each price.
Which expense is a sunk cost?|A nonrefundable fee already paid|Next year's rent|A refundable deposit|A future wage offer|A sunk cost is already incurred and cannot be recovered.
A binding price floor typically produces what?|Surplus|Shortage|Zero output|Higher demand|The minimum price is above equilibrium so sellers offer more than buyers want.
Who has a comparative advantage in making a product?|The producer with lower opportunity cost|The largest producer|The highest paid worker|The producer with more equipment|Comparative advantage depends on what must be given up to produce a unit.`,
  ],
  [
    "Psychology",
    "Learning & memory",
    `
A dog hears a tone paired with food and later salivates to the tone. What kind of learning occurred?|Classical conditioning|Observational learning|Insight learning|Habituation|The tone becomes associated with a stimulus that already causes salivation.
A reward increases a behavior. Which process is this?|Positive reinforcement|Negative reinforcement|Positive punishment|Negative punishment|Adding a desirable consequence can strengthen behavior.
A seatbelt stops an annoying beep, making buckling up more frequent. What is this?|Negative reinforcement|Positive reinforcement|Negative punishment|Extinction|Removing an unpleasant stimulus increases the behavior.
Which study method spreads learning across several days?|Spaced practice|Massed practice|Cramming|Priming|Spacing separates study sessions with time between them.
You recall your first day of school. What kind of memory is this?|Episodic|Semantic|Procedural|Sensory|Episodic memory stores personally experienced events.
Which memory supports riding a bicycle after years away?|Procedural|Episodic|Iconic|Echoic|Practiced motor skills rely on procedural memory.
You quiz yourself without looking at your notes. Which strategy are you using?|Retrieval practice|Passive rereading|Highlighting|Copying|Actively recalling information strengthens later access to it.
An old password makes it harder to remember a new one. Which effect is this?|Proactive interference|Retroactive interference|Primacy effect|Habituation|Older information interferes with learning or retrieving newer information.`,
  ],
];
