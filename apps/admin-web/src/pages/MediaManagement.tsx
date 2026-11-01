import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Copy, ExternalLink, Eye, EyeOff, Film, FolderPlus, Headphones, Key, MessageSquareOff, Pencil, Plus, Radio, RefreshCw, Square, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChurch } from '../context/AuthContext';
import { logChurchAudit, qk } from '../lib/api';
import { DataError, unwrap } from '../lib/postgrest';
import { STREAM_STATUS, formatDate, formatDateTime, formatNumber, fromDateTimeLocal, labelOf, toDateTimeLocal } from '../lib/format';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  Select,
  SkeletonRows,
  Tabs,
  Toolbar,
  useConfirm,
} from '../components/ui';
import { useToast } from '../components/Toast';
import type { LiveChatMessage, LiveStream, MediaCategory, MediaItem, MediaSeries } from '../types';

const safeUrl = z
  .string()
  .trim()
  .url('URL invalide.')
  .refine((u) => /^https?:\/\//i.test(u), 'Seules les URL http(s) sont acceptées.');

/** N'affiche un lien que s'il est http(s) (pas de javascript:). */
const SafeLink: React.FC<{ href?: string | null; children: React.ReactNode }> = ({ href, children }) =>
  href && /^https?:\/\//i.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="link-btn" style={{ padding: 0 }}>
      {children} <ExternalLink size={12} />
    </a>
  ) : (
    <span className="muted">—</span>
  );

function duration(sec: number) {
  if (!sec) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export const MediaManagement: React.FC = () => {
  const [tab, setTab] = useState('items');
  return (
    <>
      <PageHeader eyebrow="Administration" title="Médias & directs" subtitle="Prédications audio, enseignements vidéo, cultes en direct et modération du chat." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'items', label: 'Contenus' },
          { id: 'live', label: 'Directs' },
          { id: 'chat', label: 'Modération du chat' },
          { id: 'series', label: 'Séries' },
        ]}
      />
      {tab === 'items' && <ItemsTab />}
      {tab === 'live' && <LiveTab />}
      {tab === 'chat' && <ChatTab />}
      {tab === 'series' && <SeriesTab />}
    </>
  );
};

// --------------------------------------------------------------------
const itemSchema = z.object({
  title: z.string().trim().min(2).max(255),
  description: z.string().trim().max(2000).optional(),
  type: z.enum(['audio', 'video']),
  media_url: safeUrl,
  thumbnail_url: safeUrl.optional().or(z.literal('')),
  speaker_name: z.string().trim().max(255).optional(),
  duration_minutes: z.coerce.number().min(0).max(1440),
  series_id: z.string().optional(),
  category_id: z.string().optional(),
  is_published: z.boolean(),
  is_download_allowed: z.boolean(),
  // Public : visible dans le fil de TOUS les utilisateurs, y compris sans église
  is_public: z.boolean(),
});

