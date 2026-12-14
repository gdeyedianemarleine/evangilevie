import React, { useState } from 'react';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '../../components/layout/ScreenContainer';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';
import { PressableScale } from '../../components/motion/PressableScale';
import { BookOpen, ChevronRight, HandHeart, Users, Sparkles } from '../../components/icons';
import { DetailHeader } from '../../components/ui/Controls';
import { FormSheet } from '../../components/ui/FormSheet';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { BRAND_IMAGES } from '../../lib/brandImages';
import { fonts } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';

const sections = [
  {
    title: 'Quiz biblique',
    icon: Sparkles,
    color: '#955315',
    bg: '#FFF1D9',
    label: 'Jouer au quiz',
    text: 'Parcourez les 66 livres de la Bible en solo ou invitez des amis dans une salle pour un duel ou un match par équipes.',
    route: '/public/quiz',
  },
  {
    title: 'Récits animés',
    icon: BookOpen,
    color: '#2557AA',
    bg: '#E9F1FF',
    label: 'Lire une histoire',
    text: 'Explorez un récit biblique illustré à votre rythme. Choisissez la lecture enfants, jeunes ou adultes.',
    route: '/public/stories',
  },
  {
    title: 'Témoignages et directs',
    icon: Users,
    color: '#14624E',
    bg: '#E1F6EF',
    label: 'Voir les partages',
    text: 'Écoutez les prières vocales, partagez votre témoignage ou regardez un culte, un concert ou un film chrétien diffusé sur YouTube.',
    route: '/public/community',
  },
  {
    title: 'Prier ensemble',
    icon: HandHeart,
    color: '#9A5109',
    bg: '#FFF1D9',
    label: 'Voir les sujets de prière',
    text: 'Confiez une intention aux personnes connectées. Votre nom reste masqué. Pour soutenir une personne, touchez « Je prie » sur sa demande. Vous pouvez aussi réagir avec un cœur ou un Amen.',
    route: '/public/prayers',
  },
  {
    title: 'Lire la Bible',
    icon: BookOpen,
    color: '#2557AA',
    bg: '#E9F1FF',
    label: 'Ouvrir la Bible',
    text: 'Choisissez un livre et un chapitre de la Bible Louis Segond. Retrouvez un verset qui vous accompagne, ajoutez-le à vos favoris ou partagez-le avec un proche.',
    route: '/(app)/(tabs)/bible',
  },
  {
    title: 'Vivre en communauté',
    icon: Users,
    color: '#14624E',
    bg: '#E1F6EF',
    label: 'Voir les activités',
    text: 'Retrouvez les nouvelles de votre église et participez aux sorties de votre équipe. Les accompagnements personnels respectent les canaux de contact choisis par la personne.',
    route: '/(app)/(tabs)/activities',
  },
] as const;

export default function Discover() {
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [active, setActive] = useState<(typeof sections)[number] | null>(null);
  return (
    <ScreenContainer scrollable>
      <View style={s.page}>
        <DetailHeader title="Découvrir l’application" fallbackHref="/public" />
        <AnimatedEntrance>
          <ImageBackground source={BRAND_IMAGES.onboardingCommunity} style={s.hero}>
            <View style={s.shade}>
              <Text style={s.kicker}>NOTRE MISSION</Text>
              <Text style={s.title}>Grandir dans la foi,{'\n'}ensemble.</Text>
              <Text style={s.heroBody}>
                Évangile Connect rapproche celles et ceux qui souhaitent lire la Parole, se soutenir par la
                prière et servir leur communauté.
              </Text>
            </View>
          </ImageBackground>
        </AnimatedEntrance>
        <Text style={s.heading}>Par où commencer ?</Text>
        {sections.map((section, i) => (
          <AnimatedEntrance key={section.title} delay={80 + i * 65}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={section.title}
              onPress={() => setActive(section)}
              style={s.row}
            >
              <View style={[s.icon, { backgroundColor: section.bg }]}>
                <section.icon color={section.color} size={23} />
              </View>
              <Text style={s.rowText}>{section.title}</Text>
              <ChevronRight color="#62708B" size={18} />
            </PressableScale>
          </AnimatedEntrance>
        ))}
        <AnimatedEntrance delay={300}>
          <View style={s.credit}>
            <Sparkles size={22} color="#AA6C0D" />
            <View style={{ flex: 1 }}>
              <Text style={s.note}>CONCEPTION ET DÉVELOPPEMENT</Text>
              <Text style={s.heading}>Lebest Corporation</Text>
              <Text style={s.body}>
                Lebest Corporation développe Évangile Connect pour faciliter la lecture biblique et l’entraide
                au quotidien.
              </Text>
            </View>
          </View>
          {!user && (
            <Button title="Créer mon compte" fullWidth onPress={() => router.push('/(auth)/register')} />
          )}
        </AnimatedEntrance>
      </View>
      <FormSheet visible={!!active} title={active?.title ?? ''} onClose={() => setActive(null)}>
        {active && (
          <View style={{ gap: 20 }}>
            <Text style={s.body}>{active.text}</Text>
            <Button
              title={active.label}
              fullWidth
              onPress={() => {
                const route = active.route;
                setActive(null);
                router.push(route);
                if (route === '/public/prayers' && !user)
                  toast.info('Mur de prière', 'Connectez-vous pour lire et partager les intentions.');
                else
                  toast.info(active.title, 'Vous pouvez revenir à la découverte avec la flèche de retour.');
              }}
            />
          </View>
        )}
      </FormSheet>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 12, paddingBottom: 36 },
  hero: {
    overflow: 'hidden',
    borderRadius: 24,
    minHeight: 270,
    justifyContent: 'flex-end',
    backgroundColor: '#14213D',
  },
  shade: {
    backgroundColor: 'rgba(10,25,51,0.62)',
    padding: 22,
    paddingTop: 54,
    flex: 1,
    justifyContent: 'flex-end',
    gap: 9,
  },
  kicker: { fontFamily: fonts.bold, color: '#FDE29A', fontSize: 12, letterSpacing: 2 },
  title: { fontFamily: fonts.heading, color: 'white', fontSize: 31, lineHeight: 36 },
  heroBody: { color: 'white', fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  heading: { fontFamily: fonts.heading, color: '#14213D', fontSize: 23, marginTop: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'white',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DFE6F0',
  },
  icon: { padding: 12, borderRadius: 16 },
  rowText: { flex: 1, color: '#14213D', fontFamily: fonts.bold, fontSize: 17 },
  credit: { flexDirection: 'row', gap: 12, paddingVertical: 21 },
  note: { color: '#76520D', fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1 },
  body: { color: '#475572', fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
});
