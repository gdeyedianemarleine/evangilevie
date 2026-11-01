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
│   └── activation_serveur.sql # Script SQL complet de déploiement d'un tenant Supabase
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
DB_HOST=aws-0-eu-central-1.pooler.supabase.com
DB_PORT=6543
DB_DATABASE=postgres
DB_USERNAME=postgres.votre-instance
DB_PASSWORD=votre-mot-de-passe
```

> [!IMPORTANT]
> La clé maîtresse `service_role` ne doit **JAMAIS** être exposée dans l'application mobile ou le back-office web. Elle est strictement réservée aux scripts d'administration backend et Supabase Edge Functions.

---

## 5. Déploiement de la Base de Données Supabase

Exécutez dans la console SQL de votre instance Supabase :
1. Le script global d'activation : [`supabase/activation_serveur.sql`](file:///c:/Users/Lebest/Desktop/EvangileVie/supabase/activation_serveur.sql)
2. Ou via l'outil CLI Supabase :
```bash
supabase db push
```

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
# Démarrer le serveur Vite local (http://localhost:5173)
npm run web

# Compiler pour la production (génère dist/)
npm run web:build
```

---

## 7. Tests & Assurance Qualité (QA)

Toutes les suites de tests peuvent être lancées depuis la racine :

```bash
# Contrôle statique TypeScript sur tous les workspaces
npm run typecheck

# Exécution de l'intégralité des tests unitaires et d'isolation RLS
npm run test
```

### Résultats de Certification QA
- **Mobile (`apps/mobile`)** : 15 suites passées, 157 tests unitaires réussis (100%), 0 erreur TypeScript.
- **Web Admin (`apps/admin-web`)** : 1743 modules Vite transformés sans erreur, 0 erreur TypeScript.
- **Passerelle API (`apps/api`)** : 11 tests PHPUnit validés avec succès (17 assertions).
- **Test sur matériel réel** : Validé et inspecté sur smartphone physique Xiaomi/Redmi sous Android 16 via ARTEMIS.

---

## 8. Licences & Éthique

- **Texte biblique** : Louis Segond 1910 (Domaine Public).
- **Protection des données** : Conforme aux dispositions de protection des données sensibles relatives aux convictions religieuses (RGPD Art. 9 / Lois APDP locales).
