// ====================================================================
// ÉVANGILE CONNECT — BASE DE CONNAISSANCES DU COMPAGNON HORS LIGNE
// Lexiques (sans accents, en minuscules) et contenus pastoraux rédigés
// pour chaque émotion et chaque thème de vie. Toutes les références
// bibliques sont vérifiées dans la Louis Segond 1910 embarquée (test
// automatique) ; le texte des versets est toujours lu dans la Bible.
// ====================================================================

import type { EmotionKey } from '../growth';

export interface PastoralContent {
  title: string;
  /** Passages (références LSG) — l'ordre de proposition varie selon le jour */
  refs: string[];
  meditation: string;
  prayer: string;
  action: string;
}

/** Mots déclencheurs (racines sans accents) par émotion, avec leur poids. */
export const EMOTION_LEXICON: Record<EmotionKey, Array<[string, number]>> = {
  joie: [['joie', 3], ['joyeu', 3], ['heureu', 3], ['content', 2], ['ravi', 2], ['bonne nouvelle', 2], ['celebr', 2], ['fete', 1], ['sourire', 1]],
  gratitude: [['merci', 3], ['reconnaissan', 3], ['gratitude', 3], ['remercie', 3], ['beni', 2], ['benediction', 2], ['exauce', 3], ['grace a dieu', 3], ['louange', 2]],
  paix: [['paix', 3], ['calme', 2], ['repos', 2], ['serenite', 3], ['tranquill', 2], ['apaise', 2]],
  tristesse: [['triste', 3], ['tristesse', 3], ['pleure', 3], ['larme', 3], ['chagrin', 3], ['malheureu', 3], ['cafard', 2], ['deprim', 3], ['coeur brise', 3], ['mal au coeur', 2], ['peine', 2]],
  deuil: [['deuil', 4], ['deced', 4], ['mort', 2], ['perdu mon pere', 4], ['perdu ma mere', 4], ['perdu mon fils', 4], ['perdu ma fille', 4], ['perdu mon mari', 4], ['perdu ma femme', 4], ['perdu mon enfant', 4], ['perdu mon frere', 4], ['perdu ma soeur', 4], ['perdu mon bebe', 4], ['perdu mon papa', 4], ['perdu ma maman', 4], ['perdu mon grand pere', 4], ['perdu ma grand mere', 4], ['perdu mon epoux', 4], ['perdu ma epouse', 4], ['perdu mon ami', 4], ['perdu ma amie', 4], ['perdu un proche', 4], ['perdu un etre cher', 4], ['enterrement', 4], ['funerail', 4], ['disparu', 2], ['veuve', 3], ['veuf', 3], ['orphelin', 3]],
  anxiete: [['anxi', 4], ['angoiss', 4], ['inquiet', 3], ['inquietude', 3], ['stress', 3], ['soucis', 3], ['souci', 2], ['nerveu', 2], ['panique', 3], ['tourment', 2], ['je n arrive pas a dormir', 3], ['insomnie', 3]],
  peur: [['peur', 4], ['crain', 3], ['effray', 3], ['terrifi', 3], ['menace', 2], ['danger', 2], ['sorcell', 3], ['attaque', 2], ['cauchemar', 2]],
  colere: [['colere', 4], ['enerve', 3], ['furieu', 3], ['rage', 3], ['injust', 3], ['vengeance', 3], ['rancune', 3], ['rancoeur', 3], ['haine', 3], ['frustr', 2], ['trahi', 3], ['agace', 2]],
  solitude: [['seul', 3], ['solitude', 4], ['isole', 3], ['abandonn', 3], ['personne ne m', 3], ['rejet', 3], ['incompris', 2], ['oublie de tous', 3], ['sans ami', 3]],
  decouragement: [['decourag', 4], ['abattu', 3], ['epuise moralement', 3], ['envie d abandonner', 4], ['abandonner', 2], ['echec', 3], ['echoue', 3], ['rien ne marche', 3], ['sans espoir', 3], ['desespoir', 3], ['plus la force', 3], ['baisse les bras', 3]],
  culpabilite: [['coupable', 4], ['culpabilit', 4], ['honte', 3], ['regret', 3], ['pardonne moi', 3], ['j ai peche', 4], ['peche', 2], ['remords', 3], ['faute', 2], ['j ai trompe', 3]],
  doute: [['doute', 4], ['douter', 4], ['je ne crois plus', 4], ['dieu existe', 3], ['pourquoi dieu', 3], ['perdu la foi', 4], ['question', 1], ['incertain', 2], ['confus', 2]],
  fatigue: [['fatigu', 4], ['epuise', 4], ['las', 1], ['lassitude', 3], ['surmen', 3], ['burn', 3], ['a bout', 3], ['plus d energie', 3], ['sommeil', 1]],
  tentation: [['tentation', 4], ['tente', 2], ['addiction', 4], ['dependance', 3], ['pornograph', 4], ['alcool', 3], ['drogue', 3], ['adultere', 4], ['convoit', 3], ['impur', 3], ['rechute', 3]],
};

