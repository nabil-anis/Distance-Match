import React from 'react';

interface FiberDataFlowProps {
  sourceLabel: string;
  engineLabel: string;
  outputLabel: string;
  isTransferring?: boolean;
  isReady?: boolean;
}

export const FiberDataFlow: React.FC<FiberDataFlowProps> = ({
  sourceLabel,
  engineLabel,
  outputLabel,
  isTransferring = false,
  isReady = false,
}) => {
  return (
    <div className="liquid-glass rounded-2xl px-4 py-3 sm:px-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
        <div className="min-w-0 sm:max-w-[30%]">
          <div className="text-[11px] text-slate-500">Data</div>
          <div className="text-xs font-semibold text-[#141413] truncate">{sourceLabel}</div>
        </div>

        <div className="flex-1 px-1">
          <div className="fiber-strand w-full">
            <div className={`fiber-beam ${isTransferring ? 'fiber-beam-active' : ''}`} />
          </div>
        </div>

        <div className="min-w-0 sm:max-w-[30%]">
          <div className="text-[11px] text-slate-500">Metric</div>
          <div className="text-xs font-mono font-medium text-[#141413] truncate">{engineLabel}</div>
        </div>

        <div className="flex-1 px-1">
          <div className="fiber-strand w-full">
            <div
              className={`fiber-beam ${isTransferring ? 'fiber-beam-active' : ''}`}
              style={{ animationDelay: '0.5s' }}
            />
          </div>
        </div>

        <div className="min-w-0 sm:max-w-[30%] sm:text-right">
          <div className="text-[11px] text-slate-500">Result</div>
          <div
            className={`text-xs font-semibold truncate ${
              isReady ? 'text-accent-deep' : 'text-slate-600'
            }`}
          >
            {outputLabel}
          </div>
        </div>
      </div>
    </div>
  );
};
