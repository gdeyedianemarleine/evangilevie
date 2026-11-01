// ====================================================================
// ÉVANGILE CONNECT — PORTAIL D'AFFICHAGE AU-DESSUS DE L'APPLICATION
// Alternative au <Modal> natif : sur Android (React Native 0.76, nouvelle
// architecture), le conteneur natif d'une Modal peut rester mesuré à
// 0 × 0 ; son contenu devient invisible (seul un bouton ✕ reste) tout en
// bloquant les touches. Le portail affiche le contenu dans l'arbre React,
// au niveau de la racine, en position absolue au-dessus de tout.
// ====================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

type PortalApi = {
  mount: (key: string, node: React.ReactNode) => void;
  unmount: (key: string) => void;
};

const PortalContext = createContext<PortalApi | null>(null);

/** À placer une fois, à la racine : affiche les portails ouverts au-dessus du contenu. */
export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<Array<{ key: string; node: React.ReactNode }>>([]);

  const mount = useCallback((key: string, node: React.ReactNode) => {
    setItems((prev) => {
      const index = prev.findIndex((i) => i.key === key);
      if (index === -1) return [...prev, { key, node }];
      const next = prev.slice();
      next[index] = { key, node };
      return next;
    });
  }, []);
  const unmount = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), []);
  const api = useMemo(() => ({ mount, unmount }), [mount, unmount]);

  return (
    <PortalContext.Provider value={api}>
      {children}
      {items.map((item) => (
        <View key={item.key} style={styles.layer} pointerEvents="box-none">
          {item.node}
        </View>
      ))}
    </PortalContext.Provider>
  );
};

let counter = 0;

/** Affiche `children` au-dessus de toute l'application tant qu'il est monté. */
export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const api = useContext(PortalContext);
  const key = useRef(`portal-${++counter}`).current;

  useEffect(() => {
    api?.mount(key, children);
  });
  useEffect(() => () => api?.unmount(key), [api, key]);

  // Sans fournisseur (ex. tests), rendu sur place.
  return api ? null : <>{children}</>;
};

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 1000, elevation: 1000 },
});
