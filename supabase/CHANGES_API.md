# Évangile Connect — Contrat API backend (changements du 2026-10-22)

Périmètre : `supabase/**` uniquement. Toutes les modifications de schéma sont **additives**
(aucune table/colonne renommée ou supprimée). Trois nouvelles migrations :

| Migration | Contenu |
|---|---|
| `20261022000001_schema_extensions.sql` | nouvelles colonnes, nouvelles tables, index, fonctions utilitaires de sécurité |
| `20261022000002_security_hardening.sql` | triggers d'intégrité multi-tenant, consentement bloquant, garde-fous de rôles/plan, quotas, audit, notifications, politiques RLS corrigées/ajoutées |
| `20261022000003_frontend_rpc.sql` | vue `people_directory` + RPC pour les frontends |

`setup_complete_database.sql` est désormais **généré** (concaténation des 9 migrations).
`seed.sql` contient 2 églises de démo (comptes locaux, mot de passe commun `EvangileDemo2026!` — local uniquement).

---

## 1. Changements de comportement à connaître (frontends)

| Sujet | Avant | Maintenant |
|---|---|---|
| Auto-adhésion `church_members` (client) | `status='active'` autorisé → accès à toute église | **seulement** `role='member', status='pending'` ; l'activation passe par un admin ou `accept_church_invitation` |
| Lecture des personnes rencontrées / consentements / suivis | tous les membres de l'église | **admin** : tout ; **membre** : fiches qu'il a enregistrées, qui lui sont assignées ou pour lesquelles il a un suivi ; **responsable** : + fiches des groupes qu'il dirige. Les compteurs `count` côté client reflètent ce périmètre → utiliser `get_dashboard_stats` |
| `churches.plan`, `is_active`, `created_by` | modifiables par un admin | **immuables côté client** (erreur `42501 FORBIDDEN_CHURCH_FIELD`) ; à l'INSERT client, `plan` est forcé à `decouverte` |
| `church_id` de toute ligne | modifiable par UPDATE | **immuable** (`42501 CHURCH_ID_IMMUTABLE`) |
| Rôle | un admin pouvait changer son propre rôle | interdit (`42501 FORBIDDEN_ROLE_CHANGE`) ; `super_admin` jamais attribuable côté client |
| Consentement retiré | réactivable par UPDATE | **clos** (`P0001 CONSENT_CLOSED`) ; un nouveau consentement = nouvelle ligne (`grant_person_consent`) |
| Suivi (`follow_ups`) | contrôle d'existence d'un consentement à l'INSERT | INSERT/replanification/réalisation exigent un consentement **actif couvrant le canal** : `call`→`call` ; `message`→`sms`/`whatsapp`/`email` ; `visit`→`visit` ; `prayer`/`bible_study`→consentement actif. Sinon `P0001 CONSENT_REQUIRED` (ou `42501` via RLS) |
| `evangelized_people.follow_up_status` | libre | passer à `accepted`/`to_plan`/`planned`/`pending` exige un consentement actif |
| Retrait (`contact_consents.consent_given=false` ou `revoked_at`) | annulait les suivis | + horodatage **serveur**, clôture de tous les consentements ouverts, historique `follow_up_events`, audit |
| `campaign_reports.status` | libre pour l'auteur | `approved/returned/rejected/archived` réservés aux admins (via `review_campaign_report`) ; rapport revu = verrouillé |
| Statuts de rapport | draft, submitted, approved, rejected | + `returned`, `archived` |
| Références entre tables | non vérifiées | toute FK vers une ressource d'une **autre église** est refusée (`42501 CROSS_TENANT_REFERENCE`), y compris `assigned_to`/`leader_id`/`user_id` qui doivent être membres actifs de la même église |
| Quotas | aucun | membres actifs / groupes actifs limités par `saas_plans` (ou `custom_quotas`) → `P0001 PLAN_QUOTA_EXCEEDED` |
| Edge Functions | `export default` seul (jamais servies par Supabase) | `Deno.serve(handler)` + `export default handler` |

