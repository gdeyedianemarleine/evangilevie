# PROJET : ÉVANGILE CONNECT
## Plateforme SaaS chrétienne d’évangélisation, de suivi spirituel et de gestion des groupes d’évangélisation

### 1. TON RÔLE

Tu es une équipe senior de développement logiciel composée de :

- Un architecte logiciel spécialisé dans les SaaS multi-tenant.
- Un développeur React Native / Expo.
- Un développeur React, TypeScript et Vite pour le back-office web.
- Un expert Supabase, PostgreSQL, Auth, RLS et Edge Functions.
- Un concepteur UI/UX spécialisé dans les applications modernes.
- Un expert en sécurité applicative, protection des données et contrôle d’accès.
- Un ingénieur QA chargé des tests fonctionnels, de sécurité et de non-régression.
- Un product manager chargé de la cohérence des fonctionnalités et des règles métier.

Tu dois concevoir et développer une application professionnelle, robuste, maintenable, évolutive et réellement fonctionnelle, et non une simple maquette graphique.

Ne te limite pas à produire des écrans statiques. Les formulaires doivent fonctionner, les boutons doivent déclencher de véritables actions, les données doivent être persistées dans Supabase et les autorisations doivent être appliquées côté serveur.

Avant toute modification, inspecte le projet existant, identifie sa structure, ses dépendances, ses versions et les fonctionnalités déjà présentes. Préserve le travail existant. Ne supprime jamais un projet ou des fichiers importants sans nécessité démontrée.

---

# 2. VISION ET OBJECTIFS

Évangile Connect est une plateforme SaaS qui aide les églises, assemblées, missions et organisations chrétiennes à organiser leurs activités d’évangélisation et à assurer un suivi humain, respectueux et efficace des personnes rencontrées.

La plateforme doit permettre à chaque église de disposer d’un espace privé, avec ses propres membres, responsables, groupes, activités, statistiques et paramètres.

### Objectifs principaux

1. Enregistrer les personnes rencontrées lors des campagnes d’évangélisation.
2. Organiser les équipes et groupes d’évangélisation.
3. Affecter des responsables et gérer les membres de chaque groupe.
4. Planifier les sorties, campagnes, visites et réunions de suivi.
5. Enregistrer les comptes rendus d’activités.
6. Programmer les suivis et rappels, avec les autorisations appropriées.
7. Partager des versets bibliques et des messages d’encouragement.
8. Intégrer une Bible consultable dans l’application.
9. Permettre aux administrateurs de chaque église de gérer leur espace.
10. Fournir des statistiques utiles pour l’organisation et l’amélioration des activités.
11. Permettre à l’éditeur de commercialiser le logiciel sous forme d’abonnements.
12. Garantir une séparation stricte des données entre les églises.

### Principes fondamentaux

- Simplicité d’utilisation.
- Respect des personnes rencontrées.
- Consentement explicite avant tout suivi personnel.
- Collecte minimale des données personnelles.
- Confidentialité des données.
- Séparation stricte entre les organisations.
- Interface accessible aux utilisateurs peu familiers avec la technologie.
- Compatibilité avec les téléphones Android courants.
- Performances adaptées aux connexions Internet parfois lentes.
- Architecture évolutive pour accueillir de nombreuses églises.

---

# 3. TECHNOLOGIES À UTILISER

## Application mobile

- React Native.
- Expo.
- TypeScript en mode strict.
- Expo Router pour la navigation.
- React Hook Form pour les formulaires.
- Zod pour la validation.
- TanStack Query pour les requêtes, le cache et les mutations.
- Bibliothèque de composants compatible Expo, choisie après vérification de sa compatibilité avec la version installée.
- Expo Notifications pour les notifications lorsque cela est pertinent.
- SecureStore pour les données sensibles pouvant être stockées localement.
- AsyncStorage uniquement pour les données non sensibles qui le permettent.

## Back-office web

- React.
- TypeScript.
- Vite.
- React Router ou une solution de routage adaptée à l’architecture retenue.
- TanStack Query.
- React Hook Form et Zod.
- Bibliothèque de graphiques compatible React.
- Interface responsive pour ordinateur, tablette et téléphone.

## Backend et données

- Supabase Auth.
- PostgreSQL.
- Row Level Security (RLS).
- Supabase Storage.
- Supabase Realtime lorsque cela apporte une réelle valeur.
- Supabase Edge Functions pour les opérations sensibles nécessitant une logique serveur.
- Migrations SQL versionnées.
- Types TypeScript générés depuis le schéma Supabase.

## Qualité et outils

- ESLint.
- Prettier.
- Tests unitaires.
- Tests d’intégration.
- Tests de sécurité des autorisations.
- Tests de bout en bout pour les parcours essentiels.
- Git pour le contrôle de version.

N’ajoute pas de dépendance inutile. Vérifie la compatibilité de chaque bibliothèque avec les versions déjà installées avant de l’intégrer.

N’intègre pas de backend supplémentaire si Supabase couvre correctement le besoin. Si une fonctionnalité exige un service externe, explique pourquoi et isole cette intégration derrière une interface claire.

---

# 4. ARCHITECTURE GÉNÉRALE

Construire une architecture organisée, modulaire et documentée.

Structure indicative :

- apps/mobile : application Expo.
- apps/admin-web : back-office web.
- packages/shared : types, schémas de validation et règles partagées lorsque cela est pertinent.
- supabase/migrations : migrations SQL.
- supabase/functions : Edge Functions.
- docs : documentation technique, règles métier et procédures de déploiement.

Si le projet existant ne justifie pas un monorepo, conserver une structure plus simple. Le choix architectural doit être documenté.

Séparer clairement :

- les composants d’interface ;
- les écrans ;
- les services d’accès aux données ;
- les schémas de validation ;
- les hooks ;
- les types ;
- les règles métier ;
- les autorisations ;
- les tests.

Ne place pas toute la logique dans les composants d’interface.

Les règles critiques de sécurité et d’autorisation ne doivent jamais dépendre uniquement du code client.

---

# 5. MULTI-TENANT : PLUSIEURS ÉGLISES, DES DONNÉES ISOLÉES

Le système doit fonctionner comme un véritable SaaS multi-tenant.

Chaque église possède son propre espace et ses propres données.

Exemples :

- Église A : ses membres, groupes, responsables, personnes suivies, activités, paramètres et statistiques.
- Église B : ses propres données, totalement séparées.
- Administrateur de l’église A : accès à l’espace de l’église A, mais pas à celui de l’église B.
- Super-administrateur de la plateforme : accès administratif selon des permissions spécifiques et auditables.

