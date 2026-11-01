const fs = require('fs');

// 1. Update index.tsx
const indexPath = 'apps/mobile/src/app/index.tsx';
let indexContent = fs.readFileSync(indexPath, 'utf8');
indexContent = indexContent.replace('href="/splash"', 'href="/(app)/(tabs)"');
fs.writeFileSync(indexPath, indexContent, 'utf8');
console.log('Updated index.tsx');

// 2. Update (app)/_layout.tsx
const appLayoutPath = 'apps/mobile/src/app/(app)/_layout.tsx';
let appLayoutContent = fs.readFileSync(appLayoutPath, 'utf8');
const searchApp = `  useEffect(() => {
    if (authLoading || churchLoading) return;

    if (!session) {
      router.replace('/(auth)/login');
    } else if (!activeChurch) {
      // Pas d'adhésion active : espace personnel (fil public, accompagnement).
      router.replace('/(space)');
    }
  }, [session, activeChurch, authLoading, churchLoading, router]);

  // Pendant une simple actualisation, l'espace reste affiché (pas de démontage).
  if (!session || !activeChurch) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }`;
appLayoutContent = appLayoutContent.replace(/\r\n/g, '\n');
const searchAppLF = searchApp.replace(/\r\n/g, '\n');
if (appLayoutContent.includes(searchAppLF)) {
  appLayoutContent = appLayoutContent.replace(searchAppLF, '  // Navigation ouverte : accueil accessible aux membres et visiteurs');
  fs.writeFileSync(appLayoutPath, appLayoutContent.replace(/\n/g, '\r\n'), 'utf8');
  console.log('Updated (app)/_layout.tsx');
} else {
  console.log('Could not find target in (app)/_layout.tsx');
}

// 3. Update _layout.tsx
const rootLayoutPath = 'apps/mobile/src/app/_layout.tsx';
let rootLayoutContent = fs.readFileSync(rootLayoutPath, 'utf8');
rootLayoutContent = rootLayoutContent.replace(/\r\n/g, '\n');
rootLayoutContent = rootLayoutContent.replace(
  "import { View, ActivityIndicator } from 'react-native';",
  "import { View, ActivityIndicator, Platform } from 'react-native';"
);
rootLayoutContent = rootLayoutContent.replace(
  "if (!fontsLoaded && !fontError) {",
  "if (!fontsLoaded && !fontError && Platform.OS !== 'web') {"
);
fs.writeFileSync(rootLayoutPath, rootLayoutContent.replace(/\n/g, '\r\n'), 'utf8');
console.log('Updated _layout.tsx');
