import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Film, Radio } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { countBy, maybeQuery, sqk } from '../../lib/saasData';
import { STREAM_STATUS, formatDateTime, formatNumber, labelOf } from '../../lib/format';
import { HBarList } from '../../components/Charts';
import { Badge, Card, EmptyState, ErrorState, KpiCard, Notice, PageHeader, SkeletonRows, Unavailable } from '../../components/ui';
import type { LiveStream, MediaItem } from '../../types';

type StreamRow = LiveStream & { church: { name: string } | null };
type ItemRow = Pick<MediaItem, 'id' | 'type' | 'view_count' | 'is_published'> & { church: { name: string } | null };

export const MediaStreamingPage: React.FC = () => {
  const q = useQuery({
    queryKey: sqk.streams,
    queryFn: async () => {
      const [streams, items] = await Promise.all([
        maybeQuery<StreamRow[]>(supabase.from('live_streams').select('*, church:churches(name)').order('scheduled_start', { ascending: false }).limit(200), []),
        maybeQuery<ItemRow[]>(supabase.from('media_items').select('id, type, view_count, is_published, church:churches(name)').limit(5000), []),
      ]);
      return { streams, items };
    },
    refetchInterval: 60_000,
  });
  const streams = q.data?.streams.data ?? [];
  const items = q.data?.items.data ?? [];
  const live = streams.filter((s) => s.status === 'live');
  const byChurch = Object.entries(countBy(items, (i) => i.church?.name ?? '—'))
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  return (
    <>
      <PageHeader eyebrow="Contenus" title="Médias & directs" subtitle="Supervision des diffusions et des bibliothèques médias." />
      <Notice tone="info" title="Périmètre de visibilité">
        Les politiques RLS actuelles des tables médias (<code>live_streams</code>, <code>media_items</code>) n’accordent pas de lecture globale au
        super-administrateur : seules les églises dont vous êtes membre actif apparaissent. Une politique <code>is_super_admin()</code> en lecture est à
        ajouter côté backend pour une supervision complète.
      </Notice>
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && !q.data.streams.available && <Unavailable title="Module média non migré" table="live_streams" />}
      <div className="kpi-grid">
        <KpiCard label="Directs en cours" value={formatNumber(live.length)} icon={<Radio size={18} />} loading={q.isLoading} tone="danger" />
        <KpiCard label="Directs programmés" value={formatNumber(streams.filter((s) => s.status === 'upcoming').length)} loading={q.isLoading} />
        <KpiCard label="Contenus publiés" value={formatNumber(items.filter((i) => i.is_published).length)} icon={<Film size={18} />} loading={q.isLoading} tone="gold" />
        <KpiCard label="Vues cumulées" value={formatNumber(items.reduce((s, i) => s + (i.view_count ?? 0), 0))} loading={q.isLoading} tone="midnight" />
      </div>
      <div className="split">
        <Card title="Diffusions">
          {q.isLoading ? (
            <SkeletonRows rows={4} />
          ) : !streams.length ? (
            <EmptyState icon={<Radio size={26} />} title="Aucune diffusion visible" />
          ) : (
            <ul className="list-rows">
              {streams.slice(0, 20).map((s) => (
                <li key={s.id}>
                  <div>
                    <strong>{s.title}</strong>
                    <div className="cell-sub">
                      {s.church?.name ?? '—'} · {formatDateTime(s.scheduled_start)}
                    </div>
                  </div>
                  <Badge tone={labelOf(STREAM_STATUS, s.status).tone} dot={s.status === 'live'}>
                    {labelOf(STREAM_STATUS, s.status).label}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Contenus par église">{q.isLoading ? <SkeletonRows rows={3} cols={2} /> : <HBarList data={byChurch} label="Contenus par église" />}</Card>
      </div>
    </>
  );
};
