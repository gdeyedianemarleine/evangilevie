// ====================================================================
// ÉVANGILE CONNECT — ÉCRAN D'ERREUR RÉCUPÉRABLE (Expo Router)
// Exporté par les layouts sous le nom `ErrorBoundary` : une erreur de
// rendu affiche ce message (avec possibilité de réessayer) au lieu de
// fermer l'application. Le détail technique aide au diagnostic.
// ====================================================================

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertTriangle } from '../icons';
import { colors, fonts, typography, spacing, borderRadius } from '../../lib/theme';
import { Button } from '../ui/Button';

export function RouteErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const router = useRouter();
  return (
    <View style={styles.container}>
      <View style={styles.icon}>
        <AlertTriangle size={28} color={colors.error} />
      </View>
      <Text style={styles.title} accessibilityRole="header">Un problème est survenu</Text>
      <Text style={styles.text}>Cet écran a rencontré une erreur. Vos données ne sont pas perdues.</Text>
      <ScrollView style={styles.details} contentContainerStyle={{ padding: spacing.md }}>
        <Text style={styles.detailsText} selectable>{error?.message || String(error)}</Text>
      </ScrollView>
      <Button title="Réessayer" onPress={() => retry()} fullWidth />
      <Button title="Retour à l'accueil" variant="ghost" onPress={() => router.replace('/(auth)/loading-session')} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  icon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.errorLight, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.extraBold, fontSize: 20, color: colors.textPrimary, marginTop: spacing.sm },
  text: { ...typography.bodySecondary, textAlign: 'center' },
  details: { maxHeight: 140, alignSelf: 'stretch', backgroundColor: colors.inputFill, borderRadius: borderRadius.md, marginVertical: spacing.md },
  detailsText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
});