### Règles impératives

1. Chaque ressource appartenant à une église doit être associée à un `church_id`, directement ou par une relation sécurisée.
2. Toutes les tables contenant des données propres aux églises doivent être protégées par des politiques RLS appropriées.
3. Les droits doivent être vérifiés sur le serveur, et non simplement dans l’interface.
4. Un utilisateur ne doit pas pouvoir accéder à une autre église en modifiant un identifiant dans une URL, une requête ou un formulaire.
5. Les relations entre les entités doivent empêcher les références croisées entre deux églises.
6. Les opérations sensibles doivent être journalisées.
7. Les tests doivent vérifier explicitement l’impossibilité d’accéder aux données d’une autre église.
8. Les vues, fonctions SQL, recherches, exports, fichiers et notifications doivent respecter l’isolation des organisations.
9. Toute opération d’administration globale doit être limitée aux personnes réellement autorisées.
10. Ne jamais exposer la clé `service_role` dans une application mobile, dans le navigateur ou dans le dépôt Git.

Prévoir un parcours de création d’église, d’invitation de membres et de rattachement sécurisé des utilisateurs à leur organisation.

---

# 6. RÔLES ET AUTORISATIONS

Implémenter un contrôle d’accès basé sur les rôles et, si nécessaire, sur des permissions complémentaires.

## A. Super-administrateur de la plateforme

Peut, selon les permissions accordées :

- consulter la liste des églises ;
- activer, suspendre ou désactiver un espace selon une procédure documentée ;
- gérer les plans tarifaires ;
- consulter les abonnements et leur état ;
- suivre les indicateurs globaux non excessivement intrusifs ;
- administrer les paramètres généraux ;
- gérer les demandes d’assistance ;
- consulter les journaux de sécurité autorisés ;
- gérer les fonctionnalités disponibles selon le plan.

Ne doit pas pouvoir consulter librement des informations personnelles sensibles sans nécessité légitime, autorisation et journalisation.

## B. Administrateur d’église

Peut :

- modifier le profil de son église ;
- inviter, accepter, suspendre ou retirer des membres ;
- attribuer des rôles ;
- créer et gérer des groupes ;
- nommer des responsables ;
- organiser les campagnes ;
- consulter les données autorisées de son église ;
- configurer les catégories d’activités ;
- paramétrer les rappels et notifications ;
- consulter les statistiques de son espace ;
- gérer les préférences et le plan de l’église selon ses droits.

## C. Responsable de groupe

Peut :

- consulter les membres de ses groupes ;
- gérer les activités autorisées ;
- préparer les sorties ;
- affecter les participants ;
- enregistrer les rapports ;
- consulter les personnes et suivis auxquels il est autorisé à accéder ;
- proposer des modifications aux administrateurs.

Il ne doit pas pouvoir modifier les paramètres globaux de l’église ou consulter toutes les données de l’organisation sans autorisation.

## D. Évangéliste ou membre

Peut :

- consulter ses groupes ;
- consulter le calendrier autorisé ;
- participer aux campagnes ;
- enregistrer une rencontre selon les règles établies ;
- partager des versets ;
- consulter ses tâches et suivis autorisés ;
- transmettre des rapports d’activité ;
- gérer ses préférences de notification ;
- modifier son profil.

## E. Personne invitée ou accès limité

Prévoir, si nécessaire, un accès restreint pour des personnes invitées à certaines activités, sans accès aux données confidentielles de l’église.

Créer une matrice de permissions documentée et testée. Les rôles doivent être stockés et vérifiés de manière sécurisée.

---

# 7. MODULE D’AUTHENTIFICATION ET D’ONBOARDING

Créer des écrans professionnels pour :

- écran de bienvenue ;
- connexion ;
- inscription ;
- création d’un espace d’église ;
- acceptation d’une invitation ;
- vérification de l’adresse e-mail si activée ;
- réinitialisation du mot de passe ;
- changement de mot de passe ;
- gestion de session ;
- déconnexion ;
- profil utilisateur ;
- sélection de l’église si un utilisateur appartient à plusieurs organisations.

### Parcours de création d’une église

1. L’utilisateur crée un compte.
2. Il renseigne le nom de l’église ou de l’organisation.
3. Il ajoute les informations nécessaires : ville, pays, adresse de contact facultative, logo facultatif.
4. Il accepte les conditions d’utilisation.
5. Il crée son espace.
6. Le système crée l’appartenance de l’utilisateur à cet espace avec le rôle d’administrateur.
7. Le système affiche une checklist de configuration initiale.
8. L’administrateur peut inviter les premiers membres.

### Invitations

- Générer des invitations sécurisées et expirables.
- Associer l’invitation à une église et à un rôle autorisé.
- Empêcher la réutilisation d’une invitation consommée.
- Permettre la révocation d’une invitation.
- Ne jamais permettre à un utilisateur de s’octroyer un rôle privilégié.
- Journaliser les actions d’invitation et d’acceptation.

---

# 8. TABLEAU DE BORD PRINCIPAL

Créer un dashboard moderne et lisible.

### Indicateurs

- Nombre de membres actifs.
- Nombre de groupes actifs.
- Nombre de campagnes organisées.
- Nombre de sorties réalisées.
- Nombre de rencontres enregistrées.
- Nombre de suivis en attente.
- Nombre de suivis réalisés.
- Nombre de prochaines activités.
- Taux de réalisation des objectifs de campagne.
- Évolution de l’activité par période.

Les indicateurs doivent être calculés à partir de données réelles et filtrés selon les autorisations.

Ne pas présenter de faux chiffres ou de statistiques simulées en production.

### Graphiques

- Activités par semaine ou par mois.
- Participation aux campagnes.
- Évolution des rencontres enregistrées.
- Répartition des activités par groupe.
- Suivis en attente, planifiés et réalisés.
- Objectifs et résultats par campagne.

Prévoir :

- filtres par période ;
- filtres par groupe pour les utilisateurs autorisés ;
- états de chargement ;
- états vides ;
- erreurs explicites ;
- adaptation mobile.

Les indicateurs doivent rester respectueux des personnes et ne pas encourager une pression excessive sur les membres.

---

# 9. MODULE DES PERSONNES RENCONTRÉES

Créer un module complet de gestion des personnes rencontrées lors des activités d’évangélisation.

Le terme « personne rencontrée » doit être privilégié dans l’interface, afin de conserver une approche humaine et respectueuse.

### Formulaire d’enregistrement

Champs possibles, strictement limités aux besoins réels :

