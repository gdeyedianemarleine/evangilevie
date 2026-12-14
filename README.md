# ÉVANGILE CONNECT — PLATEFORME SAAS CHRÉTIENNE MULTI-ÉGLISES

Plateforme SaaS moderne d'évangélisation, de suivi spirituel personnalisé et de coordination des équipes pastorales et missionnaires pour églises, assemblées et réseaux chrétiens.

---

## 1. Vue d'ensemble de l'Architecture Monorepo

```
EvangileVie/
├── apps/
│   ├── mobile/             # Client Mobile React Native / Expo Router (iOS & Android)
│   ├── admin-web/          # Back-office Web Églises & Super-Admin SaaS (React, Vite, Tailwind)
│   └── api/                # Passerelle API légère Laravel 13 & Authentification Sanctum
├── packages/               # Packages utilitaires & logiques métier partagées
├── supabase/
│   ├── migrations/         # Migrations PostgreSQL versionnées & politiques RLS étanches
│   └── activation_serveur.sql # Script historique, voir les migrations versionnées
├── App.js                  # Pont de résolution racine pour Expo Router
└── package.json            # Scripts de coordination NPM Workspaces
```

---

## 2. Principes Fondamentaux & Règles Métier

1. **Isolation Multi-Tenant Étanche (`church_id`)** :
   - Toutes les tables associées à une église sont cloisonnées au niveau du moteur PostgreSQL par des politiques Row Level Security (RLS) et protégées contre toute fuite inter-organisations via le trigger d'intégrité `enforce_tenant_integrity()`.
2. **Consentement Explicite & Droit à l'Oubli** :
   - Désignation stricte sous le terme valorisant de *« personne rencontrée »*.
   - Traçabilité horodatée du consentement (`consent_given`, `consent_date`, `consent_channels`).
   - Le retrait ou l'absence de consentement désactive immédiatement et côté serveur tout canal de contact (Appel, SMS, WhatsApp).
   - Anonymisation irréversible des données sur demande (conformité RGPD / APDP).
3. **Bible 100% Hors-Ligne Intégrée** :
   - Traduction Louis Segond 1910 vérifiée et libre de droits, embarquée sans dépendance réseau.
   - Recherche plein texte, navigation instantanée Testament / Livre / Chapitre / Verset.
   - Cartes de versets bibliques prêtes à être partagées en mission.
4. **Gestion de Réseau Instable & Offline Outbox** :
   - Mode hors-ligne progressif avec file d'attente locale idempotente (`outbox.ts`).
   - Synchronisation automatique dès le rétablissement de la connexion (`sync.ts`).
   - Bannière d'état réseau non intrusive et prévention absolue des doubles soumissions.
5. **Espace Super-Admin SaaS & Monétisation** :
   - Gestion des 6 formules de souscription (Découverte, Essentielle, Premium, Média, Réseau, Sur mesure) en FCFA (XOF) et EUR.
   - Intégration des moyens de paiement d'Afrique de l'Ouest (Mobile Money : Wave, Orange Money, MTN MoMo, Moov) et Carte Bancaire.
   - Supervision en direct des flux RTMPS et modération pastorale des diffusions.

---

## 3. Prérequis & Installation