/** Signaux de détresse : la réponse oriente immédiatement vers une aide humaine. */
export const CRISIS_TERMS = [
  'suicide', 'suicid', 'me tuer', 'me suicider', 'mettre fin a mes jours', 'en finir', 'plus envie de vivre',
  'veux mourir', 'envie de mourir', 'me faire du mal', 'me blesser', 'scarif', 'il me frappe', 'elle me frappe',
  'on me frappe', 'violence conjugale', 'abus sexuel', 'viol',
];

export const CRISIS_ACTION =
  "Ta vie est précieuse aux yeux de Dieu et aux nôtres. Ne reste pas seul(e) avec cela : parle dès maintenant à une personne de confiance, à un responsable de ton église, ou contacte les services d'urgence de ton pays. Si tu es en danger immédiat, appelle les secours.";

export const EMOTION_CONTENT: Record<EmotionKey, PastoralContent> = {
  joie: {
    title: 'Une joie à rendre à Dieu',
    refs: ['Psaumes 16:11', 'Philippiens 4:4', 'Néhémie 8:10', 'Psaumes 118:24', 'Jean 15:11'],
    meditation:
      "La joie est un don de Dieu, et la Bible nous invite à la vivre pleinement en la tournant vers lui. Ce qui te réjouit aujourd'hui est une occasion de reconnaître sa bonté. La joie du Seigneur ne dépend pas seulement des circonstances : elle prend sa source dans sa présence. Savoure ce moment, remercie-le, et laisse cette joie devenir une force pour toi et une lumière pour les autres.",
    prayer:
      "Seigneur, merci pour cette joie que tu mets dans mon cœur. Je reconnais que tout bien vient de toi. Garde-moi humble et reconnaissant, et fais de ma joie un témoignage de ta bonté pour ceux qui m'entourent. Au nom de Jésus, amen.",
    action: "Partage aujourd'hui ta joie avec quelqu'un et dis-lui ce que Dieu a fait pour toi.",
  },
  gratitude: {
    title: 'Un cœur reconnaissant',
    refs: ['Psaumes 103:1-5', '1 Thessaloniciens 5:18', 'Psaumes 136:1', 'Colossiens 3:17', 'Psaumes 100:4'],
    meditation:
      "La reconnaissance ouvre les yeux sur tout ce que Dieu a déjà fait. Le psalmiste s'exhorte lui-même : « n'oublie aucun de ses bienfaits ». Rendre grâce, ce n'est pas nier les difficultés, c'est se souvenir que Dieu est fidèle au milieu d'elles. Plus nous remercions, plus nous découvrons de raisons de le faire.",
    prayer:
      "Père, je te dis merci. Merci pour ta grâce, pour ta fidélité et pour chaque bienfait de ma vie. Apprends-moi à rendre grâce en toutes choses, et à voir ta main même dans les petits détails de mes journées. Au nom de Jésus, amen.",
    action: "Écris trois bienfaits de Dieu dans ta vie cette semaine et relis-les ce soir.",
  },
  paix: {
    title: 'La paix que Jésus donne',
    refs: ['Jean 14:27', 'Philippiens 4:6-7', 'Ésaïe 26:3', 'Psaumes 4:9', 'Colossiens 3:15'],
    meditation:
      "Jésus ne promet pas une vie sans agitation, mais une paix qui ne ressemble pas à celle du monde. Cette paix grandit quand nous lui confions ce qui nous pèse, dans la prière et avec reconnaissance. Elle garde le cœur et les pensées comme une sentinelle. Prends un moment de silence et laisse sa parole calmer ton intérieur.",
    prayer:
      "Seigneur Jésus, je viens à toi avec tout ce qui m'agite. Je dépose mes pensées et mes soucis devant toi. Donne-moi ta paix, celle qui surpasse toute intelligence, et garde mon cœur en toi. Amen.",
    action: 'Accorde-toi cinq minutes de silence aujourd’hui pour relire Jean 14:27 lentement.',
  },
  tristesse: {
    title: 'Dieu est près des cœurs brisés',
    refs: ['Psaumes 34:19', 'Psaumes 147:3', 'Matthieu 5:4', 'Psaumes 42:12', '2 Corinthiens 1:3-4'],
    meditation:
      "Ta tristesse n'est pas invisible pour Dieu. La Bible ne nous demande pas de cacher nos larmes : Jésus lui-même a pleuré. Le Seigneur s'approche de ceux qui ont le cœur brisé et panse leurs blessures. Tu peux lui dire exactement ce que tu ressens. Il est le Dieu de toute consolation, et il met souvent des personnes sur notre chemin pour porter avec nous ce qui est lourd.",
    prayer:
      "Seigneur, tu vois ma tristesse. Je te la confie telle qu'elle est. Console mon cœur, panse mes blessures et rends-moi l'espérance. Aide-moi à ne pas m'isoler et place près de moi des personnes qui m'aiment. Au nom de Jésus, amen.",
    action: "Parle aujourd'hui de ce que tu vis à une personne de confiance, même brièvement.",
  },
  deuil: {
    title: 'Espérance dans le deuil',
    refs: ['Jean 11:25', 'Apocalypse 21:4', 'Matthieu 5:4', '1 Thessaloniciens 4:13-14', 'Psaumes 23:4'],
    meditation:
      "Perdre un être cher est l'une des épreuves les plus douloureuses. Devant le tombeau de son ami Lazare, Jésus a pleuré : il comprend ta peine. Il a aussi déclaré : « Je suis la résurrection et la vie ». L'espérance chrétienne n'efface pas la douleur, mais elle l'entoure d'une promesse : un jour, Dieu essuiera toute larme. Prends le temps de pleurer, entouré de ceux qui t'aiment.",
    prayer:
      "Seigneur, mon cœur est dans le deuil. Tu connais l'absence et le vide que je ressens. Console-moi, porte-moi dans les jours difficiles, et fortifie en moi l'espérance de la résurrection. Entoure aussi ma famille de ta paix. Au nom de Jésus, amen.",
    action: "Laisse ta famille d'église t'entourer : accepte une visite ou un appel cette semaine.",
  },
  anxiete: {
    title: 'Décharge-toi de tes soucis',
    refs: ['1 Pierre 5:7', 'Philippiens 4:6-7', 'Matthieu 6:34', 'Psaumes 55:23', 'Ésaïe 41:10'],
    meditation:
      "L'inquiétude nous fait porter aujourd'hui les problèmes de demain. Dieu nous invite à faire autrement : lui remettre nos soucis, parce qu'il prend soin de nous. Cela ne veut pas dire que tout se réglera d'un coup, mais que tu n'es pas seul(e) à porter le fardeau. Nomme devant lui, un par un, ce qui t'inquiète, puis avance d'un pas à la fois.",
    prayer:
      "Père, voici mes inquiétudes : je te les remets une à une. Tu prends soin de moi. Calme mes pensées, donne-moi la sagesse pour ce que je dois faire aujourd'hui, et la paix pour ce qui ne dépend pas de moi. Au nom de Jésus, amen.",
    action: "Écris tes soucis sur une feuille, prie pour chacun, puis choisis une seule petite action pour aujourd'hui.",
  },
  peur: {
    title: 'Ne crains rien, je suis avec toi',
    refs: ['Ésaïe 41:10', 'Psaumes 23:4', 'Josué 1:9', 'Psaumes 27:1', '2 Timothée 1:7'],
    meditation:
      "« Ne crains rien » revient très souvent dans la Bible, parce que Dieu connaît nos peurs. Sa réponse n'est pas d'abord une explication, mais une présence : « je suis avec toi ». Même dans la vallée la plus sombre, le berger est là. Face à ce qui t'effraie, rappelle-toi que Dieu est plus grand et qu'il tient ta main.",
    prayer:
      "Seigneur, j'ai peur. Mais je choisis de me souvenir que tu es avec moi. Sois ma lumière et mon salut, fortifie mon cœur et protège-moi. Donne-moi ton esprit de force, d'amour et de sagesse. Au nom de Jésus, amen.",
    action: 'Apprends Ésaïe 41:10 par cœur et répète-le chaque fois que la peur revient.',
  },
  colere: {
    title: 'Que le soleil ne se couche pas sur ta colère',
    refs: ['Éphésiens 4:26', 'Jacques 1:19-20', 'Proverbes 15:1', 'Romains 12:19', 'Éphésiens 4:31-32'],
    meditation:
      "La colère n'est pas toujours un péché : elle peut naître d'une injustice réelle. Mais elle devient dangereuse quand elle s'installe et guide nos paroles. La Parole nous invite à être lents à la colère, à ne pas nous venger, et à remettre la justice entre les mains de Dieu. Avant de répondre, prends le temps de prier et de te calmer.",
    prayer:
      "Seigneur, tu connais ma colère et ce qui l'a provoquée. Je te la confie. Garde mes paroles et mes actes, donne-moi la sagesse de répondre avec douceur, et apprends-moi à pardonner comme tu m'as pardonné. Au nom de Jésus, amen.",
    action: "Attends au moins une heure avant de répondre à la personne concernée, et prie pour elle d'abord.",
  },
  solitude: {
    title: "Tu n'es pas seul(e)",
    refs: ['Hébreux 13:5', 'Deutéronome 31:8', 'Psaumes 27:10', 'Matthieu 28:20', 'Psaumes 68:7'],
    meditation:
      "Se sentir seul est une souffrance réelle. Dieu promet : « Je ne te délaisserai point, et je ne t'abandonnerai point. » Même quand les autres s'éloignent, il reste. Il « donne une famille à ceux qui étaient abandonnés » : l'Église est aussi là pour cela. Ose faire un pas vers les autres ; Dieu aime agir à travers les relations.",
    prayer:
      "Seigneur, je me sens seul(e). Merci de ta promesse : tu ne m'abandonneras jamais. Remplis ce vide de ta présence et conduis-moi vers des frères et sœurs avec qui partager ma vie. Au nom de Jésus, amen.",
    action: "Contacte cette semaine une personne de ton église ou rejoins un groupe de prière.",
  },
  decouragement: {
    title: 'Ne perds pas courage',
    refs: ['Ésaïe 40:31', 'Galates 6:9', '2 Corinthiens 4:16', 'Psaumes 42:12', 'Philippiens 4:13'],
    meditation:
      "Le découragement survient quand nos efforts semblent ne mener à rien. La Bible ne nie pas la fatigue de l'âme, mais elle rappelle que ceux qui se confient en l'Éternel renouvellent leur force. Ce que tu sèmes avec fidélité portera du fruit au temps convenable. Aujourd'hui, ne regarde pas tout le chemin : fais simplement le prochain pas avec Dieu.",
    prayer:
      "Seigneur, je suis découragé(e) et ma force s'épuise. Renouvelle-moi par ton Esprit. Aide-moi à ne pas abandonner, à persévérer dans le bien, et à garder les yeux fixés sur toi. Au nom de Jésus, amen.",
    action: "Note une victoire, même petite, que Dieu t'a déjà donnée, et remercie-le pour elle.",
  },
  culpabilite: {
    title: 'Le pardon de Dieu est complet',
    refs: ['1 Jean 1:9', 'Romains 8:1', 'Psaumes 103:12', 'Ésaïe 1:18', 'Psaumes 32:5'],
    meditation:
      "La culpabilité peut être un appel de Dieu à revenir vers lui. Sa promesse est claire : si nous confessons nos péchés, il est fidèle et juste pour nous pardonner. En Jésus, il n'y a plus de condamnation. Le pardon reçu n'est pas une permission de recommencer, mais une libération pour vivre autrement. Si tu as blessé quelqu'un, le pardon de Dieu te donnera aussi le courage de réparer.",
    prayer:
      "Père, je reconnais devant toi ma faute. Pardonne-moi et purifie-moi. Merci de ce qu'en Jésus je ne suis plus condamné(e). Donne-moi la force de changer et, si je dois réparer quelque chose, l'humilité de le faire. Amen.",
    action: "Confesse ce péché à Dieu aujourd'hui ; si une personne a été blessée, demande-lui pardon.",
  },
  doute: {
    title: 'Viens au secours de mon incrédulité',
    refs: ['Marc 9:24', 'Hébreux 11:1', 'Jacques 1:5', 'Jean 20:27-29', 'Romains 10:17'],
    meditation:
      "Douter ne fait pas de toi un mauvais croyant. Le père de l'enfant malade a crié : « Je crois ! viens au secours de mon incrédulité ! », et Jésus lui a répondu. Thomas aussi a douté, et Jésus est venu à sa rencontre. Apporte tes questions à Dieu, cherche dans sa Parole, et parle-en avec un frère ou une sœur mûr(e) dans la foi.",
    prayer:
      "Seigneur, j'ai des questions et des doutes. Je te les apporte honnêtement. Fortifie ma foi par ta Parole, donne-moi la sagesse que je te demande, et fais-toi connaître à moi. Amen.",
    action: "Lis l'Évangile de Jean, un chapitre par jour, en notant ce que tu découvres de Jésus.",
  },
  fatigue: {
    title: 'Venez à moi, vous qui êtes fatigués',
    refs: ['Matthieu 11:28-30', 'Ésaïe 40:29', 'Psaumes 4:9', 'Psaumes 23:1-3', 'Marc 6:31'],
    meditation:
      "Jésus invite les fatigués à venir à lui pour trouver du repos. Le repos fait partie de la volonté de Dieu : il a lui-même institué le sabbat, et Jésus emmenait ses disciples à l'écart pour se reposer. Prendre soin de ton corps et de ton âme n'est pas un manque de foi. Accepte de ralentir et laisse Dieu te restaurer.",
    prayer:
      "Seigneur Jésus, je suis fatigué(e). Je viens à toi comme tu m'y invites. Donne-moi ton repos, restaure mes forces, et apprends-moi à vivre à ton rythme. Amen.",
    action: "Prévois un vrai temps de repos cette semaine, sans écran, pour te ressourcer avec Dieu.",
  },
  tentation: {
    title: 'Dieu prépare le moyen d’en sortir',
    refs: ['1 Corinthiens 10:13', 'Jacques 4:7', 'Hébreux 4:15-16', 'Psaumes 119:9-11', 'Galates 5:16'],
    meditation:
      "La tentation n'est pas un péché ; y céder l'est. Jésus a été tenté comme nous et il comprend nos combats. Dieu promet de ne pas permettre une tentation au-delà de nos forces et de préparer une issue. Cette issue passe souvent par des choix concrets : fuir certaines situations, se soumettre à Dieu, et ne pas rester seul face au combat.",
    prayer:
      "Seigneur, tu connais mon combat. Je me soumets à toi. Donne-moi la force de résister, montre-moi l'issue que tu prépares, et aide-moi à trouver un frère ou une sœur pour m'accompagner. Au nom de Jésus, amen.",
    action: "Identifie une situation qui t'expose à la tentation et prends une mesure concrète pour l'éviter.",
  },
};

