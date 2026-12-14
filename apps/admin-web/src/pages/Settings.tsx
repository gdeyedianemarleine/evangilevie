import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, FileText, Headphones, LifeBuoy, Power, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { logChurchAudit, qk } from '../lib/api';
import { DataError, isMissingRelation, unwrap } from '../lib/postgrest';
import {
  PAYMENT_METHODS,
  PRIORITY,
  SUB_STATUS,
  TICKET_STATUS,
  TX_STATUS,
  formatDate,
  formatDateTime,
  formatMoney,
  labelOf,
} from '../lib/format';
import {
  Badge,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  Notice,
  PageHeader,
  SkeletonRows,
  Tabs,
  Unavailable,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { AuditLog, SaasSubscription, SaasTicket, SaasTransaction } from '../types';

export const Settings: React.FC = () => {
  const [tab, setTab] = useState('profile');
  return (
    <>
      <PageHeader eyebrow="Administration" title="Paramètres de l’église" subtitle="Ces réglages ne concernent que votre église et n’affectent jamais une autre organisation." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'profile', label: 'Profil' },
          { id: 'branding', label: 'Marque & Accueil' },
          { id: 'subscription', label: 'Abonnement' },
          { id: 'support', label: 'Support' },
          { id: 'journal', label: 'Journal d’activité' },
          { id: 'danger', label: 'Zone sensible' },
        ]}
      />
      {tab === 'profile' && <ProfileTab />}
      {tab === 'branding' && <BrandingTab />}
      {tab === 'subscription' && <SubscriptionTab />}
      {tab === 'support' && <SupportTab />}
      {tab === 'journal' && <JournalTab />}
      {tab === 'danger' && <DangerTab />}
    </>
  );
};

