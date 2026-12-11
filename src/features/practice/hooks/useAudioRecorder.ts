/** Hook for recording and retaining a local WebMIDI-style audio blob. */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAudioRecorderResult {
  startRecording: () => void;
  stopRecording: () => void;
  audioUrl: string | null;
  isRecording: boolean;
  error: string | null;
}

export function useAudioRecorder(stream: MediaStream | null): UseAudioRecorderResult {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const urlRef = useRef<string | null>(null);

  const startRecording = useCallback(() => {
    if (!stream) {
      setError('Activa el micrófono antes de grabar.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('Este navegador no admite la grabación de audio.');
      return;
    }

    try {
      setError(null);
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        const nextUrl = URL.createObjectURL(blob);
        urlRef.current = nextUrl;
        setAudioUrl(nextUrl);
        setIsRecording(false);
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setError('No se pudo iniciar la grabación de audio.');
    }
  }, [stream]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  useEffect(() => () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  return { startRecording, stopRecording, audioUrl, isRecording, error };
}
