/** Canvas meter that visualizes live microphone amplitude. */
// este archivo es un componente de React que crea un medidor de nivel de audio en tiempo real utilizando un elemento canvas. 
// El medidor visualiza la amplitud de la señal de audio capturada por el micrófono, mostrando un gradiente de 
// colores que indica el nivel de entrada del micrófono. 
// El componente utiliza un AnalyserNode para obtener los datos de la señal de audio y dibuja el medidor en el canvas
// utilizando el contexto de renderizado 2D del canvas. 
// El medidor se actualiza continuamente mediante requestAnimationFrame para reflejar los cambios en la señal de audio en tiempo real.
// dependencias: React, useEffect, useRef, AnalyserNode
// El componente recibe un prop llamado analyser, que es un AnalyserNode que se utiliza para obtener los datos de la señal de audio.
// El componente utiliza un canvas para dibujar el medidor de nivel de audio, y se asegura de limpiar el canvas antes de dibujar cada nuevo cuadro.
// ubicación: src/features/practice/components/AudioLevelMeter.tsx
// version: 1.0.0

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