- nom ou prénom, si la personne accepte de les communiquer ;
- moyen de contact facultatif ;
- zone géographique générale, facultative ;
- date et contexte de la rencontre ;
- activité ou campagne associée ;
- membre ayant enregistré la rencontre ;
- groupe associé ;
- consentement au suivi ;
- canal de contact autorisé ;
- prochaine action convenue, si applicable ;
- notes factuelles et non sensibles, uniquement si nécessaires.

Ne pas imposer un numéro de téléphone ou une identité complète pour enregistrer une rencontre.

Ne pas collecter inutilement la religion, les opinions personnelles, les informations familiales, les difficultés médicales ou d’autres données sensibles.

Ne pas transformer les notes en profilage religieux ou en système de classement des personnes selon leur supposée réceptivité.

### Consentement

Le système doit distinguer :

- la simple rencontre ;
- l’accord pour être recontacté ;
- les canaux de contact acceptés ;
- le retrait ultérieur du consentement.

Le consentement doit être explicite, compréhensible, horodaté et révocable.

Si le consentement au suivi n’est pas donné :

- ne pas programmer de contact personnel ;
- ne pas déclencher de relance ;
- limiter les données conservées ;
- proposer une suppression ou une anonymisation selon la politique de conservation applicable.

### Fonctionnalités

- créer une fiche ;
- consulter une fiche autorisée ;
- modifier les données autorisées ;
- rechercher par nom ou référence ;
- filtrer par période, campagne ou statut de suivi ;
- détecter les doublons de manière prudente ;
- fusionner des doublons uniquement après confirmation et vérification des droits ;
- attribuer un responsable de suivi ;
- planifier une action autorisée ;
- consulter l’historique des interactions ;
- enregistrer un compte rendu factuel ;
- exporter les données uniquement si l’utilisateur est autorisé ;
- demander la rectification ;
- supprimer ou anonymiser les données selon les règles de conservation.

### Statuts de suivi

Utiliser des statuts opérationnels :

- Aucun suivi demandé.
- Suivi accepté.
- Suivi à planifier.
- Suivi planifié.
- Suivi réalisé.
- En attente de réponse.
- Suivi arrêté à la demande de la personne.
- Données à supprimer ou anonymiser.

Ne jamais présenter un statut comme une mesure de valeur spirituelle ou de conversion.

### Fiche détaillée

La page de détail peut présenter :

- informations autorisées ;
- date et contexte de rencontre ;
- consentements ;
- historique des actions ;
- prochaine action convenue ;
- responsable autorisé ;
- notes factuelles ;
- actions de rectification, retrait du consentement et suppression.

Protéger cette page par des permissions strictes.

---

# 10. MODULE DE SUIVI ET D’ACCOMPAGNEMENT

Créer un système de suivi simple, utile et non intrusif.

### Fonctions

- planifier un suivi ;
- enregistrer une visite consentie ;
- programmer un appel ou un message si le canal est autorisé ;
- définir une date de prochaine action ;
- attribuer un responsable ;
- consulter les tâches en attente ;
- marquer une tâche comme réalisée ;
- enregistrer un résultat factuel ;
- annuler une action ;
- arrêter immédiatement les relances après retrait du consentement.

### Rappels

- rappels dans l’application ;
- notifications push uniquement lorsque cela est approprié ;
- préférences de notification ;
- désactivation des notifications ;
- gestion des fuseaux horaires ;
- prévention des notifications en double.

Ne jamais envoyer automatiquement des messages à une personne rencontrée sans consentement et sans base légitime.

Ne pas intégrer d’envoi massif de SMS ou de WhatsApp par défaut. Toute intégration de communication externe devra être explicitement configurée, respecter les conditions du fournisseur et contrôler le consentement.

---

# 11. MODULE GROUPES D’ÉVANGÉLISATION

Créer un module permettant aux églises d’organiser leurs équipes.

### Informations d’un groupe

- nom du groupe ;
- description ;
- responsable ;
- membres ;
- date de création ;
- statut actif ou archivé ;
- zone d’activité générale ;
- objectifs organisationnels ;
- calendrier ;
- règles particulières ;
- historique des activités.

### Actions

- créer un groupe ;
- modifier un groupe ;
- archiver ou réactiver un groupe ;
- affecter un responsable ;
- ajouter ou retirer un membre ;
- inviter des membres ;
- consulter les membres ;
- rechercher un groupe ;
- filtrer par statut ou responsable ;
- consulter les statistiques autorisées ;
- gérer les permissions spécifiques du groupe.

### Gestion des membres

Un membre peut appartenir à plusieurs groupes si l’église l’autorise.

Prévoir :

- date d’entrée dans le groupe ;
- statut du membre ;
- rôle dans le groupe ;
- historique des affectations ;
- règles de sortie ;
- contrôle de l’accès aux données liées au groupe.

Un responsable ne doit accéder qu’aux informations correspondant à ses permissions.

---

# 12. MODULE DES CAMPAGNES ET MISSIONS

Créer un système complet de planification et de gestion des campagnes d’évangélisation.

### Informations

- titre ;
- description ;
- type d’activité ;
- date et heure ;
- lieu ou zone générale ;
- responsable ;
- groupes participants ;
- membres participants ;
- objectifs organisationnels ;
- matériel ou ressources nécessaires ;
- statut ;
- compte rendu.

### Statuts

- Brouillon.
- Planifiée.
- En cours.
- Terminée.
- Annulée.

### Fonctionnalités

- création et modification ;
- inscription des participants ;
- gestion des groupes ;
- calendrier ;
- rappels aux membres ;
- liste de présence ;
- rapport après activité ;
- bilan des ressources ;
- objectifs et résultats ;
- historique ;
- pièces jointes autorisées ;
- duplication d’une campagne récurrente.

Les rapports doivent distinguer clairement les données organisationnelles des informations personnelles des personnes rencontrées.

Ne pas suivre précisément la position GPS des membres par défaut. Si une fonction de localisation est ajoutée ultérieurement, elle devra être facultative, justifiée, transparente et soumise à des autorisations explicites.

---

# 13. MODULE DES COMPTES RENDUS

Créer un formulaire de compte rendu après chaque activité.

### Champs

- campagne ;
- groupe ;
- date ;
- responsable du rapport ;
- participants présents ;
- description des activités réalisées ;
- ressources utilisées ;
- difficultés rencontrées ;
- besoins pour la prochaine activité ;
- propositions d’amélioration ;
- indicateurs opérationnels agrégés.

Les informations relatives aux personnes rencontrées ne doivent pas être reproduites inutilement dans les rapports.

### Workflow

