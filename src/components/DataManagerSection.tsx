import React, { useRef, useState } from 'react';
import { Upload, Download, Plus, Trash2, FolderPlus, ArrowRight } from 'lucide-react';
import { Dataset, ModelEvaluation } from '../types/ml';
import { createEmptyDataset, datasetToCSV, parseCSVToDataset } from '../data/presets';
import { getClassStyle } from '../utils/classStyles';
import { FiberDataFlow } from './FiberDataFlow';

interface DataManagerSectionProps {
  datasets: Dataset[];
  activeDataset: Dataset | null;
  activeEval: ModelEvaluation | undefined;
  isReadyForAnalysis: boolean;
  onSelectDataset: (id: string) => void;
  onCreateDataset: (ds: Dataset) => void;
  onDeleteDataset: (id: string) => void;
  onAddPoint: (features: number[], label: string) => void;
  onDeletePoint: (id: string) => void;
  onGoToAnalysis: () => void;
  onGoToPlot: () => void;
}

export const DataManagerSection: React.FC<DataManagerSectionProps> = ({
  datasets,
  activeDataset,
  activeEval,
  isReadyForAnalysis,
  onSelectDataset,
  onCreateDataset,
  onDeleteDataset,
  onAddPoint,
  onDeletePoint,
  onGoToAnalysis,
  onGoToPlot,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const classLabels = activeDataset
    ? Array.from(new Set(activeDataset.points.map((p) => p.label))).sort()
    : [];

  // Create new dataset form
  const [newDatasetName, setNewDatasetName] = useState('');
  const [newFeatureList, setNewFeatureList] = useState('Feature 1, Feature 2');

  // Add row form
  const [newFeatures, setNewFeatures] = useState<string[]>(
    activeDataset ? activeDataset.featureNames.map(() => '') : ['']
  );
  const [newLabel, setNewLabel] = useState<string>(classLabels[0] ?? '');

  // CSV importer
  const [csvText, setCsvText] = useState<string>('');
  const [csvTitle, setCsvTitle] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (activeDataset) {
      setNewFeatures(activeDataset.featureNames.map(() => ''));
      if (classLabels.length > 0 && !classLabels.includes(newLabel)) {
        setNewLabel(classLabels[0]);
      }
    }
  }, [activeDataset?.id, activeDataset?.featureNames.length]);

  const handleCreateDataset = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const features = newFeatureList
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (features.length < 2) {
      setErrorMsg('Please specify at least 2 comma-separated numeric feature names.');
      return;
    }

    const ds = createEmptyDataset(newDatasetName || 'My Dataset', features);
    onCreateDataset(ds);
    setNewDatasetName('');
    setSuccessMsg(`Created "${ds.name}" (${ds.featureNames.join(', ')}). Add at least 4 rows across 2+ classes to run KNN.`);
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = newFeatures.map((v) => Number(v));
    if (
      parsed.some((n) => Number.isNaN(n) || !Number.isFinite(n)) ||
      newFeatures.some((s) => s.trim() === '')
    ) {
      setErrorMsg('Please enter valid numeric values for every feature column.');
      return;
    }
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) {
      setErrorMsg('Please specify a class label for the new sample.');
      return;
    }
    onAddPoint(parsed, cleanLabel);
    setNewFeatures(activeDataset.featureNames.map(() => ''));
    setSuccessMsg(`Added row to "${cleanLabel}". Saved locally for offline access.`);
  };

  const handleParseCSV = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const parsed = parseCSVToDataset(csvText, csvTitle.trim() || 'Imported Dataset');
      onCreateDataset(parsed);
      setCsvText('');
      setCsvTitle('');
      onGoToAnalysis();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse CSV input.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      try {
        const parsed = parseCSVToDataset(text, cleanName);
        onCreateDataset(parsed);
        setErrorMsg(null);
        onGoToAnalysis();
      } catch (err) {
        setCsvText(text);
        setCsvTitle(cleanName);
        setErrorMsg(err instanceof Error ? err.message : 'Invalid CSV file format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCSV = () => {
    if (!activeDataset) return;
    const csv = datasetToCSV(activeDataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#111318]">
            Dataset
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload a CSV, paste rows, or create columns manually. Everything saves locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/80 border border-white rounded-xl text-slate-700 hover:bg-white transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
          </button>
          {activeDataset && activeDataset.points.length > 0 && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/80 border border-white rounded-xl text-slate-700 hover:bg-white transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          {isReadyForAnalysis && (
            <button
              type="button"
              onClick={onGoToAnalysis}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A66FF] text-white rounded-xl hover:bg-[#0052D9] transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              See Results
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-300/70 text-rose-800 text-xs px-4 py-3 rounded-xl">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-[#147A5E]/10 border border-[#147A5E]/25 text-[#147A5E] text-xs px-4 py-3 rounded-xl">
          {successMsg}
        </div>
      )}

      <FiberDataFlow
        sourceLabel={
          activeDataset
            ? `${activeDataset.name} (${activeDataset.points.length} rows)`
            : 'CSV or Manual Rows'
        }
        engineLabel="Distance Engine"
        outputLabel={
          isReadyForAnalysis
            ? 'Ready for 3D Plot & Results'
            : 'Needs ≥ 4 rows across 2+ classes'
        }
        isTransferring={Boolean(successMsg)}
        isReady={isReadyForAnalysis}
      />

      {/* Saved Local Datasets Selector */}
      {datasets.length > 0 && (
        <div className="liquid-glass rounded-[24px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-semibold text-[#111318]">
              Saved Datasets ({datasets.length})
            </h2>
            {activeDataset && (
              <button
                type="button"
                onClick={onGoToPlot}
                className="text-xs font-medium text-[#0A66FF] hover:text-[#0052D9] whitespace-nowrap"
              >
                Open Plot
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {datasets.map((ds) => {
              const isSelected = activeDataset?.id === ds.id;
              return (
                <div
                  key={ds.id}
                  className={`inline-flex items-center rounded-xl border text-xs ${
                    isSelected
                      ? 'bg-[#0A66FF] border-[#0A66FF] text-white shadow-sm'
                      : 'bg-white/60 border-white text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDataset(ds.id)}
                    className="px-3 py-1.5 font-medium whitespace-nowrap"
                  >
                    {ds.name} ({ds.points.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDataset(ds.id)}
                    title={`Delete ${ds.name}`}
                    className={`pr-2.5 pl-1 py-1.5 hover:opacity-80 ${
                      isSelected ? 'text-white/80 hover:text-white' : 'text-slate-400 hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Create Schema + Add Row + Paste CSV */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleCreateDataset}
            className="liquid-glass rounded-[24px] p-5 space-y-3.5"
          >
            <div>
              <h3 className="text-sm font-display font-semibold text-[#111318]">
                New Dataset
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick your feature column names, then add points below or directly on the plot.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dataset Name
              </label>
              <input
                type="text"
                value={newDatasetName}
                onChange={(e) => setNewDatasetName(e.target.value)}
                placeholder="e.g. Sensor Readings"
                className="w-full px-3 py-1.5 text-xs bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Feature Names (comma-separated, min 2)
              </label>
              <input
                type="text"
                value={newFeatureList}
                onChange={(e) => setNewFeatureList(e.target.value)}
                placeholder="Feature 1, Feature 2, Feature 3"
                className="w-full px-3 py-1.5 text-xs bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#111318] text-white rounded-xl hover:bg-slate-800 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Create Dataset
            </button>
          </form>

          {activeDataset && (
            <form
              onSubmit={handleManualAdd}
              className="liquid-glass rounded-[24px] p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-display font-semibold text-[#111318]">
                  Add Row to "{activeDataset.name}"
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Needs at least 4 rows across 2+ classes to run k = 3, 5, 7.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {activeDataset.featureNames.map((fname, idx) => (
                  <div key={fname}>
                    <label className="block text-xs font-medium text-slate-700 mb-1 truncate">
                      {fname}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={newFeatures[idx] ?? ''}
                      onChange={(e) => {
                        const copy = [...newFeatures];
                        copy[idx] = e.target.value;
                        setNewFeatures(copy);
                      }}
                      placeholder="0.00"
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
                    />
                  </div>
                ))}
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Class Label
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      list="existing-class-labels"
                      placeholder="e.g. Class A"
                      className="flex-1 px-3 py-1.5 text-xs bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
                    />
                    <datalist id="existing-class-labels">
                      {classLabels.map((lbl) => (
                        <option key={lbl} value={lbl} />
                      ))}
                    </datalist>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[#0A66FF] text-white rounded-xl hover:bg-[#0052D9] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Row
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          <div className="liquid-glass rounded-[24px] p-5 space-y-3">
            <h3 className="text-sm font-display font-semibold text-[#111318]">
              Paste CSV / TSV
            </h3>
            <p className="text-xs text-slate-500">
              Put numeric feature columns first and the class label in the last column.
            </p>
            <input
              type="text"
              value={csvTitle}
              onChange={(e) => setCsvTitle(e.target.value)}
              placeholder="Dataset Name"
              className="w-full px-3 py-1.5 text-xs bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
            />
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`feature_1,feature_2,label\n12.4,3.1,ClassA\n18.9,7.5,ClassB`}
              className="w-full px-3 py-2 text-xs font-mono bg-white/70 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
            />
            <button
              type="button"
              onClick={handleParseCSV}
              className="w-full px-4 py-2 text-xs font-medium bg-[#0A66FF] text-white rounded-xl hover:bg-[#0052D9] transition-colors"
            >
              Load CSV
            </button>
          </div>
        </div>

        {/* Right Column: Active Dataset Table */}
        <div className="lg:col-span-7 liquid-glass rounded-[24px] overflow-hidden">
          <div className="px-5 py-3.5 bg-white/35 border-b border-white/60 flex items-center justify-between gap-2">
            <div className="text-sm font-display font-semibold text-[#111318] truncate">
              {activeDataset
                ? `${activeDataset.name} (${activeDataset.points.length} rows)`
                : 'No Dataset Selected'}
            </div>
            {activeDataset && (
              <div className="text-xs text-slate-500 whitespace-nowrap">
                {isReadyForAnalysis
                  ? 'Ready'
                  : 'Add ≥ 4 rows & 2+ classes'}
              </div>
            )}
          </div>

          {!activeDataset ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                No dataset yet.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create a dataset on the left, upload a CSV file, or paste your table to compare all distances.
              </p>
            </div>
          ) : activeDataset.points.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700">
                "{activeDataset.name}" has 0 rows.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Add rows on the left or tap points onto the plot.
              </p>
              <button
                type="button"
                onClick={onGoToPlot}
                className="px-4 py-2 text-xs font-medium bg-[#111318] text-white rounded-xl hover:bg-slate-800 transition-colors"
              >
                Open Plot
              </button>
            </div>
          ) : (
            <div className="max-h-[580px] overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-[#eef2f7]/90 backdrop-blur-md border-b border-white/70 text-slate-600 z-10">
                  <tr>
                    <th className="text-left font-semibold px-3 py-2.5">#</th>
                    {activeDataset.featureNames.map((fn) => (
                      <th key={fn} className="text-right font-semibold px-3 py-2.5 whitespace-nowrap">
                        {fn}
                      </th>
                    ))}
                    <th className="text-left font-semibold px-3 py-2.5">Actual</th>
                    {isReadyForAnalysis && (
                      <th className="text-left font-semibold px-3 py-2.5">Predicted</th>
                    )}
                    <th className="text-right font-semibold px-3 py-2.5">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/45 font-mono tabular-nums">
                  {activeDataset.points.map((pt, idx) => {
                    const pred = activeEval?.predictions[idx] ?? pt.label;
                    const isCorrect = pred === pt.label;
                    const st = getClassStyle(pt.label, classLabels);
                    return (
                      <tr key={pt.id} className="hover:bg-white/35">
                        <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                        {pt.features.map((val, fIdx) => (
                          <td key={fIdx} className="px-3 py-2 text-right text-slate-800">
                            {Number.isInteger(val) ? val : val.toFixed(2)}
                          </td>
                        ))}
                        <td className={`px-3 py-2 font-sans font-medium whitespace-nowrap ${st.textClass}`}>
                          <span aria-hidden="true" className="mr-1">{st.glyph}</span>
                          {pt.label}
                        </td>
                        {isReadyForAnalysis && (
                          <td
                            className={`px-3 py-2 font-sans whitespace-nowrap ${
                              isCorrect ? 'text-slate-600' : 'text-rose-700 font-medium'
                            }`}
                          >
                            {pred} {isCorrect ? '' : '(Miss)'}
                          </td>
                        )}
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => onDeletePoint(pt.id)}
                            title="Delete sample"
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
