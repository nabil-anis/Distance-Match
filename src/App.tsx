import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Compass,
  Database,
  Home,
  Info,
  Palette,
  Plus,
  Ruler,
  Scaling,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Users,
} from 'lucide-react';
import {
  CustomMetricDefinition,
  Dataset,
  DistanceMetricId,
  KValue,
  ScalingMode,
} from './types/ml';
import {
  loadActiveDatasetId,
  loadCustomMetrics,
  loadSavedDatasets,
  saveActiveDatasetId,
  saveCustomMetrics,
  saveDatasetsToStorage,
} from './data/presets';
import { METRIC_DEFINITIONS, METRIC_ORDER } from './data/metricGuide';
import {
  K_VALUES,
  evaluateFullGrid,
  generateMLReasoning,
  getMetricDisplayName,
  profileDataset,
} from './utils/mlEngine';
import { InteractiveStage } from './components/InteractiveStage';
import { BenchmarkMatrix } from './components/BenchmarkMatrix';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { MetricGuideSection } from './components/MetricGuideSection';
import { DataManagerSection } from './components/DataManagerSection';
import { CustomMetricBuilderModal } from './components/CustomMetricBuilderModal';
import { HeroHomePage } from './components/HeroHomePage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { BackstoryModal } from './components/BackstoryModal';
import { FiberDataFlow } from './components/FiberDataFlow';
import {
  CommandItem,
  CommandPalette,
  useCommandPaletteShortcut,
} from './components/CommandPalette';
import { ACCENTS, ACCENT_ORDER, setAccent, useAccent } from './theme/accent';

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

type PageId = 'home' | 'workspace' | 'analysis' | 'guide' | 'add-data';

