import React, { createContext, useContext, useMemo } from 'react';
import { useChurch } from '../hooks/useChurch';
import {
  resolveChurchBranding,
  ResolvedChurchBranding,
} from '../lib/churchBranding';
import { Church } from '../types/database.types';

interface BrandingContextValue {
  branding: ResolvedChurchBranding;
  activeChurch: Church | null;
  resolveForChurch: (church?: Partial<Church> | null) => ResolvedChurchBranding;
}

const defaultBranding = resolveChurchBranding(null);

const BrandingContext = createContext<BrandingContextValue>({
  branding: defaultBranding,
  activeChurch: null,
  resolveForChurch: resolveChurchBranding,
});

export const BrandingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { activeChurch } = useChurch();

  const value = useMemo<BrandingContextValue>(
    () => ({
      branding: resolveChurchBranding(activeChurch),
      activeChurch,
      resolveForChurch: resolveChurchBranding,
    }),
    [activeChurch],
  );

  return (
    <BrandingContext.Provider value={value}>
      {children}
    </BrandingContext.Provider>
  );
};

export function useBranding(): BrandingContextValue {
  return useContext(BrandingContext);
}