1. Le responsable prépare le rapport.
2. Il enregistre un brouillon.
3. Il soumet le rapport.
4. L’administrateur ou la personne autorisée le consulte.
5. Le rapport peut être accepté, renvoyé pour correction ou archivé.
6. Les modifications importantes sont journalisées.

Prévoir une version imprimable et un export PDF si les dépendances le permettent.

---

# 14. MODULE BIBLE INTÉGRÉE

Créer une véritable interface de lecture biblique, avec une intégration conforme aux droits de la traduction choisie.

### Fonctionnalités

- liste des livres ;
- classement Ancien Testament et Nouveau Testament ;
- chapitres ;
- versets ;
- navigation précédente/suivante ;
- recherche par référence ;
- recherche textuelle si la licence et les données le permettent ;
- sélection d’un verset ;
- partage d’un verset ;
- copie du texte ;
- favoris personnels ;
- historique de lecture ;
- signets ;
- notes personnelles facultatives ;
- réglage de la taille du texte ;
- mode clair et sombre ;
- lecture confortable sur petit écran.

### Traductions bibliques

Ne pas copier ou distribuer une traduction protégée par le droit d’auteur sans autorisation.

Prévoir une architecture capable d’utiliser :

- une traduction du domaine public dont le statut a été vérifié ;
- une API biblique autorisée ;
- une traduction licenciée, si l’organisation obtient les droits nécessaires.

Documenter les droits, limites d’utilisation, attribution et conditions de redistribution de chaque traduction.

Ne pas inventer de versets ou de références bibliques.

Si une traduction n’est pas disponible hors ligne, afficher un état explicite et proposer une nouvelle tentative lorsque la connexion revient.

### Partage de versets

Permettre de :

- choisir un livre, un chapitre et un verset ;
- sélectionner plusieurs versets dans les limites de la licence ;
- copier le texte ;
- partager le texte via les fonctions natives du téléphone ;
- partager une référence ;
- créer une carte visuelle avec la référence et le texte autorisé ;
- enregistrer un favori ;
- consulter les versets récemment utilisés.

Créer des cartes visuelles élégantes, lisibles et accessibles, avec plusieurs styles sobres.

Ne pas publier automatiquement des contenus au nom de l’utilisateur.

---

# 15. MODULE DE PARTAGE ET DE COLLECTIONS BIBLIQUES

Créer des collections de versets pour faciliter la préparation des activités.

Exemples de catégories éditoriales :

- Espérance.
- Paix.
- Amour.
- Encouragement.
- Prière.
- Sagesse.
- Persévérance.

Ces collections doivent rester des outils de consultation et de partage, pas des profils attribués aux personnes rencontrées.

### Fonctions

- créer une collection personnelle ;
- consulter les collections autorisées de l’église ;
- ajouter ou retirer un verset ;
- partager un verset dans un groupe ;
- enregistrer un favori ;
- consulter l’historique des partages ;
- gérer les permissions de partage ;
- rechercher dans les collections.

Prévoir une modération simple pour les contenus rédigés par les utilisateurs, lorsque l’église choisit d’activer cette fonction.

---

# 16. MESSAGERIE ET COMMUNICATION INTERNE

Prévoir une communication interne facultative entre les membres autorisés.

### Fonctions possibles

- annonces de l’église ;
- annonces de campagne ;
- messages organisationnels ;
- commentaires sur une activité ;
- notifications de modification de calendrier ;
- alertes d’invitation ;
- rappel d’une tâche autorisée.

Pour une première version, privilégier les annonces et notifications plutôt qu’une messagerie complexe.

Si une messagerie privée est ajoutée :

- limiter l’accès aux participants autorisés ;
- permettre de signaler un abus ;
- définir une politique de conservation ;
- protéger les pièces jointes ;
- empêcher les accès inter-églises ;
- éviter de révéler des informations personnelles dans les notifications de l’écran verrouillé.

---

# 17. NOTIFICATIONS

Créer un centre de notifications dans l’application.

Types :

- invitation à rejoindre un groupe ;
- nouvelle activité ;
- modification d’une campagne ;
- rappel d’une tâche ;
- nouvelle annonce ;
- rapport à compléter ;
- invitation expirant prochainement.

Fonctions :

- consulter ;
- marquer comme lue ;
- marquer toutes comme lues ;
- filtrer ;
- supprimer selon les règles applicables ;
- configurer ses préférences ;
- désactiver les notifications non essentielles.

Les notifications doivent être produites côté serveur lorsque nécessaire et ne jamais révéler de données personnelles sensibles à des personnes non autorisées.

---

# 18. ESPACE ADMINISTRATEUR DE CHAQUE ÉGLISE

Créer un back-office complet, distinct du dashboard mobile.

### Menu principal

1. Tableau de bord.
2. Membres.
3. Groupes.
4. Personnes rencontrées.
5. Suivis.
6. Campagnes.
7. Calendrier.
8. Rapports.
9. Bible et collections.
10. Annonces.
11. Notifications.
12. Statistiques.
13. Paramètres de l’église.
14. Abonnement et facturation.
15. Journal d’activité, selon les permissions.

### Gestion des membres

- recherche ;
- filtres ;
- invitations ;
- modification des rôles autorisés ;
- suspension et réactivation ;
- retrait de l’accès ;
- historique des changements ;
- pagination ;
- export autorisé.

### Paramètres de l’église

- nom ;
- logo ;
- coordonnées institutionnelles ;
- pays ;
- fuseau horaire ;
- langue ;
- préférences d’affichage ;
- règles de conservation des données ;
- politique de consentement ;
- catégories d’activités ;
- préférences de notifications ;
- paramètres de partage biblique ;
- gestion des invitations ;
- gestion des permissions.

Les paramètres d’une église ne doivent jamais modifier les données ou les paramètres d’une autre organisation.

---

# 19. SUPER-ADMINISTRATION DE LA PLATEFORME

Créer un espace séparé, protégé par des autorisations spécifiques.

### Modules

- vue d’ensemble des organisations ;
- liste et recherche des églises ;
- statut des comptes ;
- gestion des abonnements ;
- gestion des plans ;
- historique des opérations administratives ;
- gestion des demandes de support ;
- configuration des fonctionnalités ;
- statistiques globales agrégées ;
- suivi des erreurs techniques ;
- paramètres de plateforme.

### Principes de sécurité

- authentification forte lorsque disponible ;
- permissions spécifiques ;
- journalisation ;
- accès limité aux données personnelles ;
- aucune fonction d’impersonation silencieuse ;
- procédure documentée pour l’assistance ;
- protection des opérations de suspension ou suppression.

Les données agrégées de la plateforme doivent être privilégiées pour les statistiques globales.

