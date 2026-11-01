import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, ShieldOff, UserPlus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { logSaasAudit, sqk } from '../../lib/saasData';
import { DataError, unwrap } from '../../lib/postgrest';
import { formatDateTime } from '../../lib/format';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/permissions';
import { Badge, Button, Card, EmptyState, ErrorState, Field, IconButton, Modal, PageHeader, SkeletonRows, useConfirm } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import type { SaasSuperAdmin, SuperAdminRole } from '../../types';

const PLATFORM_ROLES: Record<SuperAdminRole, string> = {
  super_admin: 'Super-administrateur (accès complet)',
  platform_admin: 'Administrateur plateforme',
  platform_moderator: 'Modérateur de contenus',
  billing_manager: 'Gestionnaire facturation',
  support_agent: 'Agent support',
  auditor: 'Auditeur (lecture)',
};

export const RolesPermissionsPage: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);

  const q = useQuery({
    queryKey: [...sqk.superAdmins, 'full'],
    queryFn: async () => unwrap(await supabase.from('saas_super_admins').select('*').order('created_at')) as SaasSuperAdmin[],
  });
  const activeCount = q.data?.filter((a) => a.is_active).length ?? 0;

  const update = useMutation({
    mutationFn: async ({ a, patch }: { a: SaasSuperAdmin; patch: Partial<SaasSuperAdmin> }) => {
      const rows = unwrap(await supabase.from('saas_super_admins').update(patch).eq('id', a.id).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logSaasAudit('super_admin.updated', 'saas_super_admin', a.id, { email: a.email, ...patch }, 'critical');
    },
    onSuccess: () => {
      toast.success('Accès plateforme mis à jour.');
      qc.invalidateQueries({ queryKey: sqk.superAdmins });
    },
    onError: (e) => toast.error(e),
  });

  return (
    <>
      <PageHeader
        eyebrow="Organisations"
        title="Rôles & permissions"
        subtitle="Accès à la super-administration (table saas_super_admins) et matrice des rôles d’église."
        actions={<Button icon={<UserPlus size={16} />} onClick={() => setAdding(true)}>Ajouter un accès</Button>}
      />
      <Card title="Accès plateforme" subtitle="Chaque modification est journalisée avec une gravité critique">
        {q.isLoading ? (
          <SkeletonRows rows={3} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.length ? (
          <EmptyState title="Aucun accès" />
        ) : (
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Compte</th>
                  <th>Rôle</th>
                  <th>Dernière connexion</th>
                  <th>Statut</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((a) => {
                  const self = a.user_id === user?.id;
                  return (
                    <tr key={a.id}>
                      <td data-label="Compte">
                        <strong>{a.full_name || a.email}</strong>
                        <span className="cell-sub" style={{ display: 'block' }}>
                          {a.email}
                        </span>
                      </td>
                      <td data-label="Rôle">
                        {self ? (
                          <Badge tone="gold">{PLATFORM_ROLES[a.role] ?? a.role}</Badge>
                        ) : (
                          <label>
                            <span className="sr-only">Rôle de {a.email}</span>
                            <select
                              className="input input-sm"
                              value={a.role}
                              onChange={async (e) => {
                                const role = e.target.value as SuperAdminRole;
                                const { confirmed } = await confirm({
                                  title: 'Modifier le rôle plateforme ?',
                                  message: `${a.email} deviendra « ${PLATFORM_ROLES[role]} ».`,
                                  confirmLabel: 'Confirmer',
                                  tone: 'primary',
                                });
                                if (confirmed) update.mutate({ a, patch: { role } });
                              }}
                            >
                              {Object.entries(PLATFORM_ROLES).map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </td>
                      <td data-label="Connexion">{formatDateTime(a.last_login_at)}</td>
                      <td data-label="Statut">{a.is_active ? <Badge tone="success">Actif</Badge> : <Badge tone="neutral">Révoqué</Badge>}</td>
                      <td className="row-actions">
                        {!self &&
                          (a.is_active ? (
                            <IconButton
                              label="Révoquer l’accès"
                              tone="danger"
                              disabled={activeCount <= 1}
                              onClick={async () => {
                                const { confirmed } = await confirm({
                                  title: 'Révoquer l’accès super-admin ?',
                                  message: `${a.email} perdra immédiatement l’accès à la super-administration.`,
                                  confirmLabel: 'Révoquer',
                                  requireText: 'REVOQUER',
                                });
                                if (confirmed) update.mutate({ a, patch: { is_active: false } });
                              }}
                            >
                              <ShieldOff size={16} />
                            </IconButton>
                          ) : (
                            <IconButton label="Rétablir l’accès" onClick={() => update.mutate({ a, patch: { is_active: true } })}>
                              <ShieldCheck size={16} />
                            </IconButton>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Rôles d’église" subtitle="Appliqués par les politiques RLS de chaque église" className="mt-20">
        <ul className="list-rows">
          {(Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[]).map((r) => (
            <li key={r}>
              <div>
                <strong>{ROLE_LABELS[r]}</strong>
                <div className="cell-sub">{ROLE_DESCRIPTIONS[r]}</div>
              </div>
              <code>{r}</code>
            </li>
          ))}
        </ul>
      </Card>
      {adding && <AddAdminModal onClose={() => setAdding(false)} />}
    </>
  );
};

const schema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail invalide.'),
  role: z.enum(['super_admin', 'platform_admin', 'platform_moderator', 'billing_manager', 'support_agent', 'auditor']),
  notes: z.string().trim().max(500).optional(),
});

const AddAdminModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const toast = useToast();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: '', role: 'support_agent', notes: '' } });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const profile = unwrap(await supabase.from('profiles').select('id, email, full_name').eq('email', v.email).maybeSingle()) as {
        id: string;
        email: string;
        full_name: string | null;
      } | null;
      if (!profile) throw new DataError('Aucun compte n’existe avec cet e-mail. La personne doit d’abord créer son compte.');
      const row = unwrap(
        await supabase
          .from('saas_super_admins')
          .insert({ user_id: profile.id, email: profile.email, full_name: profile.full_name, role: v.role, notes: v.notes || null, is_active: true })
          .select('id')
          .single(),
      ) as { id: string };
      await logSaasAudit('super_admin.granted', 'saas_super_admin', row.id, { email: profile.email, role: v.role }, 'critical');
    },
    onSuccess: () => {
      toast.success('Accès plateforme accordé.');
      qc.invalidateQueries({ queryKey: sqk.superAdmins });
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title="Accorder un accès plateforme"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="sa-form" loading={m.isPending}>
            Accorder
          </Button>
        </>
      }
    >
      <form id="sa-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="E-mail du compte existant" htmlFor="sa-email" required error={form.formState.errors.email?.message}>
          <input id="sa-email" type="email" className="input" {...form.register('email')} />
        </Field>
        <Field label="Rôle" htmlFor="sa-role" hint="Principe du moindre privilège : choisissez le rôle minimal nécessaire.">
          <select id="sa-role" className="input" {...form.register('role')}>
            {Object.entries(PLATFORM_ROLES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Justification" htmlFor="sa-notes">
          <textarea id="sa-notes" className="input" rows={2} {...form.register('notes')} />
        </Field>
      </form>
    </Modal>
  );
};
