import { Platform, Share } from 'react-native';

// Certains WebView Android ne proposent pas la feuille de partage du navigateur.
export async function shareCommunity(message: string, notify: (message: string) => void) {
  try {
    if (Platform.OS === 'web' && !navigator.share) {
      await navigator.clipboard.writeText(message);
      notify('Copié dans le presse-papiers');
    } else await Share.share({ message });
  } catch (e) {
    if ((e as Error).name !== 'AbortError')
      notify('Partage indisponible. Maintenez le texte pour le copier.');
  }
}
