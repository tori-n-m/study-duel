import type { Series } from "./common";
export const math: Record<string, Series> = {
  "College Algebra": {
    Easy: [
      (i) => [
        "Solve x + " + (i + 4) + " = " + (3 * i + 7) + ".",
        2 * i + 3,
        `Subtract ${i + 4} from both sides. x = ${3 * i + 7} − ${i + 4} = ${2 * i + 3}.`,
        [3 * i + 7, 4 * i + 11, -2 * i - 3],
      ],
      (i) => [
        "Find f(3) for f(x) = " + (i + 1) + "x + 2.",
        3 * i + 5,
        `Substitute 3 for x. f(3) = ${i + 1} × 3 + 2 = ${3 * i + 5}.`,
        [3 * i + 3, 3 * i + 1, 3 * i + 9],
      ],
      (i) => [
        "What is the slope of y = " + (i + 2) + "x - " + i + "?",
        i + 2,
        `In y = mx + b, the coefficient of x gives the slope. Here m = ${i + 2}.`,
        [-i, i, -i - 2],
      ],
      (i) => [
        "A taxi charges $" +
          (i + 1) +
          " plus $3 per mile. Find the cost in dollars for 4 miles.",
        i + 13,
        `Add the starting fee to four miles of travel. Cost = ${i + 1} + 4 × 3 = ${i + 13}.`,
        [i + 1, i + 8, i + 16],
      ],
      (i) => [
        "At what y-value does y = 5x - " + (i + 2) + " meet the y-axis?",
        -i - 2,
        `On the y-axis, x = 0. Then y = 5(0) − ${i + 2} = ${-i - 2}.`,
        [i + 2, 0, -i - 7],
      ],
      (i) => [
        "Find x if x/3 = " + (i + 2) + ".",
        3 * i + 6,
        `Multiply both sides by 3. x = 3 × ${i + 2} = ${3 * i + 6}.`,
        [i + 2, i + 5, 3 * i + 2],
      ],
    ],
    Medium: [
      (i) => [
        "Solve 3x - " + i + " = " + (2 * i + 6) + ".",
        i + 2,
        `Add ${i} to both sides to get 3x = ${3 * i + 6}. Divide by 3 to get x = ${i + 2}.`,
        [3 * i + 6, 2 * i + 6, -i - 2],
      ],
      (i) => [
        "How steep is the line through (1, 2) and (4, " +
          (3 * i + 2) +
          ")? Give its slope.",
        i,
        `Divide rise by run. Slope = (${3 * i + 2} − 2) / (4 − 1) = ${3 * i} / 3 = ${i}.`,
        [3 * i, 3 * i + 2, -i],
      ],
      (i) => [
        "Find the x-intercept's x-coordinate for 2x + 3y = " +
          (4 * i + 6) +
          ".",
        2 * i + 3,
        `On the x-axis, y = 0. Then 2x = ${4 * i + 6}, so x = ${2 * i + 3}.`,
        [4 * i + 6, -2 * i - 3, 2 * i],
      ],
      (i) => [
        "Find b if y = 3x + b passes through (" + i + ", 25).",
        25 - 3 * i,
        `Substitute (${i}, 25) into y = 3x + b. Then b = 25 − ${3 * i} = ${25 - 3 * i}.`,
        [25 + 3 * i, 25 - i, 3 * i - 25],
      ],
      (i) => [
        "If f(x) = 2x + " + i + ", what is f(-4)?",
        i - 8,
        `Keep the negative sign when substituting. f(-4) = 2(-4) + ${i} = ${i - 8}.`,
        [i + 8, i - 4, i - 16],
      ],
      (i) => [
        "Which x solves 2(x + " + i + ") = 36?",
        18 - i,
        `Divide both sides by 2 to get x + ${i} = 18. Then x = 18 − ${i} = ${18 - i}.`,
        [18 + i, 36 + i, -18 - i],
      ],
    ],
    Hard: [
      (i) => [
        "At what x do y = 5x + 1 and y = 3x + " + (2 * i + 5) + " intersect?",
        i + 2,
        `At the intersection the outputs agree. Subtract 3x and 1 from both sides to get 2x = ${2 * i + 4}, so x = ${i + 2}.`,
        [2 * i + 4, i + 3, -i - 2],
      ],
      (i) => [
        "Find x if x + y = " + (i + 9) + " and x - y = " + (i - 1) + ".",
        i + 4,
        `Adding cancels y. Then 2x = ${i + 9} + ${i - 1} = ${2 * i + 8}, so x = ${i + 4}.`,
        [2 * i + 8, i + 5, -i - 4],
      ],
      (i) => [
        "Find the inverse of f(x) = 3x + " +
          i +
          " evaluated at " +
          (4 * i + 6) +
          ".",
        i + 2,
        `Undo addition before multiplication. The input is (${4 * i + 6} − ${i}) / 3 = ${i + 2}.`,
        [3 * i + 6, 4 * i + 6, 13 * i + 18],
      ],
      (i) => [
        "For f(x) = 2x - 1 and g(x) = x + " + i + ", find f(g(3)).",
        2 * i + 5,
        `Work from the inside out. g(3) = ${3 + i}, then f(${3 + i}) = 2(${3 + i}) − 1 = ${2 * i + 5}.`,
        [i + 5, 2 * i + 6, 2 * i + 7],
      ],
      (i) => [
        "What is the slope of a line perpendicular to y = -x/" +
          (i + 1) +
          " + 4?",
        i + 1,
        `Perpendicular slopes multiply to −1. The negative reciprocal of −1/${i + 1} is m = ${i + 1}.`,
        [-i - 1, 4 * (i + 1), i],
      ],
      (i) => [
        "If 4x + " + i + " = x + " + (4 * i + 3) + ", what is 2x?",
        2 * i + 2,
        `Subtract x and ${i} to get 3x = ${3 * i + 3}. Then x = ${i + 1}, so 2x = ${2 * i + 2}.`,
        [i + 1, 3 * i + 3, 6 * i + 6],
      ],
    ],
  },
  Calculus: {
    Easy: [
      (i) => [
        "For f(x) = " + (i + 1) + "x + 8, find f′(0).",
        i + 1,
        `The derivative of a line is its slope. The constant 8 drops out, so f′(0) = ${i + 1}.`,
        [0, -i - 1, i + 9],
      ],
      (i) => [
        "At x = " + i + ", what is the derivative of x² + 7?",
        2 * i,
        `The constant 7 differentiates to zero. The power rule gives 2x, so the slope is 2 × ${i} = ${2 * i}.`,
        [2 * i + 7, i, 0],
      ],
      (i) => [
        "What is the exponent of x after differentiating x^" + (i + 3) + "?",
        i + 2,
        `The power rule brings down ${i + 3} as a coefficient. The new exponent is ${i + 3} − 1 = ${i + 2}.`,
        [i + 3, i + 4, 1],
      ],
      (i) => [
        "Find the derivative of " + (i + 1) + " sin x at x = 0 in radians.",
        i + 1,
        `In radians, sin x differentiates to cos x. At zero, ${i + 1} cos(0) = ${i + 1} × 1 = ${i + 1}.`,
        [0, -i - 1, 1],
      ],
      (i) => [
        "What is the slope of y = x - " + (i + 2) + "x at x = 1?",
        -i - 1,
        `Both terms are linear. Subtract their slopes to get 1 − ${i + 2} = ${-i - 1}.`,
        [1, i + 1, -i - 2],
      ],
      (i) => [
        "What is the derivative of " + i + "e^x at x = 0?",
        i,
        `The derivative of e^x is e^x. At zero, ${i} × e^0 = ${i} × 1 = ${i}.`,
        [0, -i, 2 * i],
      ],
    ],
    Medium: [
      (i) => [
        "Evaluate the second derivative of " + (i + 1) + "x² + 4x.",
        2 * i + 2,
        `The first derivative is ${2 * i + 2}x + 4. Differentiate again to get 2 × ${i + 1} = ${2 * i + 2}.`,
        [i + 1, 2 * i + 6, 0],
      ],
      (i) => [
        "For f(x) = x³ - " + i + "x, calculate f′(2).",
        12 - i,
        `The power rule gives f′(x) = 3x² − ${i}. Then f′(2) = 3(2²) − ${i} = ${12 - i}.`,
        [12 + i, 6 - i, 8 - i],
      ],
      (i) => [
        "Find the slope of (x + " + i + ")² at x = 1.",
        2 * i + 2,
        `The inner slope is 1. The chain rule gives 2(x + ${i}), so the slope at 1 is 2(${i + 1}) = ${2 * i + 2}.`,
        [2, 2 * i + 4, 0],
      ],
      (i) => [
        "At x = 1, find the derivative of " + (i + 1) + "/x.",
        -i - 1,
        `Write 1/x as x⁻¹. The power rule gives −${i + 1}/x², so at 1 the slope is −${i + 1}/1² = ${-i - 1}.`,
        [i + 1, 0, -1],
      ],
      (i) => [
        "Find the critical x-value of x² - " + (2 * i + 4) + "x.",
        i + 2,
        `The derivative exists everywhere. Set 2x − ${2 * i + 4} = 0 and solve for x = ${2 * i + 4}/2 = ${i + 2}.`,
        [-i - 2, 2 * i + 4, 0],
      ],
      (i) => [
        "At x = 1, find d/dx of " + (i + 3) + " ln x.",
        i + 3,
        `The derivative of ln x is 1/x. Keep the coefficient and substitute 1 to get ${i + 3}/1 = ${i + 3}.`,
        [0, 1, -i - 3],
      ],
    ],
    Hard: [
      (i) => [
        "At x = 1, find the derivative of x²(x + " + i + ").",
        3 + 2 * i,
        `The product rule gives 2x(x + ${i}) + x². At 1 this is 2(${i + 1}) + 1 = ${3 + 2 * i}.`,
        [2 * (1 + i), 1 + i, 1],
      ],
      (i) => [
        "If y = (2x + " + i + ")², find dy/dx at x = 2.",
        4 * (4 + i),
        `Multiply the outer derivative by the inner slope 2. At x = 2, dy/dx = 2(4 + ${i}) × 2 = ${4 * (4 + i)}.`,
        [2 * (4 + i), 4 + i, 4 * (2 + i)],
      ],
      (i) => [
        "For f(x) = x³ + " + i + "x², find f″(2).",
        12 + 2 * i,
        `Differentiate twice. f′(x) = 3x² + ${2 * i}x and f″(x) = 6x + ${2 * i}. Then f″(2) = 12 + ${2 * i} = ${12 + 2 * i}.`,
        [12 + 4 * i, 6 + 2 * i, 2 * i],
      ],
      (i) => [
        "For f(x) = x e^(" + i + "x), find f′(1) / e^" + i + ".",
        i + 1,
        `The product rule gives f′(1) = e^${i} + ${i} × e^${i}. Dividing by e^${i} leaves 1 + ${i} = ${i + 1}.`,
        [i, 0, i + 2],
      ],
      (i) => [
        "If f′(3) = " + (i + 1) + ", g(2) = 3 and g′(2) = 4, find (f ∘ g)′(2).",
        4 * (i + 1),
        `Use the chain rule at g(2) = 3. Multiply f′(3) by g′(2) to get ${i + 1} × 4 = ${4 * (i + 1)}.`,
        [i + 1, 2 * (i + 1), 3 * (i + 1)],
      ],
      (i) => [
        "Find the y-intercept of the tangent to y = " + i + "x² at x = 1.",
        -i,
        `The tangent passes through (1, ${i}) with slope ${2 * i}. In y = mx + b, solve for b = ${i} − ${2 * i}(1) = ${-i}.`,
        [i, 2 * i, 0],
      ],
    ],
  },
  Statistics: {
    Easy: [
      (i) => [
        "Find the range of " + i + ", " + (i + 3) + ", " + (3 * i + 7) + ".",
        2 * i + 7,
        `Subtract the minimum from the maximum. Range = ${3 * i + 7} − ${i} = ${2 * i + 7}.`,
        [i, 3 * i + 7, 2 * i + 4],
      ],
      (i) => [
        "What is the median of " + (i + 8) + ", " + i + ", " + (i + 4) + "?",
        i + 4,
        `Sort the values as ${i}, ${i + 4}, ${i + 8}. The middle value gives the median = ${i + 4}.`,
        [i, i + 8, i + 2],
      ],
      (i) => [
        "Find the mode of " + i + ", " + (i + 2) + ", " + i + ", 30.",
        i,
        `Only ${i} appears twice. The most frequent value gives the mode = ${i}.`,
        [i + 2, 30, i + 1],
      ],
      (i) => [
        "Find the mean of " + i + ", " + (i + 3) + ", " + (i + 6) + ".",
        i + 3,
        `Divide the sum by the count. Mean = (${i} + ${i + 3} + ${i + 6}) / 3 = ${i + 3}.`,
        [i, i + 6, 3 * (i + 3)],
      ],
      (i) => [
        "A class has " +
          i +
          " freshmen and 8 seniors only. What is the sample size?",
        i + 8,
        `Each student belongs to one group. Sample size = ${i} + 8 = ${i + 8}.`,
        [i, 8 * i, 2 * (i + 8)],
      ],
      (i) => [
        "Q1 is " + i + " and Q3 is 24. Find the IQR.",
        24 - i,
        `The interquartile range measures the spread of the middle half. IQR = Q3 − Q1 = 24 − ${i} = ${24 - i}.`,
        [24, 24 + i, 23 - i],
      ],
    ],
    Medium: [
      (i) => [
        "If the mean of four values is " + (i + 2) + ", what is their sum?",
        4 * (i + 2),
        `Multiply the mean by the count to recover the sum. Total = 4 × ${i + 2} = ${4 * (i + 2)}.`,
        [i + 2, 3 * (i + 2), 5 * (i + 2)],
      ],
      (i) => [
        "A sample has mean " +
          i +
          ". Add 7 to each value and find the new mean.",
        i + 7,
        `Every value increases by 7, so the mean shifts by 7. New mean = ${i} + 7 = ${i + 7}.`,
        [i, i - 7, i + 14],
      ],
      (i) => [
        "Find the median of 1, " + (i + 2) + ", " + (i + 6) + ", 25.",
        i + 4,
        `With four ordered values, average the two in the middle. Median = (${i + 2} + ${i + 6}) / 2 = ${i + 4}.`,
        [i + 2, i + 6, 2 * i + 8],
      ],
      (i) => [
        "A sample has standard deviation " + (i + 1) + ". Find its variance.",
        (i + 1) ** 2,
        `Square the standard deviation to recover the variance. s² = ${i + 1} × ${i + 1} = ${(i + 1) ** 2}.`,
        [i + 1, (i + 1) ** 3, (i + 1) ** 2 + 1],
      ],
      (i) => [
        "In a group of 20, " + i + " use the bus. What percentage is that?",
        5 * i,
        `Divide the bus riders by the group size and convert to a percentage. (${i} / 20) × 100 = ${5 * i}.`,
        [i, 2 * i, 4 * i],
      ],
      (i) => [
        "An observation is " +
          (30 + 2 * i) +
          " with mean 30 and standard deviation 2. Find its z-score.",
        i,
        `Measure the distance above the mean in standard deviations. z = (${30 + 2 * i} − 30) / 2 = ${i}.`,
        [-i, 2 * i, i + 15],
      ],
    ],
    Hard: [
      (i) => [
        "A set has mean " +
          (i + 5) +
          " for 3 values. Two are 4 and 8. Find the third.",
        3 * i + 3,
        `The sum is 3 × ${i + 5} = ${3 * i + 15}. Subtract both known values. x = ${3 * i + 15} − 4 − 8 = ${3 * i + 3}.`,
        [3 * i + 15, 3 * i + 11, 3 * i + 7],
      ],
      (i) => [
        "Q3 = 30 and IQR = " +
          2 * i +
          ". Find the upper outlier fence using the 1.5 IQR rule.",
        30 + 3 * i,
        `Add 1.5 interquartile ranges to Q3. Upper fence = 30 + 1.5 × ${2 * i} = ${30 + 3 * i}.`,
        [30, 30 + 2 * i, 30 - 3 * i],
      ],
      (i) => [
        "If SD(X) = " + i + ", find SD(5 - 3X).",
        3 * i,
        `Adding 5 shifts the center. The spread scales by the absolute multiplier. SD = |−3| × ${i} = ${3 * i}.`,
        [i, 9 * i, 3 * i + 5],
      ],
      (i) => [
        "Two equal-sized groups have means " +
          i +
          " and " +
          (i + 12) +
          ". Find the combined mean.",
        i + 6,
        `Equal group sizes give both means equal weight. Combined mean = (${i} + ${i + 12}) / 2 = ${i + 6}.`,
        [i, i + 12, 2 * i + 12],
      ],
      (i) => [
        "Three observations average " +
          i +
          ". A fourth value of " +
          (i + 8) +
          " is added. Find the new mean.",
        i + 2,
        `The original total is 3 × ${i} = ${3 * i}. Add the fourth value and divide by four. Mean = (${3 * i} + ${i + 8}) / 4 = ${i + 2}.`,
        [i, i + 4, i + 8],
      ],
      (i) => [
        "If Var(X) = " + i + ", what is Var(2X + 7)?",
        4 * i,
        `Adding 7 leaves variance unchanged. Doubling each deviation multiplies its square by 4. Variance = 2² × ${i} = ${4 * i}.`,
        [i, 2 * i, 4 * i + 7],
      ],
    ],
  },
};
