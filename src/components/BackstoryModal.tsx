import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BackstoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGetStarted: () => void;
}

export const BackstoryModal: React.FC<BackstoryModalProps> = ({
  isOpen,
  onClose,
  onGetStarted,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backstory-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-[28px] liquid-glass-dock p-6 sm:p-8 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">About Distance Match</div>
            <h2
              id="backstory-title"
              className="text-xl sm:text-2xl font-display font-medium text-[#141413] tracking-tight"
            >
              Why I Built This
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full liquid-glass-inset text-slate-600 hover:text-[#141413] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5 text-sm sm:text-[15px] text-slate-700 leading-relaxed liquid-glass-inset rounded-2xl p-4 sm:p-5">
          <p>
            This idea came to me when I was in <strong>Dr. Munaf&apos;s machine learning class</strong>. We all had one problem which he assigned to us, which was to find the best distance for problems.
          </p>
          <p>
            Instead of all the students going home and applying different problems, different distances, different k&apos;s, etc., I thought, why not just have it all at one place instead of trying it out manually?
          </p>
          <p>
            So, this is why I created this website where students don&apos;t have to go and do it again and again. Instead, they can just put the dataset in one place, and then the site does everything for you.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 liquid-glass-inset rounded-full hover:bg-white/60 transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onGetStarted();
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-[#C6613F] hover:bg-[#B5552F] rounded-full transition-colors shadow-xs"
          >
            Add Dataset
          </button>
        </div>
      </div>
    </div>
  );
};
