import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  BuiltInMetricId,
  CustomMetricDefinition,
  DistanceMetricId,
  KValue,
  MLReasoningReport,
  ModelEvaluation,
} from '../types/ml';
import { K_VALUES, getMetricDisplayName } from '../utils/mlEngine';
import { METRIC_DEFINITIONS } from '../data/metricGuide';

interface BenchmarkMatrixProps {
  evaluations: ModelEvaluation[];
  reasoning: MLReasoningReport;
  activeMetric: DistanceMetricId;
  activeK: KValue;
  minkowskiP: number;
  customMetrics: CustomMetricDefinition[];
  onSelectModel: (metric: DistanceMetricId, k: KValue) => void;
}

export const BenchmarkMatrix: React.FC<BenchmarkMatrixProps> = ({
  evaluations,
  reasoning,
  activeMetric,
  activeK,
  minkowskiP,
  customMetrics,
  onSelectModel,
}) => {
  const uniqueMetrics = Array.from(new Set(evaluations.map((e) => e.metric)));

  const getEval = (m: DistanceMetricId, k: KValue): ModelEvaluation | undefined =>
    evaluations.find((e) => e.metric === m && e.k === k);

  const selectedEval = getEval(activeMetric, activeK) ?? reasoning.winner;

  return (
    <section id="benchmark-matrix" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-semibold text-[#111318]">
            Comparison Table
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Accuracy (%) and Macro F1 across every distance for k = 3, 5, and 7. Tap any cell to inspect it.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-700 liquid-glass-inset rounded-xl px-3.5 py-2">
          Top Match: <strong className="text-[#147A5E]">{reasoning.winner.metricName}</strong> · k = {reasoning.winner.k} · {reasoning.winner.accuracy.toFixed(1)}%
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Matrix Table (8 cols) */}
        <div className="lg:col-span-8 liquid-glass rounded-[24px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-white/35 border-b border-white/60 text-slate-600 text-xs">
                  <th className="text-left font-semibold px-4 py-3">Distance / Theorem</th>
                  <th className="text-left font-semibold px-3 py-3 hidden sm:table-cell">Shape</th>
                  {K_VALUES.map((k) => (
                    <th key={k} className="text-right font-semibold px-3 sm:px-4 py-3 font-mono whitespace-nowrap">
                      k = {k}
                    </th>
                  ))}
                  <th className="text-right font-semibold px-4 py-3 font-mono hidden md:table-cell">Mean</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/45">
                {uniqueMetrics.map((metricId) => {
                  const isBuiltIn = metricId in METRIC_DEFINITIONS;
                  const def = isBuiltIn ? METRIC_DEFINITIONS[metricId as BuiltInMetricId] : null;
                  const custom = !isBuiltIn ? customMetrics.find((c) => c.id === metricId) : null;
                  const label = getMetricDisplayName(metricId, customMetrics, minkowskiP);
                  const meanAcc = reasoning.metricAverages[metricId] ?? 0;

                  return (
                    <tr key={metricId} className="hover:bg-white/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#111318]">{label}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {def ? def.normLabel : custom?.formula ?? 'Custom Formula'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 hidden sm:table-cell">
                        {def ? def.geometryShape : 'Custom Geometry'}
                      </td>
                      {K_VALUES.map((k) => {
                        const ev = getEval(metricId, k);
                        if (!ev) return <td key={k} />;
                        const isWinner =
                          reasoning.winner.metric === metricId && reasoning.winner.k === k;
                        const isActive = activeMetric === metricId && activeK === k;

                        return (
                          <td key={k} className="px-1.5 sm:px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectModel(metricId, k)}
                              className={`w-full px-2.5 sm:px-3 py-2 rounded-xl text-right transition-colors font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A66FF] ${
                                isActive
                                  ? 'bg-[#0A66FF] text-white shadow-sm'
                                  : isWinner
                                  ? 'bg-[#147A5E]/12 text-[#147A5E] border border-[#147A5E]/25 hover:bg-[#147A5E]/20'
                                  : 'hover:bg-white/55 text-[#111318]'
                              }`}
                            >
                              <div className="text-xs sm:text-sm font-semibold flex items-center justify-end gap-1">
                                {isWinner && (
                                  <CheckCircle2
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isActive ? 'text-white/90' : 'text-[#147A5E]'
                                    }`}
                                    aria-label="Best Model"
                                  />
                                )}
                                <span>{ev.accuracy.toFixed(1)}%</span>
                              </div>
                              <div
                                className={`text-[11px] ${
                                  isActive ? 'text-white/80' : 'text-slate-500'
                                }`}
                              >
                                F1 {ev.macroF1.toFixed(1)}
                              </div>
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-600 hidden md:table-cell">
                        {meanAcc.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-white/35 border-t border-white/60 text-xs font-mono tabular-nums text-slate-700">
                  <td className="px-4 py-2.5 font-sans font-semibold text-[#111318]">
                    Mean Across Distances
                  </td>
                  <td className="px-3 py-2.5 hidden sm:table-cell" />
                  {K_VALUES.map((k) => (
                    <td
                      key={k}
                      className={`px-3 sm:px-4 py-2.5 text-right font-semibold ${
                        reasoning.bestK === k ? 'text-[#0A66FF]' : 'text-slate-700'
                      }`}
                    >
                      {reasoning.kAverages[k].toFixed(1)}%
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right text-slate-500 hidden md:table-cell">--</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Right Sidebar: K-Value Bar Comparison & Confusion Matrix (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* k=3, 5, 7 Visual Comparison Card */}
          <div className="liquid-glass rounded-[24px] p-5">
            <div className="text-xs font-medium text-slate-500 mb-3">
              Accuracy by k
            </div>
            <div className="space-y-3.5">
              {K_VALUES.map((k) => {
                const bestAtK = Math.max(
                  ...evaluations.filter((e) => e.k === k).map((e) => e.accuracy)
                );
                const avgAtK = reasoning.kAverages[k];
                const isBestK = reasoning.bestK === k;
                return (
                  <div key={k} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className={isBestK ? 'font-semibold text-[#0A66FF]' : 'text-slate-700'}>
                        k = {k} {isBestK ? '· Best' : ''}
                      </span>
                      <span className="text-slate-600">
                        Peak {bestAtK.toFixed(1)}% · Avg {avgAtK.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-300/60 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          isBestK ? 'bg-[#0A66FF]' : 'bg-slate-400'
                        }`}
                        style={{ width: `${Math.max(4, bestAtK)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Confusion Matrix for Inspected Model */}
          <div className="liquid-glass rounded-[24px] p-5">
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <div className="text-xs font-medium text-slate-700">
                Quick Matrix · {selectedEval.metricName} (k={selectedEval.k})
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                {selectedEval.correctCount}/{selectedEval.totalCount}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="text-slate-500 border-b border-white/60">
                    <th className="text-left font-sans font-medium py-1.5 pr-2">Actual \ Pred</th>
                    {selectedEval.classLabels.map((lbl) => (
                      <th
                        key={lbl}
                        className="text-center font-sans font-medium py-1.5 px-2 truncate max-w-[80px]"
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/45">
                  {selectedEval.confusionMatrix.map((row, rIdx) => (
                    <tr key={selectedEval.classLabels[rIdx]}>
                      <td className="font-sans font-medium text-slate-700 py-2 pr-2 truncate max-w-[90px]">
                        {selectedEval.classLabels[rIdx]}
                      </td>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        return (
                          <td
                            key={cIdx}
                            className={`text-center py-2 px-2 ${
                              isDiag
                                ? 'bg-[#0A66FF]/12 text-[#0A66FF] font-semibold'
                                : val > 0
                                ? 'bg-rose-500/12 text-rose-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Blue cells are right; red cells are mix-ups.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
