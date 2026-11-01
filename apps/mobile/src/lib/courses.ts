// ====================================================================
// ÉVANGILE CONNECT — COURS BIBLIQUES
// Parcours d'enseignement livrés avec l'application. Chaque leçon
// s'appuie sur des passages de la Louis Segond 1910 (texte lu depuis la
// Bible embarquée). Seule la progression est stockée côté serveur
// (table bible_course_progress), avec une copie locale hors ligne.
// ====================================================================

import { db, throwIfError } from './postgrest';
import { isMissingBackendFeature } from './supabaseData';
import { readJson, writeJson } from './storage';

export interface CourseLesson {
  id: string;
  title: string;
  /** Passages à lire (références LSG) */
  readings: string[];
  /** Enseignement de la leçon */
  teaching: string;
  keyPoints: string[];
  /** Questions de réflexion personnelle ou de groupe */
  questions: string[];
  /** Verset à mémoriser */
  memoryVerse: string;
}

export interface BibleCourse {
  id: string;
  title: string;
  subtitle: string;
  level: 'Découverte' | 'Fondements' | 'Approfondissement';
  palette: readonly [string, string];
  lessons: CourseLesson[];
}

export const BIBLE_COURSES: BibleCourse[] = [
  {
    id: 'decouvrir-jesus',
    title: 'Découvrir Jésus',
    subtitle: 'Qui est Jésus et pourquoi est-il venu ?',
    level: 'Découverte',
    palette: ['#2563EB', '#14213D'],
    lessons: [
      {
        id: 'amour-de-dieu',
        title: "L'amour de Dieu pour toi",
        readings: ['Jean 3:16-17', 'Romains 5:8', '1 Jean 4:9-10'],
        teaching:
          "Le message de l'Évangile commence par l'amour de Dieu. Ce n'est pas l'homme qui a cherché Dieu le premier : c'est Dieu qui a aimé le monde et qui a donné son Fils. Cet amour n'est pas une récompense pour ceux qui le méritent ; il nous est offert alors que nous étions encore pécheurs.",
        keyPoints: [
          "Dieu aime chaque personne, sans exception.",
          "Son amour se manifeste concrètement par le don de Jésus.",
          "Cet amour précède nos efforts : il est une grâce.",
        ],
        questions: [
          "Qu'est-ce qui te touche le plus dans Jean 3:16 ?",
          "Comment l'amour de Dieu change-t-il le regard que tu portes sur toi-même ?",
        ],
        memoryVerse: 'Jean 3:16',
      },
      {
        id: 'probleme-du-peche',
        title: 'Le problème du péché',
        readings: ['Romains 3:23-24', 'Ésaïe 59:2', 'Romains 6:23'],
        teaching:
          "La Bible appelle péché tout ce qui nous éloigne de Dieu : nos pensées, nos paroles et nos actes contraires à sa volonté. Tous ont péché, et le péché crée une séparation. Mais là où le péché abonde, la grâce surabonde : Dieu offre gratuitement ce que nous ne pouvions pas obtenir.",
        keyPoints: [
          'Personne ne peut se sauver par ses propres mérites.',
          'Le péché nous sépare de Dieu.',
          "Le don gratuit de Dieu, c'est la vie éternelle en Jésus-Christ.",
        ],
        questions: [
          'Pourquoi est-il important de reconnaître son besoin de Dieu ?',
          'Que signifie pour toi le mot « grâce » ?',
        ],
        memoryVerse: 'Romains 6:23',
      },
      {
        id: 'croix-et-resurrection',
        title: 'La croix et la résurrection',
        readings: ['1 Corinthiens 15:3-4', 'Ésaïe 53:5-6', 'Luc 24:5-7'],
        teaching:
          "Jésus est mort à notre place, portant nos fautes, et il est ressuscité le troisième jour. La croix montre la gravité du péché et la grandeur de l'amour de Dieu ; la résurrection prouve que Jésus a vaincu la mort et qu'il est vivant aujourd'hui.",
        keyPoints: [
          'Jésus a pris notre place sur la croix.',
          'Sa résurrection est le cœur de notre espérance.',
          'Jésus est vivant et peut être connu personnellement.',
        ],
        questions: [
          "Que signifie « il était blessé pour nos péchés » (Ésaïe 53:5) ?",
          'En quoi la résurrection change-t-elle ta façon de voir la mort ?',
        ],
        memoryVerse: '1 Corinthiens 15:3-4',
      },
      {
        id: 'recevoir-jesus',
        title: 'Recevoir Jésus',
        readings: ['Jean 1:12', 'Romains 10:9-10', 'Apocalypse 3:20'],
        teaching:
          "Recevoir Jésus, c'est croire en lui et lui faire confiance comme Sauveur et Seigneur. Ce n'est pas une religion de plus, mais une relation : Jésus frappe à la porte et entre chez celui qui lui ouvre. La foi se dit avec la bouche et se vit avec le cœur.",
        keyPoints: [
          'Croire en Jésus fait de nous des enfants de Dieu.',
          'La foi se confesse et se vit.',
          "Jésus respecte notre liberté : il frappe à la porte.",
        ],
        questions: [
          'As-tu déjà ouvert la porte de ton cœur à Jésus ?',
          'Avec qui pourrais-tu partager cette décision ?',
        ],
        memoryVerse: 'Jean 1:12',
      },
    ],
  },
  {
    id: 'fondements-de-la-foi',
    title: 'Les fondements de la foi',
    subtitle: 'Grandir dans la vie chrétienne au quotidien',
    level: 'Fondements',
    palette: ['#D4A84F', '#B45309'],
    lessons: [
      {
        id: 'assurance-du-salut',
        title: "L'assurance du salut",
        readings: ['1 Jean 5:11-13', 'Jean 10:27-29', 'Éphésiens 2:8-9'],
        teaching:
          "Le salut ne dépend pas de nos émotions du jour mais de la promesse de Dieu. Celui qui a le Fils a la vie. Personne ne peut arracher de la main du Père ceux qui lui appartiennent. Cette assurance nous libère de la peur et nous pousse à vivre par reconnaissance.",
        keyPoints: [
          "Le salut est un don reçu par la foi, non une récompense.",
          'La Parole de Dieu fonde notre assurance.',
          'Nous sommes gardés par la main du Père.',
        ],
        questions: ['Sur quoi repose ton assurance : tes sentiments ou la promesse de Dieu ?'],
        memoryVerse: '1 Jean 5:13',
      },
      {
        id: 'la-priere',
        title: 'La prière',
        readings: ['Matthieu 6:6-13', 'Philippiens 4:6-7', '1 Thessaloniciens 5:16-18'],
        teaching:
          "La prière est une conversation avec notre Père. Jésus nous apprend à prier simplement, dans le secret, en confiant à Dieu nos besoins et en recherchant sa volonté. La prière apporte la paix de Dieu qui garde nos cœurs.",
        keyPoints: [
          'Prier, c’est parler à Dieu comme à un Père.',
          "Le « Notre Père » est un modèle de prière.",
          "Tout peut être confié à Dieu dans la prière.",
        ],
        questions: ['Quel moment de ta journée peux-tu réserver à la prière ?', 'Quel sujet veux-tu confier à Dieu cette semaine ?'],
        memoryVerse: 'Philippiens 4:6',
      },
      {
        id: 'la-parole',
        title: 'Se nourrir de la Parole',
        readings: ['Psaumes 119:105', '2 Timothée 3:16-17', 'Josué 1:8'],
        teaching:
          "La Bible est la Parole inspirée de Dieu. Elle éclaire notre chemin, nous enseigne et nous équipe pour toute bonne œuvre. La lire chaque jour, la méditer et la mettre en pratique fait grandir notre foi.",
        keyPoints: ['La Bible est inspirée de Dieu.', 'Elle est une lumière pour nos décisions.', 'La méditer chaque jour transforme la vie.'],
        questions: ['Quel plan de lecture peux-tu commencer cette semaine ?'],
        memoryVerse: 'Psaumes 119:105',
      },
      {
        id: 'vie-d-eglise',
        title: "La vie d'Église",
        readings: ['Actes 2:42-47', 'Hébreux 10:24-25', '1 Corinthiens 12:12-14'],
        teaching:
          "Le chrétien n'est pas appelé à vivre sa foi seul. L'Église est un corps où chaque membre a sa place : on y écoute l'enseignement, on prie, on partage et on s'encourage mutuellement.",
        keyPoints: ['Nous sommes un seul corps en Christ.', "La communion fraternelle nous fortifie.", 'Chacun a un don à partager.'],
        questions: ['Comment peux-tu encourager un frère ou une sœur cette semaine ?'],
        memoryVerse: 'Hébreux 10:24',
      },
    ],
  },
  {
    id: 'partager-sa-foi',
    title: "Partager l'Évangile",
    subtitle: "Témoigner avec amour et respect",
    level: 'Approfondissement',
    palette: ['#15803D', '#0EA5E9'],
    lessons: [
      {
        id: 'appel-a-temoigner',
        title: "L'appel à témoigner",
        readings: ['Matthieu 28:18-20', 'Actes 1:8', 'Romains 10:14-15'],
        teaching:
          "Jésus a confié à ses disciples la mission de faire connaître la bonne nouvelle. Ce n'est pas une charge réservée à quelques-uns : par le Saint-Esprit, chaque croyant reçoit la force d'être témoin là où il vit.",
        keyPoints: ['La mission vient de Jésus lui-même.', "Le Saint-Esprit donne la force de témoigner.", 'Chaque croyant est un témoin.'],
        questions: ['Qui, autour de toi, a besoin d’entendre la bonne nouvelle ?'],
        memoryVerse: 'Actes 1:8',
      },
      {
        id: 'avec-douceur-et-respect',
        title: 'Avec douceur et respect',
        readings: ['1 Pierre 3:15-16', 'Colossiens 4:5-6', '2 Timothée 2:24-25'],
        teaching:
          "Partager sa foi ne signifie jamais forcer ou manipuler. La Parole nous demande de répondre avec douceur et respect, d'avoir une parole aimable et de respecter la liberté de chacun. Le consentement de la personne rencontrée est une marque de cet amour.",
        keyPoints: ['La douceur et le respect sont essentiels.', 'Écouter avant de parler.', 'Respecter la liberté et le choix de chacun.'],
        questions: ['Comment écouter vraiment une personne avant de lui parler de Jésus ?'],
        memoryVerse: '1 Pierre 3:15',
      },
      {
        id: 'mon-temoignage',
        title: 'Raconter mon témoignage',
        readings: ['Jean 9:24-25', 'Marc 5:18-20', 'Psaumes 66:16'],
        teaching:
          "Le témoignage personnel est simple et puissant : ce que j'étais, comment j'ai rencontré Jésus, ce qu'il a changé. L'aveugle guéri ne savait pas tout, mais il savait une chose : il voyait.",
        keyPoints: ['Un témoignage est personnel et vrai.', 'Il met Jésus au centre.', 'Il peut être court et simple.'],
        questions: ['En trois phrases, comment raconterais-tu ta rencontre avec Jésus ?'],
        memoryVerse: 'Jean 9:25',
      },
    ],
  },
  {
    id: 'fruit-de-l-esprit',
    title: "Le fruit de l'Esprit",
    subtitle: 'Un caractère transformé par Dieu',
    level: 'Approfondissement',
    palette: ['#8B3FD1', '#E1306C'],
    lessons: [
      {
        id: 'amour-joie-paix',
        title: "L'amour, la joie et la paix",
        readings: ['Galates 5:22-23', '1 Corinthiens 13:4-7', 'Jean 15:9-11'],
        teaching:
          "Le fruit de l'Esprit n'est pas le résultat de nos efforts seuls mais de notre union avec Christ. En demeurant en lui, l'amour, la joie et la paix grandissent dans notre vie, même au milieu des difficultés.",
        keyPoints: ["Le fruit naît de la communion avec Jésus.", "L'amour est patient et plein de bonté.", 'La joie du Seigneur est notre force.'],
        questions: ["Quel aspect de l'amour décrit en 1 Corinthiens 13 veux-tu voir grandir en toi ?"],
        memoryVerse: 'Galates 5:22',
      },
      {
        id: 'patience-bonte',
        title: 'La patience, la bonté et la bienveillance',
        readings: ['Colossiens 3:12-14', 'Éphésiens 4:31-32', 'Jacques 1:19-20'],
        teaching:
          "Revêtus de Christ, nous apprenons la patience envers les autres, la bonté et le pardon. Comme Dieu nous a pardonné en Christ, nous sommes appelés à pardonner à notre tour.",
        keyPoints: ['Revêtir la compassion et la patience.', 'Pardonner comme Dieu nous a pardonné.', 'Être prompt à écouter, lent à parler.'],
        questions: ['À qui as-tu besoin de pardonner aujourd’hui ?'],
        memoryVerse: 'Éphésiens 4:32',
      },
      {
        id: 'fidelite-maitrise',
        title: 'La fidélité, la douceur et la maîtrise de soi',
        readings: ['Proverbes 16:32', 'Tite 2:11-12', 'Matthieu 11:29'],
        teaching:
          "Jésus est doux et humble de cœur. La grâce de Dieu nous enseigne à vivre avec sagesse et maîtrise de nous-mêmes. La fidélité se construit dans les petites choses de chaque jour.",
        keyPoints: ['Jésus est notre modèle de douceur.', 'La grâce enseigne la maîtrise de soi.', 'La fidélité se vit au quotidien.'],
        questions: ['Dans quel domaine as-tu besoin de la maîtrise de soi ?'],
        memoryVerse: 'Matthieu 11:29',
      },
    ],
  },
];

