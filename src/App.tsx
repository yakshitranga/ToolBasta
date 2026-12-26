import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BrainCircuit,
  Calculator,
  FilePlus2,
  FileText,
  Film,
  Image,
  Presentation,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CategoryId, FontScale, ThemeMode, ToolComponentProps } from './types';
import {
  getEssentialTools,
  getToolById,
  getToolsByCategory,
  searchTools,
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
} from './registry';
import { Header } from './components/Header';
import { OfflineBanner } from './components/OfflineBanner';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  FileText,
  FilePlus2,
  Presentation,
  Image,
  Film,
  AudioLines,
  BrainCircuit,
  Calculator,
};

const CATEGORY_BADGE_BG: Record<CategoryId, string> = {
  pdf: 'bg-[#f7e48b]',
  'to-pdf': 'bg-[#c7e9f1]',
  images: 'bg-[#ffd6e0]',
  office: 'bg-[#ffe0cc]',
  video: 'bg-[#e2d9f3]',
  audio: 'bg-[#d1fae5]',
  smart: 'bg-[#fef3c7]',
  daily: 'bg-[#fde68a]',
};

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('tb-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage block
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getInitialFontScale(): FontScale {
  try {
    const saved = Number(localStorage.getItem('tb-font-scale'));
    if (saved === 1 || saved === 2 || saved === 3) return saved;
  } catch {
    // ignore storage block
  }
  return 1;
}

const FONT_SIZES: Record<FontScale, string> = {
  1: '18px',
  2: '21px',
  3: '24px',
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [fontScale, setFontScale] = useState<FontScale>(getInitialFontScale);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | null>(null);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#1e2a24' : '#faf6ec');
    try {
      localStorage.setItem('tb-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty('--tb-font-size', FONT_SIZES[fontScale]);
    try {
      localStorage.setItem('tb-font-scale', String(fontScale));
    } catch {
      // ignore
    }
  }, [fontScale]);

  useEffect(() => {
    const syncFromHash = () => {
      const h = window.location.hash.replace(/^#/, '');
      if (h.startsWith('tool/')) {
        const id = h.slice(5);
        const found = getToolById(id);
        if (found) {
          setActiveToolId(id);
          setActiveCategory(found.category);
          return;
        }
      } else if (h.startsWith('cat/')) {
        const cat = h.slice(4) as CategoryId;
        if (TOOL_CATEGORIES.some((c) => c.id === cat)) {
          setActiveCategory(cat);
          setActiveToolId(null);
          return;
        }
      }
      setActiveToolId(null);
      setActiveCategory(null);
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const openTool = (id: string) => {
    const t = getToolById(id);
    if (!t) return;
    setActiveToolId(id);
    setActiveCategory(t.category);
    setQuery('');
    window.location.hash = `tool/${id}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openCategory = (cat: CategoryId) => {
    setActiveCategory(cat);
    setActiveToolId(null);
    setQuery('');
    window.location.hash = `cat/${cat}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goHome = () => {
    setActiveToolId(null);
    setActiveCategory(null);
    setQuery('');
    window.location.hash = '';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const activeToolEntry = useMemo(() => (activeToolId ? getToolById(activeToolId) : undefined), [activeToolId]);

  const LazyTool = useMemo(() => {
    if (!activeToolEntry) return null;
    return React.lazy(activeToolEntry.loader) as React.LazyExoticComponent<React.ComponentType<ToolComponentProps>>;
  }, [activeToolEntry]);

  const searchResults = useMemo(() => searchTools(query), [query]);
  const essentialTools = useMemo(() => getEssentialTools(), []);
  const categoryObj = activeCategory ? TOOL_CATEGORIES.find((c) => c.id === activeCategory) : undefined;
  const categoryTools = useMemo(() => (activeCategory ? getToolsByCategory(activeCategory) : []), [activeCategory]);

  return (
    <div className="min-h-dvh flex flex-col">
      <Header
        theme={theme}
        fontScale={fontScale}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onCycleFontScale={() => setFontScale((s) => (s === 3 ? 1 : ((s + 1) as FontScale)))}
        onGoHome={goHome}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7">
        {activeToolEntry && LazyTool ? (
          <div key={activeToolEntry.id} className="space-y-5 animate-tb-enter">
            <button
              type="button"
              onClick={() => (activeCategory ? openCategory(activeCategory) : goHome())}
              className="sketch-btn"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              {categoryObj?.shortLabel ?? 'Home'}
            </button>
            <Suspense
              fallback={
                <div className="sketch-card p-8 text-center font-bold">
                  Loading...
                </div>
              }
            >
              <LazyTool onOpenTool={openTool} />
            </Suspense>
          </div>
        ) : (
          <div className="space-y-7">
            {/* Simple top search + privacy promise */}
            <section className="max-w-xl mx-auto space-y-3">
              <div className="relative">
                <label htmlFor="tb-search" className="sr-only">
                  Search tools
                </label>
                <Search
                  className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--tb-ink-muted)] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="tb-search"
                  type="text"
                  inputMode="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search any tool..."
                  className="sketch-input sketch-search-input py-3 text-lg"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg border-0 bg-transparent text-[var(--tb-ink)] cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-sm font-bold text-[var(--tb-success)] m-0">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Your files never leave your device</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums whitespace-nowrap">{TOOL_REGISTRY.length} tools</span>
              </p>
            </section>

            {query.trim() ? (
              <section key="search" aria-label="Search results" className="space-y-4 animate-tb-enter">
                {searchResults.length === 0 ? (
                  <div className="sketch-card p-8 text-center space-y-3">
                    <p className="m-0 font-bold">No matching tool found</p>
                    <button type="button" onClick={() => setQuery('')} className="sketch-btn sketch-btn-primary">
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {searchResults.map((tool, idx) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => openTool(tool.id)}
                        style={{ '--tb-i': Math.min(idx, 10) } as React.CSSProperties}
                        className="sketch-card sketch-card-interactive animate-tb-stagger text-left p-4 cursor-pointer flex items-center justify-between gap-3 min-h-[72px]"
                      >
                        <div className="min-w-0">
                          <span className="block font-sketch text-2xl font-bold leading-tight">{tool.title}</span>
                          {tool.summary && (
                            <span className="block text-sm text-[var(--tb-ink-muted)] leading-snug mt-0.5 line-clamp-1">
                              {tool.summary}
                            </span>
                          )}
                        </div>
                        <ArrowRight className="w-5 h-5 shrink-0 text-[var(--tb-accent)]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : activeCategory && categoryObj ? (
              <section key={categoryObj.id} aria-label={categoryObj.label} className="space-y-5 animate-tb-enter">
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={goHome} className="sketch-btn">
                    <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                    Home
                  </button>
                  <div className="min-w-0">
                    <h1 className="text-4xl font-bold m-0 leading-tight">{categoryObj.label}</h1>
                    {categoryObj.description && (
                      <p className="m-0 text-sm text-[var(--tb-ink-muted)]">{categoryObj.description}</p>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {categoryTools.map((tool, idx) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => openTool(tool.id)}
                      style={{ '--tb-i': Math.min(idx, 10) } as React.CSSProperties}
                      className="sketch-card sketch-card-interactive animate-tb-stagger text-left p-4 cursor-pointer flex items-center justify-between gap-3 min-h-[82px]"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="block font-sketch text-2xl font-bold leading-tight">{tool.title}</span>
                        {tool.summary && (
                          <span className="block text-sm text-[var(--tb-ink-muted)] leading-snug">{tool.summary}</span>
                        )}
                      </div>
                      <ArrowRight className="w-5 h-5 shrink-0 text-[var(--tb-accent)]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <div key="home" className="space-y-9 animate-tb-enter">
                {/* 1. Balanced 4x2 (desktop) / 2x4 (mobile) direct access to top tools */}
                <section aria-labelledby="tb-essentials-heading" className="space-y-3.5">
                  <h2 id="tb-essentials-heading" className="text-3xl font-bold m-0 leading-tight">
                    Most used
                  </h2>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {essentialTools.map((tool, idx) => {
                      const cat = TOOL_CATEGORIES.find((c) => c.id === tool.category);
                      const Icon = ICON_MAP[cat?.iconName ?? 'FileText'] ?? FileText;
                      const badgeBg = CATEGORY_BADGE_BG[tool.category] ?? 'bg-[var(--tb-paper-soft)]';
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => openTool(tool.id)}
                          style={{ '--tb-i': Math.min(idx, 10) } as React.CSSProperties}
                          className="sketch-card sketch-card-interactive animate-tb-stagger text-left p-4 cursor-pointer flex flex-col items-start gap-2.5 min-h-[108px]"
                        >
                          <div className="w-full flex items-center justify-between gap-2">
                            <span
                              className={`tb-icon-badge w-10 h-10 rounded-xl border-2 border-[var(--tb-border)] flex items-center justify-center shrink-0 ${badgeBg}`}
                              aria-hidden="true"
                            >
                              <Icon className="w-5 h-5 text-[#22262b]" aria-hidden={true} />
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0 text-[var(--tb-ink-muted)]" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <span className="block font-sketch text-xl sm:text-[1.4rem] font-bold leading-tight">
                              {tool.title}
                            </span>
                            {cat && (
                              <span className="block text-xs font-bold text-[var(--tb-ink-muted)] mt-0.5">
                                {cat.shortLabel}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Symmetric 4x2 rich sketchbook category cards */}
                <section aria-labelledby="tb-categories-heading" className="space-y-3.5">
                  <h2 id="tb-categories-heading" className="text-3xl font-bold m-0 leading-tight">
                    Browse all categories
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {TOOL_CATEGORIES.map((cat, idx) => {
                      const Icon = ICON_MAP[cat.iconName] ?? FileText;
                      const badgeBg = CATEGORY_BADGE_BG[cat.id] ?? 'bg-[var(--tb-paper-soft)]';
                      const count = getToolsByCategory(cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => openCategory(cat.id)}
                          style={{ '--tb-i': Math.min(idx + 3, 14) } as React.CSSProperties}
                          className="sketch-card sketch-card-interactive animate-tb-stagger text-left p-4 cursor-pointer flex flex-col justify-between gap-2.5 min-h-[112px]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`tb-icon-badge w-11 h-11 rounded-xl border-2 border-[var(--tb-border)] flex items-center justify-center shrink-0 ${badgeBg}`}
                                aria-hidden="true"
                              >
                                <Icon className="w-5 h-5 text-[#22262b]" aria-hidden={true} />
                              </span>
                              <div className="min-w-0">
                                <span className="block font-sketch text-2xl font-bold leading-tight truncate">
                                  {cat.label}
                                </span>
                                <span className="block text-xs font-bold text-[var(--tb-ink-muted)] tabular-nums">
                                  {count} {count === 1 ? 'tool' : 'tools'}
                                </span>
                              </div>
                            </div>
                            <ArrowRight className="w-5 h-5 shrink-0 text-[var(--tb-accent)] mt-1" aria-hidden="true" />
                          </div>
                          <span className="block text-sm text-[var(--tb-ink-muted)] leading-snug">
                            {cat.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      <OfflineBanner />
    </div>
  );
}
