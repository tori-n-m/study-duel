export const systems: Record<string, string> = {
  Computing: `
Array|indexed collection with contiguous fixed-size slots|reading a value by offset from a base address
Singly linked list|sequence of nodes with only a forward link per node|following next pointers from the head to the tail
Doubly linked list|sequence with links to both neighboring nodes|following a previous pointer to step backward through a list
Stack|last-in first-out abstract data type|popping the newest open function call first
Queue|first-in first-out abstract data type|serving the oldest pending print job first
Deque|sequence allowing insertion and removal at both ends|adding tasks at the front and removing from either end
Priority queue|collection removing elements according to priority|serving the most urgent job before earlier low-priority jobs
Hash table|structure using a key-derived index for lookup|placing records into buckets using a hash function
Collision|different keys mapping to the same hash slot|two distinct names assigned bucket seven
Separate chaining|collision resolution by storing multiple entries in a bucket collection|a linked list of records at each hash index
Linear probing|collision resolution by scanning consecutive slots|trying slots 6, 7 and 8 after slot 5 is occupied
Load factor|ratio of stored entries to hash table slots|a value of 0.75 for 75 entries and 100 buckets
Binary tree|rooted structure with at most two children per node|a hierarchy of left and right child pointers
Binary search tree|binary tree ordered by keys on opposite sides of each node|smaller distinct keys going left and larger keys right
Leaf|tree node without children|a terminal node of a decision tree
Root|unique node of a rooted tree with no parent|the top of a rooted hierarchy
Depth|number of edges from the root to a particular node|a grandchild of the root having value two
Tree height|maximum distance in edges from the root to a leaf|a whole tree measured by its longest downward path from the root
Min-heap|complete binary heap with each parent no greater than its children|the smallest priority stored at the top of a binary heap
Trie|tree indexing strings one prefix at a time|cat and car sharing the path for ca
Adjacency list|graph representation storing neighbors per vertex|each city keeping a list of directly connected cities
Adjacency matrix|square table indexed by vertex pairs|a row and column per city marking direct connections
Directed graph|graph whose edges have an orientation|a network representing one-way streets with arrows
Weighted graph|graph assigning numerical costs to edges|roads labeled with distances between cities
Cycle|closed path with no repeated vertices except the endpoints|a route A to B to C to A
Breadth-first search|graph traversal visiting vertices in distance layers|using a FIFO frontier to find shortest paths in an unweighted graph
Depth-first search|graph traversal pursuing a branch before backtracking|exploring a maze with a stack of pending paths
Topological ordering|linear arrangement placing each directed edge's source before its target|scheduling prerequisites before dependent classes in an acyclic graph
Binary search|lookup by repeatedly halving a sorted search interval|checking the middle entry and discarding one half
Linear search|sequential comparison until a match or the end|checking an unsorted list from the first element onward
Merge sort|sorting by splitting and combining ordered sublists|recursively sorting halves and merging them
Insertion sort|sorting by extending an ordered prefix one item at a time|sliding each new playing card into its place in a sorted hand
Selection sort|sorting by repeatedly selecting the smallest remaining item|swapping the minimum of the unsorted tail into its first position
Quicksort|sorting by partitioning around a pivot|splitting items into smaller and larger groups around a chosen key
Stable sort|sorting guarantee that equal keys retain their relative order|equal-score students remaining in their original registration order
Circular buffer|fixed-capacity sequence with wraparound indices|advancing from the final storage slot back to slot zero`,
  Economics: `
Scarcity|limited resources relative to wants|a city unable to fund every desired project
Opportunity cost|value of the best alternative forgone|the wage sacrificed by studying instead of taking an available shift
Marginal benefit|additional gain from one more unit|the extra enjoyment from a second slice
Marginal cost|additional cost of producing one more unit|the increase in total cost from making the 101st chair
Fixed cost|cost unchanged as short-run output varies|a monthly factory lease independent of production volume
Variable cost|cost changing with production volume|flour expenses rising with loaves baked
Average total cost|total cost divided by units produced|a unit cost of five dollars from fifty dollars spent on ten units
Sunk cost|past expenditure that cannot be recovered|a nonrefundable ticket already purchased
Absolute advantage|ability to produce more with the same resources|one worker assembling more units per hour with identical tools
Comparative advantage|ability to produce at lower opportunity cost|giving up fewer apples per basket of pears than another producer
Equilibrium price|price at which quantity demanded equals quantity supplied|a market clearing with no excess demand or supply
Shortage|quantity demanded exceeding quantity supplied|buyers seeking 90 units when sellers offer 60
Surplus|quantity supplied exceeding quantity demanded|sellers offering 100 units when buyers want only 70
Price ceiling|legal maximum price|a rule forbidding rent above a specified amount
Price floor|legal minimum price|a rule forbidding sales below a specified amount
Consumer surplus|willingness to pay minus the price actually paid|a buyer willing to pay thirty dollars paying only twenty
Producer surplus|price received minus a seller's minimum acceptable amount|a seller accepting twenty dollars despite willingness to sell for twelve
Deadweight loss|lost total gains from trade relative to efficient allocation|mutually beneficial exchanges prevented by a distortion
Per-unit tax|mandatory charge on each unit traded|a fixed government charge on every liter sold
Subsidy|payment encouraging a particular economic activity|a government payment to growers for each unit produced
Negative externality|uncompensated cost imposed on outsiders|factory smoke damaging neighbors' gardens
Positive externality|benefit received by outsiders without payment|a garden improving nearby views for passersby
Public good|nonrival and nonexcludable good|a freely visible coastal warning light usable by all ships at once
Common resource|rival good that is hard to exclude people from using|fish removed from an open-access lake
Private good|rival and excludable good|a purchased sandwich consumed by one buyer
Club good|excludable good that is nonrival before congestion|a subscriber-only broadcast with room for more viewers
Monopoly|market served by a single seller with no close substitutes|one sole supplier protected by a complete entry barrier
Oligopoly|market dominated by a few strategically interdependent firms|three large rivals each anticipating the others' price reactions
Perfect competition|market with many price-taking sellers of identical goods|many tiny producers selling an identical commodity with free entry
Monopolistic competition|market with many sellers offering differentiated products and easy entry|many competing cafes distinguishing themselves by menus and atmosphere
Price discrimination|different prices for equivalent units based on willingness to pay rather than cost|a theater selling identical seats to students at a lower price
Economies of scale|long-run average cost falling as output expands|unit costs dropping after doubling the scale of all inputs and more than doubling output
Diminishing marginal product|smaller extra output from each additional input with other inputs fixed|each added cook contributing fewer meals in a fixed kitchen
Cross-price elasticity|responsiveness of demand to another good's price|measuring how tea purchases respond to a change in coffee prices
Income elasticity|responsiveness of demand to buyer income|measuring the percentage change in travel demand per percent change in income
Price elasticity of supply|responsiveness of quantity supplied to the good's own price|measuring how much more wheat farmers offer after a wheat price rise`,
};
