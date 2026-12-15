// ============================================================================
// GuitarAPP · Página de Afinador
// Ubicación: src/features/tuner/pages/TunerPage.tsx
// v2.0.0 — el micrófono se activa desde la propia ventana TunerWindow.
// ============================================================================
import { useMicrophone } from '@/features/practice/hooks/useMicrophone';
import { TunerWindow } from '@/features/tuner/components/TunerWindow';

export function TunerPage() {
  const microphone = useMicrophone();

  return (
    <section className="page tuner-page">
      <p className="eyebrow">Herramienta</p>
      <h1>Afinador</h1>

      <div className="tuner-page-body">
        <TunerWindow
          analyser={microphone.analyser}
          isCapturing={microphone.isCapturing}
          error={microphone.error}
          onStart={() => void microphone.startCapture()}
          onStop={() => microphone.stopCapture()}
        />
      </div>
    </section>
  );
}