// ============================================================================
// GuitarAPP · Reconocimiento de voz (karaoke + comandos)
// Ubicación: src/features/player/hooks/useVoiceSync.ts
// v1.1.0
// Cambios:
//   · Añade option.onFinalPhrase(phrase) para consumir comandos de voz
//     reutilizando la misma instancia de SpeechRecognition (evita que dos
//     instancias compitan por el micrófono y fallen silenciosamente).
//   · startListening ahora es idempotente: reintenta start() con try/catch.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike { transcript: string; }
interface SpeechRecognitionResultLike { 0: SpeechRecognitionAlternativeLike; isFinal: boolean; }
interface SpeechRecognitionResultListLike { [index: number]: SpeechRecognitionResultLike; length: number; }
interface SpeechRecognitionEventLike { resultIndex: number; results: SpeechRecognitionResultListLike; }
interface SpeechRecognitionLike {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
}
interface SpeechRecognitionConstructor { new (): SpeechRecognitionLike; }

export interface UseVoiceSyncOptions {
  /** Se invoca por cada frase FINAL que reconoce el navegador. */
  onFinalPhrase?: (phrase: string) => void;
}

export interface VoiceSyncResult {
  transcript: string;
  isListening: boolean;
  error: string | null;
  startListening: () => void;
  stopListening: () => void;
}

export function normalizeLyricText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function useVoiceSync(options: UseVoiceSyncOptions = {}): VoiceSyncResult {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const optionsRef = useRef(options);

  useEffect(() => { optionsRef.current = options; });

  const stopListening = useCallback(() => {
    try { recognitionRef.current?.stop(); } catch { /* ignore */ }
  }, []);

  const startListening = useCallback(() => {
    const browserWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Reconocimiento de voz no disponible en este navegador.');
      setIsListening(false);
      return;
    }

    if (recognitionRef.current) {
      try { recognitionRef.current.start(); } catch { /* ya iniciado */ }
      setIsListening(true);
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'es-ES';

      recognition.onresult = (event) => {
        let nextTranscript = '';
        for (let index = 0; index < event.results.length; index += 1) {
          nextTranscript += `${event.results[index][0].transcript} `;
        }
        setTranscript(normalizeLyricText(nextTranscript));

        // Frases finales nuevas → comandos de voz
        const startIndex = Math.max(0, event.resultIndex ?? 0);
        for (let index = startIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result.isFinal && result[0]) {
            optionsRef.current.onFinalPhrase?.(result[0].transcript.toLowerCase().trim());
          }
        }
      };
      recognition.onerror = (event) => {
        setError(event.error === 'not-allowed'
          ? 'Permiso de voz denegado.'
          : `No se pudo reconocer la voz: ${event.error}`);
        setIsListening(false);
      };
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
      setError(null);
      setIsListening(true);
    } catch {
      setError('No se pudo iniciar el reconocimiento de voz.');
      setIsListening(false);
    }
  }, []);

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch { /* ignore */ }
  }, []);

  return { transcript, isListening, error, startListening, stopListening };
}