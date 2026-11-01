import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase, supabaseUrl, isSupabaseConfigured } from '../../lib/supabase';
import { maybeQuery, sqk } from '../../lib/saasData';
import { formatDateTime } from '../../lib/format';
import { Card, DescriptionList, ErrorState, PageHeader, SkeletonRows, Unavailable } from '../../components/ui';

type SettingRow = Record<string, unknown> & { key?: string; value?: unknown; updated_at?: string };

export const SystemSettingsPage: React.FC = () => {
  const q = useQuery({
    queryKey: sqk.probe('platform_settings'),
    queryFn: () => maybeQuery<SettingRow[]>(supabase.from('platform_settings').select('*').limit(200), []),
  });
  const host = (() => {
    try {
      return new URL(supabaseUrl).host;
    } catch {
      return '—';
    }
  })();

  return (
    <>
      <PageHeader eyebrow="Système" title="Paramètres de la plateforme" subtitle="Configuration globale et environnement d’exécution." />
      <div className="stack">
        <Card title="Environnement (lecture seule)">
          <DescriptionList
            items={[
              { label: 'Projet Supabase', value: isSupabaseConfigured ? <code>{host}</code> : 'Non configuré' },
              { label: 'Clé API', value: isSupabaseConfigured ? 'Clé publique anon (VITE_SUPABASE_ANON_KEY)' : '—' },
              { label: 'Mode', value: import.meta.env.MODE },
              { label: 'Formules & quotas', value: <Link className="link-btn" style={{ padding: 0 }} to="/admin/modules">Gérer dans « Modules & quotas »</Link> },
            ]}
          />
        </Card>
        <Card title="Paramètres globaux">
          {q.isLoading ? (
            <SkeletonRows rows={3} cols={2} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.available ? (
            <Unavailable title="Aucune table de paramètres plateforme" table="platform_settings">
              Les paramètres globaux (maintenance, langues, limites par défaut) ne disposent pas encore d’une table dédiée dans les migrations. Les réglages
              commerciaux sont gérés via les formules (<code>saas_plans</code>).
            </Unavailable>
          ) : !q.data.data.length ? (
            <p className="muted">Aucun paramètre enregistré.</p>
          ) : (
            <DescriptionList
              items={q.data.data.map((r, i) => ({
                label: String(r.key ?? `#${i + 1}`),
                value: (
                  <>
                    <code>{JSON.stringify(r.value ?? r)}</code>
                    {r.updated_at && <span className="cell-sub"> · {formatDateTime(String(r.updated_at))}</span>}
                  </>
                ),
              }))}
            />
          )}
        </Card>
      </div>
    </>
  );
};
