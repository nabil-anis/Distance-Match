import React, { useMemo, useState } from 'react';
import { X, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { CustomMetricDefinition } from '../types/ml';
import { validateCustomFormula } from '../utils/formulaParser';

interface CustomMetricBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (metric: CustomMetricDefinition) => void;
}

const STARTER_THEOREMS = [
  {
    label: 'Cubic L₃ Norm',
    formula: 'sum(adx^3)^(1/3)',
    desc: 'Penalizes large differences more than Euclidean (L₂).',
  },
  {
    label: 'Lorentzian Distance',
    formula: 'sum(ln(1 + adx))',
    desc: 'Logarithmic damping, very resistant to extreme outlier spikes.',
  },
  {
    label: 'Custom Gaussian Decay',
    formula: '1 - exp(-sum(dx^2) / 16)',
    desc: 'Smooth Gaussian theorem similarity decay with bandwidth σ² = 8.',
  },
  {
    label: 'Weighted Feature L₁',
    formula: 'sum(adx / (i))',
    desc: 'Gives higher weight to earlier feature columns (1, 1/2, 1/3...).',
  },
];

const QUICK_TOKENS = [
  { label: 'sum(...)', insert: 'sum()' },
  { label: 'adx (|xᵢ−yᵢ|)', insert: 'adx' },
  { label: 'dx (xᵢ−yᵢ)', insert: 'dx' },
  { label: 'xi', insert: 'xi' },
  { label: 'yi', insert: 'yi' },
  { label: 'sqrt(...)', insert: 'sqrt()' },
  { label: 'exp(...)', insert: 'exp()' },
  { label: 'ln(...)', insert: 'ln()' },
];

export const CustomMetricBuilderModal: React.FC<CustomMetricBuilderModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [formula, setFormula] = useState('sum(adx^3)^(1/3)');
  const [description, setDescription] = useState('');

  const validation = useMemo(() => validateCustomFormula(formula), [formula]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) return;
    const cleanName = name.trim() || 'Custom Theorem';
    onSave({
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      formula: formula.trim(),
      description: description.trim() || `Custom formula: ${formula.trim()}`,
      createdAt: Date.now(),
    });
    setName('');
    setDescription('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-metric-title"
    >
      <div className="w-full max-w-lg liquid-glass-dock rounded-[26px] overflow-hidden my-auto">
        <div className="px-5 py-4 border-b border-white/60 flex items-center justify-between gap-3 bg-white/30">
          <div>
            <h2 id="custom-metric-title" className="text-base font-display font-semibold text-[#111318]">
              Custom Distance
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Write any formula using xᵢ, yᵢ, dx, or adx and test it on your data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-500 hover:text-[#111318] hover:bg-white/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Quick Starters */}
          <div>
            <div className="text-xs font-medium text-slate-600 mb-1.5">
              Starters (tap to load):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_THEOREMS.map((st) => (
                <button
                  key={st.label}
                  type="button"
                  onClick={() => {
                    setName(st.label);
                    setFormula(st.formula);
                    setDescription(st.desc);
                  }}
                  className="px-2.5 py-1 text-xs font-medium bg-white/70 hover:bg-white text-slate-700 rounded-lg border border-white transition-colors"
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Gaussian Theorem"
              className="w-full px-3 py-2 text-sm bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Math Formula
            </label>
            <input
              type="text"
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              placeholder="sum(adx^2)^0.5"
              className="w-full px-3 py-2 text-sm font-mono bg-white/80 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
            />

            {/* Variable Chips */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {QUICK_TOKENS.map((tok) => (
                <button
                  key={tok.label}
                  type="button"
                  onClick={() => setFormula((f) => (f ? `${f} ${tok.insert}` : tok.insert))}
                  className="px-2 py-1 text-[11px] font-mono bg-[#0A66FF]/10 text-[#0A66FF] hover:bg-[#0A66FF]/20 rounded-lg border border-[#0A66FF]/20"
                >
                  {tok.label}
                </button>
              ))}
            </div>

            {/* Live Validation */}
            <div className="mt-2.5">
              {validation.valid ? (
                <div className="flex items-center gap-1.5 text-xs text-[#147A5E]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Valid · Test d([1,2,3], [4,6,3]) ={' '}
                    <strong className="font-mono">{validation.sampleOutput}</strong>
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-rose-700">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{validation.error}</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When does this formula work best?"
              className="w-full px-3 py-2 text-xs bg-white/85 border border-white rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0A66FF]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-white/50">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#111318] rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validation.valid}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A66FF] text-white rounded-xl hover:bg-[#0052D9] disabled:opacity-40 transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Distance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
