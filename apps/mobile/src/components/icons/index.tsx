// ====================================================================
// ÉVANGILE CONNECT — ICÔNES (Flaticon UIcons, Rounded)
// Remplace lucide-react-native avec la MÊME API (noms et props) :
//   <Home size={24} color={…} fill={…} strokeWidth={…} />
// - contour : police « UIcons Regular Rounded » ;
// - plein   : police « UIcons Solid Rounded », utilisée quand `fill` est
//   une couleur (état actif) ou avec variant="solid".
// `strokeWidth` est accepté pour compatibilité (sans effet sur une police).
// Polices sous-ensemblées dans assets/fonts (seulement les glyphes utilisés),
// chargées par le layout racine. Crédit : UIcons by Flaticon.
// ====================================================================

import React from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';
import { ICON_GLYPHS, IconName } from './glyphs';

export const ICON_FONTS = {
  regular: 'uicons-regular-rounded',
  solid: 'uicons-solid-rounded',
} as const;

/** Fichiers de police à charger avec useFonts (layout racine). */
export const ICON_FONT_SOURCES = {
  [ICON_FONTS.regular]: require('../../../assets/fonts/uicons-regular-rounded.ttf'),
  [ICON_FONTS.solid]: require('../../../assets/fonts/uicons-solid-rounded.ttf'),
};