### Codes d'erreur métier (préfixe du message PostgreSQL)
`CROSS_TENANT_REFERENCE`, `CHURCH_ID_IMMUTABLE`, `FORBIDDEN_CHURCH_FIELD`, `FORBIDDEN_ROLE`, `FORBIDDEN_ROLE_CHANGE`,
`FORBIDDEN_STATUS_CHANGE`, `FORBIDDEN_MEMBER_CHANGE`, `CONSENT_REQUIRED`, `CONSENT_CLOSED`, `CONSENT_IMMUTABLE`,
`FOLLOW_UP_IMMUTABLE`, `FORBIDDEN_REPORT_STATUS`, `FORBIDDEN_REPORT_CHANGE`, `REPORT_LOCKED`, `PLAN_QUOTA_EXCEEDED`,
`FORBIDDEN`, `AUTH_REQUIRED`, `NOT_FOUND`, `INVALID_*`, `COMMENT_REQUIRED`.
Format : `"CODE: message lisible"`. Les Edge Functions renvoient `{ "error": "message", "code": "CODE" }`.

---

## 2. Nouvelles colonnes (toutes nullable ou avec défaut)

| Table | Colonnes |
|---|---|
| `churches` | `timezone` ('Africa/Abidjan'), `language` ('fr'), `data_retention_months` (24, 1–120), `consent_policy`, `settings jsonb` ('{}') |
| `evangelism_groups` | `objectives`, `schedule`, `rules`, `archived_at` |
| `group_members` | `status` ('active' \| 'left'), `left_at`, `added_by` |
| `campaigns` | `resources_needed`, `results jsonb`, `duplicated_from` |
| `campaign_participants` | `role` ('participant') |
| `evangelized_people` | `encountered_at` (now()), `encounter_context`, `next_action`, `next_action_date`, `anonymized_at` |
| `contact_consents` | `revoked_by`, `collection_method` ('oral' \| 'written' \| 'digital') |
| `campaign_reports` | `resources_used`, `improvement_proposals`, `reviewed_by`, `reviewed_at`, `review_comment` |
| `shared_verses` | `translation` ('LSG1910'), `verse_end`, `group_id`, `message` |

## 3. Nouvelles tables (RLS activée, `church_id NOT NULL` sauf données bibliques personnelles)

| Table | Colonnes clés | Accès |
|---|---|---|
| `activity_categories` | church_id, code, label, is_active, sort_order — unique(church_id, code) | lecture membres ; écriture admin |
| `campaign_groups` | church_id, campaign_id, group_id — unique(campaign_id, group_id) | lecture membres ; écriture admin / resp. campagne / resp. groupe |
| `attendance_records` | church_id, campaign_id, user_id, status present\|absent\|excused, recorded_by, recorded_at — unique(campaign_id,user_id) ; synchronise `campaign_participants.attended` | lecture membres ; écriture admin / group_leader / resp. campagne |
| `follow_up_events` | church_id, person_id, follow_up_id, event_type (note, follow_up_created/completed/cancelled/rescheduled, consent_granted/refused/revoked, person_anonymized), notes, actor_id | lecture = accès à la fiche ; INSERT client uniquement `event_type='note'` ; immuable |
| `report_reviews` | church_id, report_id, reviewer_id, decision, comment | lecture membres ; écriture via RPC |
| `bible_translations` | code (PK), name, language, license, attribution, is_public_domain, redistribution_allowed, source_url, is_active — seed `LSG1910` | lecture authentifiés ; écriture super-admin |
| `bible_bookmarks` | user_id, translation, book, chapter, verse?, label | propriétaire |
| `bible_notes` | user_id, translation, book, chapter, verse, note (≤5000) | propriétaire |
| `bible_reading_history` | user_id, translation, book, chapter, read_at — unique(user,translation,book,chapter) → upsert | propriétaire |
| `verse_collections` | church_id, owner_id, title, description, category, visibility private\|church | lecture : propriétaire ou `church` ; collection `church` créée par admin/group_leader |
| `verse_collection_items` | church_id, collection_id, translation, book, chapter, verse_start, verse_end, verse_text, note, position | selon la collection |
| `announcements` | church_id, title, body, audience church\|group\|campaign, group_id, campaign_id, is_pinned, created_by, published_at, expires_at | lecture selon audience ; écriture admin (ou resp. du groupe/campagne) ; notifie les destinataires |
| `notifications` | church_id, user_id, type, title, body, data jsonb, dedup_key, read_at | destinataire seulement (SELECT/UPDATE/DELETE) ; **aucun INSERT client** (produites par triggers) |
| `notification_preferences` | church_id, user_id, in_app_enabled, push_enabled, follow_up_reminders, announcements, campaign_updates, group_updates, quiet_hours_start/end, timezone — unique(user_id, church_id) | propriétaire |