const optionalUrl = z
  .string()
  .trim()
  .url('URL invalide.')
  .refine((u) => /^https:\/\//i.test(u), 'URL https requise.')
  .optional()
  .or(z.literal(''));

const churchSchema = z.object({
  directory_listed: z.boolean().optional(),
  name: z.string().trim().min(3, '3 caractères minimum.').max(255),
  denomination: z.string().trim().max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  city: z.string().trim().max(100).optional(),
  country: z.string().trim().min(2, 'Pays requis.').max(100),
  address: z.string().trim().max(255).optional(),
  contact_email: z.string().trim().email('E-mail invalide.').max(255).optional().or(z.literal('')),
  phone: z
    .string()
    .trim()
    .max(50)
    .regex(/^[+0-9 ().-]*$/, 'Numéro invalide.')
    .optional(),
  logo_url: optionalUrl,
  timezone: z.string().trim().max(64).optional(),
  language: z.string().trim().max(10).optional(),
  data_retention_months: z.coerce.number().int().min(1, 'Minimum 1 mois.').max(120, 'Maximum 120 mois.').optional(),
  consent_policy: z.string().trim().max(5000).optional(),
});

/** Colonnes ajoutées par 20261022000001_schema_extensions.sql (envoyées seulement si présentes). */
const EXTENDED_FIELDS = ['timezone', 'language', 'data_retention_months', 'consent_policy'] as const;
type ChurchForm = z.infer<typeof churchSchema>;

const ProfileTab: React.FC = () => {
  const { church, churchId, refresh } = useChurch();
  const ext = church as typeof church & { timezone?: string; language?: string; data_retention_months?: number; consent_policy?: string | null };
  const hasExtended = 'timezone' in church;
  const toast = useToast();
  const form = useForm<ChurchForm>({
    resolver: zodResolver(churchSchema),
    values: {
      name: church.name,
      directory_listed: church.directory_listed,
      denomination: church.denomination ?? '',
      description: church.description ?? '',
      city: church.city ?? '',
      country: church.country ?? '',
      address: church.address ?? '',
      contact_email: church.contact_email ?? '',
      phone: church.phone ?? '',
      logo_url: church.logo_url ?? '',
      timezone: ext.timezone ?? 'Africa/Abidjan',
      language: ext.language ?? 'fr',
      data_retention_months: ext.data_retention_months ?? 24,
      consent_policy: ext.consent_policy ?? '',
    },
  });
  const errors = form.formState.errors;
  const m = useMutation({
    mutationFn: async (v: ChurchForm) => {
      const payload = Object.fromEntries(
        Object.entries(v)
          .filter(([k]) => k !== 'directory_listed' || 'directory_listed' in church)
          .filter(([k]) => hasExtended || !(EXTENDED_FIELDS as readonly string[]).includes(k))
          .map(([k, val]) => [k, val === '' ? null : val]),
      );
      const rows = unwrap(await supabase.from('churches').update(payload).eq('id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Modification refusée : réservée aux administrateurs de l’église.', '42501');
      await logChurchAudit(churchId, 'church.updated', 'church', churchId, { fields: Object.keys(form.formState.dirtyFields) });
    },
    onSuccess: async () => {
      toast.success('Profil de l’église enregistré.');
      await refresh();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="stack">
      <Card title="Identité" subtitle="Informations visibles par les membres">
        <div className="form-stack">
          <div className="grid-2">
            <Field label="Nom de l’église" htmlFor="s-name" required error={errors.name?.message}>
              <input id="s-name" className="input" {...form.register('name')} />
            </Field>
            <Field label="Dénomination" htmlFor="s-denom">
              <input id="s-denom" className="input" {...form.register('denomination')} />
            </Field>
          </div>
          {'directory_listed' in church && (
            <label className="check">
              <input type="checkbox" {...form.register('directory_listed')} />
              Publier le nom, la ville et le pays de cette église dans l’annuaire public.
            </label>
          )}
          <Field label="Présentation" htmlFor="s-desc" error={errors.description?.message}>
            <textarea id="s-desc" className="input" rows={3} {...form.register('description')} />
          </Field>
          <Field label="URL du logo" htmlFor="s-logo" error={errors.logo_url?.message} hint="Image hébergée en https.">
            <input id="s-logo" type="url" className="input" {...form.register('logo_url')} />
          </Field>
        </div>
      </Card>
      <Card title="Coordonnées institutionnelles">
        <div className="form-stack">
          <div className="grid-2">
            <Field label="E-mail de contact" htmlFor="s-email" error={errors.contact_email?.message}>
              <input id="s-email" type="email" className="input" {...form.register('contact_email')} />
            </Field>
            <Field label="Téléphone" htmlFor="s-phone" error={errors.phone?.message}>
              <input id="s-phone" className="input" {...form.register('phone')} />
            </Field>
          </div>
          <Field label="Adresse" htmlFor="s-address">
            <input id="s-address" className="input" {...form.register('address')} />
          </Field>
          <div className="grid-2">
            <Field label="Ville" htmlFor="s-city">
              <input id="s-city" className="input" {...form.register('city')} />
            </Field>
            <Field label="Pays" htmlFor="s-country" required error={errors.country?.message}>
              <input id="s-country" className="input" {...form.register('country')} />
            </Field>
          </div>
        </div>
      </Card>
      {hasExtended && (
        <Card title="Préférences & confidentialité" subtitle="Conservation des données et politique de consentement">
          <div className="form-stack">
            <div className="grid-3">
              <Field label="Fuseau horaire" htmlFor="s-tz">
                <select id="s-tz" className="input" {...form.register('timezone')}>
                  {['Africa/Abidjan', 'Africa/Dakar', 'Africa/Lagos', 'Africa/Douala', 'Africa/Kinshasa', 'Africa/Lome', 'Africa/Porto-Novo', 'Europe/Paris', 'Europe/Brussels', 'America/Montreal'].map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Langue" htmlFor="s-lang">
                <select id="s-lang" className="input" {...form.register('language')}>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </Field>
              <Field label="Conservation des fiches (mois)" htmlFor="s-ret" error={errors.data_retention_months?.message} hint="Entre 1 et 120 mois.">
                <input id="s-ret" type="number" min={1} max={120} className="input" {...form.register('data_retention_months')} />
              </Field>
            </div>
            <Field label="Politique de consentement" htmlFor="s-consent" hint="Texte présenté aux évangélistes pour recueillir le consentement." error={errors.consent_policy?.message}>
              <textarea id="s-consent" className="input" rows={4} {...form.register('consent_policy')} />
            </Field>
          </div>
        </Card>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
        <Button variant="secondary" onClick={() => form.reset()} disabled={!form.formState.isDirty}>
          Annuler les modifications
        </Button>
        <Button type="submit" icon={<Save size={16} />} loading={m.isPending} disabled={!form.formState.isDirty}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
};

// --------------------------------------------------------------------
const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Format hexadécimal requis (#RRGGBB).');

const brandingSchema = z.object({
  display_name: z.string().trim().min(2, '2 caractères minimum.').max(120),
  logo_url: z.string().trim().max(500).optional().or(z.literal('')),
  cover_url: optionalUrl,
  primary_color: hexColor,
  secondary_color: hexColor,
  accent_color: hexColor,
  welcome_message: z.string().trim().max(800).optional().or(z.literal('')),
  service_times: z.string().trim().max(300).optional().or(z.literal('')),
  join_policy: z.enum(['invitation', 'approval', 'open']),
  facebook: optionalUrl,
  youtube: optionalUrl,
  whatsapp: z.string().trim().max(100).optional().or(z.literal('')),
  website: optionalUrl,
});

type BrandingForm = z.infer<typeof brandingSchema>;

const THEME_PRESETS = [
  { id: 'theme:sanctuary_gold', label: 'Sanctuaire & Pastorat (Or & Bleu nuit)', primary: '#2563EB', secondary: '#14213D', accent: '#D4A84F' },
  { id: 'theme:fellowship_royal', label: 'Communion & Famille (Bleu royal)', primary: '#2563EB', secondary: '#14213D', accent: '#2563EB' },
  { id: 'theme:worship_amber', label: 'Louange & Célébration (Or vibrant)', primary: '#D97706', secondary: '#1E3A8A', accent: '#D4A84F' },
  { id: 'theme:prayer_midnight', label: 'Prière & Parole Vivante (Bleu saphir)', primary: '#1D4ED8', secondary: '#0F172A', accent: '#2563EB' },
  { id: 'theme:mission_emerald', label: 'Mission & Évangélisation (Émeraude)', primary: '#15803D', secondary: '#14213D', accent: '#15803D' },
] as const;

const JOIN_POLICY_LABELS: Record<'invitation' | 'approval' | 'open', string> = {
  invitation: 'Sur invitation uniquement (code requis)',
  approval: 'Approbation par un responsable (recommandé)',
  open: 'Adhésion directe ouverte',
};

const BrandingTab: React.FC = () => {
  const { church, churchId, refresh } = useChurch();
  const toast = useToast();
  const existingBranding = church.settings?.branding ?? {};

  const form = useForm<BrandingForm>({
    resolver: zodResolver(brandingSchema),
    values: {
      display_name: existingBranding.display_name || church.name,
      logo_url: church.logo_url ?? 'theme:sanctuary_gold',
      cover_url: existingBranding.cover_url ?? '',
      primary_color: existingBranding.primary_color || '#2563EB',
      secondary_color: existingBranding.secondary_color || '#14213D',
      accent_color: existingBranding.accent_color || '#D4A84F',
      welcome_message:
        existingBranding.welcome_message ||
        `Bienvenue dans l’espace de ${church.name}. Que la paix et la grâce du Seigneur vous accompagnent.`,
      service_times:
        existingBranding.service_times ||
        'Culte dominical : 09h00 · Intercession : Mercredi 18h30',
      join_policy: existingBranding.join_policy || 'approval',
      facebook: existingBranding.social_links?.facebook ?? '',
      youtube: existingBranding.social_links?.youtube ?? '',
      whatsapp: existingBranding.social_links?.whatsapp ?? '',
      website: existingBranding.social_links?.website ?? '',
    },
  });

  const watched = form.watch();
  const errors = form.formState.errors;

  const m = useMutation({
    mutationFn: async (v: BrandingForm) => {
      const nextSettings = {
        ...(church.settings ?? {}),
        branding: {
          display_name: v.display_name.trim(),
          cover_url: v.cover_url?.trim() || null,
          primary_color: v.primary_color,
          secondary_color: v.secondary_color,
          accent_color: v.accent_color,
          welcome_message: v.welcome_message?.trim() || null,
          service_times: v.service_times?.trim() || null,
          join_policy: v.join_policy,
          social_links: {
            facebook: v.facebook?.trim() || null,
            youtube: v.youtube?.trim() || null,
            whatsapp: v.whatsapp?.trim() || null,
            website: v.website?.trim() || null,
          },
        },
      };

      const updatePayload: Record<string, unknown> = {
        logo_url: v.logo_url?.trim() || null,
      };
      if ('settings' in church || 'timezone' in church) {
        updatePayload.settings = nextSettings;
      }

      const rows = unwrap(
        await supabase.from('churches').update(updatePayload).eq('id', churchId).select('id'),
      ) as unknown[];
      if (!rows.length) {
        throw new DataError('Modification refusée : réservée aux administrateurs de l’église.', '42501');
      }
      await logChurchAudit(churchId, 'church.branding_updated', 'church', churchId, {
        display_name: v.display_name,
        join_policy: v.join_policy,
        primary_color: v.primary_color,
      });
    },
    onSuccess: async () => {
      toast.success('Personnalisation de marque enregistrée.');
      await refresh();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="stack">
      <Card
        title="Aperçu en direct de l’espace église"
        subtitle="Rendu tel qu’il apparaît aux membres sur l’application mobile et le portail"
      >
        <div
          style={{
            borderRadius: 16,
            overflow: 'hidden',
            border: `2px solid ${watched.accent_color || '#D4A84F'}`,
            background: `linear-gradient(135deg, ${watched.secondary_color || '#14213D'} 0%, ${watched.primary_color || '#2563EB'} 100%)`,
            color: '#FFFFFF',
            padding: 24,
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <span
                style={{
                  display: 'inline-block',
                  padding: '4px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  backgroundColor: 'rgba(20, 33, 61, 0.75)',
                  border: `1px solid ${watched.accent_color || '#D4A84F'}`,
                  color: watched.accent_color || '#D4A84F',
                  marginBottom: 10,
                }}
              >
                {church.denomination || 'Communauté Chrétienne'}
              </span>
              <h3 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#FFFFFF' }}>
                {watched.display_name || church.name}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.85)' }}>
                {[church.city, church.country].filter(Boolean).join(' · ') || 'Localisation'}
              </p>
            </div>
            <Badge tone="gold">{JOIN_POLICY_LABELS[watched.join_policy || 'approval']}</Badge>
          </div>
          {watched.welcome_message && (
            <p
              style={{
                marginTop: 16,
                marginBottom: 8,
                fontSize: 14,
                lineHeight: 1.5,
                color: 'rgba(255,255,255,0.94)',
                backgroundColor: 'rgba(255,255,255,0.1)',
                padding: '10px 14px',
                borderRadius: 10,
              }}
            >
              « {watched.welcome_message} »
            </p>
          )}
          {watched.service_times && (
            <div style={{ fontSize: 12, color: '#FEF3C7', fontWeight: 600, marginTop: 8 }}>
              Horaires : {watched.service_times}
            </div>
          )}
        </div>
      </Card>

      <Card title="Identité visuelle & Couleurs de marque" subtitle="Personnalisez les couleurs et le thème tout en préservant la lisibilité WCAG AA">
        <div className="form-stack">
          <div className="grid-2">
            <Field label="Nom d’affichage de l’église" htmlFor="b-display" required error={errors.display_name?.message}>
              <input id="b-display" className="input" {...form.register('display_name')} />
            </Field>
            <Field label="Thème visuel intégré ou URL du logo" htmlFor="b-logo" error={errors.logo_url?.message}>
              <select
                id="b-logo-preset"
                className="input"
                value={THEME_PRESETS.some((p) => p.id === watched.logo_url) ? watched.logo_url : 'custom'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val !== 'custom') {
                    form.setValue('logo_url', val, { shouldDirty: true });
                    const found = THEME_PRESETS.find((p) => p.id === val);
                    if (found) {
                      form.setValue('primary_color', found.primary, { shouldDirty: true });
                      form.setValue('secondary_color', found.secondary, { shouldDirty: true });
                      form.setValue('accent_color', found.accent, { shouldDirty: true });
                    }
                  }
                }}
              >
                {THEME_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Logo personnalisé (URL HTTPS)</option>
              </select>
            </Field>
          </div>

          <div className="grid-2">
            <Field label="Logo / Thème actif (token ou URL https)" htmlFor="b-logo-url" error={errors.logo_url?.message}>
              <input id="b-logo-url" className="input" placeholder="theme:sanctuary_gold ou https://..." {...form.register('logo_url')} />
            </Field>
            <Field label="Image de couverture (URL https optionnelle)" htmlFor="b-cover" error={errors.cover_url?.message}>
              <input id="b-cover" type="url" className="input" placeholder="https://..." {...form.register('cover_url')} />
            </Field>
          </div>

          <div className="grid-3">
            <Field label="Couleur principale" htmlFor="b-primary" error={errors.primary_color?.message}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="color"
                  value={watched.primary_color || '#2563EB'}
                  onChange={(e) => form.setValue('primary_color', e.target.value, { shouldDirty: true })}
                  style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid #CBD5E1', cursor: 'pointer' }}
                />
                <input id="b-primary" className="input" {...form.register('primary_color')} />
              </div>
            </Field>
            <Field label="Couleur secondaire (fond sombre)" htmlFor="b-secondary" error={errors.secondary_color?.message}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="color"
                  value={watched.secondary_color || '#14213D'}
                  onChange={(e) => form.setValue('secondary_color', e.target.value, { shouldDirty: true })}
                  style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid #CBD5E1', cursor: 'pointer' }}
                />
                <input id="b-secondary" className="input" {...form.register('secondary_color')} />
              </div>
            </Field>
            <Field label="Couleur d’accentuation" htmlFor="b-accent" error={errors.accent_color?.message}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="color"
                  value={watched.accent_color || '#D4A84F'}
                  onChange={(e) => form.setValue('accent_color', e.target.value, { shouldDirty: true })}
                  style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid #CBD5E1', cursor: 'pointer' }}
                />
                <input id="b-accent" className="input" {...form.register('accent_color')} />
              </div>
            </Field>
          </div>
        </div>
      </Card>

      <Card title="Accueil pastoral, Horaires & Politique d’adhésion">
        <div className="form-stack">
          <Field label="Message de bienvenue aux nouveaux membres" htmlFor="b-welcome" error={errors.welcome_message?.message}>
            <textarea id="b-welcome" className="input" rows={3} {...form.register('welcome_message')} />
          </Field>
          <div className="grid-2">
            <Field label="Horaires des cultes et réunions" htmlFor="b-times" error={errors.service_times?.message}>
              <input id="b-times" className="input" placeholder="Dimanche 09h00 · Mercredi 18h30" {...form.register('service_times')} />
            </Field>
            <Field label="Politique d’inscription des membres" htmlFor="b-policy" error={errors.join_policy?.message}>
              <select id="b-policy" className="input" {...form.register('join_policy')}>
                <option value="approval">Approbation par un responsable (recommandé)</option>
                <option value="invitation">Sur invitation uniquement (code requis)</option>
                <option value="open">Adhésion directe ouverte</option>
              </select>
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Page Facebook (https)" htmlFor="b-fb" error={errors.facebook?.message}>
              <input id="b-fb" type="url" className="input" placeholder="https://facebook.com/..." {...form.register('facebook')} />
            </Field>
            <Field label="Chaîne YouTube (https)" htmlFor="b-yt" error={errors.youtube?.message}>
              <input id="b-yt" type="url" className="input" placeholder="https://youtube.com/..." {...form.register('youtube')} />
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Numéro ou lien WhatsApp" htmlFor="b-wa" error={errors.whatsapp?.message}>
              <input id="b-wa" className="input" placeholder="+225 07 00 00 00 00" {...form.register('whatsapp')} />
            </Field>
            <Field label="Site web officiel (https)" htmlFor="b-web" error={errors.website?.message}>
              <input id="b-web" type="url" className="input" placeholder="https://..." {...form.register('website')} />
            </Field>
          </div>
        </div>
      </Card>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
        <Button variant="secondary" onClick={() => form.reset()} disabled={!form.formState.isDirty}>
          Annuler les modifications
        </Button>
        <Button type="submit" icon={<Save size={16} />} loading={m.isPending} disabled={!form.formState.isDirty}>
          Enregistrer la personnalisation
        </Button>
      </div>
    </form>
  );
};

// --------------------------------------------------------------------
const SubscriptionTab: React.FC = () => {
  const { churchId, church } = useChurch();
  const q = useQuery({
    queryKey: [...qk.church(churchId), 'subscription'],
    queryFn: async () => {
      const [subs, txs] = await Promise.all([
        supabase.from('saas_subscriptions').select('*, plan:saas_plans(id, code, name, price_xof)').eq('church_id', churchId).order('created_at', { ascending: false }).limit(5),
        supabase.from('saas_transactions').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(20),
      ]);
      if (subs.error && isMissingRelation(subs.error)) return null;
      return { subs: unwrap(subs) as SaasSubscription[], txs: (txs.error ? [] : txs.data ?? []) as SaasTransaction[] };
    },
  });
  if (q.isLoading) return <SkeletonRows rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data === null) return <Unavailable title="Module abonnement indisponible" table="saas_subscriptions" />;
  const current = q.data?.subs[0];
  return (
    <div className="stack">
      <Card title="Formule actuelle" actions={<Badge tone="gold">{current?.plan?.name ?? church.plan}</Badge>}>
        {current ? (
          <DescriptionList
            items={[
              { label: 'Statut', value: <Badge tone={labelOf(SUB_STATUS, current.status).tone}>{labelOf(SUB_STATUS, current.status).label}</Badge> },
              { label: 'Tarif', value: current.plan ? `${formatMoney(current.plan.price_xof, 'XOF')} / mois` : '—' },
              { label: 'Période en cours', value: `${formatDate(current.current_period_start)} → ${formatDate(current.current_period_end)}` },
              { label: 'Fin d’essai', value: formatDate(current.trial_ends_at) },
              { label: 'Renouvellement auto', value: current.auto_renew && !current.cancel_at_period_end ? 'Oui' : 'Non' },
            ]}
          />
        ) : (
          <p className="muted">Aucun abonnement enregistré : votre église utilise la formule « {church.plan} ». Contactez le support pour changer d’offre.</p>
        )}
      </Card>
      <Card title="Historique de facturation">
        {!q.data?.txs.length ? (
          <p className="muted">Aucune transaction.</p>
        ) : (
          <div className="table-wrap">
            <table className="table responsive">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Référence</th>
                  <th>Montant</th>
                  <th>Moyen</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {q.data.txs.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Date">{formatDate(t.created_at)}</td>
                    <td data-label="Référence">
                      <code>{t.reference}</code>
                    </td>
                    <td data-label="Montant">{formatMoney(t.amount, t.currency)}</td>
                    <td data-label="Moyen">{PAYMENT_METHODS[t.payment_method] ?? t.payment_method}</td>
                    <td data-label="Statut">
                      <Badge tone={labelOf(TX_STATUS, t.status).tone}>{labelOf(TX_STATUS, t.status).label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

// --------------------------------------------------------------------
const ticketSchema = z.object({
  subject: z.string().trim().min(5, '5 caractères minimum.').max(255),
  category: z.enum(['support', 'billing', 'streaming', 'access', 'data', 'technical', 'feature_request', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  description: z.string().trim().min(20, 'Décrivez le besoin (20 caractères minimum).').max(5000),
});
const CATEGORY_LABELS: Record<string, string> = {
  support: 'Assistance générale',
  billing: 'Facturation',
  streaming: 'Diffusion en direct',
  access: 'Accès / comptes',
  data: 'Données',
  technical: 'Technique',
  feature_request: 'Suggestion',
  other: 'Autre',
  incident: 'Incident',
  onboarding: 'Démarrage',
};

const SupportTab: React.FC = () => {
  const { churchId, userId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const key = [...qk.church(churchId), 'tickets'];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await supabase.from('saas_tickets').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(50);
      if (res.error && isMissingRelation(res.error)) return null;
      return unwrap(res) as SaasTicket[];
    },
  });
  const form = useForm<z.infer<typeof ticketSchema>>({
    resolver: zodResolver(ticketSchema),
    defaultValues: { subject: '', category: 'support', priority: 'medium', description: '' },
  });
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof ticketSchema>) => {
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const rand = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      unwrap(
        await supabase.from('saas_tickets').insert({
          ticket_number: `TCK-${stamp}-${rand}`,
          church_id: churchId,
          submitted_by: userId,
          subject: v.subject,
          description: v.description,
          category: v.category,
          priority: v.priority,
          status: 'open',
        }),
      );
    },
    onSuccess: () => {
      toast.success('Demande envoyée à l’équipe support.');
      form.reset();
      setOpen(false);
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast.error(e),
  });
  if (q.isLoading) return <SkeletonRows rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data === null) return <Unavailable title="Support indisponible" table="saas_tickets" />;
  const errors = form.formState.errors;
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <Button icon={<LifeBuoy size={16} />} onClick={() => setOpen(true)}>
          Nouvelle demande
        </Button>
      </div>
      {!q.data?.length ? (
        <EmptyState icon={<Headphones size={26} />} title="Aucune demande" description="L’équipe Évangile Connect vous répond depuis son espace support." />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>N°</th>
                <th>Sujet</th>
                <th>Catégorie</th>
                <th>Priorité</th>
                <th>Statut</th>
                <th>Créée le</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((t) => (
                <tr key={t.id}>
                  <td data-label="N°">
                    <code>{t.ticket_number}</code>
                  </td>
                  <td data-label="Sujet">
                    <strong>{t.subject}</strong>
                    {t.resolution_summary && <span className="cell-sub" style={{ display: 'block' }}>Réponse : {t.resolution_summary}</span>}
                  </td>
                  <td data-label="Catégorie">{CATEGORY_LABELS[t.category] ?? t.category}</td>
                  <td data-label="Priorité">
                    <Badge tone={labelOf(PRIORITY, t.priority).tone}>{labelOf(PRIORITY, t.priority).label}</Badge>
                  </td>
                  <td data-label="Statut">
                    <Badge tone={labelOf(TICKET_STATUS, t.status).tone}>{labelOf(TICKET_STATUS, t.status).label}</Badge>
                  </td>
                  <td data-label="Créée le">{formatDate(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nouvelle demande de support"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" form="ticket-form" loading={m.isPending}>
              Envoyer
            </Button>
          </>
        }
      >
        <form id="ticket-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
          <Field label="Sujet" htmlFor="t-subject" required error={errors.subject?.message}>
            <input id="t-subject" className="input" {...form.register('subject')} />
          </Field>
          <div className="grid-2">
            <Field label="Catégorie" htmlFor="t-cat">
              <select id="t-cat" className="input" {...form.register('category')}>
                {Object.entries(CATEGORY_LABELS)
                  .filter(([k]) => !['incident', 'onboarding'].includes(k))
                  .map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Priorité" htmlFor="t-prio">
              <select id="t-prio" className="input" {...form.register('priority')}>
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
                <option value="urgent">Urgente</option>
              </select>
            </Field>
          </div>
          <Field label="Description" htmlFor="t-desc" required error={errors.description?.message} hint="N’incluez aucune donnée personnelle de personnes rencontrées.">
            <textarea id="t-desc" className="input" rows={5} {...form.register('description')} />
          </Field>
        </form>
      </Modal>
    </>
  );
};

// --------------------------------------------------------------------
const JournalTab: React.FC = () => {
  const { churchId } = useChurch();
  const q = useQuery({
    queryKey: [...qk.audit(churchId), 'all'],
    queryFn: async () => unwrap(await supabase.from('audit_logs').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(200)) as AuditLog[],
  });
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<FileText size={26} />} title="Journal vide" />;
  return (
    <div className="table-wrap">
      <table className="table responsive">
        <thead>
          <tr>
            <th>Date</th>
            <th>Action</th>
            <th>Objet</th>
            <th>Détails</th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((l) => (
            <tr key={l.id}>
              <td data-label="Date" className="nowrap">
                {formatDateTime(l.created_at)}
              </td>
              <td data-label="Action">
                <code>{l.action}</code>
              </td>
              <td data-label="Objet">{l.entity_type}</td>
              <td data-label="Détails" className="truncate" title={JSON.stringify(l.metadata ?? {})}>
                {Object.keys(l.metadata ?? {}).length ? JSON.stringify(l.metadata) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// --------------------------------------------------------------------
const DangerTab: React.FC = () => {
  const { church, churchId, userId } = useChurch();
  const confirm = useConfirm();
  const toast = useToast();
  // Le statut d'activation et la formule sont gérés par la plateforme
  // (trigger guard_church_privileged_columns) : l'administrateur en fait la demande.
  const m = useMutation({
    mutationFn: async (reason: string) => {
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const rand = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      unwrap(
        await supabase.from('saas_tickets').insert({
          ticket_number: `TCK-${stamp}-${rand}`,
          church_id: churchId,
          submitted_by: userId,
          subject: church.is_active ? 'Demande de désactivation de l’espace' : 'Demande de réactivation de l’espace',
          description: reason,
          category: 'access',
          priority: 'high',
          status: 'open',
        }),
      );
      await logChurchAudit(churchId, church.is_active ? 'church.deactivation_requested' : 'church.reactivation_requested', 'church', churchId);
    },
    onSuccess: () => toast.success('Demande transmise à l’équipe plateforme.'),
    onError: (e) => toast.error(e),
  });
  return (
    <Card title="Statut de l’espace" subtitle="Opérations sensibles, journalisées">
      <Notice tone={church.is_active ? 'info' : 'warning'}>
        L’espace est actuellement <strong>{church.is_active ? 'actif' : 'désactivé'}</strong>. Le statut d’activation et la formule sont gérés par la
        plateforme : votre demande est transmise au support et traitée selon une procédure documentée.
      </Notice>
      <Button
        variant={church.is_active ? 'danger' : 'primary'}
        icon={church.is_active ? <Power size={16} /> : <Building2 size={16} />}
        loading={m.isPending}
        onClick={async () => {
          const { confirmed, reason } = await confirm({
            title: church.is_active ? 'Demander la désactivation de l’espace ?' : 'Demander la réactivation ?',
            message: 'Un ticket prioritaire sera ouvert auprès de l’équipe Évangile Connect.',
            confirmLabel: 'Envoyer la demande',
            tone: church.is_active ? 'danger' : 'primary',
            requireText: church.is_active ? church.name : undefined,
            withReason: { label: 'Motif de la demande', required: true },
          });
          if (confirmed && reason) m.mutate(reason);
        }}
      >
        {church.is_active ? 'Demander la désactivation' : 'Demander la réactivation'}
      </Button>
    </Card>
  );
};
