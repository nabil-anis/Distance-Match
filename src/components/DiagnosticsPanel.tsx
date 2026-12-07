import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import {
  DatasetProfile,
  DistanceMetricId,
  KValue,
  MLReasoningReport,
  ModelEvaluation,
} from '../types/ml';
import { K_VALUES } from '../utils/mlEngine';
import { getClassStyle } from '../utils/classStyles';

interface DiagnosticsPanelProps {
  profile: DatasetProfile;
  reasoning: MLReasoningReport;
  selectedEval: ModelEvaluation;
  evaluations: ModelEvaluation[];
  onSelectModel: (metric: DistanceMetricId, k: KValue) => void;
}

export const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({
  profile,
  reasoning,
  selectedEval,
  evaluations,
  onSelectModel,
}) => {
  const verdictBadge = () => {
    if (reasoning.euclideanVerdict === 'optimal') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#147A5E]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Euclidean Suitable
        </span>
      );
    }
    if (reasoning.euclideanVerdict === 'competitive') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2591B]">
          <AlertTriangle className="w-3.5 h-3.5" />
          Euclidean Sub-Optimal
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
        <XCircle className="w-3.5 h-3.5" />
        Euclidean Unsuitable
      </span>
    );
  };

  const uniqueMetrics = Array.from(
    new Map(evaluations.map((e) => [e.metric, e.metricName])).entries()
  );

  let maxCell = 1;
  const confusions: Array<{ actual: string; predicted: string; count: number }> = [];
  selectedEval.confusionMatrix.forEach((row, rIdx) => {
    row.forEach((val, cIdx) => {
      if (val > maxCell) maxCell = val;
      if (rIdx !== cIdx && val > 0) {
        confusions.push({
          actual: selectedEval.classLabels[rIdx],
          predicted: selectedEval.classLabels[cIdx],
          count: val,
        });
      }
    });
  });
  confusions.sort((a, b) => b.count - a.count);

  const totalErrors = selectedEval.totalCount - selectedEval.correctCount;

  return (
    <section id="ml-diagnostics" className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-display font-semibold text-[#111318]">
          Diagnostics
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Dataset breakdown showing why the top distance and k win, plus where classes mix up.
        </p>
      </div>

      {/* Top Recommendation & Summary */}
      <div className="liquid-glass rounded-[24px] p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pb-5 border-b border-white/60">
          <div className="lg:col-span-7 space-y-1.5">
            <div className="text-xs font-medium text-[#0A66FF]">
              Recommended
            </div>
            <h3 className="text-xl sm:text-2xl font-display font-bold text-[#111318]">
              {reasoning.winner.metricName} at k = {reasoning.bestK}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {reasoning.headlineSummary}
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-white/60 pt-4 lg:pt-0 lg:pl-6">
            <div>
              <div className="text-xs text-slate-500">Top Accuracy</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#111318] mt-0.5">
                {reasoning.winner.accuracy.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Best k</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#0A66FF] mt-0.5">
                k = {reasoning.bestK}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Macro F1</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#111318] mt-0.5">
                {reasoning.winner.macroF1.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* 6-Column Dataset Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-5 font-mono tabular-nums">
          <div>
            <div className="font-sans text-xs text-slate-500">Samples / Groups</div>
            <div className="text-sm font-semibold text-[#111318] mt-0.5">
              {profile.sampleCount} / {profile.classCount}
            </div>
          </div>
          <div>
            <div className="font-sans text-xs text-slate-500">Dimensions</div>
            <div className="text-sm font-semibold text-[#111318] mt-0.5">
              {profile.featureCount} {profile.isHighDimensional ? '(High-Dim)' : '(Low-Dim)'}
            </div>
          </div>
          <div>
            <div className="font-sans text-xs text-slate-500">Scale Spread</div>
            <div
              className={`text-sm font-semibold mt-0.5 ${
                profile.scaleDisparityRatio >= 4 ? 'text-[#C2591B]' : 'text-[#111318]'
              }`}
            >
              {profile.scaleDisparityRatio}x
            </div>
          </div>
          <div>
            <div className="font-sans text-xs text-slate-500">Outliers</div>
            <div
              className={`text-sm font-semibold mt-0.5 ${
                profile.outlierPercentage >= 8 ? 'text-[#C2591B]' : 'text-[#111318]'
              }`}
            >
              {profile.outlierPercentage}%
            </div>
          </div>
          <div>
            <div className="font-sans text-xs text-slate-500">Max Correlation |r|</div>
            <div className="text-sm font-semibold text-[#111318] mt-0.5">
              {profile.maxPairwiseCorrelation.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="font-sans text-xs text-slate-500">Validation</div>
            <div className="text-sm font-semibold text-[#111318] mt-0.5">
              {profile.cvMethod}
            </div>
          </div>
        </div>
      </div>

      {/* Confusion Matrix */}
      <div className="liquid-glass rounded-[24px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/60">
          <div>
            <h3 className="text-lg font-display font-semibold text-[#111318]">
              Confusion Matrix · {selectedEval.metricName} (k = {selectedEval.k})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Rows are true classes; columns are predictions. Blue cells are correct; red cells show mix-ups.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Inspect Distance Metric"
              value={selectedEval.metric}
              onChange={(e) =>
                onSelectModel(e.target.value as DistanceMetricId, selectedEval.k)
              }
              className="px-3 py-1.5 text-xs font-medium bg-white/80 border border-white rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A66FF] shadow-xs"
            >
              {uniqueMetrics.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center p-1 liquid-glass-inset rounded-xl">
              {K_VALUES.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSelectModel(selectedEval.metric, k)}
                  className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    selectedEval.k === k
                      ? 'bg-white/85 text-[#0A66FF] shadow-xs'
                      : 'text-slate-600 hover:text-[#111318]'
                  }`}
                >
                  k={k}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 overflow-x-auto">
            <div className="text-[11px] font-medium text-slate-500 text-center mb-2">
              Predicted Group
            </div>
            <table className="w-full border-separate border-spacing-1.5 text-xs">
              <thead>
                <tr>
                  <th className="text-left font-medium text-slate-500 px-2 py-1 w-28">
                    Actual Group
                  </th>
                  {selectedEval.classLabels.map((lbl) => {
                    const st = getClassStyle(lbl, selectedEval.classLabels);
                    return (
                      <th
                        key={lbl}
                        className={`text-center font-semibold px-2 py-1.5 rounded-lg bg-white/45 ${st.textClass}`}
                      >
                        <span aria-hidden="true" className="mr-1">
                          {st.glyph}
                        </span>
                        <span className="truncate max-w-[90px] inline-block align-bottom">
                          {lbl}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {selectedEval.confusionMatrix.map((row, rIdx) => {
                  const rowTotal = row.reduce((a, b) => a + b, 0);
                  const rowLabel = selectedEval.classLabels[rIdx];
                  const rowStyle = getClassStyle(rowLabel, selectedEval.classLabels);

                  return (
                    <tr key={rowLabel}>
                      <td className={`font-semibold px-2 py-2 bg-white/45 rounded-lg ${rowStyle.textClass}`}>
                        <span aria-hidden="true" className="mr-1">
                          {rowStyle.glyph}
                        </span>
                        <span className="truncate max-w-[90px] inline-block align-bottom">
                          {rowLabel}
                        </span>
                      </td>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        const pct = rowTotal > 0 ? Math.round((val / rowTotal) * 100) : 0;
                        const intensity = val === 0 ? 0 : 0.14 + (val / maxCell) * 0.42;
                        const bgStyle =
                          val === 0
                            ? undefined
                            : {
                                backgroundColor: isDiag
                                  ? `rgba(10, 102, 255, ${intensity.toFixed(2)})`
                                  : `rgba(225, 29, 72, ${intensity.toFixed(2)})`,
                              };

                        return (
                          <td
                            key={cIdx}
                            style={bgStyle}
                            className={`text-center px-3 py-2.5 rounded-xl border font-mono tabular-nums ${
                              val === 0
                                ? 'bg-white/30 border-white/50 text-slate-400'
                                : isDiag
                                ? 'border-[#0A66FF]/25 text-[#111318]'
                                : 'border-rose-200/80 text-rose-950'
                            }`}
                          >
                            <div className="text-base font-bold leading-tight">{val}</div>
                            <div className="text-[11px] opacity-80 mt-0.5">{pct}%</div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 space-y-4 liquid-glass-inset rounded-2xl p-4">
            <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-white/60">
              <span className="text-xs font-semibold text-slate-800">
                Per-Class Accuracy
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {selectedEval.correctCount}/{selectedEval.totalCount} right ({selectedEval.accuracy.toFixed(1)}%)
              </span>
            </div>

            <div className="space-y-3">
              {selectedEval.classLabels.map((lbl, idx) => {
                const row = selectedEval.confusionMatrix[idx] ?? [];
                const total = row.reduce((a, b) => a + b, 0);
                const correct = row[idx] ?? 0;
                const recallPct = total > 0 ? (correct / total) * 100 : 0;
                const st = getClassStyle(lbl, selectedEval.classLabels);
                return (
                  <div key={lbl} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-medium ${st.textClass}`}>
                        <span aria-hidden="true" className="mr-1.5">
                          {st.glyph}
                        </span>
                        {lbl}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {correct}/{total} ({recallPct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-300/60 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.max(3, recallPct)}%`,
                          backgroundColor: st.fill,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-white/60 space-y-1.5">
              <div className="text-xs font-semibold text-slate-800">
                Mix-ups
              </div>
              {totalErrors === 0 ? (
                <p className="text-xs text-[#147A5E] leading-relaxed">
                  No errors: every point matched its group with {selectedEval.metricName} (k = {selectedEval.k}).
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-600">
                  {confusions.slice(0, 4).map((c, idx) => (
                    <li key={idx}>
                      <span className="font-mono font-semibold text-rose-700">{c.count}</span>{' '}
                      sample{c.count > 1 ? 's' : ''} of <strong>{c.actual}</strong> predicted as{' '}
                      <strong>{c.predicted}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Reasoning Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="liquid-glass rounded-[24px] p-6 space-y-2.5">
          <div className="text-xs font-medium text-[#0A66FF]">Winner</div>
          <h3 className="text-base font-display font-semibold text-[#111318]">
            Why {reasoning.winner.metricName} wins here
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{reasoning.whyWinnerWon}</p>
          <p className="text-xs text-slate-500 pt-2 border-t border-white/50">
            {reasoning.scalingImpactNote}
          </p>
        </div>

        <div className="liquid-glass rounded-[24px] p-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Euclidean Check</span>
            {verdictBadge()}
          </div>
          <h3 className="text-base font-display font-semibold text-[#111318]">
            How Euclidean performs on this data
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{reasoning.euclideanAnalysis}</p>
          <div className="text-xs font-mono tabular-nums text-slate-500 pt-2 border-t border-white/50">
            Raw Euclidean: {reasoning.euclideanEval.accuracy.toFixed(1)}% · Z-Score Euclidean: {reasoning.euclideanScaledEval.accuracy.toFixed(1)}%
          </div>
        </div>

        <div className="liquid-glass rounded-[24px] p-6 space-y-2.5">
          <div className="text-xs font-medium text-slate-500">L1 vs L2</div>
          <h3 className="text-base font-display font-semibold text-[#111318]">
            When to prefer Manhattan
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{reasoning.manhattanGuidance}</p>
        </div>

        <div className="liquid-glass rounded-[24px] p-6 space-y-2.5">
          <div className="text-xs font-medium text-slate-500">Neighborhood Size</div>
          <h3 className="text-base font-display font-semibold text-[#111318]">
            Why k = {reasoning.bestK} works best
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{reasoning.kSelectionAnalysis}</p>
        </div>
      </div>
    </section>
  );
};