export interface IconProps {
  size?: number;
  color?: string;
  /** Couleur de remplissage : toute couleur (≠ transparent) affiche la variante pleine. */
  fill?: string;
  /** Compatibilité lucide : ignoré par une icône de police. */
  strokeWidth?: number;
  variant?: 'regular' | 'solid';
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export type IconComponent = React.FC<IconProps>;
/** Alias de compatibilité avec le type de lucide-react-native. */
export type LucideIcon = IconComponent;

const isFilled = (fill?: string) => Boolean(fill) && fill !== 'transparent' && fill !== 'none';

function createIcon(name: IconName): IconComponent {
  const glyph = ICON_GLYPHS[name];
  const Icon: IconComponent = ({ size = 24, color = '#172033', fill, variant, style, accessibilityLabel, testID }) => {
    const solid = variant === 'solid' || (variant !== 'regular' && isFilled(fill));
    return (
      <Text
        allowFontScaling={false}
        selectable={false}
        testID={testID}
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
        importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
        style={[
          {
            fontFamily: solid ? ICON_FONTS.solid : ICON_FONTS.regular,
            // Les glyphes UIcons remplissent leur cadre : ~86 % aligne leur
            // encombrement visuel sur celui des icônes précédentes.
            fontSize: Math.round(size * 0.86),
            lineHeight: size,
            width: size,
            height: size,
            textAlign: 'center',
            textAlignVertical: 'center',
            includeFontPadding: false,
            color,
          },
          style,
        ]}
      >
        {solid ? glyph.solid : glyph.regular}
      </Text>
    );
  };
  Icon.displayName = `Icon(${glyph.name})`;
  return Icon;
}

export const Activity = createIcon('Activity');
export const AlertCircle = createIcon('AlertCircle');
export const AlertTriangle = createIcon('AlertTriangle');
export const Archive = createIcon('Archive');
export const ArchiveRestore = createIcon('ArchiveRestore');
export const ArrowLeft = createIcon('ArrowLeft');
export const ArrowRight = createIcon('ArrowRight');
export const Bell = createIcon('Bell');
export const BookOpen = createIcon('BookOpen');
export const Bookmark = createIcon('Bookmark');
export const BookmarkCheck = createIcon('BookmarkCheck');
export const BookmarkPlus = createIcon('BookmarkPlus');
export const Building2 = createIcon('Building2');
export const Calendar = createIcon('Calendar');
export const CalendarCheck = createIcon('CalendarCheck');
export const CalendarClock = createIcon('CalendarClock');
export const CalendarDays = createIcon('CalendarDays');
export const CalendarPlus = createIcon('CalendarPlus');
export const Check = createIcon('Check');
export const CheckCircle2 = createIcon('CheckCircle2');
export const CheckSquare = createIcon('CheckSquare');
export const ChevronDown = createIcon('ChevronDown');
export const ChevronLeft = createIcon('ChevronLeft');
export const ChevronRight = createIcon('ChevronRight');
export const ChevronUp = createIcon('ChevronUp');
export const Church = createIcon('Church');
export const Circle = createIcon('Circle');
export const ClipboardList = createIcon('ClipboardList');
export const Clock = createIcon('Clock');
export const Copy = createIcon('Copy');
export const Crown = createIcon('Crown');
export const Disc = createIcon('Disc');
export const Download = createIcon('Download');
export const ExternalLink = createIcon('ExternalLink');
export const FileText = createIcon('FileText');
export const Film = createIcon('Film');
export const Footprints = createIcon('Footprints');
export const Gauge = createIcon('Gauge');
export const Globe2 = createIcon('Globe2');
export const GraduationCap = createIcon('GraduationCap');
export const Grid3x3 = createIcon('Grid3x3');
export const HandHeart = createIcon('HandHeart');
export const Headphones = createIcon('Headphones');
export const Heart = createIcon('Heart');
export const HeartHandshake = createIcon('HeartHandshake');
export const History = createIcon('History');
export const Home = createIcon('Home');
export const Image = createIcon('Image');
export const Inbox = createIcon('Inbox');
export const Info = createIcon('Info');
export const KeyRound = createIcon('KeyRound');
export const Library = createIcon('Library');
export const Lightbulb = createIcon('Lightbulb');
export const Link2 = createIcon('Link2');
export const Loader2 = createIcon('Loader2');
export const Lock = createIcon('Lock');
export const LogIn = createIcon('LogIn');
export const LogOut = createIcon('LogOut');
export const Mail = createIcon('Mail');
export const MailCheck = createIcon('MailCheck');
export const MapPin = createIcon('MapPin');
export const Megaphone = createIcon('Megaphone');
export const Menu = createIcon('Menu');
export const MessageCircle = createIcon('MessageCircle');
export const MessageCircleOff = createIcon('MessageCircleOff');
export const MessageCircleQuestion = createIcon('MessageCircleQuestion');
export const MessageSquare = createIcon('MessageSquare');
export const Minus = createIcon('Minus');
export const NotebookPen = createIcon('NotebookPen');
export const Pause = createIcon('Pause');
export const PenLine = createIcon('PenLine');
export const Pencil = createIcon('Pencil');
export const Phone = createIcon('Phone');
export const Play = createIcon('Play');
export const Plus = createIcon('Plus');
export const PlusCircle = createIcon('PlusCircle');
export const PlusSquare = createIcon('PlusSquare');
export const Radio = createIcon('Radio');
export const RefreshCw = createIcon('RefreshCw');
export const RotateCcw = createIcon('RotateCcw');
export const RotateCw = createIcon('RotateCw');
export const Search = createIcon('Search');
export const SearchX = createIcon('SearchX');
export const Send = createIcon('Send');
export const Settings2 = createIcon('Settings2');
export const Share2 = createIcon('Share2');
export const Shield = createIcon('Shield');
export const ShieldAlert = createIcon('ShieldAlert');
export const ShieldCheck = createIcon('ShieldCheck');
export const ShieldOff = createIcon('ShieldOff');
export const ShieldQuestion = createIcon('ShieldQuestion');
export const Sparkles = createIcon('Sparkles');
export const Sprout = createIcon('Sprout');
export const Square = createIcon('Square');
export const Star = createIcon('Star');
export const StickyNote = createIcon('StickyNote');
export const Sun = createIcon('Sun');
export const Target = createIcon('Target');
export const ThumbsUp = createIcon('ThumbsUp');
export const Ticket = createIcon('Ticket');
export const Trash2 = createIcon('Trash2');
export const Tv = createIcon('Tv');
export const Type = createIcon('Type');
export const Unlink = createIcon('Unlink');
export const User = createIcon('User');
export const UserCheck = createIcon('UserCheck');
export const UserMinus = createIcon('UserMinus');
export const UserPlus = createIcon('UserPlus');
export const UserRound = createIcon('UserRound');
export const UserSearch = createIcon('UserSearch');
export const Users = createIcon('Users');
export const Video = createIcon('Video');
export const WifiOff = createIcon('WifiOff');
export const X = createIcon('X');
export const XCircle = createIcon('XCircle');
