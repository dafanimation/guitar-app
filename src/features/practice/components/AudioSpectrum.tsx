// ============================================================================
// GuitarAPP · Espectro de frecuencias en tiempo real (canvas)
// Ubicación: src/features/practice/components/AudioSpectrum.tsx
// Versión:   1.1.0
//
// IMPORTANTE: NO modificar analyser.fftSize aquí. El detector de acordes
// usa el mismo AnalyserNode y necesita resolución estable.
// ============================================================================
import { useEffect, useRef } from 'react';

interface AudioSpectrumProps {
  analyser: AnalyserNode;
}

export function AudioSpectrum({ analyser }: AudioSpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const frequencies = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;

    const draw = () => {
      analyser.getByteFrequencyData(frequencies);
      const width = canvas.width;
      const height = canvas.height;
      context.clearRect(0, 0, width, height);

      const gradient = context.createLinearGradient(0, height, 0, 0);
      gradient.addColorStop(0, '#22c55e');
      gradient.addColorStop(0.65, '#f59e0b');
      gradient.addColorStop(1, '#ef4444');
      context.fillStyle = gradient;

      const barCount = 48;
      const gap = 2;
      const barWidth = width / barCount - gap;
      for (let index = 0; index < barCount; index += 1) {
        const sourceIndex = Math.floor(index * frequencies.length / barCount);
        const barHeight = (frequencies[sourceIndex] / 255) * height;
        context.fillRect(index * (barWidth + gap), height - barHeight, barWidth, barHeight);
      }
      frame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <canvas
      className="audio-spectrum"
      ref={canvasRef}
      width={640}
      height={100}
      role="img"
      aria-label="Espectro de frecuencias del micrófono"
    />
  );
}