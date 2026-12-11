/** Persisted user preferences for theme, typography and readable font sizes. */
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'dark' | 'light' | 'sepia';
export type FontFamily = 'sans' | 'serif' | 'mono';
export type ChordBankPosition = 'right' | 'top';

export interface SettingsState {
  theme: Theme;
  fontFamily: FontFamily;
  lyricsFontSize: number;
  tabsFontSize: number;
  showTabs: boolean;
  lineHeight: number;
  showChordBank: boolean;
  chordBankPosition: ChordBankPosition;
}

interface SettingsContextValue extends SettingsState {
  setTheme: (theme: Theme) => void;
  setFontFamily: (fontFamily: FontFamily) => void;
  setLyricsFontSize: (size: number) => void;
  setTabsFontSize: (size: number) => void;
  setShowTabs: (showTabs: boolean) => void;
  setLineHeight: (lineHeight: number) => void;
  setShowChordBank: (showChordBank: boolean) => void;
  setChordBankPosition: (position: ChordBankPosition) => void;
  resetSettings: () => void;
}

const STORAGE_KEY = 'guitarapp-settings';
const DEFAULT_SETTINGS: SettingsState = {
  theme: 'dark',
  fontFamily: 'sans',
  lyricsFontSize: 20,
  tabsFontSize: 14,
  showTabs: true,
  lineHeight: 1.5,
  showChordBank: true,
  chordBankPosition: 'right',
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
          ? clamp(parsed.lyricsFontSize, 12, 64)
          : DEFAULT_SETTINGS.lyricsFontSize,
      tabsFontSize:
        typeof parsed.tabsFontSize === 'number'
          ? clamp(parsed.tabsFontSize, 10, 32)
          : DEFAULT_SETTINGS.tabsFontSize,
      showTabs: typeof parsed.showTabs === 'boolean' ? parsed.showTabs : true,
      lineHeight:
        typeof parsed.lineHeight === 'number'
          ? clamp(parsed.lineHeight, 1.2, 2.5)
          : DEFAULT_SETTINGS.lineHeight,
      showChordBank:
        typeof parsed.showChordBank === 'boolean' ? parsed.showChordBank : true,
      chordBankPosition:
        parsed.chordBankPosition === 'top' ? 'top' : 'right',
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
      },
      light: {
        '--bg-color': '#f7f7f5',
        '--surface-color': '#ffffff',
        '--surface-muted': '#efefec',
        '--text-color': '#292524',
        '--muted-text': '#57534e',
        '--border-color': '#d6d3d1',
      },
      sepia: {
        '--bg-color': '#f3ead2',
        '--surface-color': '#eadcc0',
        '--surface-muted': '#dfcfaa',
        '--text-color': '#3f3426',
        '--muted-text': '#75634b',
        '--border-color': '#cbbd9a',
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
  }, [settings]);

  const value = useMemo<SettingsContextValue>(() => ({
    ...settings,
    setTheme: (theme) => setSettings((current) => ({ ...current, theme })),
    setFontFamily: (fontFamily) => setSettings((current) => ({ ...current, fontFamily })),
    setLyricsFontSize: (lyricsFontSize) =>
      setSettings((current) => ({
        ...current,
        lyricsFontSize: clamp(lyricsFontSize, 12, 64),
      })),
    setTabsFontSize: (tabsFontSize) =>
      setSettings((current) => ({
        ...current,
        tabsFontSize: clamp(tabsFontSize, 10, 32),
      })),
    setShowTabs: (showTabs) => setSettings((current) => ({ ...current, showTabs })),
    setLineHeight: (lineHeight) =>
      setSettings((current) => ({ ...current, lineHeight: clamp(lineHeight, 1.2, 2.5) })),
    setShowChordBank: (showChordBank) =>
      setSettings((current) => ({ ...current, showChordBank })),
    setChordBankPosition: (chordBankPosition) =>
      setSettings((current) => ({ ...current, chordBankPosition })),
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