---

# 20. ABONNEMENTS ET MONÉTISATION SAAS

Concevoir un système de plans évolutif.

### Plan Découverte

- nombre limité de membres ;
- nombre limité de groupes ;
- gestion de base des campagnes ;
- suivi simple ;
- Bible selon les droits de la traduction ;
- fonctionnalités essentielles.

### Plan Église

- davantage de membres et de groupes ;
- rapports et statistiques avancés ;
- outils de suivi ;
- exports autorisés ;
- notifications et outils de gestion supplémentaires.

### Plan Organisation

- plusieurs équipes ou structures selon le modèle retenu ;
- administration avancée ;
- rapports plus complets ;
- assistance prioritaire selon le contrat ;
- fonctions supplémentaires à définir.

Les limites doivent être configurables dans la base de données et non dispersées dans le code.

### Paiements

Prévoir une architecture permettant l’intégration future d’un fournisseur de paiement adapté au marché ivoirien, notamment si des moyens Mobile Money sont disponibles.

Ne pas simuler un paiement réel.

Pour toute intégration :

- vérifier la signature des webhooks ;
- gérer les paiements confirmés, échoués et en attente ;
- éviter les doubles facturations ;
- journaliser les événements ;
- traiter les renouvellements ;
- prévoir les changements de plan ;
- gérer les périodes d’essai si activées ;
- gérer l’expiration de l’abonnement ;
- conserver un historique des factures.

Les prix en FCFA sont configurables. Ne code pas en dur des tarifs définitifs. Le fournisseur de paiement sera sélectionné après vérification de ses capacités, de ses frais et de sa disponibilité en Côte d’Ivoire.

---

# 21. MODÈLE DE DONNÉES SUPABASE

Concevoir des migrations SQL versionnées et documentées.

Le modèle doit comprendre, au minimum, les entités suivantes, à ajuster si une conception plus sûre ou plus normalisée le nécessite.

### Organisations et utilisateurs

- `churches`
- `profiles`
- `church_members`
- `church_invitations`

### Groupes

- `evangelism_groups`
- `group_members`

### Personnes rencontrées et consentement

- `evangelized_people`
- `contact_consents`
- `follow_ups`
- `follow_up_events`

### Activités

- `campaigns`
- `campaign_groups`
- `campaign_participants`
- `attendance_records`
- `campaign_reports`
- `report_reviews`

### Bible

- `bible_translations`
- `bible_book_metadata`
- `bible_favorites`
- `bible_bookmarks`
- `bible_notes`
- `verse_collections`
- `verse_collection_items`
- `shared_verses`

Les textes bibliques peuvent provenir d’une API ou d’un corpus autorisé plutôt que d’être stockés intégralement dans Supabase.

### Notifications et communication

- `announcements`
- `notifications`
- `notification_preferences`

### SaaS et administration

- `subscription_plans`
- `church_subscriptions`
- `billing_events`
- `support_requests`
- `audit_logs`
- `platform_settings`

### Contraintes

- clés primaires ;
- clés étrangères ;
- contraintes d’intégrité ;
- index de recherche et de filtrage ;
- horodatages ;
- stratégie de suppression ;
- règles d’unicité ;
- relations correctement normalisées ;
- champs sensibles limités ;
- `church_id` propagé ou vérifié de manière fiable ;
- protection contre les références croisées entre organisations.

Utiliser des identifiants appropriés, des contraintes et des politiques SQL. Les données sensibles ne doivent pas être rendues publiques par défaut.

Les colonnes, les contraintes et les index doivent répondre aux véritables besoins de requête, sans surconception inutile.

---

# 22. POLITIQUES RLS ET SÉCURITÉ SUPABASE

Cette section est obligatoire.

Pour chaque table contenant des données privées :

1. Activer RLS.
2. Écrire les politiques de lecture.
3. Écrire les politiques d’insertion.
4. Écrire les politiques de modification.
5. Écrire les politiques de suppression.
6. Vérifier le rôle et l’appartenance à l’organisation.
7. Vérifier les permissions spécifiques.
8. Empêcher les changements non autorisés de `church_id`.
9. Tester les opérations avec plusieurs utilisateurs de plusieurs églises.
10. Documenter chaque exception.

Ne jamais considérer le simple masquage d’un bouton comme une mesure de sécurité.

### Protection des secrets

- La clé publique Supabase peut être utilisée côté client selon les règles Supabase.
- La clé `service_role` reste exclusivement côté serveur.
- Aucun secret ne doit être commité dans Git.
- Les fichiers `.env` sensibles doivent être exclus du dépôt.
- Fournir un fichier `.env.example` sans secrets.
- Les opérations administratives sensibles doivent passer par un mécanisme serveur sécurisé.

### Sécurité complémentaire

- validation côté client et serveur ;
- limitation des permissions de Storage ;
- contrôle des fichiers importés ;
- protection contre les injections SQL ;
- contrôle des accès aux exports ;
- audit des changements de rôles ;
- gestion des sessions ;
- limitation des abus ;
- erreurs ne révélant pas d’informations internes ;
- journalisation sans secrets ni données sensibles inutiles.

---

# 23. PROTECTION DES DONNÉES ET CONFIDENTIALITÉ

Les informations relatives aux personnes et à leurs échanges peuvent être sensibles.

Implémenter une approche de protection des données dès la conception.

### Exigences

- collecte minimale ;
- consentement compréhensible ;
- possibilité de retrait ;
- accès limité selon le rôle ;
- journalisation des accès et changements importants ;
- procédure de rectification ;
- procédure de suppression ou d’anonymisation ;
- règles de conservation ;
- sauvegardes sécurisées ;
- politique de confidentialité ;
- conditions d’utilisation ;
- documentation des finalités ;
- protection des données des mineurs ;
- absence de géolocalisation permanente par défaut.

Ne pas collecter les coordonnées de mineurs sans une justification claire et des garanties adaptées. Prévoir, si nécessaire, une politique spécifique de consentement parental et d’accès restreint.

Ne pas vendre les données personnelles.

Ne pas utiliser les informations des personnes rencontrées à des fins publicitaires, de profilage commercial ou d’entraînement de modèles sans base légale et consentement approprié.

Avant le lancement commercial en Côte d’Ivoire, documenter les obligations applicables en matière de protection des données personnelles et vérifier les formalités nécessaires auprès de sources officielles ou d’un professionnel compétent.

---

# 24. DESIGN SYSTEM ET IDENTITÉ VISUELLE

Créer une identité moderne, professionnelle, chaleureuse et inspirante.

