/** Persisted user preferences: theme, typography, Ensayo windows visibility. */
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import type { TunerId } from '@/features/tuner/tunings';


export type Theme = 'dark' | 'light' | 'sepia';
export type FontFamily = 'sans' | 'serif' | 'mono';
export type ChordBankPosition = 'right' | 'top';
export type PlayLayout = 'columns' | 'rows' | 'simple';
export type InterfaceMode = 'auto' | 'pc' | 'mobile';

/** Ventanas flotantes del Modo Ensayo (overlay fullscreen). */
export interface PracticeVisibility {
  transport: boolean;
  song: boolean;
  acordes: boolean;
  tabs: boolean;
  audio: boolean;
  metronome: boolean;
  detector: boolean;
  autoscroll: boolean;
  voice: boolean;
  tuner: boolean;
  midi: boolean;
}

export type PracticeWindowId = keyof PracticeVisibility;

export interface SettingsState {
  interfaceMode: InterfaceMode;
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
  practiceVisibility: PracticeVisibility;
  /** Afinación activa del afinador. */
  tunerTuning: TunerId;
}

interface SettingsContextValue extends SettingsState {
  setInterfaceMode: (mode: InterfaceMode) => void;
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
  /** Reemplaza el mapa completo de visibilidad. */
  setPracticeVisibility: (v: PracticeVisibility) => void;
  /** Activa/desactiva una sola ventana de Ensayo. */
  setPracticeWindow: (id: PracticeWindowId, visible: boolean) => void;
  /** Cambia la afinación del afinador. */
  setTunerTuning: (tuning: TunerId) => void;
  resetSettings: () => void;
}

const STORAGE_KEY = 'guitarapp-settings';

const DEFAULT_PRACTICE_VISIBILITY: PracticeVisibility = {
  transport: true,
  song: true,
  acordes: true,
  tabs: true,
  audio: true,
  metronome: true,
  detector: true,
  autoscroll: true,
  voice: true,
  tuner: true,
  midi: true,
};

