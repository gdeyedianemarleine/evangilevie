import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, {
  Path,
  Circle,
  Rect,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  G,
} from 'react-native-svg';
import { colors } from '../../lib/theme';

interface IllustrationProps {
  width?: number;
  height?: number;
}

/**
 * Écran 2 — Bienvenue : Communauté africaine unie, joyeuse et chaleureuse.
 */
export const WelcomeFellowshipIllustration: React.FC<IllustrationProps> = ({
  width = 320,
  height = 220,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 240">
        <Defs>
          <LinearGradient id="bgSun" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#F7F8FC" stopOpacity="0.2" />
          </LinearGradient>
          <RadialGradient id="goldAura" cx="50%" cy="40%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#F5D061" stopOpacity="0.5" />
            <Stop offset="100%" stopColor="#D4A84F" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="skin1" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#6E3D20" />
            <Stop offset="100%" stopColor="#4A2612" />
          </LinearGradient>
          <LinearGradient id="skin2" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#8C522B" />
            <Stop offset="100%" stopColor="#5E3114" />
          </LinearGradient>
          <LinearGradient id="skin3" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#5A2E16" />
            <Stop offset="100%" stopColor="#3C1C0C" />
          </LinearGradient>
          <LinearGradient id="robeGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#EAB308" />
            <Stop offset="100%" stopColor="#CA8A04" />
          </LinearGradient>
          <LinearGradient id="robeBlue" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#2563EB" />
            <Stop offset="100%" stopColor="#1E40AF" />
          </LinearGradient>
          <LinearGradient id="robeTeal" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#0D9488" />
            <Stop offset="100%" stopColor="#115E59" />
          </LinearGradient>
        </Defs>

        {/* Halo solaire et fond doux */}
        <Circle cx="170" cy="110" r="100" fill="url(#bgSun)" />
        <Circle cx="170" cy="100" r="120" fill="url(#goldAura)" />

        {/* Rayons de grâce */}
        <Path d="M 170 30 L 170 10 M 120 45 L 105 30 M 220 45 L 235 30" stroke="#D4A84F" strokeWidth="2.5" strokeLinecap="round" opacity={0.6} />

        {/* Personnage Gauche : Femme souriante en habit wax or/bleu */}
        <G>
          {/* Corps & Habit */}
          <Path d="M 85 155 Q 60 175 50 230 L 130 230 Q 120 175 95 155 Z" fill="url(#robeGold)" />
          <Path d="M 80 160 Q 90 190 100 230" stroke="#B45309" strokeWidth="2" fill="none" opacity={0.5} />
          {/* Cou et visage */}
          <Rect x="86" y="140" width="8" height="18" fill="url(#skin2)" rx="4" />
          <Circle cx="90" cy="125" r="22" fill="url(#skin2)" />
          {/* Foulard / Coiffure élégante */}
          <Path d="M 68 122 C 68 102 112 102 112 122 C 112 112 68 112 68 122 Z" fill="#14213D" />
          {/* Sourire rayonnant */}
          <Path d="M 84 132 Q 90 138 96 132" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
          <Circle cx="82" cy="122" r="2" fill="#FFFFFF" />
          <Circle cx="98" cy="122" r="2" fill="#FFFFFF" />
        </G>

        {/* Personnage Centre : Homme accueillant avec les mains ouvertes */}
        <G>
          {/* Bras grands ouverts en signe de bienvenue */}
          <Path d="M 125 170 Q 105 160 90 175" stroke="url(#skin1)" strokeWidth="8" strokeLinecap="round" fill="none" />
          <Path d="M 215 170 Q 235 160 250 175" stroke="url(#skin1)" strokeWidth="8" strokeLinecap="round" fill="none" />
          {/* Corps & Tunique bleu nuit / royale */}
          <Path d="M 140 145 Q 115 165 110 235 L 230 235 Q 225 165 200 145 Z" fill="url(#robeBlue)" />
          {/* Col or */}
          <Path d="M 155 145 L 170 175 L 185 145 Z" fill="url(#robeGold)" />
          {/* Tête */}
          <Rect x="165" y="130" width="10" height="20" fill="url(#skin1)" rx="5" />
          <Circle cx="170" cy="112" r="25" fill="url(#skin1)" />
          {/* Cheveux soignés */}
          <Path d="M 146 108 C 146 88 194 88 194 108 Z" fill="#172033" />
          {/* Yeux et grand sourire bienveillant */}
          <Circle cx="162" cy="108" r="2.5" fill="#FFFFFF" />
          <Circle cx="178" cy="108" r="2.5" fill="#FFFFFF" />
          <Path d="M 160 120 Q 170 130 180 120" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </G>

        {/* Personnage Droite : Jeune croyant joyeux */}
        <G>
          {/* Corps & Habit émeraude */}
          <Path d="M 245 160 Q 225 180 215 230 L 295 230 Q 285 180 255 160 Z" fill="url(#robeTeal)" />
          {/* Tête */}
          <Rect x="246" y="145" width="8" height="18" fill="url(#skin3)" rx="4" />
          <Circle cx="250" cy="130" r="20" fill="url(#skin3)" />
          {/* Cheveux */}
          <Path d="M 232 128 C 232 110 268 110 268 128 Z" fill="#172033" />
          {/* Sourire */}
          <Path d="M 244 136 Q 250 142 256 136" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
        </G>

        {/* Croix lumineuse en arrière plan au centre */}
        <Path d="M 170 45 L 170 75 M 158 55 L 182 55" stroke="#D4A84F" strokeWidth="3" strokeLinecap="round" />
      </Svg>
    </View>
  );
};