Types de notification : `group_invitation`, `new_activity`, `campaign_update`, `task_reminder`, `follow_up_assigned`,
`announcement`, `report_due`, `invitation_expiring`, `system`. Aucun nom de personne rencontrée dans les textes.
Déclencheurs : suivi attribué, campagne planifiée/modifiée, ajout à un groupe, annonce, rapport renvoyé.

## 4. Vue

### `people_directory` (security_invoker — mêmes droits que `evangelized_people`)
Colonnes : toutes celles de `evangelized_people` utiles à l'UI (`id, church_id, first_name, last_name, phone, email,
general_area, campaign_id, group_id, recorded_by, assigned_to, follow_up_status, encountered_at, encounter_context,
next_action, next_action_date, anonymized_at, created_at, updated_at, notes`) +
`consent_active boolean`, `channels_authorized text[]`, `next_follow_up_at timestamptz`.
**`phone` et `email` sont `null` si aucun consentement actif** (minimisation).

## 5. RPC (`supabase.rpc(name, args)`) — toutes refusées à `anon`

| Fonction | Args | Retour | Sécurité |
|---|---|---|---|
| `get_dashboard_stats` | `p_church_id uuid, p_from timestamptz = null, p_to timestamptz = null` | jsonb `{church_id, scope:'church'\|'personal', period_from, period_to, active_members, pending_members, active_groups, campaigns_total, outings_completed, upcoming_activities, encounters, follow_ups_pending, follow_ups_overdue, follow_ups_planned, follow_ups_done, people_with_active_consent, reports_awaiting_review, goal_target_encounters, goal_achieved_encounters, goal_completion_rate (0..1 \| null)}` | INVOKER (compte uniquement le visible) + membre actif requis |
| `get_activity_timeseries` | `p_church_id, p_granularity 'day'\|'week'\|'month' = 'week', p_from = null, p_to = null` | table `(period_start date, encounters, follow_ups_done, campaigns, reports bigint)` (défaut : 30 j / 12 sem / 12 mois, max 3 ans) | INVOKER |
| `get_group_breakdown` | `p_church_id` | table `(group_id, group_name, is_active, leader_id, members_count, campaigns_count, encounters_count, reports_count)` | INVOKER |
| `get_campaign_stats` | `p_campaign_id` | jsonb `{campaign_id, church_id, title, status, start_date, end_date, target_goals, results, groups_count, participants_registered, participants_attended, attendance:{present,absent,excused}, encounters_visible, reports_count, reports_approved, reported_participants, reported_encounters, goal_completion_rate}` ; `P0002` si invisible | INVOKER |
| `get_campaigns_overview` | `p_church_id, p_from = null, p_to = null` | table `(campaign_id, title, status, start_date, participants, attended, reports, reported_encounters, target_encounters)` | INVOKER |
| `duplicate_campaign` | `p_campaign_id, p_start_date = null` | `uuid` de la copie (statut `draft`, groupes copiés) | INVOKER (RLS INSERT) |
| `review_campaign_report` | `p_report_id, p_decision 'approved'\|'returned'\|'rejected'\|'archived', p_comment = null` (obligatoire pour `returned`) | jsonb = ligne `campaign_reports` mise à jour | DEFINER + admin de l'église vérifié |
| `create_person_with_consent` | `p_church_id, p_person jsonb {first_name?, last_name?, phone?, email?, general_area?, campaign_id?, group_id?, assigned_to?, notes?, encounter_context?, encountered_at?, next_action?, next_action_date?}, p_consent jsonb {given bool, channels: ['call'\|'sms'\|'whatsapp'\|'email'\|'visit'], collection_method?} \| null` | jsonb `{person: <ligne>, consent_id: uuid\|null}` (atomique) | INVOKER |
| `grant_person_consent` | `p_person_id, p_channels text[] = '{}', p_collection_method = null` | jsonb = ligne `contact_consents` | INVOKER + accès fiche |
| `revoke_person_consent` | `p_person_id, p_reason = null` | jsonb `{person_id, revoked_consents, cancelled_follow_ups, follow_up_status, revoked_at}` | INVOKER + accès fiche |
| `anonymize_person` | `p_person_id` | jsonb `{person_id, anonymized_at, already}` | DEFINER + (admin ou auteur) |
| `get_follow_ups_todo` | `p_church_id, p_scope 'mine'\|'all' = 'mine', p_until = null` | table `(follow_up_id, person_id, person_display_name, action_type, scheduled_date, status, assigned_to, assigned_to_name, is_overdue, consent_active, channels_authorized)` — suivis `pending`, triés par date | INVOKER |
| `mark_notifications_read` | `p_ids uuid[] = null, p_church_id = null` | `integer` (nb mises à jour) | INVOKER |
| `get_unread_notifications_count` | `p_church_id = null` | `integer` | INVOKER |
| `assert_church_member` | `p_church_id` | void / `42501` | utilitaire |

Fonctions utilitaires utilisables dans des requêtes : `is_church_member(uuid)`, `is_group_leader(uuid)`,
`is_group_member(uuid)`, `is_campaign_leader(uuid)`, `can_access_person(uuid)`, `has_active_consent(uuid)`,
`consent_allows_action(uuid, text)`, `can_view_collection(uuid)`, `can_edit_collection(uuid)`, `get_church_quota(uuid, text)`.

## 6. Edge Functions (`POST|GET {SUPABASE_URL}/functions/v1/<nom>`)

Toutes : en-tête `Authorization: Bearer <access_token>` (sauf auth-login/register/reset-password),
CORS (`ALLOWED_ORIGINS` facultatif, `*` par défaut), erreurs `{error, code}`, client utilisateur (RLS) par défaut.
Variables requises côté serveur : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
(fournies automatiquement par Supabase), facultatives `ALLOWED_ORIGINS`, `PASSWORD_RESET_REDIRECT_URL`.

### Existantes (contrat de réponse conservé)
| Nom | Méthode | Entrée | Sortie | Changements |
|---|---|---|---|---|
| auth-login | POST | `{email\|phone, password}` | `{user, session}` | client anon ; message générique 401 |
| auth-register | POST | `{email\|phone, password(8–72), full_name?}` | `{user, session}` | validation |
| auth-logout | POST | — | `{success:true}` | révoque réellement la session |
| auth-reset-password | POST | `{email}` | `{success:true}` (toujours) | anti-énumération |
| auth-session | GET | — | `{user:{id,email,full_name,avatar_url}}` | — |
| groups-list | GET | `?church_id&include_archived=true` | `group[]` | RLS |
| groups-create | POST | `{church_id, name, description?, target_area?, objectives?, schedule?, rules?, leader_id?}` | `group` | admin/group_leader |
| campaigns-list | GET | `?church_id&status` | `campaign[]` | RLS |
| campaigns-create | POST | `{church_id, title, description?, activity_type?, start_date?, end_date?, location?, status 'draft'\|'scheduled', target_goals?, resources_needed?, leader_id?, group_ids?}` | `campaign` | admin/group_leader |
| campaigns-detail | GET | `?id` | `campaign` + `campaign_groups[]`, `campaign_participants[]` | 404 si invisible (**corrige un IDOR**) |
| people-list | GET | `?church_id&status&campaign_id&group_id&q&limit≤200&offset` | `people_directory[]` | périmètre par rôle, coordonnées masquées sans consentement |
| people-create | POST | `{church_id, first_name?, last_name?, phone?, email?, general_area?, campaign_id?, group_id?, assigned_to?, notes?, encounter_context?, encountered_at?, next_action?, consent_given?, allow_call?, allow_whatsapp?, allow_sms?, allow_visit?, channels?, collection_method?}` | `{person, consentId}` | **`first_name` n'est plus obligatoire** ; atomique ; appartenance vérifiée (**corrige une écriture inter-églises**) |
| churches-list | GET | `?q` | `[{id,name,slug,city,country,logo_url,denomination}]` | ne renvoie plus e-mail/téléphone/plan |
| churches-create | POST | `{name, city?, country?, contact_email?, phone?, address?, denomination?, description?}` | `{church}` | `plan` ignoré (toujours `decouverte`) ; slug unique |
| churches-join | POST | `{invite_token}` **ou** `{church_id}` | invitation : `{church_id, role, status}` ; demande : `{membership}` (pending) | `invite_token` désormais pris en charge |
| churches-update | POST/PATCH | `{church_id, name?, city?, country?, contact_email?, phone?, denomination?, address?, description?, logo_url?, timezone?, language?, consent_policy?, data_retention_months?, settings?}` | `church` | admin requis, liste blanche (**corrige un IDOR**) |
| churches-toggle | POST | `{church_id, is_active, reason?}` | `church` | **super-admin plateforme uniquement** + `saas_audit_logs` |
| churches-get-by-id | GET | `?id` | `church` | RLS (**corrige un IDOR**) |
| church-members-by-user | GET | — | `membership[]` (+ `church`) | — |
| campaign-reports-list | GET | `?campaign_id` | `report[]` | RLS (**corrige un IDOR**) |
| campaign-reports-create | POST | `{church_id, campaign_id, group_id?, report_date?, participants_count, encounters_count, summary, challenges?, needs_for_next?, resources_used?, improvement_proposals?, status 'draft'\|'submitted'}` | `report` | `submitted_by` = utilisateur (champ client ignoré) |
| bible-favorites-list / -toggle | GET / POST | toggle `{book, chapter, verse, verse_text?, translation?, personal_note?}` | `favorite[]` / `{action:'added'\|'removed', favorite?}` | translation prise en compte |
| media-items-list / media-series-list / media-live-streams-list | GET | items : `?type=audio\|video` | `[]` | RLS |
| profiles-get-by-id | GET | `?id` | `profile` | RLS (**corrige un IDOR**) |

### Nouvelles
| Nom | Méthode | Entrée | Sortie |
|---|---|---|---|
| people-update | POST/PATCH | `{person_id, first_name?, last_name?, phone?, email?, general_area?, notes?, encounter_context?, next_action?, next_action_date?, encountered_at?, campaign_id?, group_id?, assigned_to?, follow_up_status?}` | ligne `evangelized_people` |
| consent-grant | POST | `{person_id, channels: [...] (≥1), collection_method?}` | ligne `contact_consents` |
| consent-revoke | POST | `{person_id, reason?}` | `{person_id, revoked_consents, cancelled_follow_ups, follow_up_status, revoked_at}` |
| people-anonymize | POST | `{person_id, confirm: true}` | `{person_id, anonymized_at, already}` |
| followups-list | GET | `?church_id&scope=mine\|all&until` | lignes de `get_follow_ups_todo` |
| followups-create | POST | `{church_id, person_id, scheduled_date, action_type?, assigned_to? (défaut : soi), notes?}` | ligne `follow_ups` ; 403/422 `CONSENT_REQUIRED` |
| followups-update | POST/PATCH | `{follow_up_id, status? 'pending'\|'completed'\|'cancelled', result_notes?, scheduled_date?, assigned_to?, action_type?}` | ligne `follow_ups` |
| groups-update | POST/PATCH | `{group_id, name?, description?, target_area?, objectives?, schedule?, rules?, leader_id?, is_active?}` (archivage = `is_active:false`) | ligne `evangelism_groups` |
| group-members-manage | POST | `{group_id, user_id, action 'add'\|'remove'\|'update', role_in_group? 'participant'\|'leader'\|'co_leader'\|'responsable'}` | add/update : ligne ; remove : `{removed, history_kept}` (statut `left` conservé) |
| campaigns-update | POST/PATCH | `{campaign_id, title?, description?, activity_type?, location?, resources_needed?, start_date?, end_date?, status?, leader_id?, target_goals?, results?, group_ids?}` **ou** `{campaign_id, duplicate_start_date}` | ligne `campaigns` ou `{duplicated_campaign_id}` |
| campaign-participants | POST | `{campaign_id, action 'join'\|'leave'\|'add'\|'remove'\|'attendance', user_id?, status?}` | join/add : `{participant, joined}` ; leave/remove : `{removed}` ; attendance : ligne `attendance_records` |
| campaign-reports-review | POST | `{report_id, decision, comment?}` | ligne `campaign_reports` |
| dashboard-stats | GET | `?church_id&from&to&granularity&include=timeseries,groups,campaigns` | `{stats, timeseries?, groups?, campaigns?}` |
| notifications-list | GET | `?church_id&unread_only=true&type&limit≤100&offset` | `{items, unread_count}` |
| notifications-read | POST | `{ids?, church_id?}` | `{updated}` |

`supabase/config.toml` : `verify_jwt = false` uniquement pour auth-login, auth-register, auth-reset-password.

## 7. Tests

- `supabase/tests/rls_multitenant.sql` (60 assertions pgTAP) : isolation lecture/écriture A↔B, références croisées,
  auto-adhésion/auto-promotion, RPC, consentement (retrait → annulation, relance refusée, réactivation refusée, canal).
- `supabase/tests/business_flows.sql` (30 assertions) : onboarding client, invitations, RPC personnes/dashboard/stats,
  revue de rapport, duplication, suppression d'église.
- Exécution : `supabase test db`.
