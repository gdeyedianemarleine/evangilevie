# ÉVANGILE CONNECT — DIRECTIVES DES AGENTS & PROTOCOLE DE DÉVELOPPEMENT

Ce référentiel formalise l'organisation de l'équipe d'agents autonomes pour la conception et le développement de l'application React Native / Expo et de l'écosystème **Évangile Connect**, conformément aux spécifications de [EvangileVie.md](file:///c:/Users/Lebest/Desktop/EvangileVie/EvangileVie.md).

---

## 1. ÉQUIPE D'AGENTS SPÉCIALISÉS (ACTIVE TEAM)

Dans Antigravity, les sous-agents suivants sont configurés et peuvent être invoqués individuellement ou coordonnés via `invoke_subagent` :

| Nom de l'Agent | Rôle & Responsabilité | Capacités Clés |
| :--- | :--- | :--- |
| **`react_native_lead`** | **Développeur Senior Mobile (React Native / Expo)** | Architecture Expo Router, React Hook Form, Zod, TanStack Query, SecureStore, écrans fonctionnels, navigation, offline retry, cartes de versets bibliques. |
| **`supabase_architect`** | **Architecte Backend & Base de données** | Schéma PostgreSQL multi-tenant (`church_id`), politiques RLS étanches (SELECT, INSERT, UPDATE, DELETE), Supabase Auth, Edge Functions, migrations versionnées. |
| **`ui_ux_designer`** | **Concepteur UI/UX & Design System** | Charte graphique (Bleu nuit `#14213D`, Bleu principal `#2563EB`, Or doux `#D4A84F`, Fond clair `#F7F8FC`), composants réutilisables, accessibilité WCAG, gestion clavier/SafeArea, états vide/loading/erreur. |
| **`security_compliance`** | **Expert Sécurité Applicative & Protection Données** | Audit d'isolation multi-églises, minimisation des données, gestion stricte et révocable du consentement, protection contre l'exposition de clés `service_role`, audit logs. |
| **`qa_test_engineer`** | **Ingénieur QA & Tests Automatisés** | Tests unitaires Jest, tests d'intégration, vérification automatisée de non-violation RLS multi-tenant (2 tenants distincts), validation des formulaires. |
| **`product_architect`** | **Product Manager & Coordinateur** | Pilotage des critères d'acceptation, découpage phasé du MVP, cohérence des flux métier et coordination des sous-agents. |

---

## 2. RÈGLES IMPÉRATIVES DE DÉVELOPPEMENT (LOIS DU PROJET)

1. **Audit préalable obligatoire** : Avant d'écrire ou modifier du code, inspecter le dépôt, les dépendances et l'environnement. Ne jamais supprimer arbitrairement des fichiers.
2. **Pas de maquettes creuses (No Mockups)** : Tous les boutons doivent déclencher de vraies actions, les formulaires doivent valider avec Zod et soumettre via TanStack Query vers Supabase.
3. **Multi-tenant étanche** : Toute table contenant des données d'église doit posséder `church_id` et être protégée par RLS. Il est impossible pour un membre de l'Église A d'accéder aux données de l'Église B.
4. **Consentement explicite et respectueux** :
   - Terme « personne rencontrée » obligatoire.
   - Consentement horodaté et révocable.
   - Le retrait du consentement bloque immédiatement tout contact ou relance.
   - Minimisation absolue : pas de collecte obligatoire de données intrusives ou sensibles.
5. **Protection des secrets** : La clé `service_role` reste strictement côté serveur ou Edge Functions, JAMAIS dans l'application mobile ni dans le dépôt Git.
6. **Bible intégrée respectueuse des licences** : Utiliser uniquement des traductions du domaine public vérifiées ou une API légitime déclarée.
7. **Gestion réseau et offline progressif** : Indicateur de connexion, retry, mise en cache non intrusive, prévention des doubles soumissions.
8. **Vérification réelle des tests** : Aucun test ne doit être validé sans avoir été réellement exécuté dans la console avec log et statut de sortie vérifiés.

---

## 3. WORKFLOW PAR ÉTAPES

- **Étape A — Audit & Diagnostic** : Examen de l'état actuel (Node, Expo, packages, migrations).
- **Étape B — Architecture & Schéma** : Migrations Supabase initiales, RLS et types partagés.
- **Étape C — Fondations Mobile** : Setup Expo Router, Design System, Auth & Onboarding Église.
- **Étape D — Modules Métier** :
  - Groupes & Équipes d'évangélisation
  - Campagnes & Sorties
  - Fiches des personnes rencontrées & Consentement
  - Suivis & Accompagnement
  - Module Bible & Partage de versets
  - Dashboard & Statistiques
- **Étape E — Tests & Non-régression** : Tests RLS multi-tenant, tests Jest composants et formulaires.
- **Étape F — Stabilisation & Livrables** : Documentation, variables d'environnement et guide de déploiement.