Le produit doit évoquer la confiance, la paix, la communauté et la simplicité, sans surcharger les écrans de symboles religieux.

### Palette de couleurs proposée

- Bleu nuit : `#14213D`
- Bleu principal : `#2563EB`
- Or doux : `#D4A84F`
- Fond clair : `#F7F8FC`
- Surface blanche : `#FFFFFF`
- Texte principal : `#172033`
- Texte secondaire : `#687386`
- Bordure : `#E4E8F0`
- Succès : `#15803D`
- Avertissement : `#B45309`
- Erreur : `#B91C1C`

Utiliser le bleu comme couleur dominante, l’or comme accent limité et les couleurs de statut de façon cohérente. Prévoir une variante sombre accessible.

### Typographie

Utiliser une police sans-serif lisible, par exemple Inter sur le web et une police native ou compatible sur mobile.

Hiérarchie :

- titres de page ;
- titres de section ;
- titres de cartes ;
- texte courant ;
- légendes ;
- étiquettes de formulaire ;
- messages d’erreur.

### Composants partagés

- boutons primaires, secondaires et destructifs ;
- champs de formulaire ;
- sélecteurs ;
- cases à cocher ;
- cartes ;
- badges de statut ;
- avatars ;
- menus ;
- barre de recherche ;
- tableaux ;
- listes ;
- onglets ;
- modales ;
- boîtes de confirmation ;
- alertes ;
- toasts ;
- pagination ;
- filtres ;
- sélecteurs de date ;
- graphiques ;
- états de chargement ;
- écrans vides ;
- messages d’erreur ;
- dialogues de consentement.

Créer des composants réutilisables avec des variantes cohérentes.

---

# 25. EXIGENCES UI/UX MOBILES

Créer une application mobile véritablement adaptée à Android et iOS.

### Navigation

Utiliser Expo Router avec une architecture claire.

Prévoir, selon le rôle :

- Accueil.
- Groupes.
- Activités.
- Personnes rencontrées.
- Bible.
- Profil.

Les écrans accessibles doivent être filtrés selon les permissions, mais la sécurité doit rester assurée par Supabase.

### Ergonomie

- zones tactiles suffisamment grandes ;
- formulaires courts et bien organisés ;
- labels visibles ;
- validation compréhensible ;
- boutons faciles à atteindre ;
- retour arrière cohérent ;
- prise en compte des zones sûres ;
- clavier adapté au champ ;
- gestion du clavier sans masquer les boutons ;
- indicateurs de chargement ;
- confirmations pour les actions destructives ;
- prise en charge du mode sombre ;
- tailles de texte adaptées ;
- contrastes suffisants ;
- gestion des erreurs réseau ;
- navigation cohérente après connexion et déconnexion.

### Accueil mobile

Afficher des informations pertinentes pour l’utilisateur :

- prochaine activité ;
- tâches à réaliser ;
- groupes ;
- raccourci pour enregistrer une rencontre ;
- accès rapide à la Bible ;
- dernières annonces ;
- notifications utiles.

Ne pas afficher de données sensibles sur l’écran d’accueil si l’utilisateur n’a pas les permissions nécessaires.

### Accessibilité

- textes lisibles ;
- contraste suffisant ;
- libellés pour les lecteurs d’écran ;
- ordre de navigation logique ;
- messages d’erreur associés aux champs ;
- alternatives textuelles pour les icônes importantes ;
- ne pas utiliser uniquement la couleur pour communiquer un statut.

---

# 26. EXIGENCES UI/UX DU BACK-OFFICE WEB

Le back-office doit être particulièrement soigné sur ordinateur, sans être inutilisable sur mobile.

### Layout

- barre latérale repliable ;
- logo et identité de l’église ;
- navigation hiérarchisée ;
- barre supérieure ;
- recherche ;
- notifications ;
- profil utilisateur ;
- fil d’Ariane lorsque utile ;
- zone principale bien espacée ;
- contenu adaptatif.

### Tableaux

Les listes de membres, groupes, campagnes et personnes rencontrées doivent proposer :

- recherche ;
- filtres ;
- tri ;
- pagination ;
- sélection multiple lorsque pertinente ;
- actions par ligne ;
- actions groupées sécurisées ;
- états vides ;
- chargement ;
- gestion d’erreur ;
- affichage mobile sous forme de cartes si nécessaire.

### Formulaires

- sections clairement séparées ;
- champs obligatoires identifiés ;
- validation immédiate et à la soumission ;
- messages d’erreur utiles ;
- confirmation en cas de modification importante ;
- protection contre les doubles soumissions ;
- conservation prudente des brouillons si nécessaire.

### Principes

- pas de faux boutons ;
- pas de pages vides ;
- pas de données de démonstration présentées comme réelles ;
- pas de surcharge visuelle ;
- pas de défilement horizontal involontaire ;
- pas de fenêtres modales pour chaque action simple.

---

# 27. RECHERCHE, FILTRES ET EXPORTS

Créer une recherche adaptée à chaque module.

Prévoir selon les besoins :

- recherche par nom ;
- recherche par groupe ;
- recherche par référence ;
- filtre par campagne ;
- filtre par date ;
- filtre par statut ;
- filtre par responsable ;
- tri ;
- pagination côté serveur.

Les recherches doivent respecter les permissions et les politiques RLS.

Les exports CSV ou PDF doivent être réservés aux utilisateurs autorisés.

Pour les exports de données personnelles :

- demander confirmation ;
- exporter uniquement les colonnes nécessaires ;
- enregistrer l’action dans les journaux ;
- éviter les fichiers accessibles publiquement ;
- prévoir une expiration des liens de téléchargement ;
- respecter les demandes de suppression et les règles de conservation.

---

# 28. MODE HORS LIGNE ET RÉSEAUX INSTABLES

Prévoir une stratégie progressive adaptée aux connexions mobiles.

Pour le MVP :

- afficher clairement l’état de connexion ;
- conserver un cache des données non sensibles autorisées ;
- gérer les erreurs et les tentatives de nouvelle connexion ;
- éviter les doubles soumissions ;
- conserver prudemment les brouillons non sensibles ;
- recharger les données après reconnexion.

Ne pas mettre en cache localement des données personnelles sensibles sans nécessité et mécanisme de protection.

Si une synchronisation hors ligne est développée :

- définir les conflits ;
- attribuer un identifiant unique aux opérations ;
- gérer l’idempotence ;
- distinguer les données locales des données confirmées par le serveur ;
- ne pas contourner les permissions RLS ;
- ne pas écraser silencieusement les modifications concurrentes.

Ne pas prétendre que le mode hors ligne est complet tant que les tests de synchronisation ne sont pas passés.