export default function App() {
  const [datasets, setDatasets] = useState<Dataset[]>(() => loadSavedDatasets());
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(() => {
    const saved = loadSavedDatasets();
    const savedId = loadActiveDatasetId();
    if (savedId && saved.some((d) => d.id === savedId)) return savedId;
    return saved[0]?.id ?? null;
  });

  const [customMetrics, setCustomMetrics] = useState<CustomMetricDefinition[]>(() =>
    loadCustomMetrics()
  );
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isBackstoryOpen, setIsBackstoryOpen] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);

  const [activePage, setActivePage] = useState<PageId>('home');

  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setIsPaletteOpen(true), []);
  const togglePalette = useCallback(() => setIsPaletteOpen((v) => !v), []);
  useCommandPaletteShortcut(openPalette, togglePalette);
  const accent = useAccent();

  const triggerTransfer = () => {
    setIsTransferring(true);
    window.setTimeout(() => setIsTransferring(false), 1100);
  };

  useEffect(() => {
    saveDatasetsToStorage(datasets);
  }, [datasets]);

  useEffect(() => {
    saveActiveDatasetId(activeDatasetId);
  }, [activeDatasetId]);

  useEffect(() => {
    saveCustomMetrics(customMetrics);
  }, [customMetrics]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0] ?? null,
    [datasets, activeDatasetId]
  );

  const [scalingMode, setScalingMode] = useState<ScalingMode>('raw');
  const [minkowskiP, setMinkowskiP] = useState<number>(1.5);
  const [gaussianMultiplier, setGaussianMultiplier] = useState<number>(1.0);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [selectedMetric, setSelectedMetric] = useState<DistanceMetricId>('euclidean');
  const [selectedK, setSelectedK] = useState<KValue>(5);

  const uniqueClassesCount = useMemo(() => {
    if (!activeDataset) return 0;
    return new Set(activeDataset.points.map((p) => p.label)).size;
  }, [activeDataset]);

  const isReadyForAnalysis = Boolean(
    activeDataset && activeDataset.points.length >= 4 && uniqueClassesCount >= 2
  );

  const profile = useMemo(
    () => (activeDataset && isReadyForAnalysis ? profileDataset(activeDataset) : null),
    [activeDataset, isReadyForAnalysis]
  );

  const evaluations = useMemo(
    () =>
      activeDataset && isReadyForAnalysis
        ? evaluateFullGrid(activeDataset, scalingMode, {
            minkowskiP,
            gaussianMultiplier,
            customMetrics,
          })
        : [],
    [activeDataset, isReadyForAnalysis, scalingMode, minkowskiP, gaussianMultiplier, customMetrics]
  );

  const reasoning = useMemo(
    () =>
      activeDataset && profile && evaluations.length > 0
        ? generateMLReasoning(
            activeDataset,
            evaluations,
            profile,
            scalingMode,
            minkowskiP,
            customMetrics
          )
        : null,
    [activeDataset, evaluations, profile, scalingMode, minkowskiP, customMetrics]
  );

  const activeEval = useMemo(() => {
    if (!reasoning || evaluations.length === 0) return undefined;
    return (
      evaluations.find((e) => e.metric === selectedMetric && e.k === selectedK) ??
      reasoning.winner
    );
  }, [evaluations, selectedMetric, selectedK, reasoning]);

  const navigateTo = (page: PageId) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectDataset = (id: string) => {
    setActiveDatasetId(id);
    triggerTransfer();
    const target = datasets.find((d) => d.id === id);
    if (target && target.points.length >= 4 && new Set(target.points.map((p) => p.label)).size >= 2) {
      const nextProf = profileDataset(target);
      const nextEvals = evaluateFullGrid(target, scalingMode, {
        minkowskiP,
        gaussianMultiplier,
        customMetrics,
      });
      const nextReason = generateMLReasoning(
        target,
        nextEvals,
        nextProf,
        scalingMode,
        minkowskiP,
        customMetrics
      );
      setSelectedMetric(nextReason.winner.metric);
      setSelectedK(nextReason.winner.k);
    }
  };

  const handleCreateDataset = (newDs: Dataset) => {
    setDatasets((prev) => [newDs, ...prev]);
    setActiveDatasetId(newDs.id);
    triggerTransfer();
    if (newDs.points.length >= 4 && new Set(newDs.points.map((p) => p.label)).size >= 2) {
      const nextProf = profileDataset(newDs);
      const nextEvals = evaluateFullGrid(newDs, scalingMode, {
        minkowskiP,
        gaussianMultiplier,
        customMetrics,
      });
      const nextReason = generateMLReasoning(
        newDs,
        nextEvals,
        nextProf,
        scalingMode,
        minkowskiP,
        customMetrics
      );
      setSelectedMetric(nextReason.winner.metric);
      setSelectedK(nextReason.winner.k);
    }
  };

  const handleDeleteDataset = (id: string) => {
    setDatasets((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDatasetId === id) {
        setActiveDatasetId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleAddPoint = (features: number[], label: string) => {
    if (!activeDataset) return;
    triggerTransfer();
    setDatasets((prev) =>
      prev.map((ds) =>
        ds.id === activeDataset.id
          ? {
              ...ds,
              points: [
                ...ds.points,
                {
                  id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  features,
                  label,
                },
              ],
            }
          : ds
      )
    );
  };

  const handleDeletePoint = (pointId: string) => {
    if (!activeDataset) return;
    setDatasets((prev) =>
      prev.map((ds) =>
        ds.id === activeDataset.id
          ? {
              ...ds,
              points: ds.points.filter((p) => p.id !== pointId),
            }
          : ds
      )
    );
  };

  const handleSaveCustomMetric = (metric: CustomMetricDefinition) => {
    setCustomMetrics((prev) => [metric, ...prev]);
    setSelectedMetric(metric.id);
    triggerTransfer();
  };

  const handleDeleteCustomMetric = (id: string) => {
    setCustomMetrics((prev) => prev.filter((m) => m.id !== id));
    if (selectedMetric === id) setSelectedMetric('euclidean');
  };

  const handleAutoSelectBest = () => {
    if (!reasoning) return;
    setSelectedMetric(reasoning.winner.metric);
    setSelectedK(reasoning.winner.k);
  };

  const dockTabs: Array<{ id: PageId; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'workspace', label: 'Plot', icon: <Compass className="w-4 h-4" /> },
    { id: 'analysis', label: 'Results', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'add-data', label: 'Data', icon: <Database className="w-4 h-4" /> },
  ];

  const pageIcons: Record<PageId, React.ReactNode> = {
    home: <Home className="w-4 h-4" />,
    workspace: <Compass className="w-4 h-4" />,
    analysis: <BarChart3 className="w-4 h-4" />,
    'add-data': <Database className="w-4 h-4" />,
    guide: <BookOpen className="w-4 h-4" />,
  };

  const commands: CommandItem[] = [
    ...(
      [
        ['home', 'Home', 'start landing'],
        ['workspace', 'Plot', 'distance plot chart 2d 3d neighbors visualize'],
        ['analysis', 'Results', 'diagnostics comparison table confusion matrix accuracy'],
        ['add-data', 'Data', 'dataset csv upload import rows'],
        ['guide', 'Distance Guide', 'help learn metrics formulas'],
      ] as Array<[PageId, string, string]>
    ).map(([id, label, keywords]) => ({
      id: `go-${id}`,
      group: 'Go to',
      label,
      keywords,
      icon: pageIcons[id],
      selected: activePage === id,
      onRun: () => navigateTo(id),
    })),
    ...(reasoning
      ? [
          {
            id: 'use-best',
            group: 'Actions',
            label: `Use best: ${reasoning.winner.metricName}, k = ${reasoning.winner.k}`,
            keywords: 'winner recommended top optimal',
            hint: `${reasoning.winner.accuracy.toFixed(1)}%`,
            icon: <Sparkles className="w-4 h-4" />,
            onRun: () => {
              handleAutoSelectBest();
              navigateTo('workspace');
            },
          },
        ]
      : []),
    {
      id: 'new-custom',
      group: 'Actions',
      label: 'New custom distance formula',
      keywords: 'create formula theorem metric builder',
      icon: <Plus className="w-4 h-4" />,
      onRun: () => setIsCustomModalOpen(true),
    },
    {
      id: 'import-csv',
      group: 'Actions',
      label: 'Upload or paste a CSV',
      keywords: 'import file add dataset new',
      icon: <Table2 className="w-4 h-4" />,
      onRun: () => navigateTo('add-data'),
    },
    {
      id: 'about',
      group: 'Actions',
      label: 'Why Distance Match was built',
      keywords: 'about backstory story',
      icon: <Info className="w-4 h-4" />,
      onRun: () => setIsBackstoryOpen(true),
    },
    ...datasets.map((ds) => ({
      id: `ds-${ds.id}`,
      group: 'Datasets',
      label: ds.name,
      keywords: `dataset switch open ${ds.featureNames.join(' ')}`,
      hint: `${ds.points.length} rows`,
      icon: <Database className="w-4 h-4" />,
      selected: ds.id === activeDataset?.id,
      onRun: () => handleSelectDataset(ds.id),
    })),
    ...[...METRIC_ORDER, ...customMetrics.map((c) => c.id)].map((id) => {
      const def = id in METRIC_DEFINITIONS ? METRIC_DEFINITIONS[id as keyof typeof METRIC_DEFINITIONS] : null;
      return {
        id: `metric-${id}`,
        group: 'Distance',
        label: getMetricDisplayName(id, customMetrics, minkowskiP),
        keywords: def ? `${def.name} ${def.normLabel} ${def.category}` : 'custom formula',
        hint: def?.normLabel.split(' ')[0],
        icon: <Ruler className="w-4 h-4" />,
        selected: selectedMetric === id,
        onRun: () => {
          setSelectedMetric(id);
          triggerTransfer();
          if (activePage !== 'analysis') navigateTo('workspace');
        },
      };
    }),
    ...K_VALUES.map((k) => ({
      id: `k-${k}`,
      group: 'Neighbors',
      label: `k = ${k}`,
      keywords: `neighbors neighbours k${k} ${k}`,
      icon: <Users className="w-4 h-4" />,
      selected: selectedK === k,
      onRun: () => {
        setSelectedK(k);
        triggerTransfer();
      },
    })),
    ...(
      [
        ['raw', 'No scaling (raw values)'],
        ['zscore', 'Z-score scaling'],
        ['minmax', 'Min-max scaling'],
      ] as Array<[ScalingMode, string]>
    ).map(([id, label]) => ({
      id: `scale-${id}`,
      group: 'Feature scaling',
      label,
      keywords: 'scaling normalize standardize feature',
      icon: <Scaling className="w-4 h-4" />,
      selected: scalingMode === id,
      onRun: () => setScalingMode(id),
    })),
    ...ACCENT_ORDER.map((id) => ({
      id: `accent-${id}`,
      group: 'Appearance',
      label: `Accent colour: ${ACCENTS[id].name}`,
      keywords: 'theme color colour appearance accent',
      icon: (
        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: ACCENTS[id].base }} />
      ),
      selected: accent.id === id,
      onRun: () => setAccent(id),
    })),
  ];

  return (
    <div className="min-h-screen text-[#141413] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#faf9f5]/90 backdrop-blur border-b border-line">
        <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setIsBackstoryOpen(true)}
            title="Read why Distance Match was created"
            className="inline-flex items-center gap-2 text-lg font-display font-medium tracking-tight text-[#141413] hover:opacity-70 transition-opacity whitespace-nowrap"
          >
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-accent" />
            Distance Match
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {[...dockTabs, { id: 'guide' as PageId, label: 'Guide', icon: <BookOpen className="w-4 h-4" /> }].map((tab) => {
              const isActive = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTo(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#f0eee6] text-[#141413] font-medium'
                      : 'text-slate-600 hover:text-[#141413] hover:bg-[#f5f4ee]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openPalette}
              aria-label="Search and commands"
              aria-keyshortcuts={IS_MAC ? 'Meta+K' : 'Control+K'}
              className="inline-flex items-center gap-2 h-8 pl-2.5 pr-1.5 text-sm text-slate-500 bg-white border border-line rounded-lg hover:border-slate-300 hover:text-[#141413] transition-colors"
            >
              <Search className="w-4 h-4" />
              <span className="hidden lg:inline pr-6">Search…</span>
              <kbd className="hidden sm:inline-flex items-center h-5 px-1.5 text-[11px] font-sans text-slate-500 bg-paper border border-line rounded">
                {IS_MAC ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-28 md:pb-12">
        {activePage === 'home' && (
          <HeroHomePage
            activeDataset={activeDataset}
            isReadyForAnalysis={isReadyForAnalysis}
            isModalOpen={isBackstoryOpen || isCustomModalOpen}
            onGoToAddData={() => navigateTo('add-data')}
            onGoToGuide={() => navigateTo('guide')}
            onGoToPlot={() => navigateTo('workspace')}
            onGoToAnalysis={() => navigateTo('analysis')}
          />
        )}

        {activePage === 'workspace' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-1">
                <h1 className="text-2xl sm:text-3xl font-display font-medium text-[#141413] tracking-tight text-balance">
                  Distance Plot
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  Pick a distance formula and k = 3, 5, or 7 to test how neighbors vote.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {reasoning && (
                  <button
                    type="button"
                    onClick={handleAutoSelectBest}
                    className="px-4 py-2 text-xs font-medium bg-[#5C7A3A] text-white rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 shadow-xs"
                  >
                    Use Best: {reasoning.winner.metricName} (k={reasoning.winner.k})
                  </button>
                )}
              </div>
            </div>

            {!activeDataset ? (
              <EmptyDataPrompt
                title="No dataset loaded"
                message="Go to Data to create a table, add a few points, or upload a CSV file."
                onAction={() => navigateTo('add-data')}
                actionLabel="Add Data"
              />
            ) : (
              <>
                <FiberDataFlow
                  sourceLabel={`${activeDataset.name} (${activeDataset.points.length} rows)`}
                  engineLabel={`${getMetricDisplayName(selectedMetric, customMetrics, minkowskiP)} · k = ${selectedK}`}
                  outputLabel={
                    reasoning
                      ? `${reasoning.winner.metricName} (${reasoning.winner.accuracy.toFixed(1)}%)`
                      : 'Need 4+ rows'
                  }
                  isTransferring={isTransferring}
                  isReady={isReadyForAnalysis}
                />

                {/* Control strip */}
                <div className="liquid-glass rounded-[22px] p-4 space-y-3.5">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                    <div className="md:col-span-6 space-y-1.5">
                      <label
                        htmlFor="distance-select"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Distance
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          id="distance-select"
                          value={selectedMetric}
                          onChange={(e) => {
                            setSelectedMetric(e.target.value as DistanceMetricId);
                            triggerTransfer();
                          }}
                          className="flex-1 min-w-0 px-3 py-2 text-sm font-medium liquid-glass-inset rounded-xl text-[#141413] focus:outline-none focus:ring-2 focus:ring-accent"
                        >
                          <optgroup label="Core Geometric">
                            <option value="euclidean">Euclidean (Straight-Line L₂)</option>
                            <option value="manhattan">Manhattan (City-Block L₁)</option>
                            <option value="minkowski">Minkowski (Generalized Lₚ)</option>
                            <option value="chebyshev">Chebyshev (Chessboard L∞)</option>
                            <option value="squared_euclidean">Squared Euclidean (L₂²)</option>
                          </optgroup>
                          <optgroup label="Theorems & Kernels">
                            <option value="gaussian_rbf">Gaussian (RBF) Theorem</option>
                            <option value="mahalanobis">Mahalanobis Theorem (Covariance)</option>
                          </optgroup>
                          <optgroup label="Angular & Ratio">
                            <option value="cosine">Cosine Distance (Angle)</option>
                            <option value="correlation">Pearson Correlation (Trend)</option>
                            <option value="canberra">Canberra (Scale-Adaptive)</option>
                            <option value="bray_curtis">Bray-Curtis Dissimilarity</option>
                            <option value="hamming">Hamming (Discrete Match)</option>
                          </optgroup>
                          {customMetrics.length > 0 && (
                            <optgroup label="Custom Formulas">
                              {customMetrics.map((cm) => (
                                <option key={cm.id} value={cm.id}>
                                  {cm.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={() => setIsCustomModalOpen(true)}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium liquid-glass-inset hover:bg-white/60 text-[#141413] rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Custom
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-4 space-y-1.5">
                      <div className="text-xs font-medium text-slate-600">Neighbors (k)</div>
                      <div className="grid grid-cols-3 gap-1 p-1 liquid-glass-inset rounded-xl">
                        {K_VALUES.map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              setSelectedK(k);
                              triggerTransfer();
                            }}
                            className={`py-1.5 text-xs sm:text-sm font-mono font-semibold rounded-lg transition-all whitespace-nowrap ${
                              selectedK === k
                                ? 'bg-white/85 text-accent shadow-xs'
                                : 'text-slate-600 hover:text-[#141413]'
                            }`}
                          >
                            k = {k}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="md:col-span-2 flex md:justify-end">
                      <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        className={`w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                          showAdvanced
                            ? 'bg-[#141413] text-white'
                            : 'liquid-glass-inset text-slate-700 hover:bg-white/60'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Options
                      </button>
                    </div>
                  </div>

                  {(selectedMetric === 'minkowski' || selectedMetric === 'gaussian_rbf') && (
                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-line text-xs text-slate-600">
                      {selectedMetric === 'minkowski' && (
                        <div className="flex items-center gap-2">
                          <label htmlFor="minkowski-p" className="font-mono">
                            Minkowski Power p = {minkowskiP.toFixed(1)}
                          </label>
                          <input
                            id="minkowski-p"
                            type="range"
                            min="0.5"
                            max="4.0"
                            step="0.5"
                            value={minkowskiP}
                            onChange={(e) => setMinkowskiP(Number(e.target.value))}
                            className="w-28 accent-accent"
                          />
                        </div>
                      )}
                      {selectedMetric === 'gaussian_rbf' && (
                        <div className="flex items-center gap-2">
                          <label htmlFor="gaussian-sigma" className="font-mono">
                            Gaussian Width σ = {gaussianMultiplier.toFixed(2)}x
                          </label>
                          <input
                            id="gaussian-sigma"
                            type="range"
                            min="0.25"
                            max="3.0"
                            step="0.25"
                            value={gaussianMultiplier}
                            onChange={(e) => setGaussianMultiplier(Number(e.target.value))}
                            className="w-28 accent-accent"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {showAdvanced && (
                    <div className="pt-3 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-slate-500 mb-1.5">
                          Dataset ({activeDataset.points.length} rows)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {datasets.map((ds) => (
                            <button
                              key={ds.id}
                              type="button"
                              onClick={() => handleSelectDataset(ds.id)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                                ds.id === activeDataset.id
                                  ? 'bg-accent text-white'
                                  : 'liquid-glass-inset text-slate-700 hover:bg-white/60'
                              }`}
                            >
                              {ds.name} ({ds.points.length})
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-medium text-slate-500 mb-1.5">
                          Feature Scaling
                        </div>
                        <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
                          {(
                            [
                              { id: 'raw', label: 'Raw' },
                              { id: 'zscore', label: 'Z-Score' },
                              { id: 'minmax', label: 'Min-Max' },
                            ] as Array<{ id: ScalingMode; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setScalingMode(opt.id)}
                              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                                scalingMode === opt.id
                                  ? 'bg-white/85 text-[#141413] shadow-xs'
                                  : 'text-slate-600 hover:text-[#141413]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="liquid-glass rounded-2xl p-4">
                    <div className="text-xs text-slate-500">Accuracy</div>
                    <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-accent mt-1">
                      {activeEval ? `${activeEval.accuracy.toFixed(1)}%` : '--'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {activeEval
                        ? `${activeEval.correctCount}/${activeEval.totalCount} right · F1 ${activeEval.macroF1.toFixed(1)}%`
                        : 'Need 4+ rows across 2+ classes'}
                    </div>
                  </div>

                  <div className="liquid-glass rounded-2xl p-4">
                    <div className="text-xs text-slate-500">Formula</div>
                    <div className="text-sm font-mono font-semibold text-[#141413] mt-1.5 truncate">
                      {selectedMetric in METRIC_DEFINITIONS
                        ? METRIC_DEFINITIONS[selectedMetric as keyof typeof METRIC_DEFINITIONS].formulaText
                        : customMetrics.find((c) => c.id === selectedMetric)?.formula ?? 'Custom'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 truncate">
                      {getMetricDisplayName(selectedMetric, customMetrics, minkowskiP)} · k = {selectedK}
                    </div>
                  </div>

                  <div className="liquid-glass rounded-2xl p-4">
                    <div className="text-xs text-slate-500">Best Match</div>
                    <div className="text-sm sm:text-base font-display font-medium text-[#5C7A3A] mt-1 truncate">
                      {reasoning ? `${reasoning.winner.metricName} (k=${reasoning.winner.k})` : 'Pending'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      {reasoning ? `${reasoning.winner.accuracy.toFixed(1)}% top score` : 'Need 4+ rows'}
                    </div>
                  </div>

                  <div className="liquid-glass rounded-2xl p-4">
                    <div className="text-xs text-slate-500">Dataset</div>
                    <div className="text-sm sm:text-base font-display font-medium text-[#141413] mt-1 truncate">
                      {activeDataset.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      {activeDataset.points.length} rows · {activeDataset.featureNames.length} features · {uniqueClassesCount} classes
                    </div>
                  </div>
                </div>

                <InteractiveStage
                  dataset={activeDataset}
                  activeMetric={selectedMetric}
                  activeK={selectedK}
                  scalingMode={scalingMode}
                  minkowskiP={minkowskiP}
                  gaussianMultiplier={gaussianMultiplier}
                  customMetrics={customMetrics}
                  onAddPoint={handleAddPoint}
                  onDeletePoint={handleDeletePoint}
                />

                {!isReadyForAnalysis && (
                  <div className="liquid-glass rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-700">
                      Add at least 4 points across 2+ classes to run the full k = 3, 5, 7 comparison.
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('add-data')}
                      className="px-4 py-1.5 text-xs font-medium bg-[#141413] text-white rounded-full hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                    >
                      Open Data
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activePage === 'analysis' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-1">
                <div className="text-xs text-slate-500">
                  {activeDataset ? `${activeDataset.name} · ` : ''}k = 3, 5, 7 comparison
                </div>
                <h1 className="text-2xl sm:text-3xl font-display font-medium text-[#141413] tracking-tight">
                  Results
                </h1>
              </div>

              {isReadyForAnalysis && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
                    {(
                      [
                        { id: 'raw', label: 'Raw' },
                        { id: 'zscore', label: 'Z-Score' },
                        { id: 'minmax', label: 'Min-Max' },
                      ] as Array<{ id: ScalingMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setScalingMode(opt.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                          scalingMode === opt.id
                            ? 'bg-white/85 text-[#141413] shadow-xs'
                            : 'text-slate-600 hover:text-[#141413]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCustomModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium liquid-glass-inset rounded-xl text-[#141413] hover:bg-white/60 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Custom Formula
                  </button>
                </div>
              )}
            </div>

            {!isReadyForAnalysis || !profile || !reasoning ? (
              <EmptyDataPrompt
                title="Need at least 4 points across 2+ classes"
                message={
                  activeDataset
                    ? `"${activeDataset.name}" currently has ${activeDataset.points.length} point(s) and ${uniqueClassesCount} class(es).`
                    : 'Create a dataset or upload a CSV on the Data tab.'
                }
                onAction={() => navigateTo('add-data')}
                actionLabel="Go to Data"
              />
            ) : (
              <>
                <DiagnosticsPanel
                  profile={profile}
                  reasoning={reasoning}
                  selectedEval={activeEval ?? reasoning.winner}
                  evaluations={evaluations}
                  onSelectModel={(m, k) => {
                    setSelectedMetric(m);
                    setSelectedK(k);
                  }}
                />
                <BenchmarkMatrix
                  evaluations={evaluations}
                  reasoning={reasoning}
                  activeMetric={selectedMetric}
                  activeK={selectedK}
                  minkowskiP={minkowskiP}
                  customMetrics={customMetrics}
                  onSelectModel={(m, k) => {
                    setSelectedMetric(m);
                    setSelectedK(k);
                  }}
                />
              </>
            )}
          </div>
        )}

        {activePage === 'guide' && (
          <MetricGuideSection
            activeMetric={selectedMetric}
            customMetrics={customMetrics}
            onSelectMetric={(m) => {
              setSelectedMetric(m);
              navigateTo('workspace');
            }}
            onOpenCustomBuilder={() => setIsCustomModalOpen(true)}
            onDeleteCustomMetric={handleDeleteCustomMetric}
          />
        )}

        {activePage === 'add-data' && (
          <DataManagerSection
            datasets={datasets}
            activeDataset={activeDataset}
            activeEval={activeEval}
            isReadyForAnalysis={isReadyForAnalysis}
            onSelectDataset={handleSelectDataset}
            onCreateDataset={handleCreateDataset}
            onDeleteDataset={handleDeleteDataset}
            onAddPoint={handleAddPoint}
            onDeletePoint={handleDeletePoint}
            onGoToAnalysis={() => navigateTo('analysis')}
            onGoToPlot={() => navigateTo('workspace')}
          />
        )}
      </main>

      <footer className="border-t border-line mt-6 pb-24 md:pb-0">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>Distance Match · runs entirely in your browser, works offline</span>
          <div className="flex items-center gap-2" role="radiogroup" aria-label="Accent colour">
            <Palette className="w-3.5 h-3.5" aria-hidden="true" />
            {ACCENT_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={accent.id === id}
                aria-label={ACCENTS[id].name}
                title={ACCENTS[id].name}
                onClick={() => setAccent(id)}
                className={`w-4 h-4 rounded-full transition-shadow ${
                  accent.id === id ? 'ring-2 ring-offset-2 ring-offset-[#faf9f5] ring-slate-400' : ''
                }`}
                style={{ backgroundColor: ACCENTS[id].base }}
              />
            ))}
          </div>
          <a
            href="https://www.linkedin.com/in/nabil-anis/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#141413] transition-colors"
          >
            By nbl.
          </a>
        </div>
      </footer>

      {/* Bottom tab bar, phones and small tablets only */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 max-w-[96vw]"
      >
        <div className="liquid-glass-dock rounded-full p-1.5 flex items-center gap-0.5">
          {dockTabs.map((tab) => {
            const isActive = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateTo(tab.id)}
                className={`inline-flex items-center gap-1 px-2.5 sm:px-4 py-2 text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white/85 text-[#141413] shadow-[0_2px_10px_rgba(17,19,24,0.08)]'
                    : 'text-slate-600 hover:text-[#141413]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Guide */}
        <button
          type="button"
          onClick={() => navigateTo('guide')}
          title="Distance Guide"
          aria-label="Distance Guide"
          className={`w-10 h-10 rounded-full liquid-glass-dock flex items-center justify-center transition-all shrink-0 ${
            activePage === 'guide'
              ? 'bg-[#f0eee6] text-accent'
              : 'text-slate-700 hover:text-[#141413]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
        </button>
      </nav>

      <BackstoryModal
        isOpen={isBackstoryOpen}
        onClose={() => setIsBackstoryOpen(false)}
        onGetStarted={() => navigateTo('add-data')}
      />

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        commands={commands}
      />

      <CustomMetricBuilderModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        onSave={handleSaveCustomMetric}
      />
    </div>
  );
}

const EmptyDataPrompt: React.FC<{
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
}> = ({ title, message, actionLabel, onAction }) => (
  <div className="liquid-glass rounded-[28px] p-8 sm:p-10 text-center space-y-4">
    <h2 className="text-lg font-display font-medium text-[#141413]">{title}</h2>
    <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">{message}</p>
    <div>
      <button
        type="button"
        onClick={onAction}
        className="px-5 py-2.5 text-xs font-medium bg-accent text-white rounded-full hover:bg-accent-hover transition-colors shadow-xs"
      >
        {actionLabel}
      </button>
    </div>
  </div>
);
