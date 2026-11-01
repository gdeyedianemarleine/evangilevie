import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Building2, KeyRound, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Field, Notice, Tabs } from '../components/ui';
import { useToast } from '../components/Toast';
import { errorMessage } from '../lib/postgrest';
import type { Membership } from '../types';

const churchSchema = z.object({
  name: z.string().trim().min(3, '3 caractères minimum.').max(255),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  country: z.string().trim().min(2, 'Pays requis.').max(100),
  contact_email: z.string().trim().email('E-mail invalide.').optional().or(z.literal('')),
});
const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, 'Code trop court.')
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/, 'Caractères non valides.'),
});

function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}

export const Onboarding: React.FC<{ pendingMemberships: Membership[] }> = ({ pendingMemberships }) => {
  const { user, profile, refresh, signOut } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'join' | 'create'>('join');

  const createForm = useForm<z.infer<typeof churchSchema>>({
    resolver: zodResolver(churchSchema),
    defaultValues: { name: '', city: '', country: 'Côte d’Ivoire', contact_email: profile?.email ?? '' },
  });
  const codeForm = useForm<z.infer<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });

  const createChurch = useMutation({
    mutationFn: async (v: z.infer<typeof churchSchema>) => {
      if (!user) throw new Error('Session expirée.');
      // L'identifiant est généré côté client : la politique SELECT n'autorise la lecture
      // de l'église qu'après création de l'adhésion administrateur.
      const id = crypto.randomUUID();
      const { error } = await supabase.from('churches').insert({
        id,
        name: v.name,
        slug: slugify(v.name),
        city: v.city || null,
        country: v.country,
        contact_email: v.contact_email || null,
        created_by: user.id,
      });
      if (error) throw error;
      const { error: memberError } = await supabase
        .from('church_members')
        .insert({ church_id: id, user_id: user.id, role: 'admin', status: 'active' });
      if (memberError) throw memberError;
    },
    onSuccess: async () => {
      toast.success('Votre église a été créée. Bienvenue !');
      await refresh();
    },
    onError: (e) => toast.error(e),
  });

  const joinByCode = useMutation({
    mutationFn: async (v: z.infer<typeof codeSchema>) => {
      const { error } = await supabase.rpc('accept_church_invitation', { invite_token: v.code.toUpperCase() });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success('Invitation acceptée.');
      await refresh();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <div className="fullscreen-center onboarding">
      <div className="card onboarding-card">
        <div className="card-body">
          <div className="auth-brand">
            <div className="brand-mark">ÉC</div>
            <div>
              <h1>Bienvenue{profile?.full_name ? `, ${profile.full_name}` : ''}</h1>
              <p className="muted">Votre compte n’est rattaché à aucune église active.</p>
            </div>
          </div>

          {pendingMemberships.length > 0 && (
            <Notice tone="warning" title="Adhésion en attente">
              <ul className="plain-list">
                {pendingMemberships.map((m) => (
                  <li key={m.id}>
                    {m.church?.name ?? 'Église'} — <Badge tone={m.status === 'suspended' ? 'danger' : 'gold'}>{m.status === 'suspended' ? 'Suspendu' : 'En attente de validation'}</Badge>
                  </li>
                ))}
              </ul>
            </Notice>
          )}

          <Tabs
            tabs={[
              { id: 'join', label: 'Rejoindre avec un code' },
              { id: 'create', label: 'Créer mon église' },
            ]}
            value={tab}
            onChange={(v) => setTab(v as 'join' | 'create')}
          />

          {tab === 'join' ? (
            <form className="form-stack" noValidate onSubmit={codeForm.handleSubmit((v) => joinByCode.mutate(v))}>
              <p className="muted">Saisissez le code d’invitation transmis par l’administrateur de votre église.</p>
              <Field label="Code d’invitation" htmlFor="invite-code" required error={codeForm.formState.errors.code?.message}>
                <input id="invite-code" className="input input-code" autoComplete="off" {...codeForm.register('code')} />
              </Field>
              <Button type="submit" loading={joinByCode.isPending} icon={<KeyRound size={16} />}>
                Rejoindre l’église
              </Button>
            </form>
          ) : (
            <form className="form-stack" noValidate onSubmit={createForm.handleSubmit((v) => createChurch.mutate(v))}>
              <p className="muted">Vous deviendrez administrateur de ce nouvel espace, isolé des autres églises.</p>
              <Field label="Nom de l’église" htmlFor="ch-name" required error={createForm.formState.errors.name?.message}>
                <input id="ch-name" className="input" {...createForm.register('name')} />
              </Field>
              <div className="grid-2">
                <Field label="Ville" htmlFor="ch-city" error={createForm.formState.errors.city?.message}>
                  <input id="ch-city" className="input" {...createForm.register('city')} />
                </Field>
                <Field label="Pays" htmlFor="ch-country" required error={createForm.formState.errors.country?.message}>
                  <input id="ch-country" className="input" {...createForm.register('country')} />
                </Field>
              </div>
              <Field label="E-mail de contact" htmlFor="ch-email" error={createForm.formState.errors.contact_email?.message}>
                <input id="ch-email" type="email" className="input" {...createForm.register('contact_email')} />
              </Field>
              {createChurch.isError && <Notice tone="danger">{errorMessage(createChurch.error)}</Notice>}
              <Button type="submit" loading={createChurch.isPending} icon={<Building2 size={16} />}>
                Créer l’église
              </Button>
            </form>
          )}

          <hr className="divider" />
          <Button variant="ghost" icon={<LogOut size={16} />} onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </div>
    </div>
  );
};
