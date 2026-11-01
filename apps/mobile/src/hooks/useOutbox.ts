import { useEffect, useState } from 'react';
import { getOutbox, OutboxItem, subscribeOutbox } from '../lib/outbox';

/** Envois en attente (hors ligne) de l'utilisateur, mis à jour en direct. */
export function useOutbox(userId?: string): OutboxItem[] {
  const [items, setItems] = useState<OutboxItem[]>([]);
  useEffect(() => {
    let active = true;
    getOutbox(userId).then((list) => active && setItems(list));
    const unsubscribe = subscribeOutbox((all) => active && setItems(userId ? all.filter((i) => i.userId === userId) : all));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);
  return items;
}
