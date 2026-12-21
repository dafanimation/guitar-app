src/styles/
├── index.css                    ← único import a meter en main.tsx
├── tokens.css                   ← spacing, radius, control, font, motion, z, layout, aliases
├── themes.css                   ← 5 temas (black/white/clasic/pop/custom) + gadget tokens
├── base.css                     ← reset, body, botones, inputs, scrollbar, utility
├── components.css               ← icon-button, song-card, chip, floating-window, empty-state
├── song-player.css              ← chord-line, lyric-line, play panel, mobile sheet, countdown
├── library.css                  ← sidebar, song-picker, editor, tag-editor, library tabs, paste-modal
├── settings.css                 ← settings drawer + setlist modal
└── gadgets/
    ├── transport.css            ← ventana Transport (play/pause/restart/nav)
    ├── metronome.css            ← metrónomo + BPM controls + beat circles
    ├── tuner.css                ← afinador (arco, cuerdas, referencias, estados)
    ├── detector.css             ← cards esperado/detectado, energía, tuning controls
    ├── midi.css                 ← uploader + lista de pistas togglables
    ├── audio.css                ← meter, spectrum, record button, capture status
    ├── chord-bank.css           ← banco de acordes + diagramas SVG
    └── tabs.css                 ← tab blocks + secciones tab
TOKENS.md                        ← guía de override