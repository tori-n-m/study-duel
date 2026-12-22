import { shuffle, deck } from "./game";

// Each group shares a set of plausible alternatives. Only the first field
// in a row answers that row's prompt. Optional third field explains why.
export function expand(rows: string) {
  return deck.parse(
    rows
      .trim()
      .split(/\r?\n\s*\r?\n/)
      .flatMap((block) => {
        const lines = block.split(/\r?\n/).map((l) => l.trim().split("|"));
        const terms = lines.map((l) => l[0]);
        if (terms.length < 4 || new Set(terms).size !== terms.length)
          throw Error("Invalid answer group");
        return lines.map(([term, prompt, note]) => {
          const choices = shuffle([
            term,
            ...shuffle(terms.filter((t) => t !== term)).slice(0, 3),
          ]);
          return {
            prompt,
            choices,
            answer: choices.indexOf(term),
            why: note || term + " — " + prompt,
          };
        });
      }),
  );
}
export const extras: Record<string, string> = {
  Astronomy: `
Mercury|Which planet takes only about 88 Earth days to orbit the Sun?|Mercury has the shortest orbital period of any planet.
Venus|Which planet has a thick carbon dioxide atmosphere with sulfuric acid clouds?|Venus has extensive sulfuric acid clouds and an intense greenhouse effect.
Earth|Which planet has large stable oceans of liquid water on its surface?|Earth has liquid surface oceans covering most of its area.
Mars|Which planet hosts the Valles Marineris canyon system?|Valles Marineris cuts across the Martian surface.
Jupiter|Which planet has the moon Europa?|Europa is one of Jupiter's four large Galilean moons.
Saturn|Which planet does Titan orbit?|Titan is the largest moon of Saturn.
Neptune|Which planet has the large retrograde moon Triton?|Triton travels opposite to Neptune's rotation.

Asteroid belt|Where do most known asteroids orbit between Mars and Jupiter?|The main asteroid belt lies between the two planets.
Kuiper belt|Which icy region beyond Neptune includes Pluto?|Pluto is a large Kuiper belt object.
Oort cloud|Which proposed distant spherical reservoir supplies many long-period comets?|The Oort cloud is thought to surround the planetary region.
Photosphere|Which solar layer emits most of the visible light we receive?|The photosphere is the Sun's apparent surface.
Corona|Which outer solar atmosphere appears as a halo during totality?|The corona becomes visible when the bright photosphere is blocked.
Solar core|Where in the Sun does most hydrogen fusion occur?|The core has the necessary high temperature and pressure.
Heliopause|Which boundary separates the solar wind region from interstellar plasma?|The heliopause marks the outer edge of the solar wind bubble.`,
  Computing: `
Queue|Which structure handles requests strictly in arrival order?|A queue removes the oldest waiting request first.
Stack|Which structure naturally supports undoing the most recent action?|The most recently pushed action is popped first.
Hash table|Which structure stores key-value pairs using a computed bucket index?|A hash function maps keys to buckets.
Trie|Which structure shares paths for words with the same prefix?|Each path can represent a sequence of characters.
Min-heap|Which structure maintains the smallest priority at the root?|A min-heap places parents no higher in value than their children.
Adjacency matrix|Which graph representation uses a square grid indexed by vertex pairs?|An entry records whether two vertices are connected.
Doubly linked list|Which list uses both next and previous links at each node?|Two links permit traversal in either direction.

O(1)|What is the tight usual cost of indexing an array?|The address is computed directly from index and element size.
O(log n)|What is the tight worst-case search time for binary search in a sorted array?|Each comparison roughly halves the remaining interval.
O(n)|What is the tight cost of visiting every element of a list once?|The work grows in proportion to the list length.
O(n log n)|What is the tight worst-case running time of standard merge sort?|There are logarithmically many levels with linear work per level.
O(n²)|What is the tight cost of checking every pair of distinct entries once?|There are n(n−1)/2 unordered pairs.
O(n³)|What is the tight cost of three nested loops each running n times with a constant-time body?|Multiply n by n by n.
O(2ⁿ)|How many subsets does an n-element set have, expressed as a tight growth rate?|Each element can be included or excluded independently.
O(n!)|How many possible orderings of n distinct objects exist, as a tight growth rate?|The number of permutations is n factorial.`,
  Literature: `
Simile|Which device appears in “The lake was like a mirror”?|Like explicitly compares the lake to a mirror.
Metaphor|What device identifies time directly with a thief in “Time is a thief”?|A metaphor equates two unlike things.
Alliteration|Which device links the initial sounds of “bright blue boats”?|The repeated opening b sound creates alliteration.
Onomatopoeia|Which device makes “hiss” imitate the sound it names?|The word itself echoes a sound.
Oxymoron|Which device pairs contradictory words in “deafening silence”?|The two adjacent words pull in opposite directions.
Hyperbole|Which device exaggerates in “I waited a million years for lunch”?|The impossible duration emphasizes impatience.
Personification|Which device gives the wind a human action in “The wind whispered a secret”?|Sharing a secret gives the wind a human quality.

First person|Which viewpoint uses a narrator who calls themselves “I”?|The narrator speaks from their own perspective.
Second person|Which viewpoint makes “you” the central character of the narrative?|The reader is addressed as a participant.
Third-person omniscient|Which viewpoint can reveal the private thoughts of every character using an external narrator?|An omniscient narrator has unrestricted access to characters' minds.
Third-person limited|Which external viewpoint reveals only one character's thoughts throughout a novel?|The narrator limits access to a single perspective.
Foreshadowing|What technique hints at a future event before it happens?|Early clues prepare the reader for later developments.
Flashback|What technique interrupts the present action to show an earlier scene?|The story moves backward in time temporarily.
Dramatic irony|What occurs when an audience knows a character is walking into a trap but the character does not?|The audience has information the character lacks.`,
  Biology: `
Lysosome|Which acidic compartment digests worn-out organelles in animal cells?|Lysosomes contain enzymes that break down macromolecules.
Smooth ER|Which membrane network lacks attached ribosomes and synthesizes lipids?|Smooth endoplasmic reticulum is a major site of lipid synthesis.
Rough ER|Where do many secreted proteins enter the endomembrane system during translation?|Attached ribosomes feed growing proteins into the rough ER.
Nucleolus|Which nuclear region assembles ribosomal subunits?|Ribosomal RNA and proteins combine in the nucleolus.
Central vacuole|What large compartment helps maintain turgor pressure in plant cells?|Water filling the central vacuole presses the cell contents against the wall.
Peroxisome|Which organelle uses catalase to break down hydrogen peroxide?|Peroxisomes contain enzymes for oxidative reactions and peroxide removal.
Cytoskeleton|What network of protein filaments maintains cell shape and supports internal transport?|Microtubules and other filaments form the cytoskeleton.

Prophase|When do chromosomes first visibly condense in mitosis?|Chromatin compacts into visible chromosomes during prophase.
Metaphase|When do duplicated chromosomes line up at the equator of a mitotic cell?|They align at the metaphase plate.
Anaphase|When do sister chromatids separate in mitosis?|The separated chromatids move toward opposite spindle poles.
Telophase|When do nuclear envelopes re-form around the two chromosome sets?|Two daughter nuclei form in telophase.
Cytokinesis|Which process divides the cytoplasm between daughter cells?|A furrow or cell plate separates the cytoplasm.
S phase|During which part of interphase is genomic DNA replicated?|S stands for synthesis of DNA.
G2 phase|Which phase of interphase immediately follows DNA replication?|G2 follows S phase and precedes mitosis.`,
  Chemistry: `
1|How many protons are in a hydrogen nucleus?|Hydrogen has atomic number 1.
2|How many electrons fill the first electron shell?|The first shell has one orbital holding two electrons.
3|How many shared electron pairs form a triple bond?|A triple bond consists of three shared pairs.
4|How many single bonds does carbon form in methane?|Methane is CH₄, with one bond to each hydrogen.
5|How many valence electrons does neutral nitrogen have?|Its outer shell contains two 2s and three 2p electrons.
7|How many valence electrons does neutral chlorine have?|Chlorine is a group 17 element.
8|How many electrons does a neutral oxygen atom have?|Eight protons are balanced by eight electrons.

Helium|Which noble gas has a full first shell and no other occupied shell?|Helium has two electrons in its 1s orbital.
Lithium|Which element begins the second period of the periodic table?|Lithium has a single 2s electron.
Carbon|Which element has atomic number 6?|Every carbon nucleus contains six protons.
Fluorine|Which element has the highest Pauling electronegativity?|Fluorine strongly attracts shared electrons.
Neon|Which noble gas ends the second period?|Neon's second shell is full.
Sodium|Which element is represented by Na?|Na comes from the Latin name natrium.
Magnesium|Which period-three element commonly forms a 2+ ion by losing both 3s electrons?|Magnesium has two valence electrons in its 3s subshell.`,
  Psychology: `
Encoding|Which process transforms incoming information into a memory representation?|Encoding prepares information for storage.
Storage|Which memory process maintains information over time?|Storage is retention after encoding.
Retrieval|What is the process of accessing a stored memory?|Retrieval brings stored information back into use.
Chunking|A student groups twelve digits into four triples. What strategy is this?|Chunking combines items into meaningful units.
Elaborative rehearsal|A student relates a new concept to a personal example. What memory strategy is this?|Adding meaningful associations supports encoding.
Recognition|Which memory task asks you to identify a familiar face among several options?|The original stimulus is presented again.
Free recall|Which task asks you to list studied words in any order without hints?|No specific retrieval cues or choices are provided.

Habituation|A ticking clock becomes less noticeable after a while. What learning process fits?|Responses can diminish after repeated harmless stimulation.
Observational learning|A child imitates a dance after watching a sibling. What type of learning is this?|The child learns by watching a model.
Extinction|A learned response weakens after a cue repeatedly appears without its expected outcome. What is this?|The cue no longer reliably predicts the outcome.
Spontaneous recovery|An extinguished response briefly returns after a rest. What is this called?|A pause after extinction can allow a response to reappear.
Generalization|A dog trained to respond to one bell responds to similar bells. What is this?|Responding spreads to similar stimuli.
Discrimination|A dog learns to respond only to one of two tones. Which process is this?|Different responses are learned for distinct cues.
Shaping|A trainer rewards progressively closer approximations to the target behavior. What is the method?|Successive approximations guide learning.`,
  Economics: `
Demand increases|A normal good becomes more popular after favorable publicity. Which curve shifts right?|More buyers want the good at each price.
Demand decreases|A substitute becomes cheaper. What happens to demand for the original good, all else equal?|Some consumers switch to the cheaper alternative.
Supply increases|A production method cuts unit costs. Which market shift is expected?|Lower costs let firms offer more at each price.
Supply decreases|A drought destroys part of the wheat crop. What happens to wheat supply?|Less wheat is available at each price.
Quantity demanded decreases|A product's own price rises along a fixed downward-sloping demand curve. What happens to purchases?|This is movement along demand, not a shift.
Quantity supplied increases|A product's own price rises along a fixed upward-sloping supply curve. What happens to output offered?|Producers move up the existing supply curve.
No change in demand|A product's own price falls. What happens to the position of its demand curve, all else equal?|Price alone changes quantity demanded, leaving the curve in place.

Complementary goods|Demand for printers falls when ink becomes more expensive. What does this suggest?|The goods are used together.
Substitute goods|Demand for buses rises when rail fares rise. What relationship does this suggest?|Travelers can switch between the two options.
Inferior good|Demand falls as consumer income rises. What is this good called?|An inferior good has negative income elasticity of demand.
Normal good|Demand rises as consumer income rises. What is this good called?|A normal good has positive income elasticity of demand.
Elastic demand|A 1% price rise causes a 3% fall in quantity demanded. Classify price responsiveness.|The absolute elasticity exceeds one.
Inelastic demand|A 4% price rise causes a 1% fall in quantity demanded. Classify price responsiveness.|The absolute elasticity is less than one.
Unit elastic demand|A small price change produces an equal percentage change in quantity demanded in the opposite direction. Classify responsiveness.|The absolute elasticity is one.`,
  Calculus: `
0|Find the derivative of the constant function f(x) = 17.|A constant function has zero slope everywhere.
1|What is the derivative of ln(x) at x = 1?|Evaluate 1/x at 1.
2|Find the slope of y = x² at x = 1.|The derivative is 2x.
3|Find the derivative of x³ at x = -1.|Substitute -1 into 3x².
4|What is the slope of y = 4x - 9 at x = 8?|A linear function has constant slope equal to its x coefficient.
6|What is the second derivative of 3x² + x?|Differentiate twice, first to 6x + 1 and then to 6.
8|If f(x) = 2x², what is f′(2)?|Evaluate 4x at 2.

2x + 3|Differentiate x² + 3x.|Differentiate each term separately.
4x³|Differentiate x⁴.|Reduce the exponent by one and multiply by four.
−sin x|Differentiate cos x in radians.|Cosine has derivative negative sine.
1/x|Differentiate ln x for x > 0.|The natural logarithm has derivative the reciprocal of x.
2e²ˣ|Differentiate e raised to the power 2x.|The derivative of the inner function contributes a factor of two.
1/(2√x)|Differentiate √x for positive x.|Apply the power rule with exponent one half.
sec² x|Differentiate tan x in radians where it is defined.|Using the quotient rule on sine over cosine gives 1/cos² x.`,
  Statistics: `
1|Find the range of 6, 6, 7, 7.|Subtract the minimum 6 from the maximum 7.
2|Find the mode of 1, 2, 2, 3, 7.|Only 2 appears twice.
3|Find the mean of 1, 2, 6.|Divide the sum 9 by 3.
4|Find the median of 1, 4, 9.|The middle observation is 4.
5|Find the interquartile range when Q1 = 6 and Q3 = 11.|Subtract 6 from 11.
6|Find the standard deviation if the variance is 36.|Take the nonnegative square root of the variance.
7|The mean of four observations is 5. Three values are 3, 4, 6. Find the fourth.|The sum must be 20. Subtract 13.

Box plot|Which graph directly displays quartiles and the median?|The box extends from Q1 to Q3 with a median marker.
Scatterplot|Which graph shows paired numerical values as points on two axes?|Each point represents one observation with two measurements.
Bar chart|Which graph compares nominal categories using separate rectangular bars?|Each bar represents a distinct category.
Time series plot|Which graph places dates on the horizontal axis to track a measurement over time?|Chronological order makes trends visible.
Pie chart|Which chart divides a circle into sectors representing proportions?|Sector angles represent shares of the whole.
Stem-and-leaf plot|Which display splits each value into leading digits and a final digit?|The stem holds leading digits and the leaf holds the last digit.
Dot plot|Which display stacks individual dots above values on a single number line?|Repeated values form vertical stacks.`,
  Physics: `
0|A bike travels at constant velocity. What is its acceleration in m/s²?|Acceleration measures change in velocity.
1|A runner covers 10 meters in 10 seconds. Find average speed in m/s.|Divide distance by time.
2|A 5 kg cart feels a net force of 10 N. Find acceleration in m/s².|Divide net force by mass.
3|Speed increases uniformly from 2 to 11 m/s in 3 s along a straight path. Find acceleration magnitude in m/s².|The change of 9 m/s takes 3 seconds.
4|A car moves 80 m at 20 m/s. How many seconds does it take?|Divide 80 by 20.
5|A net force of 15 N causes acceleration of 3 m/s². Find mass in kg.|Mass equals force divided by acceleration.
6|A 2 kg object moves at 3 m/s. Find momentum magnitude in kg·m/s.|Multiply mass by speed.

Inertia|Which property resists a change in velocity?|Objects maintain their motion unless acted on by a net force.
Static friction|What prevents a shoe from slipping against the ground while it grips?|The surfaces are at rest relative to each other.
Kinetic friction|Which contact force opposes sliding between dry surfaces?|It acts against relative sliding.
Normal force|Which support force acts perpendicular to a contact surface?|Normal means perpendicular to the surface.
Tension|Which force is transmitted along a taut ideal rope?|A stretched rope pulls along its length.
Gravity|Which interaction keeps the Moon in orbit around Earth?|Earth's attraction supplies the inward force.
Air resistance|Which force increases substantially when a parachute opens?|The large surface area increases drag through air.`,
  "College Algebra": `
-2|Solve 3x + 8 = 2.|Subtract 8 and divide by 3.
-1|Find x if 5 - x = 6.|Subtract 5, then change the sign.
0|Solve 2x + 9 = 9.|Subtract 9 from each side.
1|Solve 4x - 3 = 1.|Add 3 and divide by 4.
2|Solve 5x + 2 = 3x + 6.|Subtract 3x and 2 to obtain 2x = 4.
3|Solve 2(x + 1) = 8.|Divide by 2 and subtract 1.
4|Find x if x/2 + 3 = 5.|Subtract 3 and multiply by 2.

-3|Find the slope of y = 8 - 3x.|The coefficient of x is -3.
-2|Find the slope through (1, 6) and (3, 2).|The change in y is -4 and the change in x is 2.
0|Find the slope of y = 11.|A horizontal line has no rise.
1/2|Find the slope of the line perpendicular to y = -2x + 1.|Perpendicular slopes are negative reciprocals.
1|Find the slope of the line x - y = 6.|Rewrite as y = x - 6.
2|Find the slope of the line 4x - 2y = 8.|Rewrite as y = 2x - 4.
3|Find the slope if y rises by 12 as x increases by 4.|Divide 12 by 4.`,
  Programming: `
0|What does len([]) return in Python?|An empty list has no elements.
1|What does int(1.9) return in Python?|Conversion to int truncates toward zero.
2|What does 8 // 3 return in Python?|Floor division rounds the quotient down.
3|What does [1, 2, 3][-1] return?|Index -1 refers to the final element.
4|What does 2 ** 2 evaluate to in Python?|The double asterisk raises the base to a power.
5|What does sum([1, 1, 3]) return?|The three numbers add to 5.
6|How many values are produced by range(6)?|It generates integers from 0 through 5.

list|Which built-in type is created by [1, 2, 3]?|Square brackets create a list literal.
tuple|What is the type of (1, 2) in Python?|The comma creates an ordered tuple.
dict|Which built-in type does {"a": 1} create?|A dictionary associates keys with values.
set|Which type does {1, 2, 3} create?|Nonempty braces with values and no key-value pairs form a set.
bool|What type is returned by the comparison 4 < 5?|The comparison yields True, a Boolean value.
float|What is the type of 6 / 2 in Python 3?|True division of two integers returns a floating-point number.
str|What is the type of the literal "42"?|Quotation marks make this a string of characters.`,
  "Financial Accounting": `
Asset|How is equipment used by a business classified on its balance sheet?|The equipment is a controlled resource with future benefits.
Liability|How is a loan payable classified by the borrower?|It represents a present obligation to repay.
Equity|What is the residual interest in assets after subtracting liabilities?|Equity belongs to the owners.
Revenue|What does a consulting firm recognize for services it has just earned under accrual accounting?|Performing the service earns revenue.
Expense|What does a business recognize when it consumes this month's electricity?|Using the electricity incurs a cost in the current period.
Contra asset|What type of account is accumulated depreciation?|It reduces the carrying value of related fixed assets.
Dividend|What is a corporation's distribution of profits to shareholders called?|A dividend distributes equity rather than recording an operating expense.

$100|Assets are $400 and equity is $300. What are liabilities?|Subtract equity from assets.
$200|A business earns $700 and incurs $500 of expenses. What is net income?|Subtract expenses from revenue.
$300|A $900 asset has $600 of accumulated depreciation. What is its book value?|Subtract accumulated depreciation from original cost.
$400|What is working capital with $650 current assets and $250 current liabilities?|Working capital equals current assets less current liabilities.
$500|Sales are $800 and cost of goods sold is $300. Find gross profit.|Subtract the cost of goods sold from sales.
$600|Beginning retained earnings are $400, income is $300 and dividends are $100. Find ending retained earnings.|Add income and subtract dividends.
$700|Liabilities are $250 and equity is $450. Find total assets.|Add liabilities and equity.`,
  Macroeconomics: `
Consumption|Which GDP category includes a household buying a new domestically made sofa?|Household purchases of final consumer goods are consumption.
Investment|Which GDP category includes a business installing a new domestically made machine?|Purchases of productive capital count as investment.
Government purchases|Which GDP category includes a city paying for construction of a public bridge?|The city buys newly produced infrastructure.
Exports|How does the U.S. classify a U.S.-made aircraft sold to a foreign airline in trade accounts?|Domestically produced goods sold abroad are exports.
Imports|How does the U.S. classify goods produced abroad and purchased by U.S. residents in trade accounts?|Imports originate outside the domestic economy.
Transfer payment|What type of government outlay is a cash benefit with no current production in exchange?|It redistributes income rather than purchasing a current good or service.
Inventory investment|Where does a manufacturer's increase in unsold finished goods enter GDP most specifically?|New output added to inventory counts as investment.

Deflation|What is a sustained decline in the general price level?|Prices fall on average.
Inflation|What is a sustained rise in the overall price level?|Purchasing power per unit of money falls as prices rise.
Stagflation|Which term combines high inflation with stagnant economic activity?|Weak growth and high inflation occur together.
Frictional unemployment|Which unemployment type describes a worker temporarily searching between jobs?|Finding a suitable match takes time.
Structural unemployment|Which unemployment type arises when workers' skills no longer match available jobs?|A persistent skills mismatch is structural.
Cyclical unemployment|A recession reduces aggregate demand and leads to layoffs. What is this type of unemployment?|Cyclical job losses follow downturns in activity.
Labor force participation rate|Which statistic divides the labor force by the relevant working-age population?|It measures participation rather than just employment.`,
  "Anatomy & Physiology": `
Nucleus|Which compartment houses most DNA in a typical human cell?|Most cellular DNA is organized into nuclear chromosomes.
Mitochondrion|Where does the citric acid cycle take place in a human cell?|Its enzymes are mainly in the mitochondrial matrix.
Ribosome|Which structure directly links amino acids during translation?|Ribosomes catalyze peptide bond formation.
Golgi apparatus|Which structure sorts secretory proteins into transport vesicles?|The Golgi processes and directs proteins to their destinations.
Lysosome|Which organelle breaks down cellular debris using acidic enzymes?|Digestive enzymes work inside lysosomes.
Plasma membrane|Which boundary regulates passage into and out of a human cell?|Membrane proteins and the lipid bilayer control transport.
Rough ER|Which organelle bears ribosomes on its surface?|The attached ribosomes give this membrane system a rough appearance.

Superior|Which directional term describes the nose relative to the mouth in anatomical position?|The nose is above the mouth.
Inferior|Which directional term describes the knee relative to the hip along the head-to-foot axis?|The knee is below the hip.
Anterior|Which term describes the sternum relative to the heart in the front-to-back direction?|The sternum is in front of the heart.
Posterior|Which term describes the spine relative to the sternum along the front-to-back axis?|The spine is behind the sternum.
Medial|Which term describes the nose relative to the ears in relation to the midline?|The nose is closer to the midline.
Lateral|Which term describes the ears relative to the nose in relation to the midline?|The ears are farther from the midline.
Distal|Which term describes the fingertips relative to the elbow along the limb?|The fingertips are farther from the limb's attachment.
Proximal|Which term describes the elbow relative to the wrist along the limb?|The elbow is closer to the limb's attachment.`,
  Sociology: `
Norm|What is a shared expectation about how to behave in a particular setting?|Norms guide social behavior.
Value|What is a broad cultural ideal about what is good or desirable?|Values express what a culture regards as important.
Sanction|What is a reward or penalty used to encourage conformity to a rule?|Sanctions reinforce norms.
Symbol|What is an object or gesture whose meaning is socially shared?|Symbols stand for ideas through shared interpretation.
Subculture|Which term describes a group with distinctive cultural practices within a larger culture?|A subculture has its own patterns within a wider society.
Counterculture|Which type of culture explicitly rejects central values of the dominant culture?|Opposition to dominant values distinguishes a counterculture.
Ethnocentrism|What is judging another culture by one's own culture and treating one's own as superior?|Ethnocentrism uses one's own group as the standard of superiority.

Ascribed status|Which kind of status is assigned at birth rather than earned?|It is socially assigned independently of personal achievement.
Achieved status|Which kind of status does earning a university degree illustrate?|A graduate gains that status through action.
Master status|What status dominates how others see a person across many settings?|One identity can overshadow other statuses.
Socialization|What lifelong process teaches people social expectations and practices?|People learn norms and roles through social interaction.
Resocialization|What process replaces established norms with new ones in a radically changed setting?|Old patterns are unlearned as new ones are adopted.
In-group|What term describes a group someone identifies with as “us”?|Identification and belonging define the in-group.
Out-group|What term describes a group perceived as “them” in contrast to one's own group?|Out-groups are defined relative to membership boundaries.`,
  Marketing: `
Product|Which of the four Ps includes decisions about features and packaging?|Product decisions shape the offering itself.
Price|Which of the four Ps covers the amount charged to a buyer?|Price determines what customers pay.
Place|Which of the four Ps covers distribution channels and retail locations?|Place makes the offering available to customers.
Promotion|Which of the four Ps covers advertising and public relations?|Promotion communicates the offering to potential buyers.
Market research|What activity gathers and analyzes information about customers to guide decisions?|Research supplies evidence about buyer needs and behavior.
Brand equity|What term describes the additional value associated with a recognizable brand name?|The brand itself can influence preferences and willingness to pay.
Value proposition|What statement explains why a customer should choose an offering over alternatives?|It summarizes distinctive benefits for the intended customer.

Primary data|A retailer runs a new survey for its current study. What type of data does it collect?|The information is gathered specifically for this research.
Secondary data|A team analyzes previously published census tables. Which type of data source is this?|The data already existed before the study.
Focus group|A moderator leads a small group discussion of a prototype. What is the method?|Participants discuss reactions and build on one another's comments.
A/B test|Visitors are randomly shown one of two page designs to compare signup rates. What is the method?|Random assignment lets the team compare two variants.
Conversion rate|Which metric is the percentage of visitors completing a desired action?|Divide completed conversions by eligible visitors.
Customer retention|What term describes keeping existing buyers over time?|Retention focuses on continued customer relationships.
Market share|Which metric divides a firm's sales by the whole market's sales for the same period?|The ratio measures the firm's portion of market activity.`,
  Composition: `
Ethos|Which rhetorical appeal relies on the speaker's credibility?|A credible source can build trust with readers.
Pathos|Which rhetorical appeal intentionally evokes emotion?|Emotional appeals engage readers' feelings.
Logos|Which rhetorical appeal relies on logical reasoning and evidence?|Logos connects claims with reasons and support.
Kairos|Which rhetorical concept emphasizes an opportune moment to speak?|Timing and context can affect how a message is received.
Audience|Who are the intended readers or listeners of a text?|The audience shapes choices about tone and detail.
Purpose|What term refers to the writer's main reason for creating a text?|A writer may aim to persuade, explain or entertain.
Tone|What term describes the attitude conveyed by a writer's word choices?|Diction can convey attitudes such as skepticism or enthusiasm.

False dilemma|An argument presents only two choices despite several alternatives. Which fallacy is this?|The reasoning excludes legitimate alternatives.
Straw man|A writer distorts an opponent's claim into an easier claim to refute. What is this?|The response attacks a misrepresentation.
Hasty generalization|A writer judges an entire university from conversations with just two classmates. Which error is this?|The sample is too narrow for the conclusion.
Circular reasoning|A writer argues that a rule is fair because it is just. Which error is this?|The reason simply restates the conclusion in different words.
Appeal to popularity|A writer claims a statement must be true because millions believe it. Which fallacy is this?|Popularity alone does not establish truth.
Post hoc fallacy|A student assumes an event caused another solely because it happened first. Which fallacy is this?|Timing alone does not demonstrate causation.
Red herring|A speaker distracts from the issue by introducing an irrelevant topic. Which tactic is this?|The diversion shifts attention away from the question.`,
  "American Government": `
First Amendment|Which amendment explicitly protects peaceful assembly?|The First Amendment protects assembly and petition along with other freedoms.
Second Amendment|Which amendment includes the right to keep and bear arms?|The Second Amendment addresses keeping and bearing arms.
Fourth Amendment|Which amendment addresses unreasonable searches and seizures?|The Fourth Amendment names these protections.
Fifth Amendment|Which amendment expressly protects against compelled self-incrimination in criminal cases?|This protection is part of the Fifth Amendment.
Sixth Amendment|Which amendment guarantees a speedy and public trial in criminal prosecutions?|The Sixth Amendment lists rights of the accused at trial.
Eighth Amendment|Which amendment prohibits cruel and unusual punishments?|The Eighth Amendment also addresses excessive bail and fines.
Tenth Amendment|Which amendment reserves undelegated powers not prohibited to the states to the states or the people?|The Tenth Amendment addresses reserved powers.

2|How many years are in a full term for a U.S. representative?|The House faces elections every two years.
4|How many years are in a U.S. presidential term?|The Constitution establishes a four-year term.
6|How many years are in a full U.S. Senate term?|Senators serve staggered six-year terms.
25|What is the constitutional minimum age in years for a U.S. representative?|Article I sets the House threshold at 25.
30|What is the constitutional minimum age in years for a U.S. senator?|Article I sets the Senate threshold at 30.
35|What is the constitutional minimum age in years for a U.S. president?|Article II sets the presidential threshold at 35.
9|How many years of U.S. citizenship does the Constitution require for a senator at minimum?|The Senate citizenship requirement is nine years.`,
};
