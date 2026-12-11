/** Responsive floating settings drawer for app appearance preferences. */
import { useEffect, useRef, useState } from 'react';
import {
  useSettings,
  type ChordBankPosition,
  type FontFamily,
  type Theme,
} from '@/features/settings/SettingsContext';

export function SettingsFloatingMenu() {
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const {
    theme,
    fontFamily,
    lyricsFontSize,
    tabsFontSize,
    showTabs,
    lineHeight,
    showChordBank,
    chordBankPosition,
    setTheme,
    setFontFamily,
    setLyricsFontSize,
    setTabsFontSize,
    setShowTabs,
    setLineHeight,
    setShowChordBank,
    setChordBankPosition,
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
            className="settings-drawer"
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
                type="range"
                min={12}
                max={64}
                value={lyricsFontSize}
                onChange={(event) => setLyricsFontSize(Number(event.target.value))}
              />
            </label>

            <label className="settings-field">
              <span>Tamaño de tablatura <strong>{tabsFontSize}px</strong></span>
              <input
                type="range"
                min={10}
                max={32}
                value={tabsFontSize}
                onChange={(event) => setTabsFontSize(Number(event.target.value))}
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
              <span>Interlineado <strong>{lineHeight.toFixed(1)}</strong></span>
              <input
                type="range"
                min={1.2}
                max={2.5}
                step={0.1}
                value={lineHeight}
                onChange={(event) => setLineHeight(Number(event.target.value))}
              />
            </label>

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

            <button type="button" className="settings-reset" onClick={resetSettings}>
              Restablecer valores por defecto
            </button>
          </aside>
        </div>
      )}
    </>
  );
}