### Prérequis Système
- **Node.js** : v20.x ou supérieure
- **NPM** : v10.x ou supérieure
- **PHP** : 8.2+ (pour la passerelle optionnelle Laravel)
- **Composer** : 2.x
- **Android SDK & ADB** (pour l'exécution sur appareil Android physique ou émulateur)

### Installation des dépendances monorepo
```bash
npm install
```

---

## 4. Configuration des Variables d'Environnement

Si le shell contient déjà `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (ou leurs équivalents `EXPO_PUBLIC_`), lancez `node scripts/configure-supabase.mjs` depuis la racine. Le script vérifie la configuration publique et crée les fichiers `.env.local` manquants des deux applications. Il ne remplace aucun fichier existant. Relancez Expo et Vite après modification. Un APK déjà construit conserve la configuration utilisée lors de sa compilation.

### A. Mobile (`apps/mobile/.env`)
```ini
EXPO_PUBLIC_SUPABASE_URL=https://votre-projet.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=votre_cle_publique_anon
```

### B. Back-Office Web (`apps/admin-web/.env`)
```ini
VITE_SUPABASE_URL=https://votre-projet.supabase.co
VITE_SUPABASE_ANON_KEY=votre_cle_publique_anon
```

### C. Passerelle API (`apps/api/.env`)
```ini
APP_NAME="Evangile Connect API"
APP_ENV=production
APP_KEY=base64:...
APP_URL=http://localhost:8000

DB_CONNECTION=pgsql
DB_HOST=aws-1-eu-central-1.pooler.supabase.com
DB_PORT=6543
DB_DATABASE=postgres
DB_USERNAME=postgres.votre-instance
DB_PASSWORD=votre-mot-de-passe
```

> [!IMPORTANT]
> La clé maîtresse `service_role` ne doit **JAMAIS** être exposée dans l'application mobile ou le back-office web. Elle est strictement réservée aux scripts d'administration backend et Supabase Edge Functions.

---

## 5. Déploiement de la Base de Données Supabase

Les [migrations versionnées](supabase/migrations) sont la référence. Vérifiez le projet Supabase lié et les migrations en attente avant de mettre à jour une base existante. Si elle a été initialisée avec [le script historique](supabase/activation_serveur.sql), comparez son schéma et son historique avec les migrations avant toute application.

```bash
supabase migration list
supabase db push --dry-run
```

Après vérification, appliquez les migrations avec `supabase db push` avant de déployer les clients web et mobile.

- [Fonctions métier](supabase/migrations/20261022000003_frontend_rpc.sql) — les deux applications utilisent `create_person_with_consent` et `anonymize_person` pour effectuer chaque opération dans une seule transaction. En cas de confirmation manquante, vérifiez la fiche avant de recommencer.
- [Annuaire public](supabase/migrations/20261214000001_public_church_directory.sql) — seules les églises actives ayant choisi de publier leur fiche apparaissent. La publication est désactivée par défaut.
- [Consentement et suivis](supabase/migrations/20261214000002_follow_up_consistency.sql) — le dernier accord remplace la liste précédente de canaux. La base annule les suivis devenus incompatibles et recalcule le statut de la fiche lors des changements de suivi. Les clients dépendent de ces déclencheurs.

### Prières communautaires et accompagnement privé

- Le [mur de prière](supabase/migrations/20261214000005_prayer_wall.sql) est commun à tous les comptes connectés, quelle que soit leur église. Le nom et les identifiants des autres utilisateurs ne sont pas transmis. Le serveur conserve le lien avec l’auteur pour permettre le retrait. Le contenu saisi reste visible, évitez les coordonnées et les renseignements personnels. Le compteur « Je prie » représente le nombre de comptes participants. Chaque réaction est réversible. Le [contrôle SQL](supabase/checks/prayer_wall.sql) s’exécute dans une transaction annulée sur une base de test.
- Les [demandes pastorales](supabase/migrations/20261214000006_pastoral_requests.sql) exigent les migrations précédentes, notamment celles du 28 et du 31 octobre 2026. Seuls le demandeur et les administrateurs actifs de son église les voient par défaut. L’option d’intercession inclut les responsables de groupe. Seuls l’auteur et les administrateurs actifs peuvent retirer une demande. Les anciens enregistrements locaux ne sont ni transmis ni affichés dans le nouveau flux.

### Droits individuels et rôles de plateforme

Appliquez les deux migrations suivantes dans l’ordre avant de publier les clients. Vérifiez d’abord qu’il existe un compte actif de rôle `super_admin` dans `saas_super_admins`. Seul ce rôle peut gérer les autres accès de plateforme.

1. [Restrictions par adhésion](supabase/migrations/20261214000003_member_permissions.sql). Dans **Membres → Droits**, un administrateur peut retirer à un autre membre actif la création de rencontres, de suivis, de campagnes, de groupes et de comptes rendus. Le rôle définit le maximum autorisé. Les restrictions restent attachées à cette adhésion après un changement de rôle. **Rétablir les droits du rôle** efface ces restrictions après enregistrement. La base applique les restrictions aux nouvelles écritures, même si un écran est encore ouvert. Les modifications sont consignées dans l’historique de l’église.
2. [Rôles de plateforme](supabase/migrations/20261214000004_platform_permissions.sql). La fonction `current_platform_role()` est requise par le portail. Vérifiez les attributions existantes avant la mise à jour, car les comptes spécialisés perdent les privilèges généraux qu’ils avaient auparavant.

| Rôle SaaS | Accès dans le portail |
| --- | --- |
| Super-administrateur | Toutes les rubriques et gestion des autres accès |
| Administrateur plateforme | Administration générale hors gestion des rôles de plateforme |
| Agent support | Consultation et traitement des tickets |
| Gestionnaire facturation | Paiements et consultations nécessaires à la facturation |
| Modérateur | Lecture et masquage des messages du chat |
| Auditeur | Consultation du journal d’audit |

Les appartenances aux églises sont indépendantes. Le portail réserve les boutons d’export CSV aux administrateurs locaux. Les politiques de lecture des lignes continuent de déterminer les données accessibles à chacun.

Sur une base de développement migrée, exécutez les contrôles de [l’annuaire](supabase/checks/public_church_directory.sql), des [suivis](supabase/checks/follow_up_consistency.sql), des [adhésions](supabase/checks/member_permissions.sql) et de la [plateforme](supabase/checks/platform_permissions.sql) avec les droits de création des données de test. Chaque script annule sa transaction à la fin.

---

## 6. Lancement en Développement

### Application Mobile (React Native / Expo)
```bash
# Démarrer le serveur de développement Metro
npm run mobile

# Lancer directement sur appareil Android connecté via USB (ADB)
npm run mobile:android
```

### Back-Office Web (React / Vite)
```bash
# Démarrer le serveur Vite local (http://localhost:3000)
npm run web

# Compiler pour la production (génère dist/)
npm run web:build
```

---

## 7. Tests & Assurance Qualité (QA)

Les contrôles JavaScript et TypeScript se lancent depuis la racine :

```bash
# Contrôle statique TypeScript sur tous les workspaces
npm run typecheck

# Tests web et mobile sans serveur distant
npm run test
```

La commande `npm run ci` vérifie les types, exécute les tests des deux applications et compile le portail. Les tests SQL dans `supabase/tests` se lancent séparément sur une base locale migrée.

### Annuaire et demandes de démonstration

Le site public est accessible sur `/public`. La migration [20261214000001_public_church_directory.sql](supabase/migrations/20261214000001_public_church_directory.sql) ajoute la fonction `list_public_churches` utilisée par le portail et le mobile. Les églises sont privées par défaut. Un administrateur peut autoriser la publication du nom, de la ville et du pays dans les paramètres du profil de son église. La désactivation de l’église ou le retrait de cette autorisation la retire de la liste au prochain chargement.

Le formulaire de démonstration prépare un courriel dans la messagerie du visiteur. Le visiteur vérifie le texte et confirme l’envoi dans sa messagerie. Aucune demande n’est enregistrée en base par ce formulaire.

Le contrôle SQL [public_church_directory.sql](supabase/checks/public_church_directory.sql) vérifie la visibilité et le retrait de publication dans une transaction annulée.

### Résultats historiques de certification QA
- **Mobile (`apps/mobile`)** : 15 suites passées, 157 tests unitaires réussis (100%), 0 erreur TypeScript.
- **Web Admin (`apps/admin-web`)** : 1743 modules Vite transformés sans erreur, 0 erreur TypeScript.
- **Passerelle API (`apps/api`)** : 11 tests PHPUnit validés avec succès (17 assertions).
- **Test sur matériel réel** : Validé et inspecté sur smartphone physique Xiaomi/Redmi sous Android 16 via ARTEMIS.

---

## 8. Licences & Éthique

- **Texte biblique** : Louis Segond 1910 (Domaine Public).
- **Protection des données** : Conforme aux dispositions de protection des données sensibles relatives aux convictions religieuses (RGPD Art. 9 / Lois APDP locales).

## Android 1.1 et publication

Le paquet Android 8+ embarque la version Web Expo dans un WebView. Le script [build.sh](scripts/android/build.sh) utilise le SDK Android 35, les outils de compilation 35.0.0, Java 17+, Python 3 et Node 24. Lancez `npm ci` et configurez les deux variables publiques Supabase avant la compilation. Les chemins locaux sont décrits dans [local.env.example](scripts/android/local.env.example). Une compilation sans clé produit uniquement une archive non installable. La signature doit correspondre au certificat des versions précédentes.

Avec un accès GitHub autorisé à gérer les secrets et variables Actions, lancez `bash scripts/android/configure-github.sh` sur un poste de confiance avec les chemins privés `KEYSTORE` et `KEYSTORE_PASSWORD_FILE`. Le script configure la variable `EXPO_PUBLIC_SUPABASE_URL` et les secrets `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`. N’envoyez jamais la clé de signature ou son mot de passe dans le dépôt. Protégez la branche principale et les tags de publication.

Le workflow Android compile sur main, sur lancement manuel et sur tag de version. Avant chaque publication, augmentez **version et versionCode** dans apps/mobile/app.json. Après validation du commit, publiez le tag correspondant, par exemple `v1.1.1` pour la version 1.1.1. Le tag déclenche la publication de l’APK signé. À partir de 1.1.0, l’application Android vérifie la dernière version stable publique à l’ouverture, au retour au premier plan et toutes les heures en cours d’utilisation. Le rappel est limité à une fois par jour et par version. Il ouvre le téléchargement GitHub et laisse Android vérifier la signature et demander l’installation. Les versions antérieures nécessitent une première mise à jour manuelle.

## Quiz, récits et communauté

Le quiz réutilise les 66 livres de la Bible Louis Segond 1910 déjà fournis avec le lecteur. `node scripts/quiz-seed.mjs` parcourt les 154 766 questions, contrôle les intitulés et les choix et régénère la sélection de 1 189 questions pour les salles. Après mise en production, versionnez toute nouvelle sélection dans une nouvelle migration. Les récits et le mode solo fonctionnent sans compte. Les duels et les équipes interrogent le serveur toutes les 1,5 seconde pendant une partie. Le serveur contrôle les places, les délais et les réponses uniques. Le code de salle donne accès aux joueurs connectés qui le détiennent. Gardez-le privé. Les ressources externes et la collusion ne sont pas détectées.

### Activation sur Supabase

Le port 6543 est celui du pooler transactionnel. Réservez-le aux requêtes compatibles. Utilisez la connexion directe ou le pooler de session du projet pour les migrations. Les paramètres PG de développement restent dans supabase/.env.local, ignoré par Git. Le mot de passe PostgreSQL reste côté serveur.

1. Contrôlez l’historique puis appliquez les migrations jusqu’à [07](supabase/migrations/20261214000007_quiz_rooms.sql) et [08](supabase/migrations/20261214000008_quiz_bank.sql) incluses pour les salles.
2. Définissez le secret serveur `OPENAI_API_KEY` dans Supabase et déployez `supabase functions deploy community-review` sur le projet lié. Si les origines sont restreintes, autorisez `https://appassets.androidplatform.net`. Le service facture les appels de transcription et de modération selon votre contrat. Chaque compte est limité à douze demandes par heure.
3. Appliquez ensuite [09](supabase/migrations/20261214000009_community_media.sql). Cette étape ferme la voie d’écriture directe des anciennes versions du mur de prière. Sans le service de contrôle, les publications seront bloquées. Vérifiez les accès avec [le test transactionnel](supabase/checks/quiz_media.sql) sur une base de test.
4. Vérifiez les parcours avec deux comptes avant le déploiement général. Les prières privées de l’église restent séparées. Les nouveaux textes communautaires et vocaux sont envoyés à OpenAI avec consentement. Le serveur bloque les refus et décisions incertaines avant publication. Un signalement relance le contrôle du contenu publié et deux refus consécutifs entraînent le retrait. Cette modération automatique peut se tromper. Les anciennes prières sans consentement ne sont pas réanalysées.
5. Le micro produit du WebM Opus à débit cible de 16 kbit/s. Le contrôle de taille compare le fichier binaire au PCM mono 16 kHz 16 bits de même durée, hors transport Base64. Les directs sont partagés par URL YouTube. Les contrôles portent sur les titres, les textes et les métadonnées disponibles, sans inspection du flux audiovisuel. Le diffuseur reste responsable des droits, de la programmation et du contenu.

### Publication sans partager la clé Android avec GitHub

Quand les secrets Actions ne sont pas accessibles, la clé d’origine peut rester sur la machine de compilation. C’est le mode utilisé pour la publication 1.1.0. Après incrément de la version et du versionCode, construisez avec `bash scripts/android/build.sh` en fournissant les chemins privés documentés ci-dessus. Lancez ensuite `bash scripts/android/prepare-offline.sh` pour vérifier le paquet localement.

Pour une version destinée au public, `bash scripts/android/prepare-offline.sh --prepare` envoie uniquement le paquet signé sur la branche publique `android-packages`. Le script écrit le commit de cette branche et la somme SHA-256 dans deux fichiers sous `.github/releases/`. Ajoutez ces fichiers avec le code correspondant et, si nécessaire, les notes `vX.Y.Z.md` au commit envoyé sur main. La première apparition du manifeste sur main déclenche la publication. Incluez-le dans le dernier commit du push ou utilisez un tag explicite. Le workflow vérifie le paquet, sa signature, son identifiant et ses deux numéros de version avant de créer la version stable. Les publications suivantes seront proposées aux utilisateurs de l’APK 1.1.0 ou ultérieur à l’ouverture de l’application.

Avec les secrets Actions configurés et sans manifeste du même numéro, le workflow compile et signe lui-même le paquet lors de la publication du tag. Les deux modes utilisent le même certificat.

### Diagnostic et déploiement Supabase depuis GitHub

Le workflow [Supabase en ligne](.github/workflows/supabase.yml) vérifie la passerelle quand son code change sur main. Une réponse 401 sans clé publique confirme uniquement que la passerelle répond. Pour contrôler les paramètres Auth, renseignez le secret Actions `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

Pour utiliser le déploiement manuel, ajoutez un jeton personnel Supabase comme secret Actions `SUPABASE_ACCESS_TOKEN` et configurez `OPENAI_API_KEY` directement dans les secrets Edge Functions du projet. Dans **Actions → Supabase en ligne → Run workflow**, choisissez **main** et **diagnostic**. Le contrôle de l’historique, de l’administrateur actif et de la présence du secret IA est en lecture seule.

Après vérification de la cible et d’une sauvegarde récente, choisissez **deploiement**. Ce mode déploie community-review, vérifie sa protection JWT et applique les migrations manquantes du 14 décembre 2026 dans une seule transaction SQL. La publication de la fonction est indépendante de la transaction. Si la table de suivi de la CLI existe, le contrôle exige les 16 versions historiques. Sinon, le déploiement vérifie la structure de la base préexistante et consigne uniquement les neuf nouvelles versions dans `evangile_deploy.versions`. Dans ce dernier cas, l’absence de clé IA laisse les nouvelles publications bloquées, mais permet d’activer les autres services. Après installation, le diagnostic et le déploiement vérifient aussi l’annuaire public et le refus des accès anonymes aux fonctions privées. En cas d’historique différent, comparez le schéma existant avant toute intervention. N’inscrivez pas de migrations fictives pour passer ce contrôle.

La même commande fonctionne depuis la racine du dépôt dans un environnement configuré avec Python 3.10+ et Supabase CLI 3.6.0. Utilisez `python3 scripts/online/activer.py` pour le diagnostic et ajoutez `--appliquer` pour déployer. Un jeton configuré dans Codex reste distinct des secrets de GitHub Actions.