/**
 * Écran 3 — La Parole de Dieu : Croyant africain en prière devant la Bible ouverte,
 * avec faisceau de lumière céleste (Psaume 119:105).
 */
export const PrayerAndBibleIllustration: React.FC<IllustrationProps> = ({
  width = 320,
  height = 220,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 240">
        <Defs>
          <RadialGradient id="divineLight" cx="50%" cy="30%" rx="60%" ry="60%">
            <Stop offset="0%" stopColor="#FEF08A" stopOpacity="0.8" />
            <Stop offset="50%" stopColor="#F5D061" stopOpacity="0.3" />
            <Stop offset="100%" stopColor="#14213D" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="beamGrad" x1="50%" y1="0%" x2="50%" y2="100%">
            <Stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.75" />
            <Stop offset="100%" stopColor="#D4A84F" stopOpacity="0.05" />
          </LinearGradient>
          <LinearGradient id="bibleGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#F5D061" />
            <Stop offset="100%" stopColor="#B45309" />
          </LinearGradient>
        </Defs>

        {/* Faisceau céleste descendant */}
        <Path d="M 170 0 L 270 230 L 70 230 Z" fill="url(#beamGrad)" />
        <Circle cx="170" cy="50" r="45" fill="url(#divineLight)" />

        {/* Petite lampe à huile biblique symbolique (Ta parole est une lampe) */}
        <G>
          <Path d="M 60 170 Q 75 165 90 170 Q 85 185 65 185 Z" fill="#D4A84F" />
          <Path d="M 60 170 Q 50 168 45 160 Q 55 160 62 168" stroke="#D4A84F" strokeWidth="2.5" fill="none" />
          {/* Flamme de la lampe */}
          <Path d="M 45 158 Q 42 148 45 142 Q 48 148 45 158 Z" fill="#EA580C" />
          <Circle cx="45" cy="148" r="3" fill="#FDE047" />
        </G>

        {/* Croyant africain en prière (mains jointes, yeux fermés en recueillement) */}
        <G>
          {/* Vêtement blanc et or */}
          <Path d="M 170 140 Q 130 160 115 235 L 225 235 Q 210 160 170 140 Z" fill="#FFFFFF" />
          <Path d="M 170 140 L 170 235" stroke="#E2E8F0" strokeWidth="2" />
          {/* Mains jointes en prière */}
          <Path d="M 160 180 Q 170 170 180 180 L 175 195 L 165 195 Z" fill="#8C522B" />
          {/* Tête inclinée en dévotion */}
          <Rect x="165" y="125" width="10" height="18" fill="#6E3D20" rx="4" />
          <Circle cx="170" cy="108" r="24" fill="#6E3D20" />
          {/* Cheveux / barbe soignée */}
          <Path d="M 148 104 C 148 85 192 85 192 104 Z" fill="#172033" />
          {/* Yeux clos en prière fervente */}
          <Path d="M 158 108 Q 163 112 168 108" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path d="M 172 108 Q 177 112 182 108" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
        </G>

        {/* Sainte Bible ouverte illuminée au premier plan */}
        <G>
          {/* Couverture dorée */}
          <Path d="M 125 195 Q 170 205 215 195 L 220 225 Q 170 235 120 225 Z" fill="#14213D" />
          {/* Pages ouvertes */}
          <Path d="M 128 193 Q 168 200 170 218 Q 132 216 126 210 Z" fill="#FFFFFF" />
          <Path d="M 212 193 Q 172 200 170 218 Q 208 216 214 210 Z" fill="#FEFCE8" />
          {/* Marque-page ruban or */}
          <Path d="M 170 200 L 170 230 L 174 225 L 178 230 L 178 200" fill="url(#bibleGold)" />
          {/* Croix discrète sur le ruban */}
          <Circle cx="170" cy="200" r="2" fill="#D4A84F" />
        </G>
      </Svg>
    </View>
  );
};

