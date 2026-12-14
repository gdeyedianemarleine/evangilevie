import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ArrowRight, BookOpen, Calendar, Church, HeartHandshake, Mail, MapPin, Megaphone, Sparkles, Tv, UserCheck } from 'lucide-react';
import { Badge, Button, Card } from '../components/ui';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import welcome from '../../../mobile/assets/images/brand-photos/welcome-hero.jpg';
import './PublicShowcase.css';

const tabs = {
  home: 'Accueil', features: 'Fonctionnalités', churches: 'Pour les Églises',
  pricing: 'Tarifs', directory: 'Annuaire', demo: 'Démo', status: 'État',
};
type NavTab = keyof typeof tabs;
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const directorySchema = z.array(z.object({
  id: z.string(), name: z.string(), city: z.string().nullable(), country: z.string().nullable(),
}));

export const PublicShowcase: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = params.get('page') ?? 'home';
  const activeTab = Object.prototype.hasOwnProperty.call(tabs, tab) ? tab as NavTab : 'home';
  const setActiveTab = (page: NavTab) => setParams({ page });
  useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [demoForm, setDemoForm] = useState({
    churchName: '',
    contactName: '',
    phone: '',
    city: '',
    size: '50-200',
  });

  const [dirSearch, setDirSearch] = useState('');

  const directory = useQuery({
    queryKey: ['public-churches'],
    enabled: isSupabaseConfigured && ['directory', 'status'].includes(activeTab),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_public_churches');
      if (error) throw error;
      return directorySchema.parse(data);
    },
  });
  const filteredChurches = (directory.data ?? []).filter((c) =>
    normalize([c.name, c.city, c.country].join(' ')).includes(normalize(dirSearch)),
  );

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { churchName, contactName, phone, city, size } = demoForm;
    if (!churchName.trim() || !contactName.trim() || !/^\+?\d{7,15}$/.test(phone.replace(/[ ().-]/g, ''))) {
      setError('Renseignez les deux noms et un numéro valide de 7 à 15 chiffres.');
      return;
    }
    setError('');
    setDraft([
      'Bonjour, je souhaite organiser une démonstration d’Évangile Connect.',
      churchName.trim(), contactName.trim(), phone.trim(), city.trim(), size + ' personnes',
    ].filter(Boolean).join('\n'));
  };

  return (
    <div className="public-showcase min-h-screen bg-canvas text-primary">
      {/* Barre de navigation publique */}
      <header className="public-navbar sticky top-0 z-50 bg-white border-b border-border px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-midnight flex items-center justify-center text-white font-bold">
            <Sparkles size={22} className="text-gold" />
          </div>
          <div>
            <span className="font-extrabold text-lg tracking-tight text-midnight">
              Évangile Connect
            </span>
            <span className="block text-xs text-secondary font-medium">
              Plateforme d’Évangélisation & Vie d’Église
            </span>
          </div>
        </div>

        <select className="input public-menu" aria-label="Pages du site" value={activeTab}
          onChange={(event) => setActiveTab(event.target.value as NavTab)}>
          {(Object.keys(tabs) as NavTab[]).map((key) => (
            <option key={key} value={key}>{tabs[key]}</option>
          ))}
        </select>
        <nav aria-label="Navigation du site public">
          {(Object.keys(tabs) as NavTab[]).map((key) => (
            <button key={key} type="button" aria-current={activeTab === key ? 'page' : undefined}
              onClick={() => setActiveTab(key)}>{tabs[key]}</button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link to="/login" className="btn btn-secondary btn-sm">
            Se connecter
          </Link>
          <button
            type="button"
            onClick={() => setActiveTab('demo')}
            className="btn btn-primary btn-sm"
          >
            Demander une démo
          </button>
        </div>
      </header>

      {/* Contenu selon l'onglet actif */}
      <main className="max-w-6xl mx-auto px-6 py-10 space-y-12">
        {activeTab === 'home' && (
          <section className="space-y-12">
            {/* HÉROS */}
            <div className="showcase-hero">
              <div className="space-y-4">
                <Badge tone="gold">Évangile Connect</Badge>
                <h1 className="text-4xl lg:text-5xl font-black text-midnight tracking-tight leading-tight">
                  Rassemblez votre église, accompagnez chaque personne
                </h1>
                <p className="text-lg text-secondary leading-relaxed">
                  Organisez vos sorties, diffusez vos cultes et planifiez les suivis selon les canaux acceptés par chaque personne.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('demo')}
                    className="btn btn-primary btn-lg"
                  >
                    Demander une présentation <ArrowRight size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('features')}
                    className="btn btn-secondary btn-lg"
                  >
                    Découvrir les modules
                  </button>
                </div>
              </div>
              <img src={welcome} alt="Des membres de la communauté devant leur église" />
            </div>

            {/* AVANTAGES CLÉS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="p-6 flex flex-col gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary-light flex items-center justify-center text-primary">
                  <UserCheck size={26} />
                </div>
                <h3 className="font-bold text-lg text-midnight m-0">Consentement & Éthique</h3>
                <p className="text-sm text-secondary m-0 leading-relaxed">
                  Pas de harcèlement ni de fichage intrusif. La personne rencontrée donne un accord libre, horodaté et révocable d’un seul clic.
                </p>
              </Card>

              <Card className="p-6 flex flex-col gap-3">
                <div className="w-12 h-12 rounded-xl bg-gold-light flex items-center justify-center text-warning">
                  <Church size={26} />
                </div>
                <h3 className="font-bold text-lg text-midnight m-0">Identité Propre par Église</h3>
                <p className="text-sm text-secondary m-0 leading-relaxed">
                  Chaque communauté locale bénéficie de ses bannières personnalisées, ses horaires de cultes et son espace de gestion étanche.
                </p>
              </Card>

              <Card className="p-6 flex flex-col gap-3">
                <div className="w-12 h-12 rounded-xl bg-success-light flex items-center justify-center text-success">
                  <BookOpen size={26} />
                </div>
                <h3 className="font-bold text-lg text-midnight m-0">Bible & Hors-ligne</h3>
                <p className="text-sm text-secondary m-0 leading-relaxed">
                  Texte biblique intégral Louis Segond 1910 libre de droit, recherche thématique et synchronisation sans dépendre d’une connexion continue.
                </p>
              </Card>
            </div>
          </section>
        )}

        {activeTab === 'features' && (
          <section className="space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-3xl font-bold text-midnight">Tout ce dont votre église a besoin</h2>
              <p className="text-secondary text-base">
                Du premier contact dans la rue jusqu’à l’intégration dans la vie communautaire.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="p-6 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Megaphone size={20} />
                  <span>1. Campagnes d’Évangélisation & Sorties</span>
                </div>
                <p className="text-sm text-secondary">
                  Création des campagnes par quartier, assignation des binômes et équipes, fiches de suivi terrain et fiches de présence.
                </p>
              </Card>

              <Card className="p-6 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <HeartHandshake size={20} />
                  <span>2. Suivi & Relation d’Aide Pastorale</span>
                </div>
                <p className="text-sm text-secondary">
                  Planning des relances par appel, visite ou WhatsApp. Requêtes de prière protégées par le secret d’accompagnement spirituel.
                </p>
              </Card>

              <Card className="p-6 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Calendar size={20} />
                  <span>3. Cultes, Calendrier & Feuilles de Présence</span>
                </div>
                <p className="text-sm text-secondary">
                  Agenda partagé des cultes dominicaux, veillées de prière et études bibliques. Feuilles d’appel fraternelles sans géolocalisation abusive.
                </p>
              </Card>

              <Card className="p-6 space-y-2">
                <div className="flex items-center gap-2 text-primary font-bold">
                  <Tv size={20} />
                  <span>4. Média, Streaming & Prédications</span>
                </div>
                <p className="text-sm text-secondary">
                  Diffusion en direct des cultes, bibliothèque audio de prédications et séries d’enseignements téléchargeables pour écoute hors-ligne.
                </p>
              </Card>
            </div>
          </section>
        )}

        {activeTab === 'churches' && (
          <section className="space-y-6">
            <h2 className="text-center">Un espace pour votre assemblée</h2>
            <div className="grid md:grid-cols-3">
              <Card title="1. Créer votre espace"><p>Créez un compte responsable, puis renseignez le profil de votre église.</p></Card>
              <Card title="2. Inviter les équipes"><p>Envoyez des invitations et attribuez les rôles selon les responsabilités de chacun.</p></Card>
              <Card title="3. Organiser une sortie"><p>Planifiez votre première campagne et préparez les suivis avec l’accord des personnes rencontrées.</p></Card>
            </div>
            <div className="text-center"><Link to="/login" className="btn btn-primary">Accéder au portail</Link></div>
          </section>
        )}

        {activeTab === 'pricing' && (
          <section className="space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-3xl font-bold text-midnight">Tarifs clairs, adaptés aux réalités locales</h2>
              <p className="text-secondary text-base">
                Facturation en FCFA ou devises locales, sans frais cachés ni engagement forcé.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Gratuit */}
              <Card className="p-6 flex flex-col justify-between border-t-4 border-t-secondary space-y-4">
                <div className="space-y-2">
                  <Badge tone="neutral">Découverte</Badge>
                  <h3 className="text-2xl font-black text-midnight">0 FCFA</h3>
                  <p className="text-xs text-secondary">Idéal pour démarrer une cellule ou tester</p>
                  <ul className="text-sm space-y-2 text-secondary pt-2">
                    <li>✓ Jusqu’à 30 personnes suivies</li>
                    <li>✓ 1 équipe d’évangélisation</li>
                    <li>✓ Bible intégrée & versets</li>
                    <li>✓ Support par FAQ & email</li>
                  </ul>
                </div>
                <Link to="/login" className="btn btn-secondary w-full text-center">
                  Commencer gratuitement
                </Link>
              </Card>

              {/* Essentielle */}
              <Card className="p-6 flex flex-col justify-between border-t-4 border-t-primary shadow-md space-y-4 relative">
                <div className="space-y-2">
                  <Badge tone="primary">Populaire</Badge>
                  <h3 className="text-2xl font-black text-primary">5 000 FCFA / mois</h3>
                  <p className="text-xs text-secondary">Pour les églises locales en croissance</p>
                  <ul className="text-sm space-y-2 text-secondary pt-2">
                    <li>✓ Personnes suivies illimitées</li>
                    <li>✓ Équipes & campagnes illimitées</li>
                    <li>✓ Feuilles de présence & calendrier</li>
                    <li>✓ Annonces & identité personnalisée</li>
                    <li>✓ Support WhatsApp dédié</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('demo')}
                  className="btn btn-primary w-full text-center"
                >
                  Choisir cette formule
                </button>
              </Card>

              {/* Plus */}
              <Card className="p-6 flex flex-col justify-between border-t-4 border-t-gold space-y-4">
                <div className="space-y-2">
                  <Badge tone="gold">Église Plus</Badge>
                  <h3 className="text-2xl font-black text-midnight">15 000 FCFA / mois</h3>
                  <p className="text-xs text-secondary">Pour les grandes assemblées & multisites</p>
                  <ul className="text-sm space-y-2 text-secondary pt-2">
                    <li>✓ Tout le forfait Essentielle</li>
                    <li>✓ Médiathèque & streaming illimité</li>
                    <li>✓ Multi-départements & permissions fines</li>
                    <li>✓ Rétention des données 36 mois</li>
                    <li>✓ Formation de l’équipe pastorale</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('demo')}
                  className="btn btn-secondary w-full text-center"
                >
                  Contacter l’équipe
                </button>
              </Card>
            </div>
          </section>
        )}

        {activeTab === 'directory' && (
          <section className="space-y-6">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-3xl font-bold text-midnight">Répertoire Public des Églises</h2>
              <p className="text-secondary text-base">
                Trouvez une assemblée près de chez vous pour assister aux cultes et grandir dans la foi.
              </p>
            </div>

            <div className="max-w-md mx-auto">
              <input
                type="text"
                aria-label="Rechercher une église"
                placeholder="Rechercher par ville, pays ou nom d’église…"
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                className="input w-full"
              />
            </div>

            <div className="text-center" role="status">
              {!isSupabaseConfigured ? 'L’annuaire n’est pas configuré.' : directory.isFetching ? 'Chargement…' :
                directory.isError ? <Button onClick={() => directory.refetch()}>Annuaire indisponible · Réessayer</Button> :
                !directory.data?.length ? 'Aucune église publiée.' : !filteredChurches.length ? 'Aucune église ne correspond à votre recherche.' : null}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredChurches.map((c) => (
                <Card key={c.id} className="p-5 flex flex-col gap-2">
                  <h3>{c.name}</h3>
                  <div className="flex items-center gap-2 text-xs text-secondary">
                    <MapPin size={14} className="text-primary" />
                    <span>{[c.city, c.country].filter(Boolean).join(', ') || 'Localité non précisée'}</span>
                  </div>

                </Card>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'demo' && (
          <section className="max-w-2xl mx-auto space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold text-midnight">Demander une démonstration</h2>
              <p className="text-secondary text-base">
                Nous accompagnons votre conseil pastoral pour découvrir Évangile Connect.
              </p>
            </div>

            {draft ? (
              <Card>
                <h3>Votre demande est prête</h3>
                <p>Envoyez ce message à contact@evangileconnect.org depuis votre messagerie. Aucun envoi automatique.</p>
                <textarea readOnly aria-label="Demande de démonstration" className="input" rows={7} value={draft} />
                <a className="btn btn-primary" href={`mailto:contact@evangileconnect.org?subject=Démonstration&body=${encodeURIComponent(draft)}`}>
                  <Mail size={16} /> Ouvrir ma messagerie
                </a>
                <Button variant="secondary" onClick={() => setDraft('')}>Modifier</Button>
              </Card>
            ) : (
              <Card className="p-6">
                <form onSubmit={handleDemoSubmit} className="space-y-4">
                  <div>
                    <label className="label" htmlFor="demo-churchName">Nom de votre assemblée ou mission *</label>
                    <input
                      type="text"
                      className="input w-full"
                      placeholder="Ex. Église Évangélique de Cocody"
                      id="demo-churchName"
                      value={demoForm.churchName}
                      onChange={(e) => setDemoForm({ ...demoForm, churchName: e.target.value })}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="label" htmlFor="demo-contactName">Nom du responsable / contact *</label>
                      <input
                        type="text"
                        className="input w-full"
                        placeholder="Ex. Pasteur Kouamé"
                        id="demo-contactName"
                      value={demoForm.contactName}
                        onChange={(e) => setDemoForm({ ...demoForm, contactName: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="demo-phone">Téléphone / WhatsApp *</label>
                      <input
                        type="tel"
                        className="input w-full"
                        placeholder="+225 07..."
                        id="demo-phone"
                      value={demoForm.phone}
                        onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="label" htmlFor="demo-city">Ville / Pays</label>
                      <input
                        type="text"
                        className="input w-full"
                        placeholder="Ex. Abidjan, Côte d'Ivoire"
                        id="demo-city"
                      value={demoForm.city}
                        onChange={(e) => setDemoForm({ ...demoForm, city: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="demo-size">Taille approximative</label>
                      <select
                        className="input w-full"
                        id="demo-size"
                      value={demoForm.size}
                        onChange={(e) => setDemoForm({ ...demoForm, size: e.target.value })}
                      >
                        <option value="1-50">Moins de 50 personnes</option>
                        <option value="50-200">50 à 200 personnes</option>
                        <option value="200-500">200 à 500 personnes</option>
                        <option value="500+">Plus de 500 personnes</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-secondary">Vous pourrez relire la demande avant de l’envoyer depuis votre messagerie.</p>
                  {error && <p role="alert">{error}</p>}
                  <Button variant="primary" type="submit" className="w-full">
                    Préparer ma demande
                  </Button>
                </form>
              </Card>
            )}
          </section>
        )}

        {activeTab === 'status' && (
          <section className="max-w-2xl mx-auto space-y-6">
            <h2>Disponibilité du service</h2>
            <Card title="Annuaire public">
              <p role="status">{!isSupabaseConfigured ? 'Service non configuré.' : directory.isFetching ? 'Vérification en cours…' :
                directory.isError ? 'Service inaccessible.' : 'Service accessible.'}</p>
              {isSupabaseConfigured && <Button onClick={() => directory.refetch()} loading={directory.isFetching}>Vérifier à nouveau</Button>}
              <p className="text-secondary">La diffusion vidéo, les notifications et les SMS ne sont pas vérifiés ici.</p>
            </Card>
          </section>
        )}
      </main>

      {/* Pied de page public */}
      <footer className="bg-midnight text-white py-12 mt-16 px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="space-y-3">
            <span className="font-extrabold text-lg text-white">Évangile Connect</span>
            <p className="text-xs text-slate-400 leading-relaxed">
              La plateforme fraternelle pour l’évangélisation bienveillante, la communion communautaire et le soin pastoral.
            </p>
          </div>

          <div className="space-y-2">
            <span className="font-bold text-gold text-xs uppercase tracking-wider block">Produit</span>
            <ul className="space-y-1 text-xs text-slate-300">
              <li><button type="button" onClick={() => setActiveTab('features')}>Fonctionnalités</button></li>
              <li><button type="button" onClick={() => setActiveTab('pricing')}>Tarifs</button></li>
              <li><button type="button" onClick={() => setActiveTab('directory')}>Annuaire des églises</button></li>
              <li><button type="button" onClick={() => setActiveTab('status')}>État du service</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <span className="font-bold text-gold text-xs uppercase tracking-wider block">Éthique & Légal</span>
            <ul className="space-y-1 text-xs text-slate-300">
              <li>Protection des données personnelles (RGPD)</li>
              <li>Consentement éclairé et révocable</li>
              <li>Traduction biblique Louis Segond 1910</li>
              <li>Conditions Générales d’Utilisation</li>
            </ul>
          </div>

          <div className="space-y-2">
            <span className="font-bold text-gold text-xs uppercase tracking-wider block">Contact</span>
            <p className="text-xs text-slate-300">
              Abidjan, Côte d’Ivoire · contact@evangileconnect.org
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('demo')}
              className="btn btn-secondary btn-sm mt-2 text-xs"
            >
              Organiser une démo
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto border-t border-slate-800 mt-8 pt-6 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Évangile Connect. Tous droits réservés. Dédié à la gloire de Dieu.
        </div>
      </footer>
    </div>
  );
};
