import { CustomMetricDefinition, DataPoint, Dataset } from '../types/ml';

const STORAGE_KEY = 'metricbench_datasets_v1';
const ACTIVE_ID_KEY = 'metricbench_active_dataset_id_v1';
const CUSTOM_METRICS_KEY = 'metricbench_custom_metrics_v1';

export function loadSavedDatasets(): Dataset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is Dataset =>
        typeof d?.id === 'string' &&
        typeof d?.name === 'string' &&
        Array.isArray(d?.featureNames) &&
        Array.isArray(d?.points)
    );
  } catch {
    return [];
  }
}

export function saveDatasetsToStorage(datasets: Dataset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadActiveDatasetId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveDatasetId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_ID_KEY, id);
    else localStorage.removeItem(ACTIVE_ID_KEY);
  } catch {
    // Ignore storage errors silently
  }
}

export function loadCustomMetrics(): CustomMetricDefinition[] {
  try {
    const raw = localStorage.getItem(CUSTOM_METRICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is CustomMetricDefinition =>
        typeof m?.id === 'string' &&
        typeof m?.name === 'string' &&
        typeof m?.formula === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomMetrics(metrics: CustomMetricDefinition[]): void {
  try {
    localStorage.setItem(CUSTOM_METRICS_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore storage errors silently
  }
}

export function createEmptyDataset(name: string, featureNames: string[]): Dataset {
  const cleanFeatures = featureNames.map((f) => f.trim()).filter((f) => f.length > 0);
  const validFeatures =
    cleanFeatures.length >= 2 ? cleanFeatures : ['Feature 1', 'Feature 2'];

  return {
    id: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'My Dataset',
    description: `User dataset with ${validFeatures.length} features (${validFeatures.join(', ')}).`,
    featureNames: validFeatures,
    points: [],
  };
}

export function parseCSVToDataset(rawText: string, datasetName = 'Custom Dataset'): Dataset {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error('Please provide at least 2 rows of data (or header + rows). Format: feature1,feature2,...,label');
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const rows = lines.map((line) =>
    line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''))
  );
  const colCount = rows[0].length;

  if (colCount < 3) {
    throw new Error('Each row needs at least 2 numeric feature columns and 1 class label column (last column).');
  }

  const firstRowFeatures = rows[0].slice(0, colCount - 1);
  const hasHeader = firstRowFeatures.some((val) => Number.isNaN(Number(val)) || val === '');

  const featureNames = hasHeader
    ? firstRowFeatures.map((h, i) => h || `Feature ${i + 1}`)
    : Array.from({ length: colCount - 1 }, (_, i) => `Feature ${i + 1}`);

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const points: DataPoint[] = [];

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    if (row.length !== colCount) continue;
    const nums = row.slice(0, colCount - 1).map((v) => Number(v));
    const label = row[colCount - 1];
    if (nums.some((n) => Number.isNaN(n) || !Number.isFinite(n)) || !label) {
      continue;
    }
    points.push({
      id: `pt-${r + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      features: nums,
      label,
    });
  }

  if (points.length < 4) {
    throw new Error('Could not parse at least 4 valid numeric rows. Format: f1,f2,...,label');
  }

  const uniqueClasses = new Set(points.map((p) => p.label));
  if (uniqueClasses.size < 2) {
    throw new Error('Dataset must contain at least 2 distinct class labels in the final column.');
  }

  return {
    id: `ds-${Date.now()}`,
    name: datasetName.trim() || 'Custom Dataset',
    description: `${points.length} samples across ${featureNames.length} features and ${uniqueClasses.size} classes.`,
    featureNames,
    points,
  };
}

export function datasetToCSV(dataset: Dataset): string {
  const header = [...dataset.featureNames, 'label'].join(',');
  const rows = dataset.points.map((p) => [...p.features, p.label].join(','));
  return [header, ...rows].join('\n');
}
