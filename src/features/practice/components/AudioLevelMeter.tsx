/** Canvas meter that visualizes live microphone amplitude. */
import { useEffect, useRef } from 'react';

interface AudioLevelMeterProps {
  analyser: AnalyserNode;
}

export function AudioLevelMeter({ analyser }: AudioLevelMeterProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const samples = new Uint8Array(analyser.fftSize);
    let animationFrame = 0;

    const draw = () => {
      analyser.getByteTimeDomainData(samples);
      let sumSquares = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sumSquares += normalized * normalized;
      }

      const rms = Math.sqrt(sumSquares / samples.length);
      const level = Math.min(1, rms * 3.2);
      const width = canvas.width;
      const height = canvas.height;

      context.clearRect(0, 0, width, height);
      context.fillStyle = '#292524';
      context.fillRect(0, 0, width, height);

      const activeWidth = width * level;
      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#22c55e');
      gradient.addColorStop(0.72, '#f59e0b');
      gradient.addColorStop(1, '#ef4444');
      context.fillStyle = gradient;
      context.fillRect(0, 0, activeWidth, height);

      animationFrame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animationFrame);
  }, [analyser]);

  return (
    <div className="audio-meter" role="meter" aria-label="Nivel de entrada del micrófono">
      <canvas ref={canvasRef} width={600} height={18} />
    </div>
  );
}