export function getCourse(id?: string | null): BibleCourse | undefined {
  return BIBLE_COURSES.find((c) => c.id === id);
}

export function lessonKey(courseId: string, lessonId: string): string {
  return `${courseId}/${lessonId}`;
}

/** Pourcentage d'avancement (0-100) d'un cours. */
export function courseProgress(course: BibleCourse, done: Set<string>): number {
  if (!course.lessons.length) return 0;
  const completed = course.lessons.filter((l) => done.has(lessonKey(course.id, l.id))).length;
  return Math.round((completed / course.lessons.length) * 100);
}

const LOCAL_KEY = 'evangile_course_progress';

/**
 * Leçons terminées (« cours/leçon »). Fusionne le serveur et la copie
 * locale ; fonctionne hors ligne ou si la migration n'est pas appliquée.
 */
export async function getCourseProgress(userId?: string): Promise<Set<string>> {
  const local = new Set(await readJson<string[]>(LOCAL_KEY, []));
  if (!userId) return local;
  try {
    const res = await db.from<Array<{ course_id: string; lesson_id: string }>>('bible_course_progress').select('course_id,lesson_id').eq('user_id', userId);
    if (!res.error) (res.data ?? []).forEach((r) => local.add(lessonKey(r.course_id, r.lesson_id)));
  } catch {}
  return local;
}

export async function setLessonCompleted(params: { userId?: string; courseId: string; lessonId: string; completed: boolean }): Promise<void> {
  const key = lessonKey(params.courseId, params.lessonId);
  const local = new Set(await readJson<string[]>(LOCAL_KEY, []));
  if (params.completed) local.add(key);
  else local.delete(key);
  await writeJson(LOCAL_KEY, Array.from(local));
  if (!params.userId) return;

  const res = params.completed
    ? await db
        .from('bible_course_progress')
        .upsert({ user_id: params.userId, course_id: params.courseId, lesson_id: params.lessonId }, { onConflict: 'user_id,course_id,lesson_id', ignoreDuplicates: true })
    : await db.from('bible_course_progress').delete().eq('user_id', params.userId).eq('course_id', params.courseId).eq('lesson_id', params.lessonId);
  // Table absente (migration non appliquée) : la progression reste locale.
  if (res.error && !isMissingBackendFeature(res.error)) throwIfError(res);
}
