import { useEffect, useState } from 'react';
import { useSettings } from '@/features/settings/SettingsContext';

export function useInterfaceMode(): boolean {
  const { interfaceMode } = useSettings();
  const [matchesMobileWidth, setMatchesMobileWidth] = useState(
    () => window.matchMedia('(max-width: 768px)').matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 768px)');
    const update = (event: MediaQueryListEvent) => setMatchesMobileWidth(event.matches);
    setMatchesMobileWidth(mediaQuery.matches);
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return interfaceMode === 'mobile' || (interfaceMode === 'auto' && matchesMobileWidth);
}
