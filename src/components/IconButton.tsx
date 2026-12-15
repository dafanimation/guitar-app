// Descripción: "Componente de botón de icono con tooltip para GuitarAPP"
// Mejoras recientes: 1.2.0
// Ubicación: src/components/IconButton.tsx
// ============================================================================
// Mejoras pendientes:
// ============================================================================
// GuitarAPP · IconButton
// Ubicación: src/components/IconButton.tsx
// Muestra SOLO el icono por defecto. El texto (tooltip) aparece al pasar el
// ratón o al enfocar (CSS :hover / :focus-visible sobre ::after).
// ============================================================================
import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: ReactNode;
  tooltip: string;
  pressed?: boolean;
  variant?: 'default' | 'active';
}

export function IconButton({
  icon,
  tooltip,
  pressed = false,
  variant = 'default',
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={`icon-button ${variant === 'active' ? 'icon-button-active' : ''} ${className}`.trim()}
      title={tooltip}
      aria-label={tooltip}
      aria-pressed={pressed}
      {...rest}
    >
      <span className="icon-button-icon" aria-hidden="true">{icon}</span>
    </button>
  );
}