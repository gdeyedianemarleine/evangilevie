import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { maybeQuery, sqk } from '../../lib/saasData';
import { isMissingRelation, unwrap } from '../../lib/postgrest';
import { relativeTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorState, Notice, PageHeader, SkeletonRows, Unavailable } from '../../components/ui';
import { useToast } from '../../components/Toast';

interface NotificationRow {
  id: string;
  church_id: string;
  type: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
}

const TYPE_LABELS: Record<string, string> = {
  group_invitation: 'Invitation de groupe',
  new_activity: 'Nouvelle activité',
  campaign_update: 'Campagne',
  task_reminder: 'Rappel',
  follow_up_assigned: 'Suivi assigné',
  announcement: 'Annonce',
  report_due: 'Compte rendu',
  invitation_expiring: 'Invitation',
  system: 'Système',
};

export const NotificationsAdminPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const key = [...sqk.probe('notifications'), user?.id];
  const q = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: () =>
      maybeQuery<NotificationRow[]>(
        supabase.from('notifications').select('id, church_id, type, title, body, read_at, created_at').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(100),
        [],
      ),
  });

  const markAll = useMutation({
    mutationFn: async () => {
      const rpc = await supabase.rpc('mark_notifications_read', {});
      if (rpc.error && !isMissingRelation(rpc.error)) throw rpc.error;
      if (rpc.error) unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', user!.id).is('read_at', null));
    },
    onSuccess: () => {
      toast.success('Notifications marquées comme lues.');
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e),
  });

  const unread = q.data?.data.filter((n) => !n.read_at).length ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Contenus"
        title="Notifications"
        subtitle="Centre de notifications de votre compte."
        actions={
          unread > 0 && (
            <Button variant="secondary" icon={<CheckCheck size={16} />} loading={markAll.isPending} onClick={() => markAll.mutate()}>
              Tout marquer comme lu
            </Button>
          )
        }
      />
      <Notice tone="info" title="Fonctionnement">
        Les notifications sont produites uniquement côté serveur (triggers et fonction <code>notify_user</code>) et ne sont lisibles que par leur destinataire
        (RLS). Aucun envoi massif n’est possible depuis le navigateur : les communications plateforme passent par les alertes système.
      </Notice>
      {q.isLoading ? (
        <SkeletonRows rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.available ? (
        <Unavailable title="Centre de notifications non déployé" table="notifications" />
      ) : !q.data.data.length ? (
        <EmptyState icon={<Bell size={26} />} title="Aucune notification" />
      ) : (
        <Card>
          <ul className="list-rows">
            {q.data.data.map((n) => (
              <li key={n.id}>
                <div>
                  <strong>{n.title}</strong> {!n.read_at && <Badge tone="primary" dot>Nouveau</Badge>}
                  {n.body && <div className="cell-sub">{n.body}</div>}
                  <div className="cell-sub">{relativeTime(n.created_at)}</div>
                </div>
                <Badge>{TYPE_LABELS[n.type] ?? n.type}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
};
