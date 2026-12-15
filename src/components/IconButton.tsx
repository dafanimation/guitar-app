import type { ReactNode } from 'react';

interface IconButtonProps {
  icon: ReactNode;
  tooltip: string;
  onClick: () => void;
  variant?: 'default' | 'active' | 'danger';
  disabled?: boolean;
  pressed?: boolean;
  className?: string;
  type?: 'button' | 'submit' | 'reset';
}

export function IconButton({
  icon,
  tooltip,
  onClick,
  variant = 'default',
  disabled = false,
  pressed,
  className = '',
  type = 'button',
}: IconButtonProps) {
  return (
    <span className="icon-button-group group relative inline-flex">
      <button
        type={type}
        className={`icon-button icon-button-${variant}${className ? ` ${className}` : ''}`}
        onClick={onClick}
        disabled={disabled}
        aria-label={tooltip}
        aria-pressed={pressed}
      >
        {icon}
      </button>
      <span className="icon-button-tooltip" role="tooltip">
        {tooltip}
      </span>
    </span>
  );
}
