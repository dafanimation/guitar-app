/** Persisted user preferences for theme, typography and readable font sizes. */
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'dark' | 'light' | 'sepia';
export type FontFamily = 'sans' | 'serif' | 'mono';
export type ChordBankPosition = 'right' | 'top';
export type PlayLayout = 'columns' | 'rows' | 'simple';

export interface SettingsState {
  theme: Theme;
  fontFamily: FontFamily;
  lyricsFontSize: number;
  tabsFontSize: number;
  showTabs: boolean;
  lineHeight: number;
  blockSpacing: number;
  chordGap: number;
  showChordBank: boolean;
  chordBankPosition: ChordBankPosition;
  playLayout: PlayLayout;
  playShowSpectrum: boolean;
  playShowMetronome: boolean;
  playShowAutoScroll: boolean;
  playShowNav: boolean;
  compactToolbar: boolean;
}

interface SettingsContextValue extends SettingsState {
  setTheme: (theme: Theme) => void;
  setFontFamily: (fontFamily: FontFamily) => void;
  setLyricsFontSize: (size: number) => void;
  setTabsFontSize: (size: number) => void;
  setShowTabs: (showTabs: boolean) => void;
  setLineHeight: (lineHeight: number) => void;
  setBlockSpacing: (blockSpacing: number) => void;
  setChordGap: (chordGap: number) => void;
  setShowChordBank: (showChordBank: boolean) => void;
  setChordBankPosition: (position: ChordBankPosition) => void;
  setPlayLayout: (layout: PlayLayout) => void;
  setPlayShowSpectrum: (show: boolean) => void;
  setPlayShowMetronome: (show: boolean) => void;
  setPlayShowAutoScroll: (show: boolean) => void;
  setPlayShowNav: (show: boolean) => void;
  setCompactToolbar: (compact: boolean) => void;
  resetSettings: () => void;
}

