// ====================================================================
// ÉVANGILE CONNECT — FEUILLE DE CRÉATION RAPIDE (bouton central « + »)
// Chaque action ouvre le vrai formulaire existant (aucune maquette) et
// respecte les droits de l'utilisateur dans l'église active.
// ====================================================================

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from '../ui/AppModal';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserPlus, Megaphone, CalendarClock, Send, Users, ChevronRight } from '../icons';
import { colors, fonts, iconStroke, spacing } from '../../lib/theme';
import { usePermissions } from '../../hooks/usePermissions';
import { SUGGESTED_REFERENCES } from '../../lib/bible';
import { useResponsive } from '../../lib/responsive';
import { PressableScale } from '../motion/PressableScale';
import { GradientAvatar } from '../visuals/Gradient';

interface CreateAction {
  key: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  palette: readonly string[];
  href: string;
}

export const CreateActionSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isPhone } = useResponsive();
  const { canRecordEncounter, canCreateCampaign, canCreateGroup, canViewPeople, can } = usePermissions();

  // Paramètre horodaté : rouvre le formulaire même si l'écran est déjà monté.
  const stamp = () => String(Date.now());
  const ref = SUGGESTED_REFERENCES[new Date().getDate() % SUGGESTED_REFERENCES.length];
  const iconProps = { size: 20, color: colors.textWhite, strokeWidth: 2 };

  const actions: CreateAction[] = [
    canRecordEncounter && {
      key: 'person',
      title: 'Personne rencontrée',
      description: 'Enregistrer une rencontre, avec consentement explicite',
      icon: <UserPlus {...iconProps} />,
      palette: ['#2563EB', '#8B3FD1'],
      href: `/(app)/(tabs)/people?new=${stamp()}`,
    },
    canCreateCampaign && {
      key: 'campaign',
      title: 'Campagne / sortie',
      description: 'Planifier une sortie d’évangélisation',
      icon: <Megaphone {...iconProps} />,
      palette: ['#D4A84F', '#F08A3C'],
      href: `/(app)/(tabs)/campaigns?new=${stamp()}`,
    },
    {
      key: 'prayers',
      title: 'Mur de prière',
      description: 'Confier une intention ou prier pour les autres',
      icon: <Users {...iconProps} />,
      palette: ['#14213D', '#2563EB'],
      href: '/public/prayers',
    },
    canViewPeople && can('followups.create') && {
      key: 'followup',
      title: 'Suivi',
      description: 'Choisir une personne ayant accepté d’être recontactée',
      icon: <CalendarClock {...iconProps} />,
      palette: ['#15803D', '#0EA5E9'],
      href: `/(app)/(tabs)/people?status=to_plan&pick=${stamp()}`,
    },
    canCreateGroup && {
      key: 'group',
      title: 'Équipe',
      description: 'Constituer une équipe d’évangélisation',
      icon: <Users {...iconProps} />,
      palette: ['#14213D', '#2563EB'],
      href: `/(app)/(tabs)/groups?new=${stamp()}`,
    },
    {
      key: 'verse',
      title: 'Partager un verset',
      description: `Verset du jour : ${ref.label}`,
      icon: <Send {...iconProps} />,
      palette: ['#E1306C', '#8B3FD1'],
      href: `/(app)/(tabs)/bible?book=${ref.bookNr}&chapter=${ref.chapter}&verse=${ref.verse}`,
    },
  ].filter(Boolean) as CreateAction[];

  return (
    <Modal visible={visible} transparent animationType={isPhone ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={[styles.overlay, !isPhone && styles.overlayCentered]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le menu de création" />
        <View
          style={[styles.sheet, isPhone ? styles.sheetPhone : styles.sheetWide, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          accessibilityViewIsModal
        >
          {isPhone ? <View style={styles.handle} /> : null}
          <Text style={styles.title} accessibilityRole="header">
            Créer
          </Text>
          <View style={styles.divider} />
          {actions.map((action) => (
            <PressableScale
              key={action.key}
              onPress={() => {
                onClose();
                router.push(action.href as any);
              }}
              scaleTo={0.98}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`${action.title}. ${action.description}`}
            >
              <GradientAvatar size={44} palette={action.palette} icon={action.icon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{action.title}</Text>
                <Text style={styles.rowText} numberOfLines={2}>
                  {action.description}
                </Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} strokeWidth={iconStroke.regular} />
            </PressableScale>
          ))}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  overlayCentered: { justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  sheet: { backgroundColor: colors.canvas, paddingHorizontal: spacing.lg },
  sheetPhone: { borderTopLeftRadius: 22, borderTopRightRadius: 22, width: '100%' },
  sheetWide: { borderRadius: 22, width: '100%', maxWidth: 480, paddingTop: spacing.lg },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: 10, marginBottom: 6 },
  title: { fontFamily: fonts.extraBold, fontSize: 17, color: colors.textPrimary, textAlign: 'center', paddingVertical: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator, marginHorizontal: -spacing.lg, marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: 8 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.textPrimary },
  rowText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 1 },
});
