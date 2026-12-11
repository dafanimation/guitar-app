/** Practice mode with microphone, metronome, meter, and local recording. */
import { useState } from 'react';
import { AudioLevelMeter } from '@/features/practice/components/AudioLevelMeter';
import { Metronome } from '@/features/practice/components/Metronome';
import { useAudioRecorder } from '@/features/practice/hooks/useAudioRecorder';
import { useMicrophone } from '@/features/practice/hooks/useMicrophone';

export function PracticePage() {
  const [bpm, setBpm] = useState(120);
  const [isMetronomePlaying, setIsMetronomePlaying] = useState(false);
  const {
    stream,
    analyser,
    error: microphoneError,
    isCapturing,
    startCapture,
    stopCapture,
  } = useMicrophone();
  const {
    startRecording,
    stopRecording,
    audioUrl,
    isRecording,
    error: recorderError,
  } = useAudioRecorder(stream);

  const handleCaptureToggle = () => {
    if (isCapturing) {
      if (isRecording) stopRecording();
      stopCapture();
      return;
    }

    void startCapture();
  };

  return (
    <section className="page practice-page">
      <p className="eyebrow">Preparación</p>
      <h1>Modo Ensayo</h1>

      <div className="practice-grid">
        <section className="practice-card">
          <h2>Metrónomo</h2>
          <label className="bpm-control">
            <span>BPM</span>
            <input
              type="number"
              value={bpm}
              min={40}
              max={240}
              onChange={(event) => {
                const nextBpm = Number(event.target.value);
                if (Number.isFinite(nextBpm)) setBpm(nextBpm);
              }}
            />
          </label>
          <input
            className="bpm-slider"
            type="range"
            value={bpm}
            min={40}
            max={240}
            onChange={(event) => setBpm(Number(event.target.value))}
            aria-label="Velocidad del metrónomo"
          />
          <Metronome bpm={bpm} isPlaying={isMetronomePlaying} />
          <button
            type="button"
            className="practice-primary"
            onClick={() => setIsMetronomePlaying((playing) => !playing)}
            aria-label={isMetronomePlaying ? 'Pausar metrónomo' : 'Iniciar metrónomo'}
          >
            {isMetronomePlaying ? 'Ⅱ Pausar' : '▶ Iniciar'}
          </button>
        </section>

        <section className="practice-card">
          <h2>Entrada y grabación</h2>
          <button
            type="button"
            onClick={handleCaptureToggle}
            aria-pressed={isCapturing}
          >
            {isCapturing ? 'Detener micrófono' : 'Iniciar micrófono'}
          </button>

          {microphoneError && <p className="practice-error">{microphoneError}</p>}

          {isCapturing && analyser ? (
            <>
              <div className="capture-status"><span /> Micrófono activo</div>
              <AudioLevelMeter analyser={analyser} />
              <button
                type="button"
                className={isRecording ? 'record-button recording' : 'record-button'}
                onClick={() => isRecording ? stopRecording() : startRecording()}
              >
                {isRecording ? '■ Detener grabación' : '● Grabar ejecución'}
              </button>
            </>
          ) : (
            <p className="practice-muted">Activa el micrófono para medir el nivel y grabar.</p>
          )}

          {recorderError && <p className="practice-error">{recorderError}</p>}
          {audioUrl && (
            <div className="recording-player">
              <span>Última grabación</span>
              <audio controls src={audioUrl}>Tu navegador no reproduce audio.</audio>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
