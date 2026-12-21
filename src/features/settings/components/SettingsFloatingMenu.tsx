/** Responsive floating settings drawer: appearance, Play and Ensayo windows. */
import { useEffect, useRef, useState } from 'react';
import { TUNINGS, TUNING_ORDER, type TunerId } from '@/features/tuner/tunings';

import {
  useSettings,
  type ChordBankPosition,
  type FontFamily,
  type InterfaceMode,
  type Theme,
  type PlayLayout,
  type PracticeWindowId,
} from '@/features/settings/SettingsContext';

const WINDOW_LABELS: Array<[PracticeWindowId, string]> = [
  ['transport', 'Transport'],
  ['song', 'Canción'],
  ['acordes', 'Acordes'],
  ['tabs', 'Tablaturas'],
  ['audio', 'Audio y grabación'],
  ['metronome', 'Metrónomo'],
  ['detector', 'Detector de acordes'],
  ['autoscroll', 'Auto-scroll'],
  ['voice', 'Voz'],
  ['tuner', 'Afinador'],
  ['midi', 'MIDI (backing track)'],
];

export function SettingsFloatingMenu() {
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const {
    interfaceMode, theme, fontFamily,
    lyricsFontSize, tabsFontSize, lineHeight,
    showTabs, blockSpacing, chordGap,
    showChordBank, chordBankPosition,
    playLayout, playShowSpectrum, playShowMetronome,
    playShowAutoScroll, playShowNav, compactToolbar,
    practiceVisibility, tunerTuning,
    setTunerTuning,
    setTheme, setInterfaceMode, setFontFamily,
    setLyricsFontSize, setTabsFontSize, setLineHeight,
    setShowTabs, setBlockSpacing, setChordGap,
    setShowChordBank, setChordBankPosition,
    setPlayLayout, setPlayShowSpectrum, setPlayShowMetronome,
    setPlayShowAutoScroll, setPlayShowNav, setCompactToolbar,
    setPracticeWindow,
    resetSettings,
  } = useSettings();

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  // Permite abrir el panel desde el overlay de Ensayo (botón ⚙️ en cabecera).
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener('open-settings', handler);
    return () => window.removeEventListener('open-settings', handler);
  }, []);

  const themes: Array<{ value: Theme; label: string }> = [
    { value: 'dark', label: 'Oscuro' },
    { value: 'light', label: 'Claro' },
    { value: 'sepia', label: 'Sepia' },
  ];
  const fonts: Array<{ value: FontFamily; label: string }> = [
    { value: 'sans', label: 'Sans-serif' },
    { value: 'serif', label: 'Serif' },
    { value: 'mono', label: 'Monoespaciada' },
  ];

  return (
    <>
      <button
        type="button"
        className="settings-fab"
        onClick={() => setOpen(true)}
        aria-label="Abrir configuración"
        aria-expanded={open}
      >
        ⚙️
      </button>

      {open && (
        <div className="settings-overlay" role="presentation" onMouseDown={() => setOpen(false)}>
          <aside
            className="settings-drawer max-h-screen overflow-y-auto pb-24"
            role="dialog"
            aria-modal="true"
            aria-label="Configuración de lectura"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="settings-drawer-header">
              <div>
                <p className="eyebrow">Preferencias</p>
                <h2>Configuración</h2>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className="settings-close"
                onClick={() => setOpen(false)}
                aria-label="Cerrar configuración"
              >
                ×
              </button>
            </div>

            <fieldset className="settings-group">
              <legend>Tema</legend>
              <div className="theme-options">
                {themes.map((option) => (
                  <button
                    type="button"
                    className={theme === option.value ? 'settings-option active' : 'settings-option'}
                    onClick={() => setTheme(option.value)}
                    aria-pressed={theme === option.value}
                    key={option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="settings-field">
              <span>Modo de interfaz</span>
              <select value={interfaceMode} onChange={(event) => setInterfaceMode(event.target.value as InterfaceMode)}>
                <option value="auto">Automático</option>
                <option value="pc">PC</option>
                <option value="mobile">Móvil</option>
              </select>
            </label>

            <div className="settings-section-title">Tipografía y espaciado</div>
            <label className="settings-field">
              <span>Tipografía</span>
              <select
                value={fontFamily}
                onChange={(event) => setFontFamily(event.target.value as FontFamily)}
              >
                {fonts.map((option) => (
                  <option value={option.value} key={option.value}>{option.label}</option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span>Tamaño de letra <strong>{lyricsFontSize}px</strong></span>
              <input
                type="range" min={12} max={180} step={1}
                value={lyricsFontSize}
                onChange={(event) => setLyricsFontSize(Number(event.target.value))}
              />
            </label>

            <label className="settings-field">
              <span>Tamaño de tablatura <strong>{tabsFontSize}px</strong></span>
              <input
                type="range" min={10} max={48} step={1}
                value={tabsFontSize}
                onChange={(event) => setTabsFontSize(Number(event.target.value))}
              />
            </label>

            <label className="settings-field">
              <span>Interlineado interno <strong>{lineHeight.toFixed(2)}</strong></span>
              <input
                type="range" min={0.5} max={2.5} step={0.05}
                value={lineHeight}
                onChange={(event) => setLineHeight(Number(event.target.value))}
              />
            </label>

            <label className="settings-field settings-switch-row">
              <span>Mostrar tablaturas</span>
              <input
                type="checkbox"
                checked={showTabs}
                onChange={(event) => setShowTabs(event.target.checked)}
                role="switch"
              />
            </label>

            <p className="settings-tabs-note">Las canciones sin tablaturas ocultarán esta columna automáticamente.</p>

            <label className="settings-field">
              <span>Espaciado entre bloques <strong>{blockSpacing.toFixed(1)}</strong></span>
              <input
                type="range" min={-1} max={3} step={0.05}
                value={blockSpacing}
                onChange={(event) => setBlockSpacing(Number(event.target.value))}
              />
            </label>

            <label className="settings-field">
              <span>Espacio acorde-letra <strong>{chordGap.toFixed(1)}</strong></span>
              <input
                type="range" min={-1} max={1.5} step={0.05}
                value={chordGap}
                onChange={(event) => setChordGap(Number(event.target.value))}
              />
            </label>

            <div className="settings-section-title">Ventanas flotantes / Banco de acordes</div>
            <label className="settings-field settings-switch-row">
              <span>Mostrar banco de acordes</span>
              <input
                type="checkbox"
                checked={showChordBank}
                onChange={(event) => setShowChordBank(event.target.checked)}
                role="switch"
              />
            </label>

            <label className="settings-field">
              <span>Posición del banco de acordes</span>
              <select
                value={chordBankPosition}
                onChange={(event) => setChordBankPosition(event.target.value as ChordBankPosition)}
              >
                <option value="right">Derecha</option>
                <option value="top">Arriba</option>
              </select>
            </label>

            <fieldset className="settings-group">
              <legend>Ventana Modo Play</legend>
              <label className="settings-field">
                <span>Disposición</span>
                <select value={playLayout} onChange={(event) => setPlayLayout(event.target.value as PlayLayout)}>
                  <option value="columns">Columnas</option>
                  <option value="rows">Filas</option>
                  <option value="simple">Modo simple</option>
                </select>
              </label>
              <label className="settings-field settings-switch-row"><span>Espectro</span><input type="checkbox" checked={playShowSpectrum} onChange={(event) => setPlayShowSpectrum(event.target.checked)} role="switch" /></label>
              <label className="settings-field settings-switch-row"><span>Metrónomo</span><input type="checkbox" checked={playShowMetronome} onChange={(event) => setPlayShowMetronome(event.target.checked)} role="switch" /></label>
              <label className="settings-field settings-switch-row"><span>Auto-scroll</span><input type="checkbox" checked={playShowAutoScroll} onChange={(event) => setPlayShowAutoScroll(event.target.checked)} role="switch" /></label>
              <label className="settings-field settings-switch-row"><span>Navegación de línea</span><input type="checkbox" checked={playShowNav} onChange={(event) => setPlayShowNav(event.target.checked)} role="switch" /></label>
              <label className="settings-field settings-switch-row"><span>Barra compacta con iconos</span><input type="checkbox" checked={compactToolbar} onChange={(event) => setCompactToolbar(event.target.checked)} role="switch" /></label>
            </fieldset>

            {/* ── NUEVA SECCIÓN: Ventanas de Ensayo ─────────────────── */}
            <fieldset className="settings-group">
              <legend>Ventanas de Ensayo</legend>
              <p className="settings-tabs-note">Elige qué ventanas flotantes se muestran en el espacio de ensayo.</p>
              {WINDOW_LABELS.map(([id, label]) => (
                <label key={id} className="settings-field settings-switch-row">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={practiceVisibility[id]}
                    onChange={(event) => setPracticeWindow(id, event.target.checked)}
                    role="switch"
                  />
                </label>
              ))}
              <label className="settings-field">
                <span>Afinación del guitarra</span>
                <select
                  value={tunerTuning}
                  onChange={(event) => setTunerTuning(event.target.value as TunerId)}
                >
                  {TUNING_ORDER.map((id) => (
                    <option key={id} value={id}>{TUNINGS[id].label}</option>
                  ))}
                </select>
              </label>
            </fieldset>

            <button type="button" className="settings-reset" onClick={resetSettings}>
              Restablecer valores por defecto
            </button>
          </aside>
        </div>
      )}
    </>
  );
}