const STORAGE_KEY = 'guitarapp-settings';
const DEFAULT_SETTINGS: SettingsState = {
  theme: 'dark',
  fontFamily: 'sans',
  lyricsFontSize: 20,
  tabsFontSize: 14,
  showTabs: true,
  lineHeight: 1.4,
  blockSpacing: 1,
  chordGap: 0.3,
  showChordBank: true,
  chordBankPosition: 'right',
  playLayout: 'columns',
  playShowSpectrum: true,
  playShowMetronome: true,
  playShowAutoScroll: true,
  playShowNav: true,
  compactToolbar: true,
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function loadSettings(): SettingsState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(stored) as Partial<SettingsState>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'sepia' ? parsed.theme : 'dark',
      fontFamily:
        parsed.fontFamily === 'serif' || parsed.fontFamily === 'mono'
          ? parsed.fontFamily
          : 'sans',
      lyricsFontSize:
        typeof parsed.lyricsFontSize === 'number'
          ? clamp(parsed.lyricsFontSize, 12, 180)
          : DEFAULT_SETTINGS.lyricsFontSize,
      tabsFontSize:
        typeof parsed.tabsFontSize === 'number'
          ? clamp(parsed.tabsFontSize, 10, 48)
          : DEFAULT_SETTINGS.tabsFontSize,
      showTabs: typeof parsed.showTabs === 'boolean' ? parsed.showTabs : true,
      lineHeight:
        typeof parsed.lineHeight === 'number'
          ? clamp(parsed.lineHeight, 0.5, 2.5)
          : DEFAULT_SETTINGS.lineHeight,
      blockSpacing:
        typeof parsed.blockSpacing === 'number'
          ? clamp(parsed.blockSpacing, -1, 3)
          : DEFAULT_SETTINGS.blockSpacing,
      chordGap:
        typeof parsed.chordGap === 'number'
          ? clamp(parsed.chordGap, -1, 1.5)
          : DEFAULT_SETTINGS.chordGap,
      showChordBank:
        typeof parsed.showChordBank === 'boolean' ? parsed.showChordBank : true,
      chordBankPosition:
        parsed.chordBankPosition === 'top' ? 'top' : 'right',
      playLayout:
        parsed.playLayout === 'rows' || parsed.playLayout === 'simple'
          ? parsed.playLayout
          : 'columns',
      playShowSpectrum: typeof parsed.playShowSpectrum === 'boolean' ? parsed.playShowSpectrum : true,
      playShowMetronome: typeof parsed.playShowMetronome === 'boolean' ? parsed.playShowMetronome : true,
      playShowAutoScroll: typeof parsed.playShowAutoScroll === 'boolean' ? parsed.playShowAutoScroll : true,
      playShowNav: typeof parsed.playShowNav === 'boolean' ? parsed.playShowNav : true,
      compactToolbar: typeof parsed.compactToolbar === 'boolean' ? parsed.compactToolbar : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: PropsWithChildren) {
  const [settings, setSettings] = useState<SettingsState>(loadSettings);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));

    const root = document.documentElement;
    const fonts: Record<FontFamily, string> = {
      sans: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
      serif: 'Georgia, "Times New Roman", serif',
      mono: '"Cascadia Mono", "SFMono-Regular", Consolas, monospace',
    };
    const themes: Record<Theme, Record<string, string>> = {
      dark: {
        '--bg-color': '#171717',
        '--surface-color': '#1c1c1a',
        '--surface-muted': '#20201e',
        '--text-color': '#f5f5f4',
        '--muted-text': '#b8b4af',
        '--border-color': '#44403c',
        '--accent-color': '#60a5fa',
      },
      light: {
        '--bg-color': '#f7f7f5',
        '--surface-color': '#ffffff',
        '--surface-muted': '#efefec',
        '--text-color': '#292524',
        '--muted-text': '#57534e',
        '--border-color': '#d6d3d1',
        '--accent-color': '#2563eb',
      },
      sepia: {
        '--bg-color': '#f3ead2',
        '--surface-color': '#eadcc0',
        '--surface-muted': '#dfcfaa',
        '--text-color': '#3f3426',
        '--muted-text': '#75634b',
        '--border-color': '#cbbd9a',
        '--accent-color': '#8a5a44',
      },
    };

    root.dataset.theme = settings.theme;
    Object.entries(themes[settings.theme]).forEach(([property, value]) => {
      root.style.setProperty(property, value);
    });
    root.style.setProperty('--font-family-base', fonts[settings.fontFamily]);
    root.style.setProperty('--font-size-lyrics', `${settings.lyricsFontSize}px`);
    root.style.setProperty('--font-size-tabs', `${settings.tabsFontSize}px`);
    root.style.setProperty('--line-height-lyrics', `${settings.lineHeight}`);
    root.style.setProperty('--block-spacing', `${settings.blockSpacing}`);
    root.style.setProperty('--chord-gap', `${settings.chordGap}`);
  }, [settings]);

  const value = useMemo<SettingsContextValue>(() => ({
    ...settings,
    setTheme: (theme) => setSettings((current) => ({ ...current, theme })),
    setFontFamily: (fontFamily) => setSettings((current) => ({ ...current, fontFamily })),
    setLyricsFontSize: (lyricsFontSize) =>
      setSettings((current) => ({
        ...current,
        lyricsFontSize: clamp(lyricsFontSize, 12, 180),
      })),
    setTabsFontSize: (tabsFontSize) =>
      setSettings((current) => ({
        ...current,
        tabsFontSize: clamp(tabsFontSize, 10, 48),
      })),
    setShowTabs: (showTabs) => setSettings((current) => ({ ...current, showTabs })),
    setLineHeight: (lineHeight) =>
      setSettings((current) => ({ ...current, lineHeight: clamp(lineHeight, 0.5, 2.5) })),
    setBlockSpacing: (blockSpacing) =>
      setSettings((current) => ({ ...current, blockSpacing: clamp(blockSpacing, -1, 3) })),
    setChordGap: (chordGap) =>
      setSettings((current) => ({ ...current, chordGap: clamp(chordGap, -1, 1.5) })),
    setShowChordBank: (showChordBank) =>
      setSettings((current) => ({ ...current, showChordBank })),
    setChordBankPosition: (chordBankPosition) =>
      setSettings((current) => ({ ...current, chordBankPosition })),
    setPlayLayout: (playLayout) =>
      setSettings((current) => ({ ...current, playLayout })),
    setPlayShowSpectrum: (playShowSpectrum) =>
      setSettings((current) => ({ ...current, playShowSpectrum })),
    setPlayShowMetronome: (playShowMetronome) =>
      setSettings((current) => ({ ...current, playShowMetronome })),
    setPlayShowAutoScroll: (playShowAutoScroll) =>
      setSettings((current) => ({ ...current, playShowAutoScroll })),
    setPlayShowNav: (playShowNav) =>
      setSettings((current) => ({ ...current, playShowNav })),
    setCompactToolbar: (compactToolbar) =>
      setSettings((current) => ({ ...current, compactToolbar })),
    resetSettings: () => setSettings(DEFAULT_SETTINGS),
  }), [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used within SettingsProvider');
  return context;
}