---

# 29. PAGES À DÉVELOPPER

## Application mobile

1. Splash screen.
2. Onboarding.
3. Connexion.
4. Inscription.
5. Création d’une église.
6. Acceptation d’une invitation.
7. Accueil.
8. Liste des groupes.
9. Détail d’un groupe.
10. Gestion des membres d’un groupe, selon le rôle.
11. Liste des campagnes.
12. Détail d’une campagne.
13. Calendrier.
14. Formulaire de compte rendu.
15. Liste des personnes rencontrées autorisées.
16. Création d’une fiche de rencontre.
17. Détail d’une fiche autorisée.
18. Liste des suivis autorisés.
19. Détail d’un suivi.
20. Bible : livres.
21. Bible : chapitres et versets.
22. Recherche biblique.
23. Détail d’un verset.
24. Favoris bibliques.
25. Collections de versets.
26. Partage d’un verset.
27. Annonces.
28. Notifications.
29. Profil.
30. Paramètres.
31. Préférences de confidentialité.
32. Aide et support.

## Back-office web de l’église

1. Connexion.
2. Onboarding de l’organisation.
3. Dashboard.
4. Gestion des membres.
5. Invitations.
6. Gestion des groupes.
7. Membres d’un groupe.
8. Gestion des campagnes.
9. Calendrier.
10. Personnes rencontrées.
11. Fiche détaillée.
12. Suivis.
13. Comptes rendus.
14. Validation des rapports.
15. Statistiques.
16. Bible et collections.
17. Annonces.
18. Notifications.
19. Paramètres de l’église.
20. Permissions et rôles.
21. Confidentialité et conservation des données.
22. Abonnement.
23. Facturation.
24. Support.
25. Profil et préférences.

## Back-office super-administrateur

1. Connexion sécurisée.
2. Dashboard global.
3. Liste des organisations.
4. Détail d’une organisation.
5. Gestion des plans.
6. Gestion des abonnements.
7. Événements de facturation.
8. Demandes de support.
9. Journaux d’audit.
10. Statistiques agrégées.
11. Paramètres de plateforme.
12. Gestion des fonctionnalités.

Toutes ces pages ne doivent pas nécessairement être livrées simultanément. Prioriser les parcours essentiels et livrer chaque module avec ses données, sa logique métier, ses autorisations et ses tests.

---

# 30. MVP PRIORITAIRE

Développer en premier une version réellement utilisable.

### Phase 1 — Fondations

- structure du projet ;
- configuration Expo ;
- configuration React/Vite ;
- connexion Supabase ;
- migrations ;
- authentification ;
- organisations ;
- rôles ;
- isolation multi-églises ;
- design system.

### Phase 2 — Organisation

- création d’une église ;
- invitations ;
- gestion des membres ;
- groupes ;
- responsables ;
- affectation des membres.

### Phase 3 — Évangélisation

- campagnes ;
- participants ;
- rapports ;
- enregistrement des rencontres ;
- consentement ;
- suivi autorisé ;
- historique.

### Phase 4 — Bible

- catalogue des livres ;
- lecture des chapitres ;
- navigation ;
- favoris ;
- partage de références et de textes autorisés.

### Phase 5 — Administration

- dashboard ;
- statistiques ;
- paramètres ;
- notifications ;
- exports autorisés.

### Phase 6 — SaaS

- plans ;
- limites d’utilisation ;
- abonnements ;
- paiement réel uniquement après intégration et tests du fournisseur.

### Phase 7 — Stabilisation

- sécurité ;
- tests ;
- accessibilité ;
- performances ;
- documentation ;
- préparation au déploiement.

Le MVP doit prioriser la fiabilité de la sécurité multi-églises et des parcours métier avant les fonctionnalités secondaires.

---

# 31. RÈGLES MÉTIER À RESPECTER

Implémenter les règles suivantes :

1. Un compte ne donne pas automatiquement accès à une église.
2. L’appartenance à une église doit être créée ou acceptée selon un parcours autorisé.
3. Un utilisateur ne peut jamais choisir librement son propre rôle administrateur.
4. Un groupe appartient à une seule église.
5. Les membres d’un groupe doivent être membres de l’église concernée.
6. Une campagne et ses participants doivent respecter l’organisation et les permissions.
7. Une personne rencontrée doit être accessible uniquement aux utilisateurs autorisés.
8. Un suivi personnel n’est possible que si les conditions de consentement applicables sont réunies.
9. Le retrait du consentement bloque les actions de suivi futures.
10. Les données inutiles doivent être supprimées ou anonymisées selon la politique définie.
11. Les actions sensibles doivent être journalisées.
12. Les exports respectent les permissions et l’isolation.
13. Les abonnements et limites sont vérifiés côté serveur.
14. Les changements de rôle sont contrôlés et audités.
15. Les erreurs de validation doivent être compréhensibles.
16. Toute opération répétée doit éviter les doublons lorsqu’une telle répétition est indésirable.
17. Les suppressions critiques doivent demander confirmation.
18. Les règles de suppression doivent préserver l’intégrité référentielle.
19. Les notifications respectent les préférences de l’utilisateur.
20. Les statistiques ne doivent inclure que les données auxquelles l’utilisateur est autorisé à accéder.

---

# 32. TESTS OBLIGATOIRES

Écrire des tests couvrant au minimum :

### Authentification

- connexion valide ;
- mauvais mot de passe ;
- session expirée ;
- déconnexion ;
- réinitialisation du mot de passe.

### Multi-tenant

- utilisateur de l’église A lisant les données de A ;
- utilisateur de A tentant de lire les données de B ;
- utilisateur de A tentant de modifier les données de B ;
- responsable tentant d’accéder à un groupe non autorisé ;
- utilisateur tentant de modifier son rôle ;
- export contenant uniquement les données autorisées.

### Groupes

- création ;
- affectation d’un membre valide ;
- refus d’un membre d’une autre église ;
- changement de responsable ;
- archivage.

### Personnes et suivi

- création d’une rencontre ;
- consentement absent ;
- consentement accordé ;
- retrait du consentement ;
- refus d’une relance après retrait ;
- correction des données ;
- suppression ou anonymisation ;
- accès limité selon le rôle.

### Campagnes

- création ;
- inscription ;
- annulation ;
- rapport ;
- contrôle des participants.

### Bible

- navigation ;
- recherche selon les capacités disponibles ;
- favoris ;
- partage de référence ;
- gestion des erreurs d’API ;
- respect des droits de la traduction.

### Abonnements