export interface ThemeContent extends PastoralContent {
  key: string;
  label: string;
  keywords: string[];
}

/** Thèmes de vie : complètent l'émotion avec des passages et un pas concrets. */
export const LIFE_THEMES: ThemeContent[] = [
  {
    key: 'travail', label: 'Travail', keywords: ['travail', 'emploi', 'boulot', 'chomage', 'licenci', 'patron', 'collegue', 'entretien d embauche', 'metier', 'business', 'commerce'],
    title: 'Ton travail entre les mains de Dieu', refs: ['Colossiens 3:23', 'Proverbes 16:3', 'Psaumes 90:17', 'Philippiens 4:19'],
    meditation: "Dieu s'intéresse à ton travail et à tes besoins. Ce que tu fais avec soin et intégrité, tu le fais pour lui. Remets-lui tes projets : il affermit l'œuvre de nos mains.",
    prayer: "Seigneur, je te confie mon travail et ma recherche. Ouvre les bonnes portes, donne-moi la sagesse et l'intégrité, et pourvois à mes besoins. Amen.",
    action: 'Confie chaque matin de la semaine ta journée de travail à Dieu en une courte prière.',
  },
  {
    key: 'finances', label: 'Finances', keywords: ['argent', 'dette', 'payer', 'loyer', 'facture', 'pauvre', 'pauvrete', 'manque', 'financ', 'salaire', 'credit'],
    title: 'Dieu pourvoira', refs: ['Philippiens 4:19', 'Matthieu 6:31-33', 'Hébreux 13:5', 'Proverbes 3:9-10'],
    meditation: "Le manque d'argent pèse lourd. Jésus nous invite à chercher d'abord le royaume de Dieu, en lui faisant confiance pour le reste. Cela s'accompagne aussi de sagesse : bien gérer, demander conseil, ne pas rester seul face aux difficultés.",
    prayer: "Père, tu connais mes besoins financiers. Je te fais confiance pour pourvoir. Donne-moi la sagesse pour gérer ce que j'ai, et ouvre des portes selon ta volonté. Amen.",
    action: "Établis un petit budget cette semaine et, si besoin, demande conseil à une personne de confiance.",
  },
  {
    key: 'famille', label: 'Famille', keywords: ['famille', 'enfant', 'fils', 'fille', 'parents', 'pere', 'mere', 'frere', 'soeur', 'belle-famille'],
    title: 'Bénir sa famille', refs: ['Josué 24:15', 'Colossiens 3:13-14', 'Psaumes 127:1', 'Éphésiens 6:4'],
    meditation: "La famille est un lieu de bénédiction mais aussi de tensions. Dieu veut y faire régner l'amour, le pardon et la patience. Commence par la prière : il peut bâtir ce que nos seules forces ne peuvent pas.",
    prayer: "Seigneur, je te présente ma famille. Apporte la paix, la réconciliation et ton amour dans notre foyer. Fais de nous une maison qui te sert. Amen.",
    action: "Prends un moment cette semaine pour prier avec ou pour chaque membre de ta famille.",
  },
  {
    key: 'couple', label: 'Couple', keywords: ['mari', 'femme', 'epoux', 'epouse', 'couple', 'mariage', 'fiance', 'divorce', 'separation', 'conjoint', 'celibat'],
    title: "L'amour selon Dieu", refs: ['1 Corinthiens 13:4-7', 'Éphésiens 4:2-3', 'Ecclésiaste 4:12', 'Colossiens 3:14'],
    meditation: "L'amour véritable est patient, plein de bonté, il pardonne et espère. Dans le couple comme dans l'attente du mariage, Dieu veut être au centre : une corde à trois fils ne se rompt pas facilement.",
    prayer: "Seigneur, je te confie ma vie affective. Apprends-moi à aimer comme toi : avec patience, humilité et fidélité. Guide mes choix et garde mon cœur. Amen.",
    action: "Pose cette semaine un geste concret d'amour ou de réconciliation envers la personne concernée.",
  },
  {
    key: 'sante', label: 'Santé', keywords: ['malad', 'sante', 'hopital', 'douleur', 'cancer', 'operation', 'medecin', 'soin', 'guerison', 'gueri', 'handicap'],
    title: 'Dieu au cœur de l’épreuve', refs: ['Jacques 5:14-15', 'Psaumes 103:2-3', 'Ésaïe 53:5', '2 Corinthiens 12:9'],
    meditation: "Dans la maladie, Dieu nous invite à prier, à demander la prière des anciens de l'Église, et à recevoir les soins nécessaires. Sa grâce nous suffit, et sa puissance s'accomplit dans la faiblesse.",
    prayer: "Seigneur, je te présente cette maladie. Toi qui guéris, agis selon ta volonté. Donne la sagesse aux soignants, la force pour chaque jour et ta paix dans mon cœur. Amen.",
    action: "Demande à ton église ou à des proches de prier avec toi, et suis les soins prescrits.",
  },
  {
    key: 'etudes', label: 'Études', keywords: ['examen', 'etude', 'ecole', 'universite', 'concours', 'bac', 'diplome', 'cours', 'memoire'],
    title: 'Sagesse pour tes études', refs: ['Jacques 1:5', 'Proverbes 2:6', 'Colossiens 3:23', 'Proverbes 16:3'],
    meditation: "Dieu donne la sagesse à ceux qui la lui demandent. Travaille avec sérieux, comme pour le Seigneur, et confie-lui tes examens. La réussite véritable est de faire de ton mieux avec lui.",
    prayer: "Seigneur, donne-moi la sagesse, la mémoire et la persévérance pour mes études. Garde-moi du stress et bénis mon travail. Amen.",
    action: 'Organise un planning de révision réaliste et commence chaque séance par une courte prière.',
  },
  {
    key: 'decision', label: 'Décision', keywords: ['decision', 'choix', 'choisir', 'avenir', 'projet', 'voyage', 'demenag', 'direction', 'volonte de dieu', 'orientation'],
    title: 'Discerner le chemin', refs: ['Proverbes 3:5-6', 'Psaumes 32:8', 'Jacques 1:5', 'Ésaïe 30:21'],
    meditation: "Face à une décision, Dieu promet d'instruire et de montrer la voie. Il conduit par sa Parole, la prière, la paix intérieure et le conseil de personnes sages. Ne te précipite pas : confie-toi en lui de tout ton cœur.",
    prayer: "Seigneur, j'ai une décision à prendre. Je ne veux pas m'appuyer seulement sur ma sagesse. Montre-moi ton chemin, ferme les portes qui ne viennent pas de toi et donne-moi ta paix. Amen.",
    action: "Prends le temps de prier quelques jours et demande conseil à une personne mûre dans la foi.",
  },
  {
    key: 'pardon', label: 'Pardon', keywords: ['pardonner', 'pardon', 'offense', 'blesse', 'trahison', 'trahi', 'reconcili', 'conflit', 'dispute'],
    title: 'La liberté du pardon', refs: ['Colossiens 3:13', 'Matthieu 6:14-15', 'Éphésiens 4:32', 'Romains 12:18'],
    meditation: "Pardonner n'est pas dire que le mal n'était rien, mais choisir de ne plus porter la dette de l'autre et la remettre à Dieu. C'est souvent un chemin. Le pardon nous libère, comme Dieu nous a libérés en Christ.",
    prayer: "Seigneur, aide-moi à pardonner à celui qui m'a blessé(e). Guéris ma blessure, et donne-moi, si possible, le chemin de la réconciliation. Amen.",
    action: 'Prie cette semaine pour la personne qui t’a blessé(e), en la bénissant devant Dieu.',
  },
  {
    key: 'foi', label: 'Vie spirituelle', keywords: ['priere', 'prier', 'bible', 'foi', 'eglise', 'dieu', 'jesus', 'esprit', 'saint', 'jeune', 'louange', 'adoration', 'servir'],
    title: 'Grandir dans la foi', refs: ['Psaumes 119:105', 'Josué 1:8', 'Romains 12:1-2', 'Jean 15:5'],
    meditation: "La vie spirituelle grandit comme une plante : par la Parole, la prière et la communion avec Jésus. Sans lui nous ne pouvons rien faire, mais en demeurant en lui nous portons du fruit.",
    prayer: "Seigneur, je veux te connaître davantage. Donne-moi faim de ta Parole, la joie de prier et le désir de te servir. Amen.",
    action: 'Choisis un moment fixe chaque jour pour lire un chapitre de la Bible.',
  },
  {
    key: 'mission', label: 'Évangélisation', keywords: ['evangelis', 'temoign', 'annoncer', 'mission', 'gagner des ames', 'partager ma foi', 'evangile'],
    title: 'Témoin avec amour', refs: ['Matthieu 28:19-20', 'Actes 1:8', '1 Pierre 3:15', 'Romains 1:16'],
    meditation: "Partager l'Évangile est un privilège. Le Saint-Esprit nous donne la force d'être témoins, avec douceur et respect, en écoutant et en aimant ceux que nous rencontrons.",
    prayer: "Seigneur, donne-moi le courage et l'amour pour parler de toi. Conduis-moi vers les personnes que tu prépares. Amen.",
    action: "Prie pour trois personnes de ton entourage et cherche une occasion de leur témoigner ton amour.",
  },
];
