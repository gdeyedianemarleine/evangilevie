// ====================================================================
// ÉVANGILE CONNECT — ONGLET « MENU » STYLE FACEBOOK
// Raccourcis en grille 2 colonnes, animations tactiles élastiques,
// distinction fidèle indépendant (utilisateur lambda) vs membre d'église,
// gestion du rattachement, outils d'administration et paramètres.
// ====================================================================

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScreenContainer } from '../../../components/layout/ScreenContainer';
import { MainMenuFacebook } from '../../../components/navigation/MainMenu';
import { CreateActionSheet } from '../../../components/navigation/CreateActionSheet';

export default function MenuScreen() {
  const [createOpen, setCreateOpen] = useState(false);
  return (
    <ScreenContainer scrollable style={styles.container}>
      <View style={styles.innerWrapper}>
        <MainMenuFacebook onOpenCreate={() => setCreateOpen(true)} />
      </View>
      <CreateActionSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F0F2F5',
  },
  innerWrapper: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