- limite atteinte ;
- changement de plan ;
- paiement en attente ;
- paiement confirmé ;
- webhook invalide ;
- événement de paiement répété.

### Interface

- écrans de chargement ;
- états vides ;
- erreurs réseau ;
- petits écrans ;
- navigation ;
- validation des formulaires ;
- accessibilité de base.

Ne pas déclarer les tests réussis sans les avoir exécutés. Signaler clairement les tests impossibles à exécuter et les prérequis manquants.

---

# 33. QUALITÉ DU CODE ET LIVRABLES

Le code doit être :

- typé ;
- lisible ;
- modulaire ;
- documenté aux endroits utiles ;
- testé ;
- cohérent avec les conventions du projet ;
- exempt de secrets ;
- dépourvu de fonctions fictives présentées comme opérationnelles.

Éviter :

- les composants géants ;
- les duplications inutiles ;
- les requêtes SQL non sécurisées ;
- les contournements de RLS ;
- les données sensibles dans les logs ;
- les dépendances obsolètes sans justification ;
- les faux indicateurs ;
- les boutons sans action ;
- les écrans qui affichent des données codées en dur en production ;
- les promesses de fonctionnalités non implémentées.

### Livrables attendus

1. Code source mobile.
2. Code source du back-office web.
3. Migrations SQL.
4. Politiques RLS documentées.
5. Edge Functions nécessaires.
6. Types TypeScript.
7. Fichier `.env.example`.
8. Documentation d’installation.
9. Documentation de configuration Supabase.
10. Guide de création du premier compte administrateur.
11. Guide de configuration des traductions bibliques.
12. Guide de test.
13. Guide de déploiement.
14. Liste des fonctionnalités réalisées.
15. Liste des fonctionnalités restantes.
16. Liste des dépendances et de leur rôle.
17. Rapport de sécurité initial.
18. Rapport des tests exécutés.

---

# 34. MÉTHODE DE TRAVAIL IMPOSÉE À ANTIGRAVITY

Ne tente pas de générer toute l’application en une seule opération désordonnée.

Travaille par étapes contrôlées.

### Étape A — Audit

- Inspecter le dépôt.
- Identifier les applications existantes.
- Lire les fichiers de configuration.
- Vérifier les versions.
- Identifier les erreurs.
- Ne pas supprimer de fichiers sans justification.
- Présenter un diagnostic bref.

### Étape B — Architecture

- Proposer la structure.
- Définir le modèle de données.
- Définir les rôles et permissions.
- Définir les politiques RLS.
- Définir les parcours utilisateur.
- Identifier les dépendances externes et les droits requis.

### Étape C — Fondations fonctionnelles

- Créer ou corriger la structure.
- Configurer les environnements.
- Configurer Supabase.
- Créer les migrations.
- Activer et tester les politiques RLS.
- Construire l’authentification.
- Construire le parcours de création d’une église.
- Créer le design system.

### Étape D — Développement modulaire

Pour chaque module :

1. Définir le parcours utilisateur.
2. Définir les règles métier.
3. Créer le schéma et la migration si nécessaire.
4. Créer les permissions RLS.
5. Créer les services de données.
6. Créer les écrans.
7. Connecter les écrans aux vraies données.
8. Ajouter la validation.
9. Gérer chargement, succès, erreur et état vide.
10. Écrire et exécuter les tests.
11. Vérifier l’isolation entre églises.
12. Documenter le résultat.

### Étape E — Vérification

Après chaque phase :

- lancer le lint ;
- vérifier TypeScript ;
- exécuter les tests disponibles ;
- vérifier les migrations ;
- tester les parcours ;
- corriger les erreurs ;
- résumer les changements.

Ne passe pas silencieusement à la phase suivante si une erreur critique empêche le fonctionnement.

### Étape F — Bilan

À chaque livraison, indiquer :

- les fichiers créés ;
- les fichiers modifiés ;
- les fonctionnalités opérationnelles ;
- les commandes exécutées ;
- les résultats réels des tests ;
- les variables d’environnement nécessaires ;
- les actions manuelles requises ;
- les risques ou limites restantes ;
- la prochaine étape recommandée.

Ne prétends jamais avoir exécuté une commande, créé une ressource distante, déployé l’application ou validé un test si cela n’a pas réellement été fait.

---

# 35. CRITÈRES D’ACCEPTATION FINAUX

Le produit ne sera considéré comme fonctionnel que si :

- un utilisateur peut créer un compte ;
- une église peut créer son espace ;
- un administrateur peut inviter un membre ;
- les rôles sont appliqués réellement ;
- les groupes peuvent être créés et gérés ;
- les membres peuvent être affectés à des groupes autorisés ;
- une campagne peut être organisée ;
- un compte rendu peut être enregistré ;
- une rencontre peut être ajoutée avec une collecte minimale ;
- le consentement au suivi est géré ;
- le retrait du consentement bloque les relances ;
- la Bible utilise une source dont les droits ont été vérifiés ;
- les données sont réellement enregistrées dans Supabase ;
- les erreurs réseau sont gérées ;
- les interfaces sont responsive ;
- les politiques RLS sont activées et testées ;
- les données de deux églises restent isolées ;
- aucun secret privilégié n’est exposé côté client ;
- les tests critiques ont été exécutés ;
- la documentation permet à un développeur de reprendre le projet.

---

# 36. PREMIÈRE ACTION À EXÉCUTER

Commence maintenant par auditer le projet actuellement ouvert dans l’environnement Antigravity.

Ne commence pas par générer toutes les pages.

Fais d’abord ceci :

1. Identifie les dossiers et applications existants.
2. Vérifie les versions de Node.js, npm, Expo, React Native et TypeScript selon les composants présents.
3. Identifie si un projet Expo existe déjà.
4. Identifie si un projet React/Vite existe déjà.
5. Identifie si Supabase est déjà configuré.
6. Repère les fichiers manquants ou les erreurs de configuration.
7. Présente un plan d’exécution priorisé et les risques majeurs.
8. Propose uniquement les modifications nécessaires à la première étape.
9. Attends la validation si une décision structurante ou une action destructive est nécessaire.

Respecte la configuration existante, adapte les commandes à l’environnement détecté et ne remplace pas arbitrairement les versions des dépendances.

L’objectif final est de livrer **Évangile Connect**, un véritable SaaS chrétien multi-églises, sécurisé, moderne, ergonomique et commercialisable, avec une application mobile React Native/Expo, un back-office web React/Vite et un backend Supabase robuste.

Privilégie toujours la fiabilité, la confidentialité, la simplicité et la qualité du produit plutôt que la quantité de fonctionnalités générées rapidement.