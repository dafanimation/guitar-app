/** Hook for capturing microphone audio and exposing a Web Audio analyser. */
// Ubicación: src/features/practice/hooks/useMicrophone.ts
// v1.1.0
// Cambios:
//   · Detecta NotReadableError / TrackStartError → mensaje específico
//     "Micrófono en uso en otra pestaña".
//   · Resto del flujo idéntico (filtros highpass/bandpass/lowpass, analyser).
import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseMicrophoneResult {
  stream: MediaStream | null;
  analyser: AnalyserNode | null;
  error: string | null;
  isCapturing: boolean;
  startCapture: () => Promise<void>;
  stopCapture: () => void;
}

export function useMicrophone(): UseMicrophoneResult {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCapture = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (contextRef.current) {
      void contextRef.current.close();
      contextRef.current = null;
    }

    setStream(null);
    setAnalyser(null);
    setIsCapturing(false);
  }, []);

  const startCapture = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador no admite la captura de micrófono.');
      return;
    }

    try {
      setError(null);
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });

      const context = new AudioContext();
      await context.resume();
      const source = context.createMediaStreamSource(nextStream);

      // Filtros: pasa-alto (80 Hz), pasa-banda (centro 540 Hz), pasa-bajo (1000 Hz)
      const highPass = context.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 80;
      highPass.Q.value = 0.7;

      const bandpass = context.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 540;
      bandpass.Q.value = 0.67;

      const lowPass = context.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = 1000;
      lowPass.Q.value = 0.7;

      const nextAnalyser = context.createAnalyser();
      nextAnalyser.fftSize = 2048;
      nextAnalyser.smoothingTimeConstant = 0.82;
      source.connect(highPass);
      highPass.connect(bandpass);
      bandpass.connect(lowPass);
      lowPass.connect(nextAnalyser);

      contextRef.current = context;
      streamRef.current = nextStream;
      setStream(nextStream);
      setAnalyser(nextAnalyser);
      setIsCapturing(true);
    } catch (captureError) {
      // Mensajes específicos según el error
      if (captureError instanceof DOMException) {
        if (captureError.name === 'NotAllowedError') {
          setError('Permiso de micrófono denegado. Actívalo desde la configuración del navegador.');
        } else if (
          captureError.name === 'NotReadableError' ||
          captureError.name === 'TrackStartError'
        ) {
          setError(
            'Micrófono en uso en otra pestaña. Cierra /tuner o /practice duplicados y vuelve a intentarlo.',
          );
        } else {
          setError('No se pudo iniciar el micrófono. Comprueba que esté conectado e disponible.');
        }
      } else {
        setError('No se pudo iniciar el micrófono. Comprueba que esté conectado e disponible.');
      }
      setIsCapturing(false);
    }
  }, []);

  useEffect(() => stopCapture, [stopCapture]);

  return { stream, analyser, error, isCapturing, startCapture, stopCapture };
}