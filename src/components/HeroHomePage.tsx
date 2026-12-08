import React, { useState } from 'react';
import { ArrowRight, BookOpen, PlusCircle } from 'lucide-react';
import { Dataset } from '../types/ml';
import { DistanceConceptId } from './ThreeDistanceConcept';
import { FiberDataFlow } from './FiberDataFlow';
import { useAccent } from '../theme/accent';

const ThreeDistanceConcept = React.lazy(() =>
  import('./ThreeDistanceConcept').then((m) => ({ default: m.ThreeDistanceConcept }))
);

interface HeroHomePageProps {
  activeDataset: Dataset | null;
  isReadyForAnalysis: boolean;
  isModalOpen?: boolean;
  onGoToAddData: () => void;
  onGoToGuide: () => void;
  onGoToPlot: () => void;
  onGoToAnalysis: () => void;
}

type ConceptId = DistanceConceptId;

const CONCEPTS: Record<
  ConceptId,
  {
    label: string;
    formula: string;
    shapeName: string;
    takeaway: string;
  }
> = {
  euclidean: {
    label: 'Euclidean (L₂)',
    formula: 'd = √[ (x₁ − y₁)² + (x₂ − y₂)² + (x₃ − y₃)² ]',
    shapeName: 'Sphere',
    takeaway:
      'Straight-line ruler distance. Works best when columns share similar units and clusters are round, though squaring gaps amplifies outliers.',
  },
  manhattan: {
    label: 'Manhattan (L₁)',
    formula: 'd = |x₁ − y₁| + |x₂ − y₂| + |x₃ − y₃|',
    shapeName: 'Octahedron',
    takeaway:
      'Steps along each axis like city blocks. Because differences are not squared, it handles outliers and higher dimensions calmly.',
  },
  chebyshev: {
    label: 'Chebyshev (L∞)',
    formula: 'd = max( |x₁ − y₁|, |x₂ − y₂|, |x₃ − y₃| )',
    shapeName: 'Cube',
    takeaway:
      'Looks only at the single largest column gap. Useful for strict per-feature limits, though one noisy column dominates.',
  },
  gaussian: {
    label: 'Gaussian (RBF)',
    formula: 'd = √[ 2 − 2·exp(−‖x − y‖² / 2σ²) ]',
    shapeName: 'Bell Field',
    takeaway:
      'Weights close points strongly while letting distant points level off so far-away noise cannot skew votes.',
  },
};

export const HeroHomePage: React.FC<HeroHomePageProps> = ({
  activeDataset,
  isReadyForAnalysis,
  isModalOpen = false,
  onGoToAddData,
  onGoToGuide,
  onGoToPlot,
  onGoToAnalysis,
}) => {
  const [concept, setConcept] = useState<ConceptId>('euclidean');
  const activeConcept = CONCEPTS[concept];
  const accent = useAccent();

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Resume Saved Data Banner (only if user already added data locally) */}
      {activeDataset && (
        <div className="liquid-glass rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-600">
            Active dataset:{' '}
            <strong className="text-[#141413]">{activeDataset.name}</strong>{' '}
            <span className="font-mono text-xs text-slate-500">
              ({activeDataset.points.length} rows · {activeDataset.featureNames.length} features)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToPlot}
              className="px-3.5 py-1.5 text-xs font-medium liquid-glass-inset text-[#141413] rounded-xl hover:bg-white/60 transition-colors whitespace-nowrap"
            >
              Open Plot
            </button>
            {isReadyForAnalysis && (
              <button
                type="button"
                onClick={onGoToAnalysis}
                className="px-3.5 py-1.5 text-xs font-medium bg-accent text-white rounded-xl hover:bg-accent-hover transition-colors whitespace-nowrap shadow-xs"
              >
                See Results
              </button>
            )}
          </div>
        </div>
      )}

      {/* Split Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
        <div className="lg:col-span-7 liquid-glass rounded-[28px] p-6 sm:p-9 lg:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-display font-medium text-[#141413] tracking-tight leading-[1.12] text-balance">
              Find the right distance for your data.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Upload a CSV or enter your points once to test 12+ distance formulas across{' '}
              <strong className="text-[#141413] font-medium">k = 3, 5, and 7</strong>. Everything
              runs locally in your browser and works offline.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGoToAddData}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-accent text-white rounded-full hover:bg-accent-hover transition-colors whitespace-nowrap shadow-sm"
              >
                <PlusCircle className="w-4 h-4" />
                Add Dataset
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onGoToGuide}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium liquid-glass-inset text-[#141413] rounded-full hover:bg-white/65 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                Distance Guide
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>No sample clutter</span>
              <span aria-hidden="true">·</span>
              <span>Tests k = 3, 5, 7</span>
              <span aria-hidden="true">·</span>
              <span>Custom formulas supported</span>
            </div>
          </div>
        </div>

        {/* Right: Interactive 3D Distance Geometry */}
        <div className="lg:col-span-5 liquid-glass rounded-[28px] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">3D Neighborhood Shape</span>
              <span className="text-xs font-mono text-accent">{activeConcept.shapeName}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1 p-1 liquid-glass-inset rounded-2xl">
              {(Object.keys(CONCEPTS) as ConceptId[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setConcept(key)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap ${
                    concept === key
                      ? 'bg-white/85 text-[#141413] shadow-xs'
                      : 'text-slate-600 hover:text-[#141413]'
                  }`}
                >
                  {CONCEPTS[key].label}
                </button>
              ))}
            </div>
          </div>

          <React.Suspense
            fallback={
              <div className="w-full h-[255px] sm:h-[270px] rounded-2xl border border-line bg-paper flex items-center justify-center text-xs text-slate-500">
                Loading 3D view...
              </div>
            }
          >
            <ThreeDistanceConcept key={accent.id} concept={concept} paused={isModalOpen} />
          </React.Suspense>

          <div className="space-y-2">
            <div className="liquid-glass-inset rounded-xl px-3 py-2 font-mono text-xs text-[#141413]">
              {activeConcept.formula}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{activeConcept.takeaway}</p>
          </div>
        </div>
      </section>

      {/* Subtle Optical Fiber-Glass Data Conduit */}
      <FiberDataFlow
        sourceLabel={
          activeDataset
            ? `${activeDataset.name} (${activeDataset.points.length} rows)`
            : 'CSV or manual rows'
        }
        engineLabel="12+ distances · k = 3, 5, 7"
        outputLabel={isReadyForAnalysis ? 'Ready to inspect results' : 'Waiting for data'}
        isReady={isReadyForAnalysis}
      />
    </div>
  );
};
