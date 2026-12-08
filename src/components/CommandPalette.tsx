import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, CornerDownLeft, Search } from 'lucide-react';

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  /** Extra words that should match the search, e.g. "L1" for Manhattan. */
  keywords?: string;
  /** Short text on the right, e.g. a shortcut or current value. */
  hint?: string;
  icon?: React.ReactNode;
  /** Shows a check mark: this option is the current one. */
  selected?: boolean;
  onRun: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: CommandItem[];
}

/**
 * Score a command against the query. Prefix and word-start matches rank
 * highest, then substrings, then loose in-order (subsequence) matches.
 * Returns -1 for no match.
 */
function scoreCommand(cmd: CommandItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const label = cmd.label.toLowerCase();
  const hay = `${label} ${cmd.group.toLowerCase()} ${(cmd.keywords ?? '').toLowerCase()}`;

  const terms = q.split(/\s+/);
  let total = 0;
  for (const t of terms) {
    if (label.startsWith(t)) total += 100;
    else if (new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(hay)) total += 60;
    else if (hay.includes(t)) total += 30;
    else {
      // subsequence match against the label only
      let i = 0;
      for (const ch of label) if (ch === t[i]) i++;
      if (i < t.length) return -1;
      total += 10;
    }
  }
  return total - label.length * 0.1;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, commands }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const listId = useId();

  const results = useMemo(() => {
    if (!query.trim()) return commands;
    return commands
      .map((c, idx) => ({ c, idx, s: scoreCommand(c, query) }))
      .filter((r) => r.s >= 0)
      .sort((a, b) => b.s - a.s || a.idx - b.idx)
      .map((r) => r.c);
  }, [commands, query]);

  // Group in first-seen order when browsing; a flat ranked list while searching.
  const sections = useMemo(() => {
    if (query.trim()) return [{ group: 'Results', items: results }];
    const map = new Map<string, CommandItem[]>();
    for (const c of results) {
      if (!map.has(c.group)) map.set(c.group, []);
      map.get(c.group)!.push(c);
    }
    return Array.from(map, ([group, items]) => ({ group, items }));
  }, [results, query]);

  // Focus synchronously on open so keys typed straight after ⌘K are not lost.
  useLayoutEffect(() => {
    if (!isOpen) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActiveIndex(0);
    inputRef.current?.focus();
    return () => {
      restoreFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => setActiveIndex(0), [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  const run = (cmd: CommandItem | undefined) => {
    if (!cmd) return;
    onClose();
    cmd.onRun();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = results.length;
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      if (n) setActiveIndex((i) => (i + 1) % n);
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      if (n) setActiveIndex((i) => (i - 1 + n) % n);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(Math.max(0, n - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      // keep focus inside the palette
      e.preventDefault();
    }
  };

  let flatIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh] bg-[#141413]/25 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl liquid-glass-dock rounded-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line">
          <Search className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or jump to…"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[activeIndex] ? `${listId}-${activeIndex}` : undefined}
            aria-autocomplete="list"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-[#141413] placeholder:text-slate-400 outline-none focus-visible:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 h-5 text-[10px] font-mono text-slate-500 border border-line rounded bg-paper">
            esc
          </kbd>
        </div>

        <div ref={listRef} id={listId} role="listbox" aria-label="Commands" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-3 py-10 text-center text-sm text-slate-500">
              No matches for “{query}”.
            </div>
          ) : (
            sections.map((section) => (
              <div key={section.group} role="group" aria-label={section.group} className="mb-1 last:mb-0">
                <div className="px-3 pt-2 pb-1 text-[11px] font-medium text-slate-500">
                  {section.group}
                </div>
                {section.items.map((cmd) => {
                  flatIndex += 1;
                  const idx = flatIndex;
                  const isActive = idx === activeIndex;
                  return (
                    <div
                      key={cmd.id}
                      id={`${listId}-${idx}`}
                      data-index={idx}
                      role="option"
                      aria-selected={isActive}
                      onMouseMove={() => activeIndex !== idx && setActiveIndex(idx)}
                      onClick={() => run(cmd)}
                      className={`flex items-center gap-3 px-3 h-10 rounded-lg cursor-pointer text-sm transition-colors ${
                        isActive ? 'bg-accent/10 text-[#141413]' : 'text-slate-700'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 shrink-0 flex items-center justify-center ${
                          isActive ? 'text-accent' : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      >
                        {cmd.icon}
                      </span>
                      <span className="flex-1 min-w-0 truncate">
                        {cmd.label}
                        {query.trim() && (
                          <span className="ml-2 text-xs text-slate-400">{cmd.group}</span>
                        )}
                      </span>
                      {cmd.selected && <Check className="w-4 h-4 text-accent shrink-0" aria-label="Current" />}
                      {cmd.hint && (
                        <span className="text-xs font-mono text-slate-400 shrink-0">{cmd.hint}</span>
                      )}
                      {isActive && (
                        <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="hidden sm:flex items-center gap-4 px-4 h-9 border-t border-line bg-paper text-[11px] text-slate-500">
          <span>
            <kbd className="font-mono">↑↓</kbd> to move
          </span>
          <span>
            <kbd className="font-mono">↵</kbd> to run
          </span>
          <span>
            <kbd className="font-mono">esc</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
};

/** Opens on ⌘K / Ctrl+K anywhere, and on "/" when not typing in a field. */
export function useCommandPaletteShortcut(open: () => void, toggle: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggle();
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const t = e.target as HTMLElement | null;
        const typing =
          t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
        if (!typing) {
          e.preventDefault();
          open();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, toggle]);
}
