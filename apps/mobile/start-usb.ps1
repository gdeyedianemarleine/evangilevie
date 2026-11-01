# Lance l'app sur le téléphone Android branché en USB (Expo Go)
adb reverse tcp:8081 tcp:8081
npx expo start --localhost --port 8081 --android
