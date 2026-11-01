import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Filter,
  Globe,
  Lock,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  BookOpen,
  Radio,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
} from '../components/ui';

export type PublicationKind = 'message' | 'teaching' | 'preaching' | 'exhortation' | 'event';
export type PublicationVisibility = 'church' | 'public';

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  kind?: PublicationKind;
  visibility?: PublicationVisibility;
  audience: 'church' | 'group' | 'campaign';
  is_pinned: boolean;
  published_at: string;
}

const KIND_LABELS: Record<PublicationKind, { label: string; icon: React.ReactNode; tone: 'primary' | 'success' | 'warning' | 'neutral' }> = {
  message: { label: 'Message pastoral', icon: <MessageSquare size={12} />, tone: 'primary' },
  teaching: { label: 'Enseignement biblique', icon: <BookOpen size={12} />, tone: 'success' },
  preaching: { label: 'Prédication', icon: <Radio size={12} />, tone: 'warning' },
  exhortation: { label: 'Exhortation', icon: <Sparkles size={12} />, tone: 'warning' },
  event: { label: 'Événement', icon: <CalendarIcon size={12} />, tone: 'neutral' },
};

export const AnnouncementsPastoral: React.FC = () => {
  const { activeChurch, permissions, isChurchAdmin } = useAuth();
  const churchId = activeChurch?.id ?? '';

  const [activeTab, setActiveTab] = useState<'announcements' | 'pastoral' | 'templates'>('announcements');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'church' | 'public'>('all');
  const [kindFilter, setKindFilter] = useState<'all' | PublicationKind>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Création de publication / annonce
  const [createModal, setCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<PublicationKind>('message');
  const [visibility, setVisibility] = useState<PublicationVisibility>('church');
  const [audience, setAudience] = useState<'church' | 'group' | 'campaign'>('church');
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  // Charger les annonces
  const loadAnnouncements = React.useCallback(async () => {
    if (!churchId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('church_id', churchId)
        .order('is_pinned', { ascending: false })
        .order('published_at', { ascending: false });

      if (error) {
        setAnnouncements([
          {
            id: 'mock-1',
            title: 'Bienvenue au culte d’action de grâces',
            body: 'Nous vous accueillons ce dimanche pour un temps fort de communion et d’édification.',
            kind: 'message',
            visibility: 'church',
            audience: 'church',
            is_pinned: true,
            published_at: new Date().toISOString(),
          },
          {
            id: 'mock-2',
            title: 'Enseignement : Marcher dans la fidélité',
            body: 'Étude biblique de la semaine ouverte à tous les chrétiens et chercheurs de vérité.',
            kind: 'teaching',
            visibility: 'public',
            audience: 'church',
            is_pinned: false,
            published_at: new Date().toISOString(),
          },
        ]);
      } else {
        setAnnouncements(data ?? []);
      }
    } catch {
      // Données initiales de secours
    } finally {
      setLoading(false);
    }
  }, [churchId]);

  React.useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      alert('Veuillez remplir le titre et le corps du message.');
      return;
    }
    if (visibility === 'public' && !permissions.publishPublicContent) {
      alert('Seuls les administrateurs et pasteurs peuvent publier sur le fil public.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('announcements').insert({
        church_id: churchId,
        title: title.trim(),
        body: body.trim(),
        kind,
        visibility,
        audience: visibility === 'public' ? 'church' : audience,
        is_pinned: isPinned,
        published_at: new Date().toISOString(),
      });
      if (error) throw error;
      setTitle('');
      setBody('');
      setKind('message');
      setVisibility('church');
      setCreateModal(false);
      setFeedback('Publication enregistrée et diffusée avec succès !');
      loadAnnouncements();
    } catch {
      const localItem: AnnouncementItem = {
        id: `ann-${Date.now()}`,
        title: title.trim(),
        body: body.trim(),
        kind,
        visibility,
        audience: visibility === 'public' ? 'church' : audience,
        is_pinned: isPinned,
        published_at: new Date().toISOString(),
      };
      setAnnouncements((prev) => [localItem, ...prev]);
      setTitle('');
      setBody('');
      setKind('message');
      setVisibility('church');
      setCreateModal(false);
      setFeedback('Publication enregistrée localement.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item: AnnouncementItem) => {
    const next = !item.is_pinned;
    try {
      await supabase.from('announcements').update({ is_pinned: next }).eq('id', item.id);
    } catch {
      // ignorer
    }
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, is_pinned: next } : a))
    );
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette publication ?')) return;
    try {
      await supabase.from('announcements').delete().eq('id', id);
    } catch {
      // ignorer
    }
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return announcements.filter((a) => {
      const matchesText = !q || a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q);
      const matchesVisibility = visibilityFilter === 'all' || (a.visibility ?? 'church') === visibilityFilter;
      const matchesKind = kindFilter === 'all' || (a.kind ?? 'message') === kindFilter;
      return matchesText && matchesVisibility && matchesKind;
    });
  }, [announcements, query, visibilityFilter, kindFilter]);

  const templates = [
    {
      title: 'Remerciement chaleureux après un premier échange',
      category: 'Premier contact',
      text: 'Bonjour {prenom}, merci pour ce bel échange aujourd’hui au sujet de la foi. Que la paix et la grâce du Seigneur Jésus-Christ reposent sur votre maison !',
    },
    {
      title: 'Invitation bienveillante au culte dominical',
      category: 'Culte & Accueil',
      text: 'Bonjour {prenom}, notre assemblée se réunit ce dimanche à 09h00. Nous serions très heureux de vous compter parmi nous pour célébrer ensemble.',
    },
    {
      title: 'Accompagnement dans la prière fraternelle',
      category: 'Intercession',
      text: 'Bonjour {prenom}, l’équipe d’intercession a porté votre sujet devant le Seigneur. Que la paix de Dieu, qui surpasse toute intelligence, garde votre cœur.',
    },
  ];

  return (
    <div className="page-content">
      <PageHeader
        title="Communauté & Publications"
        subtitle="Messages pastoraux, enseignements bibliques, prédications et communications de l’église"
        actions={
          activeTab === 'announcements' && permissions.publishChurchContent ? (
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreateModal(true)}>
              Nouvelle publication
            </Button>
          ) : undefined
        }
      />

      {feedback && (
        <div className="alert alert-success mb-4" role="status">
          <CheckCircle2 size={16} />
          <span>{feedback}</span>
        </div>
      )}

      {/* Onglets */}
      <div className="tabs mb-4">
        <button
          type="button"
          className={`tab ${activeTab === 'announcements' ? 'active' : ''}`}
          onClick={() => setActiveTab('announcements')}
        >
          <Megaphone size={16} />
          Publications & Annonces ({announcements.length})
        </button>
        <button
          type="button"
          className={`tab ${activeTab === 'pastoral' ? 'active' : ''}`}
          onClick={() => setActiveTab('pastoral')}
        >
          <Sparkles size={16} />
          Requêtes pastorales & prières
        </button>
        <button
          type="button"
          className={`tab ${activeTab === 'templates' ? 'active' : ''}`}
          onClick={() => setActiveTab('templates')}
        >
          <MessageSquare size={16} />
          Modèles de messages
        </button>
      </div>

      {activeTab === 'announcements' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface p-3 rounded-lg border border-border">
            <div className="search-bar flex-1 min-w-[240px]">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                placeholder="Rechercher une publication, un enseignement…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input search-input"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted font-medium">Visibilité :</span>
              <select
                className="input text-xs py-1 px-2"
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as any)}
              >
                <option value="all">Toutes</option>
                <option value="church">🔒 Privé Communauté</option>
                <option value="public">🌍 Public (Fil Public)</option>
              </select>

              <span className="text-xs text-muted font-medium ml-2">Type :</span>
              <select
                className="input text-xs py-1 px-2"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as any)}
              >
                <option value="all">Tous types</option>
                <option value="message">💬 Messages</option>
                <option value="teaching">📖 Enseignements</option>
                <option value="preaching">🎙️ Prédications</option>
                <option value="exhortation">🕊️ Exhortations</option>
                <option value="event">📅 Événements</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Megaphone size={32} />}
              title="Aucune publication trouvée"
              description="Publiez un enseignement ou un message pour nourrir la communauté."
              action={
                permissions.publishChurchContent ? (
                  <Button variant="primary" icon={<Plus size={16} />} onClick={() => setCreateModal(true)}>
                    Créer la première publication
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4">
              {filtered.map((item) => {
                const kindMeta = KIND_LABELS[item.kind ?? 'message'] ?? KIND_LABELS.message;
                const isPublic = item.visibility === 'public';
                return (
                  <Card key={item.id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        {item.is_pinned && <Badge tone="warning">Épinglée</Badge>}
                        
                        <Badge tone={isPublic ? 'primary' : 'neutral'}>
                          <span className="flex items-center gap-1">
                            {isPublic ? <Globe size={11} /> : <Lock size={11} />}
                            {isPublic ? 'Public' : 'Privé Église'}
                          </span>
                        </Badge>

                        <Badge tone={kindMeta.tone}>
                          <span className="flex items-center gap-1">
                            {kindMeta.icon}
                            {kindMeta.label}
                          </span>
                        </Badge>

                        <span className="text-xs text-muted">
                          {new Date(item.published_at).toLocaleDateString('fr-FR', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </span>
                      </div>

                      {permissions.moderateContent && (
                        <div className="flex items-center gap-1">
                          <IconButton
                            label={item.is_pinned ? 'Désépingler' : 'Épingler'}
                            onClick={() => handleTogglePin(item)}
                          >
                            <Pin size={16} className={item.is_pinned ? 'text-warning' : ''} />
                          </IconButton>
                          <IconButton
                            label="Supprimer la publication"
                            tone="danger"
                            onClick={() => handleDelete(item.id)}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </div>
                      )}
                    </div>

                    <h3 className="font-bold text-base m-0 text-foreground">{item.title}</h3>
                    <p className="text-sm text-secondary m-0 whitespace-pre-wrap">{item.body}</p>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'pastoral' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="font-bold text-base mb-2">Accompagnement Spirituel & Intercession</h3>
            <p className="text-sm text-secondary">
              Les demandes de prière et d’écoute spirituelle formulées par les fidèles ou les personnes rencontrées sont traitées en toute confidentialité par l’équipe pastorale.
            </p>
          </Card>
        </div>
      ) : (
        <div className="grid gap-3">
          {templates.map((tpl, i) => (
            <Card key={i} className="p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{tpl.title}</span>
                <Badge tone="neutral">{tpl.category}</Badge>
              </div>
              <p className="text-sm text-secondary m-0 italic bg-muted p-3 rounded">
                « {tpl.text} »
              </p>
            </Card>
          ))}
        </div>
      )}

      {/* Modal de création */}
      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title="Créer une publication"
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label">Type de publication *</label>
            <select
              className="input w-full"
              value={kind}
              onChange={(e) => setKind(e.target.value as PublicationKind)}
            >
              <option value="message">💬 Message pastoral / Mot d'encouragement</option>
              <option value="teaching">📖 Enseignement biblique / Doctrinal</option>
              <option value="preaching">🎙️ Prédication / Résumé de culte</option>
              <option value="exhortation">🕊️ Exhortation spirituelle</option>
              <option value="event">📅 Événement / Annonce organisationnelle</option>
            </select>
          </div>

          <div>
            <label className="label">Visibilité & Accès *</label>
            <div className="grid grid-cols-2 gap-3 mt-1">
              <label className={`p-3 border rounded-lg cursor-pointer flex flex-col gap-1 transition-all ${visibility === 'church' ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <input
                    type="radio"
                    name="pubVisibility"
                    value="church"
                    checked={visibility === 'church'}
                    onChange={() => setVisibility('church')}
                  />
                  <Lock size={14} />
                  Privé Église
                </div>
                <span className="text-xs text-muted">Réservé uniquement aux membres de votre communauté.</span>
              </label>

              <label className={`p-3 border rounded-lg cursor-pointer flex flex-col gap-1 transition-all ${visibility === 'public' ? 'border-primary bg-primary/5' : 'border-border'} ${!permissions.publishPublicContent ? 'opacity-60 cursor-not-allowed' : ''}`}>
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <input
                    type="radio"
                    name="pubVisibility"
                    value="public"
                    checked={visibility === 'public'}
                    disabled={!permissions.publishPublicContent}
                    onChange={() => setVisibility('public')}
                  />
                  <Globe size={14} />
                  Public (Fil Public)
                </div>
                <span className="text-xs text-muted">Visible par tous les chrétiens et visiteurs sur le fil d'évangélisation.</span>
              </label>
            </div>
            {!permissions.publishPublicContent && (
              <p className="text-xs text-warning mt-1">
                Note : Seuls les administrateurs et pasteurs peuvent publier sur le fil public.
              </p>
            )}
          </div>

          <div>
            <label className="label">Titre de la publication *</label>
            <input
              type="text"
              className="input w-full"
              placeholder="Ex. Enseignement sur la puissance de la prière fervente"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          {visibility === 'church' && (
            <div>
              <label className="label">Audience au sein de l’église</label>
              <select
                className="input w-full"
                value={audience}
                onChange={(e) => setAudience(e.target.value as any)}
              >
                <option value="church">Toute la communauté</option>
                <option value="group">Groupes & cellules uniquement</option>
                <option value="campaign">Équipes de mission uniquement</option>
              </select>
            </div>
          )}

          <div>
            <label className="label">Corps du message / Enseignement *</label>
            <textarea
              className="input w-full"
              rows={5}
              placeholder="Rédigez l’enseignement, les versets d’appui, ou le message pastoral…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isPinnedCheck"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
            />
            <label htmlFor="isPinnedCheck" className="text-sm cursor-pointer">
              Épingler en haut du fil d’actualité
            </label>
          </div>

          <div className="modal-actions">
            <Button variant="secondary" type="button" onClick={() => setCreateModal(false)}>
              Annuler
            </Button>
            <Button variant="primary" type="submit" loading={saving}>
              Publier maintenant
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