const ItemsTab: React.FC = () => {
  const { churchId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [type, setType] = useState('');
  const [editing, setEditing] = useState<MediaItem | 'new' | null>(null);

  const q = useQuery({
    queryKey: [...qk.media(churchId), 'items'],
    queryFn: async () => unwrap(await supabase.from('media_items').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(500)) as MediaItem[],
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.media(churchId) });

  const toggle = useMutation({
    mutationFn: async (i: MediaItem) => {
      const rows = unwrap(await supabase.from('media_items').update({ is_published: !i.is_published }).eq('id', i.id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
    },
    onSuccess: (_, i) => {
      toast.success(i.is_published ? 'Contenu dépublié.' : 'Contenu publié.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: async (i: MediaItem) => {
      const rows = unwrap(await supabase.from('media_items').delete().eq('id', i.id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Suppression refusée.', '42501');
      await logChurchAudit(churchId, 'media.deleted', 'media_item', i.id, { title: i.title });
    },
    onSuccess: () => {
      toast.success('Contenu supprimé.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });

  const rows = (q.data ?? []).filter((i) => !type || i.type === type);

  return (
    <>
      <Toolbar>
        <Select
          label="Type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[
            { value: '', label: 'Tous les types' },
            { value: 'audio', label: 'Audio' },
            { value: 'video', label: 'Vidéo' },
          ]}
        />
        <span style={{ flex: 1 }} />
        <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
          Ajouter un contenu
        </Button>
      </Toolbar>
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Film size={26} />} title="Aucun contenu" description="Ajoutez une prédication ou un enseignement hébergé sur une plateforme légitime." />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Titre</th>
                <th>Type</th>
                <th>Orateur</th>
                <th>Durée</th>
                <th>Vues</th>
                <th>Statut</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td data-label="Titre">
                    <strong>{i.title}</strong>
                    <span className="cell-sub" style={{ display: 'block' }}>
                      <SafeLink href={i.media_url}>Ouvrir</SafeLink> · {formatDate(i.created_at)}
                    </span>
                  </td>
                  <td data-label="Type">
                    {i.type === 'audio' ? (
                      <Badge tone="info">
                        <Headphones size={12} /> Audio
                      </Badge>
                    ) : (
                      <Badge tone="primary">
                        <Film size={12} /> Vidéo
                      </Badge>
                    )}
                  </td>
                  <td data-label="Orateur">{i.speaker_name ?? '—'}</td>
                  <td data-label="Durée">{duration(i.duration_seconds)}</td>
                  <td data-label="Vues">{formatNumber(i.view_count)}</td>
                  <td data-label="Statut">
                    {i.is_published ? <Badge tone="success">Publié</Badge> : <Badge tone="neutral">Brouillon</Badge>}
                    {i.visibility === 'public' ? <> <Badge tone="info">Public</Badge></> : null}
                  </td>
                  <td className="row-actions">
                    <IconButton label={i.is_published ? 'Dépublier' : 'Publier'} onClick={() => toggle.mutate(i)} disabled={toggle.isPending}>
                      {i.is_published ? <EyeOff size={16} /> : <Eye size={16} />}
                    </IconButton>
                    <IconButton label="Modifier" onClick={() => setEditing(i)}>
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton
                      label="Supprimer"
                      tone="danger"
                      onClick={async () => {
                        const { confirmed } = await confirm({
                          title: `Supprimer « ${i.title} » ?`,
                          message: 'Le contenu et la progression des auditeurs seront supprimés définitivement.',
                          confirmLabel: 'Supprimer',
                        });
                        if (confirmed) remove.mutate(i);
                      }}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <ItemFormModal item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onDone={invalidate} />}
    </>
  );
};

const ItemFormModal: React.FC<{ item?: MediaItem; onClose: () => void; onDone: () => void }> = ({ item, onClose, onDone }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const refs = useQuery({
    queryKey: [...qk.media(churchId), 'refs'],
    queryFn: async () => {
      const [series, cats] = await Promise.all([
        supabase.from('media_series').select('id, title').eq('church_id', churchId).order('title'),
        supabase.from('media_categories').select('id, name').order('name'),
      ]);
      return { series: (unwrap(series) ?? []) as Pick<MediaSeries, 'id' | 'title'>[], cats: (unwrap(cats) ?? []) as Pick<MediaCategory, 'id' | 'name'>[] };
    },
  });
  const form = useForm<z.infer<typeof itemSchema>>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      title: item?.title ?? '',
      description: item?.description ?? '',
      type: item?.type ?? 'audio',
      media_url: item?.media_url ?? '',
      thumbnail_url: item?.thumbnail_url ?? '',
      speaker_name: item?.speaker_name ?? '',
      duration_minutes: item ? Math.round(item.duration_seconds / 60) : 0,
      series_id: item?.series_id ?? '',
      category_id: item?.category_id ?? '',
      is_published: item?.is_published ?? true,
      is_download_allowed: item?.is_download_allowed ?? true,
      is_public: item?.visibility === 'public',
    },
  });
  const errors = form.formState.errors;
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof itemSchema>) => {
      const payload = {
        title: v.title,
        description: v.description || null,
        type: v.type,
        media_url: v.media_url,
        thumbnail_url: v.thumbnail_url || null,
        speaker_name: v.speaker_name || null,
        duration_seconds: Math.round(v.duration_minutes * 60),
        series_id: v.series_id || null,
        category_id: v.category_id || null,
        is_published: v.is_published,
        is_download_allowed: v.is_download_allowed,
        visibility: v.is_public ? 'public' : 'church',
      };
      if (item) {
        const rows = unwrap(await supabase.from('media_items').update(payload).eq('id', item.id).eq('church_id', churchId).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
      } else unwrap(await supabase.from('media_items').insert({ ...payload, church_id: churchId }));
    },
    onSuccess: () => {
      toast.success(item ? 'Contenu mis à jour.' : 'Contenu ajouté.');
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={item ? 'Modifier le contenu' : 'Nouveau contenu'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="media-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="media-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Titre" htmlFor="m-title" required error={errors.title?.message}>
          <input id="m-title" className="input" {...form.register('title')} />
        </Field>
        <div className="grid-2">
          <Field label="Type" htmlFor="m-type" required>
            <select id="m-type" className="input" {...form.register('type')}>
              <option value="audio">Audio</option>
              <option value="video">Vidéo</option>
            </select>
          </Field>
          <Field label="Durée (minutes)" htmlFor="m-duration" error={errors.duration_minutes?.message}>
            <input id="m-duration" type="number" min={0} className="input" {...form.register('duration_minutes')} />
          </Field>
        </div>
        <Field label="URL du média" htmlFor="m-url" required error={errors.media_url?.message} hint="Hébergement légitime uniquement (droits de diffusion requis).">
          <input id="m-url" type="url" className="input" {...form.register('media_url')} />
        </Field>
        <Field label="URL de la miniature" htmlFor="m-thumb" error={errors.thumbnail_url?.message}>
          <input id="m-thumb" type="url" className="input" {...form.register('thumbnail_url')} />
        </Field>
        <div className="grid-2">
          <Field label="Orateur" htmlFor="m-speaker">
            <input id="m-speaker" className="input" {...form.register('speaker_name')} />
          </Field>
          <Field label="Série" htmlFor="m-series">
            <select id="m-series" className="input" {...form.register('series_id')}>
              <option value="">Aucune</option>
              {(refs.data?.series ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Catégorie" htmlFor="m-cat">
          <select id="m-cat" className="input" {...form.register('category_id')}>
            <option value="">Aucune</option>
            {(refs.data?.cats ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description" htmlFor="m-desc">
          <textarea id="m-desc" className="input" rows={3} {...form.register('description')} />
        </Field>
        <div className="check-grid">
          <label className="check">
            <input type="checkbox" {...form.register('is_published')} /> <span>Publié</span>
          </label>
          <label className="check">
            <input type="checkbox" {...form.register('is_download_allowed')} /> <span>Téléchargement autorisé</span>
          </label>
          <label className="check">
            <input type="checkbox" {...form.register('is_public')} /> <span>Public (visible par tous, même sans église)</span>
          </label>
        </div>
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
const liveSchema = z
  .object({
    title: z.string().trim().min(2).max(255),
    description: z.string().trim().max(2000).optional(),
    stream_url: safeUrl.optional().or(z.literal('')),
    preview_image_url: safeUrl.optional().or(z.literal('')),
    scheduled_start: z.string().min(1, 'Début requis.'),
    scheduled_end: z.string().optional(),
    is_chat_enabled: z.boolean(),
  })
  .refine((v) => !v.scheduled_end || new Date(v.scheduled_end) > new Date(v.scheduled_start), { path: ['scheduled_end'], message: 'La fin doit suivre le début.' });

const LiveTab: React.FC = () => {
  const { churchId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<LiveStream | 'new' | null>(null);
  const [showStreamKey, setShowStreamKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Clé de flux dédiée par défaut pour l'église (dérivée de churchId)
  const defaultStreamKey = `ec_live_${churchId.replace(/-/g, '').slice(0, 12)}_${churchId.slice(-4)}`;

  const q = useQuery({
    queryKey: [...qk.media(churchId), 'live'],
    queryFn: async () => unwrap(await supabase.from('live_streams').select('*').eq('church_id', churchId).order('scheduled_start', { ascending: false }).limit(200)) as LiveStream[],
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.media(churchId) });

  const setStatus = useMutation({
    mutationFn: async ({ s, status }: { s: LiveStream; status: LiveStream['status'] }) => {
      if (status === 'live' && !s.stream_url) {
        throw new Error("Impossible de lancer le direct : aucune URL de flux active n'est configurée.");
      }
      const rows = unwrap(await supabase.from('live_streams').update({ status }).eq('id', s.id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Action refusée.', '42501');
      await logChurchAudit(churchId, status === 'live' ? 'live_stream.started' : 'live_stream.ended', 'live_stream', s.id);
    },
    onSuccess: (_, v) => {
      toast.success(v.status === 'live' ? 'Direct lancé.' : 'Direct terminé.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });

  const remove = useMutation({
    mutationFn: async (s: LiveStream) => {
      const rows = unwrap(await supabase.from('live_streams').delete().eq('id', s.id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Suppression refusée.', '42501');
      await logChurchAudit(churchId, 'live_stream.deleted', 'live_stream', s.id);
    },
    onSuccess: () => {
      toast.success('Direct supprimé.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });

  const copyKeyToClipboard = () => {
    navigator.clipboard.writeText(defaultStreamKey).then(() => {
      setCopiedKey(true);
      toast.success('Clé de flux copiée dans le presse-papier.');
      setTimeout(() => setCopiedKey(false), 2500);
    }).catch(() => toast.error('Échec de copie.'));
  };

  return (
    <>
      {/* Paramètres d'encodage RTMPS pour les diffuseurs */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Paramètres d’encodage & Diffusion (OBS Studio / vMix)</h3>
            <p className="cell-sub" style={{ margin: '4px 0 0 0' }}>
              Coordonnées d’ingestion RTMPS sécurisées pour la diffusion en direct de vos cultes et rassemblements.
            </p>
          </div>
          <Badge tone="primary">Ingestion CDN</Badge>
        </div>
        <div className="card-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          <div>
            <span className="cell-sub" style={{ display: 'block', marginBottom: 4 }}>URL du serveur (Serveur RTMP)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="text" readOnly className="input" value="rtmps://live.evangileconnect.ci/live" style={{ flex: 1, fontFamily: 'monospace', fontSize: 13 }} />
              <Button size="sm" variant="secondary" onClick={() => {
                navigator.clipboard.writeText('rtmps://live.evangileconnect.ci/live');
                toast.success('URL du serveur copiée.');
              }}>
                <Copy size={14} />
              </Button>
            </div>
          </div>
          <div>
            <span className="cell-sub" style={{ display: 'block', marginBottom: 4 }}>Clé de flux sécurisée (Stream Key)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type={showStreamKey ? 'text' : 'password'}
                readOnly
                className="input"
                value={defaultStreamKey}
                style={{ flex: 1, fontFamily: 'monospace', fontSize: 13 }}
              />
              <IconButton label={showStreamKey ? 'Masquer la clé' : 'Afficher la clé'} onClick={() => setShowStreamKey(!showStreamKey)}>
                {showStreamKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </IconButton>
              <Button size="sm" variant="secondary" icon={copiedKey ? <Check size={14} /> : <Copy size={14} />} onClick={copyKeyToClipboard}>
                {copiedKey ? 'Copié' : 'Copier'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Toolbar>
        <span style={{ flex: 1 }} />
        <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
          Programmer un direct
        </Button>
      </Toolbar>
      {q.isLoading ? (
        <SkeletonRows />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState icon={<Radio size={26} />} title="Aucun direct programmé" />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Direct</th>
                <th>Début</th>
                <th>Flux</th>
                <th>Chat</th>
                <th>Spectateurs</th>
                <th>Statut</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((s) => {
                const st = labelOf(STREAM_STATUS, s.status);
                return (
                  <tr key={s.id}>
                    <td data-label="Direct">
                      <strong>{s.title}</strong>
                    </td>
                    <td data-label="Début">{formatDateTime(s.scheduled_start)}</td>
                    <td data-label="Flux">
                      <SafeLink href={s.stream_url}>Flux</SafeLink>
                    </td>
                    <td data-label="Chat">{s.is_chat_enabled ? 'Activé' : 'Désactivé'}</td>
                    <td data-label="Spectateurs">{s.status === 'live' ? formatNumber(s.viewer_count ?? 1) : '—'}</td>
                    <td data-label="Statut">
                      <Badge tone={st.tone} dot={s.status === 'live'}>
                        {st.label}
                      </Badge>
                    </td>
                    <td className="row-actions">
                      {s.status === 'upcoming' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Radio size={14} />}
                          onClick={() => {
                            if (!s.stream_url) {
                              toast.error("Veuillez renseigner l'URL du flux avant de lancer le direct.");
                              return;
                            }
                            setStatus.mutate({ s, status: 'live' });
                          }}
                        >
                          Lancer
                        </Button>
                      )}
                      {s.status === 'live' && (
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<Square size={14} />}
                          onClick={async () => {
                            const { confirmed } = await confirm({ title: 'Terminer le direct ?', message: 'Les spectateurs ne verront plus le flux.', confirmLabel: 'Terminer' });
                            if (confirmed) setStatus.mutate({ s, status: 'ended' });
                          }}
                        >
                          Terminer
                        </Button>
                      )}
                      <IconButton label="Modifier" onClick={() => setEditing(s)}>
                        <Pencil size={16} />
                      </IconButton>
                      <IconButton
                        label="Supprimer"
                        tone="danger"
                        disabled={s.status === 'live'}
                        onClick={async () => {
                          const { confirmed } = await confirm({
                            title: `Supprimer « ${s.title} » ?`,
                            message: 'Le direct et son chat seront supprimés.',
                            confirmLabel: 'Supprimer',
                          });
                          if (confirmed) remove.mutate(s);
                        }}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <LiveFormModal stream={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onDone={invalidate} />}
    </>
  );
};

const LiveFormModal: React.FC<{ stream?: LiveStream; onClose: () => void; onDone: () => void }> = ({ stream, onClose, onDone }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const form = useForm<z.infer<typeof liveSchema>>({
    resolver: zodResolver(liveSchema),
    defaultValues: {
      title: stream?.title ?? '',
      description: stream?.description ?? '',
      stream_url: stream?.stream_url ?? '',
      preview_image_url: stream?.preview_image_url ?? '',
      scheduled_start: toDateTimeLocal(stream?.scheduled_start),
      scheduled_end: toDateTimeLocal(stream?.scheduled_end),
      is_chat_enabled: stream?.is_chat_enabled ?? true,
    },
  });
  const errors = form.formState.errors;
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof liveSchema>) => {
      const payload = {
        title: v.title,
        description: v.description || null,
        stream_url: v.stream_url || null,
        preview_image_url: v.preview_image_url || null,
        scheduled_start: fromDateTimeLocal(v.scheduled_start),
        scheduled_end: fromDateTimeLocal(v.scheduled_end),
        is_chat_enabled: v.is_chat_enabled,
      };
      if (stream) {
        const rows = unwrap(await supabase.from('live_streams').update(payload).eq('id', stream.id).eq('church_id', churchId).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
      } else unwrap(await supabase.from('live_streams').insert({ ...payload, church_id: churchId, status: 'upcoming' }));
    },
    onSuccess: () => {
      toast.success(stream ? 'Direct mis à jour.' : 'Direct programmé.');
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={stream ? 'Modifier le direct' : 'Programmer un direct'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="live-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="live-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Titre" htmlFor="l-title" required error={errors.title?.message}>
          <input id="l-title" className="input" {...form.register('title')} />
        </Field>
        <div className="grid-2">
          <Field label="Début" htmlFor="l-start" required error={errors.scheduled_start?.message}>
            <input id="l-start" type="datetime-local" className="input" {...form.register('scheduled_start')} />
          </Field>
          <Field label="Fin" htmlFor="l-end" error={errors.scheduled_end?.message}>
            <input id="l-end" type="datetime-local" className="input" {...form.register('scheduled_end')} />
          </Field>
        </div>
        <Field label="URL du flux (HLS .m3u8, embed vidéo)" htmlFor="l-url" error={errors.stream_url?.message}>
          <input id="l-url" type="url" className="input" placeholder="https://..." {...form.register('stream_url')} />
        </Field>
        <Field label="Image d’aperçu" htmlFor="l-img" error={errors.preview_image_url?.message}>
          <input id="l-img" type="url" className="input" placeholder="https://..." {...form.register('preview_image_url')} />
        </Field>
        <Field label="Description" htmlFor="l-desc">
          <textarea id="l-desc" className="input" rows={3} {...form.register('description')} />
        </Field>
        <label className="check">
          <input type="checkbox" {...form.register('is_chat_enabled')} /> <span>Chat activé (modéré en temps réel)</span>
        </label>
      </form>
    </Modal>
  );
};

// --------------------------------------------------------------------
const ChatTab: React.FC = () => {
  const { churchId } = useChurch();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...qk.media(churchId), 'chat'],
    queryFn: async () =>
      unwrap(await supabase.from('live_chat_messages').select('*').eq('church_id', churchId).order('created_at', { ascending: false }).limit(100)) as LiveChatMessage[],
    refetchInterval: 15_000,
  });
  const hide = useMutation({
    mutationFn: async (msg: LiveChatMessage) => {
      const rows = unwrap(
        await supabase.from('live_chat_messages').update({ is_hidden: true, is_moderated: true }).eq('id', msg.id).eq('church_id', churchId).select('id'),
      ) as unknown[];
      if (!rows.length) throw new DataError('Modération refusée.', '42501');
      await logChurchAudit(churchId, 'chat.message_hidden', 'live_chat_message', msg.id);
    },
    onSuccess: () => {
      toast.success('Message masqué.');
      qc.invalidateQueries({ queryKey: [...qk.media(churchId), 'chat'] });
    },
    onError: (e) => toast.error(e),
  });
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<MessageSquareOff size={26} />} title="Aucun message dans le chat" description="Les messages modérés n’apparaissent plus." />;
  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Messages récents du direct</h3>
        <Badge tone="neutral">{q.data.length} messages</Badge>
      </div>
      <div className="card-body">
        <ul className="list-rows">
          {q.data.map((m) => (
            <li key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <strong>{m.user_name}</strong> <span className="cell-sub">{formatDateTime(m.created_at)}</span>
                <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 4 }}>{m.message}</div>
              </div>
              <Button size="sm" variant="ghost" icon={<EyeOff size={14} />} onClick={() => hide.mutate(m)} disabled={hide.isPending}>
                Masquer
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

// --------------------------------------------------------------------
const seriesSchema = z.object({
  title: z.string().trim().min(2, 'Le titre doit comporter au moins 2 caractères.').max(255),
  description: z.string().trim().max(2000).optional(),
  speaker_name: z.string().trim().max(255).optional(),
  category_id: z.string().optional(),
  cover_url: safeUrl.optional().or(z.literal('')),
  is_published: z.boolean(),
});

const SeriesTab: React.FC = () => {
  const { churchId } = useChurch();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<MediaSeries | 'new' | null>(null);

  const q = useQuery({
    queryKey: [...qk.media(churchId), 'series'],
    queryFn: async () => unwrap(await supabase.from('media_series').select('*').eq('church_id', churchId).order('created_at', { ascending: false })) as MediaSeries[],
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: [...qk.media(churchId), 'series'] });

  const remove = useMutation({
    mutationFn: async (s: MediaSeries) => {
      const rows = unwrap(await supabase.from('media_series').delete().eq('id', s.id).eq('church_id', churchId).select('id')) as unknown[];
      if (!rows.length) throw new DataError('Suppression refusée.', '42501');
      await logChurchAudit(churchId, 'media_series.deleted', 'media_series', s.id);
    },
    onSuccess: () => {
      toast.success('Série supprimée.');
      invalidate();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <>
      <Toolbar>
        <span style={{ flex: 1 }} />
        <Button icon={<FolderPlus size={16} />} onClick={() => setEditing('new')}>
          Nouvelle série
        </Button>
      </Toolbar>
      {q.isLoading ? (
        <SkeletonRows rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState title="Aucune série d'enseignement" description="Regroupez vos prédications et formations bibliques en séries thématiques." />
      ) : (
        <div className="table-wrap">
          <table className="table responsive">
            <thead>
              <tr>
                <th>Série</th>
                <th>Orateur</th>
                <th>Épisodes</th>
                <th>Statut</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((s) => (
                <tr key={s.id}>
                  <td data-label="Série">
                    <strong>{s.title}</strong>
                    {s.description && <div className="cell-sub" style={{ maxWidth: 320, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.description}</div>}
                  </td>
                  <td data-label="Orateur">{s.speaker_name ?? '—'}</td>
                  <td data-label="Épisodes">{formatNumber(s.episodes_count)}</td>
                  <td data-label="Statut">{s.is_published ? <Badge tone="success">Publiée</Badge> : <Badge>Brouillon</Badge>}</td>
                  <td className="row-actions">
                    <IconButton label="Modifier" onClick={() => setEditing(s)}>
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton
                      label="Supprimer"
                      tone="danger"
                      onClick={async () => {
                        const { confirmed } = await confirm({
                          title: `Supprimer la série « ${s.title} » ?`,
                          message: 'Les médias rattachés ne seront pas supprimés mais ne seront plus associés à cette série.',
                          confirmLabel: 'Supprimer',
                        });
                        if (confirmed) remove.mutate(s);
                      }}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <SeriesFormModal series={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onDone={invalidate} />}
    </>
  );
};

const SeriesFormModal: React.FC<{ series?: MediaSeries; onClose: () => void; onDone: () => void }> = ({ series, onClose, onDone }) => {
  const { churchId } = useChurch();
  const toast = useToast();
  const cats = useQuery({
    queryKey: ['media-categories', churchId],
    queryFn: async () => unwrap(await supabase.from('media_categories').select('id, name').order('name')) as Pick<MediaCategory, 'id' | 'name'>[],
  });
  const form = useForm<z.infer<typeof seriesSchema>>({
    resolver: zodResolver(seriesSchema),
    defaultValues: {
      title: series?.title ?? '',
      description: series?.description ?? '',
      speaker_name: series?.speaker_name ?? '',
      category_id: series?.category_id ?? '',
      cover_url: series?.cover_url ?? '',
      is_published: series?.is_published ?? true,
    },
  });
  const errors = form.formState.errors;
  const m = useMutation({
    mutationFn: async (v: z.infer<typeof seriesSchema>) => {
      const payload = {
        title: v.title,
        description: v.description || null,
        speaker_name: v.speaker_name || null,
        category_id: v.category_id || null,
        cover_url: v.cover_url || null,
        is_published: v.is_published,
      };
      if (series) {
        const rows = unwrap(await supabase.from('media_series').update(payload).eq('id', series.id).eq('church_id', churchId).select('id')) as unknown[];
        if (!rows.length) throw new DataError('Modification refusée.', '42501');
        await logChurchAudit(churchId, 'media_series.updated', 'media_series', series.id);
      } else {
        const rows = unwrap(await supabase.from('media_series').insert({ ...payload, church_id: churchId }).select('id')) as { id: string }[];
        if (rows?.[0]?.id) await logChurchAudit(churchId, 'media_series.created', 'media_series', rows[0].id);
      }
    },
    onSuccess: () => {
      toast.success(series ? 'Série mise à jour.' : 'Série créée.');
      onDone();
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={series ? 'Modifier la série' : 'Nouvelle série d’enseignement'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="series-form" loading={m.isPending}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="series-form" className="form-stack" noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))}>
        <Field label="Titre de la série" htmlFor="s-title" required error={errors.title?.message}>
          <input id="s-title" className="input" placeholder="Ex: Fondements de la foi chrétienne" {...form.register('title')} />
        </Field>
        <div className="grid-2">
          <Field label="Orateur / Enseignant" htmlFor="s-speaker">
            <input id="s-speaker" className="input" placeholder="Ex: Pasteur Jean-Paul" {...form.register('speaker_name')} />
          </Field>
          <Field label="Catégorie" htmlFor="s-cat">
            <select id="s-cat" className="input" {...form.register('category_id')}>
              <option value="">Aucune</option>
              {(cats.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="URL de l'image de couverture" htmlFor="s-cover" error={errors.cover_url?.message}>
          <input id="s-cover" type="url" className="input" placeholder="https://..." {...form.register('cover_url')} />
        </Field>
        <Field label="Description de la série" htmlFor="s-desc">
          <textarea id="s-desc" className="input" rows={3} placeholder="Présentation du thème et des objectifs spirituels..." {...form.register('description')} />
        </Field>
        <label className="check">
          <input type="checkbox" {...form.register('is_published')} /> <span>Publiée (visible dans l'application mobile)</span>
        </label>
      </form>
    </Modal>
  );
};
