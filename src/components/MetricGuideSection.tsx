import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  BuiltInMetricId,
  CustomMetricDefinition,
  DistanceMetricId,
} from '../types/ml';
import { METRIC_DEFINITIONS, METRIC_ORDER } from '../data/metricGuide';
import { useAccent } from '../theme/accent';

interface MetricGuideSectionProps {
  activeMetric: DistanceMetricId;
  customMetrics: CustomMetricDefinition[];
  onSelectMetric: (metric: DistanceMetricId) => void;
  onOpenCustomBuilder: () => void;
  onDeleteCustomMetric: (id: string) => void;
}

type CategoryFilter =
  | 'All'
  | 'Geometric'
  | 'Kernel & Theorem'
  | 'Angular & Statistical'
  | 'Discrete & Ratio'
  | 'Custom';

const CATEGORIES: CategoryFilter[] = [
  'All',
  'Geometric',
  'Kernel & Theorem',
  'Angular & Statistical',
  'Discrete & Ratio',
  'Custom',
];

export const MetricGuideSection: React.FC<MetricGuideSectionProps> = ({
  activeMetric,
  customMetrics,
  onSelectMetric,
  onOpenCustomBuilder,
  onDeleteCustomMetric,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('All');

  const visibleBuiltIns = METRIC_ORDER.filter((id) => {
    if (category === 'All') return true;
    if (category === 'Custom') return false;
    return METRIC_DEFINITIONS[id].category === category;
  });

  const showCustom = category === 'All' || category === 'Custom';

  return (
    <section id="metric-guide" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-medium text-[#141413]">
            Distances &amp; Theorems
          </h1>
          <p className="text-sm text-slate-600">
            Compare all 12 built-in formulas, shapes, and trade-offs, or write your own formula.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCustomBuilder}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-accent text-white rounded-xl hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Custom Distance
        </button>
      </div>

      {/* Quick Comparison Table at a Glance */}
      <div className="liquid-glass rounded-[24px] overflow-hidden">
        <div className="px-5 py-3.5 bg-paper border-b border-line">
          <h2 className="text-sm font-display font-medium text-[#141413]">
            Quick Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-slate-500">
                <th className="font-semibold px-4 py-3">Metric / Theorem</th>
                <th className="font-semibold px-4 py-3">Formula</th>
                <th className="font-semibold px-4 py-3">Shape</th>
                <th className="font-semibold px-4 py-3">Outlier Sensitivity</th>
                <th className="font-semibold px-4 py-3">Scale Sensitivity</th>
                <th className="font-semibold px-4 py-3">Best Used For</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {METRIC_ORDER.map((id) => {
                const def = METRIC_DEFINITIONS[id];
                const isSelected = activeMetric === id;
                return (
                  <tr
                    key={id}
                    onClick={() => onSelectMetric(id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-accent/10' : 'hover:bg-paper'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-[#141413] whitespace-nowrap">
                      {def.name}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                      {def.formulaText}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {def.geometryShape}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                      {def.outlierSensitivity}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                      {def.scaleSensitivity}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 min-w-[220px]">
                      {def.mlUseCases}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-[#141413] text-white'
                : 'liquid-glass-inset text-slate-700 hover:text-[#141413]'
            }`}
          >
            {cat}
            {cat === 'Custom' ? ` (${customMetrics.length})` : ''}
          </button>
        ))}
      </div>

      {/* Custom Metrics Section */}
      {showCustom && customMetrics.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-display font-medium text-[#141413]">
            Custom Distances
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {customMetrics.map((cm) => {
              const isSelected = activeMetric === cm.id;
              return (
                <article
                  key={cm.id}
                  className={`liquid-glass rounded-[24px] p-5 flex flex-col justify-between gap-4 border ${
                    isSelected ? 'border-accent/60 ring-1 ring-accent/40' : 'border-line'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-accent">Custom Formula</div>
                        <h3 className="text-base font-display font-medium text-[#141413] mt-0.5">
                          {cm.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomMetric(cm.id)}
                        title="Delete custom distance"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="liquid-glass-inset rounded-xl px-3 py-2 font-mono text-xs text-slate-800 break-all">
                      {cm.formula}
                    </div>
                    <p className="text-sm text-slate-600">{cm.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMetric(cm.id)}
                    className={`w-full px-3 py-2 text-xs font-medium rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-accent text-white'
                        : 'bg-white/60 text-slate-700 hover:bg-white/90'
                    }`}
                  >
                    {isSelected ? 'Active on Plot' : 'Use on Plot'}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Built-in Distance Cards */}
      {visibleBuiltIns.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleBuiltIns.map((id) => {
            const def = METRIC_DEFINITIONS[id];
            const isSelected = activeMetric === id;
            return (
              <article
                key={id}
                className={`liquid-glass rounded-[24px] p-5 flex flex-col justify-between gap-4 border transition-colors ${
                  isSelected ? 'border-accent/60 ring-1 ring-accent/40' : 'border-line'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 font-mono">
                        {def.category} · {def.normLabel}
                      </div>
                      <h3 className="text-base font-display font-medium text-[#141413] mt-0.5">
                        {def.name}
                      </h3>
                    </div>
                    <UnitBallDiagram metric={id} active={isSelected} />
                  </div>

                  <div className="liquid-glass-inset rounded-xl px-3 py-2 font-mono text-xs text-slate-800">
                    {def.formulaText}
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{def.studentSummary}</p>

                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#5C7A3A]">Use when:</span>
                      <ul className="mt-1 space-y-1 text-slate-600 list-disc pl-4">
                        {def.whenToUse.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="font-semibold text-rose-800">Avoid when:</span>
                      <ul className="mt-1 space-y-1 text-slate-600 list-disc pl-4">
                        {def.whenToAvoid.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 truncate" title={def.mlUseCases}>
                    {def.mlUseCases}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectMetric(id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-accent text-white'
                        : 'bg-white/60 text-slate-700 hover:bg-white/90'
                    }`}
                  >
                    {isSelected ? 'Active' : 'Use on Plot'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {category === 'Custom' && customMetrics.length === 0 && (
        <div className="liquid-glass rounded-[24px] p-8 text-center space-y-3">
          <p className="text-sm font-medium text-[#141413]">No custom distances yet.</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tap Custom Distance above to enter your own formula.
          </p>
        </div>
      )}
    </section>
  );
};

const UnitBallDiagram: React.FC<{ metric: BuiltInMetricId; active: boolean }> = ({
  metric,
  active,
}) => {
  const accent = useAccent();
  const stroke = active ? accent.base : '#3D3D3A';
  const fill = active ? 'rgba(92, 122, 58, 0.14)' : 'rgba(51, 65, 85, 0.08)';

  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 56 56"
      aria-hidden="true"
      className="shrink-0 bg-white/55 border border-line rounded-xl"
    >
      <line x1="28" y1="4" x2="28" y2="52" stroke="#D6D3C8" strokeWidth="1" />
      <line x1="4" y1="28" x2="52" y2="28" stroke="#D6D3C8" strokeWidth="1" />

      {(metric === 'euclidean' || metric === 'squared_euclidean') && (
        <circle cx="28" cy="28" r="17" fill={fill} stroke={stroke} strokeWidth="1.75" />
      )}
      {metric === 'gaussian_rbf' && (
        <>
          <circle cx="28" cy="28" r="19" fill={fill} stroke={stroke} strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="28" cy="28" r="11" fill={fill} stroke={stroke} strokeWidth="1.75" />
        </>
      )}
      {(metric === 'manhattan' || metric === 'bray_curtis') && (
        <polygon points="28,9 47,28 28,47 9,28" fill={fill} stroke={stroke} strokeWidth="1.75" />
      )}
      {(metric === 'chebyshev' || metric === 'hamming') && (
        <rect x="11" y="11" width="34" height="34" fill={fill} stroke={stroke} strokeWidth="1.75" />
      )}
      {metric === 'minkowski' && (
        <path
          d="M 28 10 C 37 10, 46 19, 46 28 C 46 37, 37 46, 28 46 C 19 46, 10 37, 10 28 C 10 19, 19 10, 28 10 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
          strokeDasharray="3 2"
        />
      )}
      {(metric === 'cosine' || metric === 'correlation') && (
        <>
          <polygon points="10,46 26,10 46,30" fill={fill} />
          <line x1="10" y1="46" x2="26" y2="10" stroke={stroke} strokeWidth="1.75" />
          <line x1="10" y1="46" x2="46" y2="30" stroke={stroke} strokeWidth="1.75" />
        </>
      )}
      {metric === 'canberra' && (
        <path
          d="M 28 10 Q 32 24 46 28 Q 32 32 28 46 Q 24 32 10 28 Q 24 24 28 10 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
        />
      )}
      {metric === 'mahalanobis' && (
        <ellipse
          cx="28"
          cy="28"
          rx="20"
          ry="10"
          transform="rotate(-32 28 28)"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
        />
      )}
    </svg>
  );
};