/**
 * Écran 4 — Grandir ensemble : Assemblée africaine en louange joyeuse,
 * mains levées vers le ciel (Matthieu 18:20).
 */
export const WorshipAssemblyIllustration: React.FC<IllustrationProps> = ({
  width = 320,
  height = 220,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 240">
        <Defs>
          <LinearGradient id="worshipSky" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#1E3A8A" stopOpacity="0.25" />
            <Stop offset="60%" stopColor="#DBEAFE" stopOpacity="0.5" />
            <Stop offset="100%" stopColor="#F7F8FC" stopOpacity="0.1" />
          </LinearGradient>
          <RadialGradient id="worshipGlow" cx="50%" cy="35%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#F5D061" stopOpacity="0.6" />
            <Stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {/* Atmosphère de gloire et louange */}
        <Rect x="0" y="0" width="340" height="240" fill="url(#worshipSky)" rx="16" />
        <Circle cx="170" cy="80" r="90" fill="url(#worshipGlow)" />

        {/* Croix rayonnante en arrière-plan */}
        <Path d="M 170 25 L 170 75 M 155 40 L 185 40" stroke="#D4A84F" strokeWidth="3" strokeLinecap="round" />

        {/* Notes de musique / Louange qui monte */}
        <Path d="M 110 50 Q 115 40 125 45 M 125 45 L 125 60" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
        <Circle cx="110" cy="62" r="3.5" fill="#2563EB" />
        <Path d="M 220 50 Q 225 40 235 45 M 235 45 L 235 60" stroke="#D4A84F" strokeWidth="2" strokeLinecap="round" />
        <Circle cx="220" cy="62" r="3.5" fill="#D4A84F" />

        {/* Croyant 1 (Gauche) : Mains levées vers le Seigneur */}
        <G>
          <Path d="M 45 130 L 60 170 M 85 130 L 70 170" stroke="#6E3D20" strokeWidth="7" strokeLinecap="round" />
          <Circle cx="45" cy="125" r="4" fill="#6E3D20" />
          <Circle cx="85" cy="125" r="4" fill="#6E3D20" />
          <Path d="M 35 180 Q 65 160 95 180 L 105 240 L 25 240 Z" fill="#2563EB" />
          <Circle cx="65" cy="145" r="18" fill="#6E3D20" />
        </G>

        {/* Croyante 2 (Droite) : Mains levées, habit or */}
        <G>
          <Path d="M 255 130 L 270 170 M 295 130 L 280 170" stroke="#8C522B" strokeWidth="7" strokeLinecap="round" />
          <Circle cx="255" cy="125" r="4" fill="#8C522B" />
          <Circle cx="295" cy="125" r="4" fill="#8C522B" />
          <Path d="M 245 180 Q 275 160 305 180 L 315 240 L 235 240 Z" fill="#D4A84F" />
          <Circle cx="275" cy="145" r="18" fill="#8C522B" />
        </G>

        {/* Responsable de louange au centre (Leader) */}
        <G>
          {/* Mains grandes ouvertes en adoration */}
          <Path d="M 130 115 L 155 155 M 210 115 L 185 155" stroke="#5A2E16" strokeWidth="8" strokeLinecap="round" />
          <Circle cx="128" cy="110" r="5" fill="#5A2E16" />
          <Circle cx="212" cy="110" r="5" fill="#5A2E16" />
          <Path d="M 135 155 Q 170 145 205 155 L 220 240 L 120 240 Z" fill="#14213D" />
          <Circle cx="170" cy="125" r="22" fill="#5A2E16" />
          {/* Sourire de joie profonde */}
          <Path d="M 162 132 Q 170 140 178 132" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </G>
      </Svg>
    </View>
  );
};

