import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, maybeQuery, sqk } from '../../lib/saasData';
import { DataError, unwrap } from '../../lib/postgrest';
import { formatDateTime } from '../../lib/format';
import { Button, Card, EmptyState, ErrorState, Notice, PageHeader, SkeletonRows, Unavailable, useConfirm } from '../../components/ui';
import { useToast } from '../../components/Toast';
import type { LiveChatMessage } from '../../types';

type Row = LiveChatMessage & { church: { name: string } | null };

export const ModerationPage: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: sqk.chat,
    queryFn: () => maybeQuery<Row[]>(supabase.from('live_chat_messages').select('*, church:churches(name)').order('created_at', { ascending: false }).limit(200), []),
    refetchInterval: 30_000,
  });
  const hide = useMutation({
    mutationFn: async ({ m, reason }: { m: Row; reason?: string }) => {
      const rows = unwrap(await supabase.from('live_chat_messages').update({ is_hidden: true, is_moderated: true }).eq('id', m.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Modération refusée : la politique RLS actuelle réserve cette action aux administrateurs de l’église concernée.', '42501');
      await logSaasAudit('chat.message_hidden', 'live_chat_message', m.id, { church: m.church?.name, reason }, 'warning');
    },
    onSuccess: () => {
      toast.success('Message masqué.');
      qc.invalidateQueries({ queryKey: sqk.chat });
    },
    onError: (e) => toast.error(e),
  });

  return (
    <>
      <PageHeader eyebrow="Contenus" title="Modération des contenus" subtitle="Messages publiés dans les chats des directs." />
      <Notice tone="info">
        Visibilité limitée par RLS aux églises dont vous êtes membre actif. Une politique de modération plateforme (<code>is_super_admin()</code>) est à prévoir
        côté backend.
      </Notice>
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.available ? (
        <Unavailable title="Chat non migré" table="live_chat_messages" />
      ) : !q.data.data.length ? (
        <EmptyState icon={<ShieldAlert size={26} />} title="Aucun message à modérer" />
      ) : (
        <Card>
          <ul className="list-rows">
            {q.data.data.map((m) => (
              <li key={m.id}>
                <div>
                  <strong>{m.user_name}</strong>{' '}
                  <span className="cell-sub">
                    {m.church?.name ?? '—'} · {formatDateTime(m.created_at)}
                  </span>
                  <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.message}</div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<EyeOff size={14} />}
                  onClick={async () => {
                    const { confirmed, reason } = await confirm({
                      title: 'Masquer ce message ?',
                      message: 'Le message ne sera plus visible des participants.',
                      confirmLabel: 'Masquer',
                      withReason: { label: 'Motif' },
                    });
                    if (confirmed) hide.mutate({ m, reason });
                  }}
                >
                  Masquer
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};