const DEFAULT_SETTINGS: SettingsState = {
  interfaceMode: 'auto',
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
  practiceVisibility: DEFAULT_PRACTICE_VISIBILITY,
  tunerTuning: 'standard',
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function loadPracticeVisibility(parsed: unknown): PracticeVisibility {
  const pv = (parsed ?? {}) as Partial<PracticeVisibility>;
  return {
    transport: pv.transport !== false,
    song: pv.song !== false,
    acordes: pv.acordes !== false,
    tabs: pv.tabs !== false,
    audio: pv.audio !== false,
    metronome: pv.metronome !== false,
    detector: pv.detector !== false,
    autoscroll: pv.autoscroll !== false,
    voice: pv.voice !== false,
    tuner: pv.tuner !== false,
    midi: pv.midi !== true,
  };
}

function loadSettings(): SettingsState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(stored) as Partial<SettingsState>;
    return {
      interfaceMode: parsed.interfaceMode === 'pc' || parsed.interfaceMode === 'mobile' ? parsed.interfaceMode : 'auto',
      theme: parsed.theme === 'light' || parsed.theme === 'sepia' ? parsed.theme : 'dark',
      fontFamily: parsed.fontFamily === 'serif' || parsed.fontFamily === 'mono' ? parsed.fontFamily : 'sans',
      lyricsFontSize: typeof parsed.lyricsFontSize === 'number'
        ? clamp(parsed.lyricsFontSize, 12, 180) : DEFAULT_SETTINGS.lyricsFontSize,
      tabsFontSize: typeof parsed.tabsFontSize === 'number'
        ? clamp(parsed.tabsFontSize, 10, 48) : DEFAULT_SETTINGS.tabsFontSize,
      showTabs: typeof parsed.showTabs === 'boolean' ? parsed.showTabs : true,
      lineHeight: typeof parsed.lineHeight === 'number'
        ? clamp(parsed.lineHeight, 0.5, 2.5) : DEFAULT_SETTINGS.lineHeight,
      blockSpacing: typeof parsed.blockSpacing === 'number'
        ? clamp(parsed.blockSpacing, -1, 3) : DEFAULT_SETTINGS.blockSpacing,
      chordGap: typeof parsed.chordGap === 'number'
        ? clamp(parsed.chordGap, -1, 1.5) : DEFAULT_SETTINGS.chordGap,
      showChordBank: typeof parsed.showChordBank === 'boolean' ? parsed.showChordBank : true,
      chordBankPosition: parsed.chordBankPosition === 'top' ? 'top' : 'right',
      playLayout: parsed.playLayout === 'rows' || parsed.playLayout === 'simple'
        ? parsed.playLayout : 'columns',
      playShowSpectrum: typeof parsed.playShowSpectrum === 'boolean' ? parsed.playShowSpectrum : true,
      playShowMetronome: typeof parsed.playShowMetronome === 'boolean' ? parsed.playShowMetronome : true,
      playShowAutoScroll: typeof parsed.playShowAutoScroll === 'boolean' ? parsed.playShowAutoScroll : true,
      playShowNav: typeof parsed.playShowNav === 'boolean' ? parsed.playShowNav : true,
      compactToolbar: typeof parsed.compactToolbar === 'boolean' ? parsed.compactToolbar : true,
      practiceVisibility: loadPracticeVisibility(parsed.practiceVisibility),
      tunerTuning: (() => {
        const t = parsed.tunerTuning;
        return t === 'dropD' || t === 'halfStep' || t === 'openG'
          ? (t as TunerId)
          : 'standard';
      })(),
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
    setInterfaceMode: (interfaceMode) => setSettings((c) => ({ ...c, interfaceMode })),
    setTheme: (theme) => setSettings((c) => ({ ...c, theme })),
    setFontFamily: (fontFamily) => setSettings((c) => ({ ...c, fontFamily })),
    setLyricsFontSize: (lyricsFontSize) =>
      setSettings((c) => ({ ...c, lyricsFontSize: clamp(lyricsFontSize, 12, 180) })),
    setTabsFontSize: (tabsFontSize) =>
      setSettings((c) => ({ ...c, tabsFontSize: clamp(tabsFontSize, 10, 48) })),
    setShowTabs: (showTabs) => setSettings((c) => ({ ...c, showTabs })),
    setLineHeight: (lineHeight) =>
      setSettings((c) => ({ ...c, lineHeight: clamp(lineHeight, 0.5, 2.5) })),
    setBlockSpacing: (blockSpacing) =>
      setSettings((c) => ({ ...c, blockSpacing: clamp(blockSpacing, -1, 3) })),
    setChordGap: (chordGap) =>
      setSettings((c) => ({ ...c, chordGap: clamp(chordGap, -1, 1.5) })),
    setShowChordBank: (showChordBank) => setSettings((c) => ({ ...c, showChordBank })),
    setChordBankPosition: (chordBankPosition) => setSettings((c) => ({ ...c, chordBankPosition })),
    setPlayLayout: (playLayout) => setSettings((c) => ({ ...c, playLayout })),
    setPlayShowSpectrum: (playShowSpectrum) => setSettings((c) => ({ ...c, playShowSpectrum })),
    setPlayShowMetronome: (playShowMetronome) => setSettings((c) => ({ ...c, playShowMetronome })),
    setPlayShowAutoScroll: (playShowAutoScroll) => setSettings((c) => ({ ...c, playShowAutoScroll })),
    setPlayShowNav: (playShowNav) => setSettings((c) => ({ ...c, playShowNav })),
    setCompactToolbar: (compactToolbar) => setSettings((c) => ({ ...c, compactToolbar })),
    setPracticeVisibility: (practiceVisibility) =>
      setSettings((c) => ({ ...c, practiceVisibility })),
    setPracticeWindow: (id, visible) =>
      setSettings((c) => ({
        ...c,
        practiceVisibility: { ...c.practiceVisibility, [id]: visible },
      })),
      setTunerTuning: (tunerTuning) =>
        setSettings((c) => ({ ...c, tunerTuning })),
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