/**
 * Écran 5 — Partager l'espérance : Évangélisation, amour et mission
 * « Allez, faites de toutes les nations des disciples » (Matthieu 28:19).
 */
export const EvangelismMissionIllustration: React.FC<IllustrationProps> = ({
  width = 320,
  height = 220,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 240">
        <Defs>
          <LinearGradient id="missionBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.4" />
          </LinearGradient>
          <RadialGradient id="heartGlow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#EF4444" stopOpacity="0.3" />
            <Stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="340" height="240" fill="url(#missionBg)" rx="16" />

        {/* Globe / Nations stylisées */}
        <Circle cx="170" cy="115" r="75" fill="#FFFFFF" opacity={0.6} />
        <Path d="M 130 115 Q 170 95 210 115 M 130 115 Q 170 135 210 115" stroke="#93C5FD" strokeWidth="2" strokeDasharray="4 4" fill="none" />
        <Path d="M 170 40 L 170 190" stroke="#93C5FD" strokeWidth="1.5" strokeDasharray="4 4" />

        {/* Cœur et flamme au centre de la mission */}
        <Circle cx="170" cy="85" r="30" fill="url(#heartGlow)" />
        <Path
          d="M 170 95 C 160 85 152 75 160 68 C 166 62 170 70 170 70 C 170 70 174 62 180 68 C 188 75 180 85 170 95 Z"
          fill="#EF4444"
        />

        {/* Deux évangélisateurs qui marchent avec Bible et bloc de suivi */}
        {/* Évangélisateur 1 */}
        <G>
          <Path d="M 80 160 Q 105 145 130 160 L 140 240 L 70 240 Z" fill="#2563EB" />
          <Circle cx="105" cy="130" r="20" fill="#6E3D20" />
          {/* Bible en main */}
          <Rect x="125" y="175" width="22" height="28" rx="3" fill="#D4A84F" />
          <Path d="M 136 182 L 136 196 M 130 187 L 142 187" stroke="#14213D" strokeWidth="2" />
        </G>

        {/* Évangélisateur 2 : Écoute et accueil d'une personne */}
        <G>
          <Path d="M 210 160 Q 235 145 260 160 L 270 240 L 200 240 Z" fill="#14213D" />
          <Circle cx="235" cy="130" r="20" fill="#8C522B" />
          {/* Main tendue en signe de fraternité et d'écoute */}
          <Path d="M 215 175 Q 185 175 165 180" stroke="#8C522B" strokeWidth="6" strokeLinecap="round" fill="none" />
        </G>
      </Svg>
    </View>
  );
};

/**
 * Écran 7, 8, 9 — Sanctuaire, Foi & Accueil Public
 */
export const ChurchCommunityIllustration: React.FC<IllustrationProps> = ({
  width = 320,
  height = 180,
}) => {
  return (
    <View style={[styles.container, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 340 200">
        <Defs>
          <LinearGradient id="churchSky" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#14213D" />
            <Stop offset="100%" stopColor="#1E3A8A" />
          </LinearGradient>
          <RadialGradient id="altarLight" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor="#F5D061" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#14213D" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="340" height="200" fill="url(#churchSky)" rx="16" />

        {/* Halo et faisceau doré central */}
        <Circle cx="170" cy="80" r="70" fill="url(#altarLight)" />

        {/* Croix dorée lumineuse et majestueuse */}
        <Path d="M 170 25 L 170 120" stroke="#F5D061" strokeWidth="5" strokeLinecap="round" />
        <Path d="M 145 50 L 195 50" stroke="#F5D061" strokeWidth="5" strokeLinecap="round" />

        {/* Silhouettes de croyants en prière devant le sanctuaire */}
        <Path d="M 30 200 Q 60 170 90 200 Z" fill="#0B132B" />
        <Circle cx="60" cy="165" r="12" fill="#0B132B" />

        <Path d="M 110 200 Q 140 165 170 200 Z" fill="#0F172A" />
        <Circle cx="140" cy="160" r="14" fill="#0F172A" />

        <Path d="M 170 200 Q 200 165 230 200 Z" fill="#0F172A" />
        <Circle cx="200" cy="160" r="14" fill="#0F172A" />

        <Path d="M 250 200 Q 280 170 310 200 Z" fill="#0B132B" />
        <Circle cx="280" cy="165" r="12" fill="#0B132B" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
});
