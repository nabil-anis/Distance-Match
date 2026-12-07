import { BuiltInMetricId, MetricDefinition } from '../types/ml';

export const METRIC_ORDER: BuiltInMetricId[] = [
  'euclidean',
  'manhattan',
  'gaussian_rbf',
  'minkowski',
  'chebyshev',
  'cosine',
  'correlation',
  'squared_euclidean',
  'canberra',
  'bray_curtis',
  'hamming',
  'mahalanobis',
];

export const METRIC_DEFINITIONS: Record<BuiltInMetricId, MetricDefinition> = {
  euclidean: {
    id: 'euclidean',
    name: 'Euclidean Distance',
    shortName: 'Euclidean',
    category: 'Geometric',
    normLabel: 'L₂ (Pythagorean)',
    formulaText: 'd = √[ Σ (xᵢ − yᵢ)² ]',
    geometryShape: 'Circle (2D) / Sphere',
    outlierSensitivity: 'High',
    scaleSensitivity: 'High',
    studentSummary:
      'The classic straight-line ruler distance from the Pythagorean theorem. Best when all columns use similar units and points form clean round groups.',
    whenToUse: [
      'Features share similar numeric scales (e.g., height in cm and width in cm).',
      'Classes form compact, round clusters without extreme outlier spikes.',
    ],
    whenToAvoid: [
      'One column is much larger than another (e.g., Salary vs. Age) without scaling.',
      'Your data has big outlier spikes, because squaring errors makes Euclidean overreact to outliers.',
    ],
    mlUseCases: 'K-Means clustering, spatial coordinates, clean normalized datasets.',
  },
  manhattan: {
    id: 'manhattan',
    name: 'Manhattan Distance',
    shortName: 'Manhattan',
    category: 'Geometric',
    normLabel: 'L₁ (City Block)',
    formulaText: 'd = Σ |xᵢ − yᵢ|',
    geometryShape: 'Diamond (Rotated Square)',
    outlierSensitivity: 'Moderate',
    scaleSensitivity: 'High',
    studentSummary:
      'Measures distance like walking city blocks along grid streets (up/down + left/right). Much calmer around outliers and better than Euclidean when you have many columns.',
    whenToUse: [
      'Data contains outlier spikes (uses |difference| instead of squaring it).',
      'You have many features/columns (6+ dimensions) where Euclidean loses contrast.',
    ],
    whenToAvoid: [
      'Pure physical straight-line geometry where diagonal distance matters.',
      'Unscaled mixed-unit data without normalization.',
    ],
    mlUseCases: 'High-dimensional KNN, noisy tabular data, grid movement, L1 models.',
  },
  gaussian_rbf: {
    id: 'gaussian_rbf',
    name: 'Gaussian (RBF) Theorem',
    shortName: 'Gaussian RBF',
    category: 'Kernel & Theorem',
    normLabel: 'RKHS Kernel Metric',
    formulaText: 'd = √[ 2 − 2·exp(−‖x − y‖² / 2σ²) ]',
    geometryShape: 'Smooth Bell-Curve Falloff',
    outlierSensitivity: 'Low',
    scaleSensitivity: 'High',
    studentSummary:
      'Derived from the Gaussian Radial Basis Function (Bell Curve) theorem. Nearby points carry strong weight while far-away outliers smoothly plateau near maximum distance.',
    whenToUse: [
      'You want nearby neighbors to dominate and distant points/outliers to stop pulling the boundary.',
      'Curved, non-linear class boundaries common in SVM and kernel KNN.',
    ],
    whenToAvoid: [
      'Unscaled columns with huge spread gaps where bandwidth σ cannot fit both axes well.',
    ],
    mlUseCases: 'RBF Kernel SVMs, Gaussian Mixture proximity, density estimation, smooth KNN.',
  },
  minkowski: {
    id: 'minkowski',
    name: 'Minkowski Distance',
    shortName: 'Minkowski',
    category: 'Geometric',
    normLabel: 'Lₚ Generalized Norm',
    formulaText: 'd = ( Σ |xᵢ − yᵢ|ᵖ )^(1/p)',
    geometryShape: 'Superellipse (p tunes shape)',
    outlierSensitivity: 'High',
    scaleSensitivity: 'High',
    studentSummary:
      'A flexible master formula that turns into Manhattan when p = 1, Euclidean when p = 2, and Chebyshev as p grows large.',
    whenToUse: [
      'You want to tune p between 1 (outlier-safe) and 2+ (strict on big gaps).',
      'Fractional p < 1 (like p = 0.5) in high-dimensional datasets.',
    ],
    whenToAvoid: [
      'When simple Manhattan or Euclidean already gives a clear win.',
    ],
    mlUseCases: 'Tunable KNN, metric learning experiments.',
  },
  chebyshev: {
    id: 'chebyshev',
    name: 'Chebyshev Distance',
    shortName: 'Chebyshev',
    category: 'Geometric',
    normLabel: 'L∞ (Chessboard)',
    formulaText: 'd = maxᵢ |xᵢ − yᵢ|',
    geometryShape: 'Axis-Aligned Square',
    outlierSensitivity: 'Very High',
    scaleSensitivity: 'High',
    studentSummary:
      'Looks ONLY at the single feature with the biggest difference (like a King moving on a chessboard). Ignores smaller differences on all other columns.',
    whenToUse: [
      'Every feature must stay inside a strict box/tolerance limit.',
      'Grid/warehouse routing or minimax engineering checks.',
    ],
    whenToAvoid: [
      'Noisy datasets where one bad measurement overrides every good feature.',
    ],
    mlUseCases: 'Tolerance checking, chessboard grid paths, box-bounded matching.',
  },
  cosine: {
    id: 'cosine',
    name: 'Cosine Distance',
    shortName: 'Cosine',
    category: 'Angular & Statistical',
    normLabel: 'Angular (1 − cos θ)',
    formulaText: 'd = 1 − (x · y) / (‖x‖₂ ‖y‖₂)',
    geometryShape: 'Angular Cone from Origin',
    outlierSensitivity: 'Low',
    scaleSensitivity: 'Invariant',
    studentSummary:
      'Measures the angle between two arrows from (0, 0) instead of their length. Two points pointing in the same direction have 0 distance even if one is 10x larger.',
    whenToUse: [
      'Ratios/directions matter more than size (e.g., word counts in short vs. long essays).',
      'Text embeddings, TF-IDF vectors, and user preference ratings.',
    ],
    whenToAvoid: [
      'Simple coordinate data where overall size/magnitude distinguishes classes.',
    ],
    mlUseCases: 'NLP document search, recommender systems, semantic embeddings.',
  },
  correlation: {
    id: 'correlation',
    name: 'Pearson Correlation',
    shortName: 'Correlation',
    category: 'Angular & Statistical',
    normLabel: '1 − r (Trend Match)',
    formulaText: 'd = 1 − corr(x, y)',
    geometryShape: 'Mean-Centered Angular Cone',
    outlierSensitivity: 'Moderate',
    scaleSensitivity: 'Invariant',
    studentSummary:
      'Measures whether two rows rise and fall together in the same pattern across features, ignoring baseline shifts and overall scale.',
    whenToUse: [
      'Samples share the same pattern/profile shape across 3+ columns (e.g., gene curves or sensor profiles).',
      'Rows have different baseline offsets or multipliers.',
    ],
    whenToAvoid: [
      '2-column datasets (correlation across only 2 values collapses to +1 or -1).',
    ],
    mlUseCases: 'Gene expression profiles, time-series shape matching, signal trends.',
  },
  squared_euclidean: {
    id: 'squared_euclidean',
    name: 'Squared Euclidean',
    shortName: 'Squared L₂',
    category: 'Geometric',
    normLabel: 'L₂² (No Square Root)',
    formulaText: 'd = Σ (xᵢ − yᵢ)²',
    geometryShape: 'Circle (Rapidly Growing)',
    outlierSensitivity: 'Very High',
    scaleSensitivity: 'High',
    studentSummary:
      'Euclidean without the square root step. It keeps the exact same nearest-neighbor order as Euclidean on raw KNN, while running faster in large calculations.',
    whenToUse: [
      'Fast clustering (like K-Means) where square roots are unnecessary.',
    ],
    whenToAvoid: [
      'Comparing distance values directly when linear scale interpretation matters.',
    ],
    mlUseCases: 'K-Means centroids, fast vector quantization.',
  },
  canberra: {
    id: 'canberra',
    name: 'Canberra Distance',
    shortName: 'Canberra',
    category: 'Discrete & Ratio',
    normLabel: 'Scale-Adaptive L₁',
    formulaText: 'd = Σ |xᵢ − yᵢ| / (|xᵢ| + |yᵢ|)',
    geometryShape: 'Origin-Warped Diamond',
    outlierSensitivity: 'Low',
    scaleSensitivity: 'Invariant',
    studentSummary:
      'A smart self-scaling version of Manhattan! It divides each feature difference by the size of that feature, so small numbers and huge numbers get fair weight.',
    whenToUse: [
      'Unscaled columns with wildly different ranges (e.g., 0.2 Debt Ratio alongside $80,000 Income).',
      'Positive count or abundance data.',
    ],
    whenToAvoid: [
      'Features centered around zero with frequent sign flips.',
    ],
    mlUseCases: 'Mixed-unit financial/medical data, bioinformatics counts.',
  },
  bray_curtis: {
    id: 'bray_curtis',
    name: 'Bray-Curtis Distance',
    shortName: 'Bray-Curtis',
    category: 'Discrete & Ratio',
    normLabel: 'Normalized L₁ Ratio',
    formulaText: 'd = Σ |xᵢ − yᵢ| / Σ |xᵢ + yᵢ|',
    geometryShape: 'Normalized Diamond (0 to 1)',
    outlierSensitivity: 'Low',
    scaleSensitivity: 'Moderate',
    studentSummary:
      'Compares total difference against total combined sum, always staying neatly between 0 and 1 for positive data. Popular in biology and environmental data.',
    whenToUse: [
      'Positive measurements, species counts, or chemical compositions.',
      'When you want an intuitive 0-to-1 dissimilarity score.',
    ],
    whenToAvoid: [
      'Data with balanced positive and negative values that cancel in the sum.',
    ],
    mlUseCases: 'Ecology, environmental samples, compositional counts.',
  },
  hamming: {
    id: 'hamming',
    name: 'Hamming Distance',
    shortName: 'Hamming',
    category: 'Discrete & Ratio',
    normLabel: 'Mismatch Fraction',
    formulaText: 'd = (1/D) · Σ 𝟙(xᵢ ≠ yᵢ)',
    geometryShape: 'Discrete Grid Match',
    outlierSensitivity: 'Low',
    scaleSensitivity: 'Invariant',
    studentSummary:
      'Counts the fraction of columns where two rows do NOT match. Built for binary (0/1), yes/no, or discrete integer codes rather than decimal measurements.',
    whenToUse: [
      'Binary flags (0/1), one-hot encoded categories, or discrete integer codes.',
    ],
    whenToAvoid: [
      'Continuous decimal measurements where exact matches rarely occur.',
    ],
    mlUseCases: 'Binary feature vectors, categorical codes, error-correcting codes.',
  },
  mahalanobis: {
    id: 'mahalanobis',
    name: 'Mahalanobis Distance',
    shortName: 'Mahalanobis',
    category: 'Kernel & Theorem',
    normLabel: 'Covariance-Whitened L₂',
    formulaText: 'd = √[ (x − y)ᵀ Σ⁻¹ (x − y) ]',
    geometryShape: 'Tilted Ellipse Aligned to Data',
    outlierSensitivity: 'High',
    scaleSensitivity: 'Invariant',
    studentSummary:
      'Uses statistics (the covariance matrix Σ⁻¹) to automatically stretch and rotate space so correlated columns and unequal scales are balanced out.',
    whenToUse: [
      'Columns move together (correlated tilted clusters) or have very different spreads.',
      'You have more rows than columns (N > D).',
    ],
    whenToAvoid: [
      'Tiny datasets with more columns than rows.',
    ],
    mlUseCases: 'Correlated medical diagnostics, multivariate anomaly detection.',
  },
};
