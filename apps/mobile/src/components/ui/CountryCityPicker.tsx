// ====================================================================
// ÉVANGILE CONNECT — SÉLECTEURS DE PAYS ET DE VILLE
// Champ gris arrondi + feuille modale plein écran (recherche, liste
// virtualisée, pays fréquents en tête, sélection cochée).
// La ville accepte TOUJOURS une saisie libre (« Utiliser “…” ») : la base
// de villes est incomplète (ex. aucune ville pour la Côte d'Ivoire).
// ====================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  KeyboardAvoidingView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
// Modale par portail : le <Modal> natif reste à 0 × 0 sur Android (RN 0.76).
import { AppModal as Modal } from './AppModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronDown, MapPin, PenLine, Search, X } from '../icons';
import { colors, fonts, spacing, typography, iconStroke, touchTarget, borderRadius } from '../../lib/theme';
import {
  Country,
  COUNTRIES,
  FREQUENT_COUNTRY_CODES,
  findCountryByName,
  freeCityOption,
  getCountry,
  getFrequentCountries,
  normalizeSearch,
  searchCities,
  searchCountries,
  countryHasCities,
} from '../../lib/geo';
import { PressableScale } from '../motion/PressableScale';
import { Input } from './Input';

// --------------------------------------------------------------------
// CHAMP DÉCLENCHEUR (même apparence que <Input staticLabel />)
// --------------------------------------------------------------------
const PickerField: React.FC<{
  label?: string;
  value: string;
  placeholder: string;
  leading?: React.ReactNode;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
}> = ({ label, value, placeholder, leading, error, helperText, disabled, onPress, accessibilityLabel, style }) => (
  <View style={[styles.fieldWrap, style]}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.985}
      style={[styles.field, Boolean(error) && styles.fieldError, disabled && { opacity: 0.55 }]}
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel} : ${value || 'non renseigné'}`}
      accessibilityHint="Ouvre la liste de sélection"
    >
      {leading}
      <Text style={[styles.fieldText, !value && styles.fieldPlaceholder]} numberOfLines={1}>
        {value || placeholder}
      </Text>
      <ChevronDown size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
    </PressableScale>
    {error ? (
      <Text style={styles.errorText} accessibilityLiveRegion="polite">
        {error}
      </Text>
    ) : helperText ? (
      <Text style={styles.helperText}>{helperText}</Text>
    ) : null}
  </View>
);

// --------------------------------------------------------------------
// FEUILLE MODALE PLEIN ÉCRAN
// --------------------------------------------------------------------
const SheetShell: React.FC<{
  visible: boolean;
  title: string;
  onClose: () => void;
  query: string;
  onQueryChange: (v: string) => void;
  placeholder: string;
  onSubmitQuery?: () => void;
  children: React.ReactNode;
}> = ({ visible, title, onClose, query, onQueryChange, placeholder, onSubmitQuery, children }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
    <SafeAreaView style={styles.sheet} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheetInner}>
          <View style={styles.sheetHeader}>
            <PressableScale onPress={onClose} scaleTo={0.88} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Fermer">
              <X size={26} color={colors.textPrimary} strokeWidth={iconStroke.regular} />
            </PressableScale>
            <Text style={styles.sheetTitle} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.closeBtn} />
          </View>
          <View style={styles.searchBox}>
            <Search size={18} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
            <TextInput
              value={query}
              onChangeText={onQueryChange}
              placeholder={placeholder}
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              accessibilityLabel={placeholder}
              autoCorrect={false}
              autoFocus={Platform.OS !== 'web'}
              returnKeyType="done"
              onSubmitEditing={onSubmitQuery}
            />
            {query ? (
              <PressableScale onPress={() => onQueryChange('')} style={styles.clearBtn} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
                <View style={styles.clearDot}>
                  <X size={12} color={colors.textWhite} strokeWidth={3} />
                </View>
              </PressableScale>
            ) : null}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>
);

const OptionRow: React.FC<{
  label: string;
  leading?: React.ReactNode;
  selected?: boolean;
  onPress: () => void;
  emphasis?: boolean;
  hint?: string;
}> = ({ label, leading, selected, onPress, emphasis, hint }) => (
  <PressableScale
    onPress={onPress}
    scaleTo={0.985}
    style={styles.option}
    accessibilityRole="radio"
    accessibilityState={{ selected: Boolean(selected) }}
    accessibilityLabel={hint ? `${label}. ${hint}` : label}
  >
    {leading}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.optionText, (selected || emphasis) && styles.optionTextStrong]} numberOfLines={2}>
        {label}
      </Text>
      {hint ? <Text style={styles.optionHint} numberOfLines={1}>{hint}</Text> : null}
    </View>
    {selected ? (
      <View style={styles.checkDot}>
        <Check size={14} color={colors.textWhite} strokeWidth={3} />
      </View>
    ) : null}
  </PressableScale>
);

const SectionLabel: React.FC<{ title: string }> = ({ title }) => <Text style={styles.sectionLabel}>{title}</Text>;

// --------------------------------------------------------------------
// SÉLECTEUR DE PAYS
// --------------------------------------------------------------------
type CountryItem = { kind: 'header'; key: string; title: string } | { kind: 'country'; key: string; country: Country };

export const CountryPicker: React.FC<{
  /** Valeur texte enregistrée (nom français ; anciennes valeurs libres tolérées) */
  value: string;
  onChange: (name: string, country: Country | null) => void;
  label?: string;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ value, onChange, label = 'Pays', error, helperText, disabled, style }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = useMemo(() => findCountryByName(value), [value]);

  const items = useMemo<CountryItem[]>(() => {
    if (!open) return [];
    const q = normalizeSearch(query);
    if (q) {
      return searchCountries(q).map((c) => ({ kind: 'country' as const, key: c.code, country: c }));
    }
    const frequent = getFrequentCountries();
    const others = COUNTRIES.filter((c) => !FREQUENT_COUNTRY_CODES.includes(c.code));
    return [
      { kind: 'header', key: 'h-frequent', title: 'Pays fréquents' },
      ...frequent.map((c) => ({ kind: 'country' as const, key: `f-${c.code}`, country: c })),
      { kind: 'header', key: 'h-all', title: 'Tous les pays' },
      ...others.map((c) => ({ kind: 'country' as const, key: c.code, country: c })),
    ];
  }, [open, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (country: Country) => {
    onChange(country.name, country);
    close();
  };

  const display = current ? current.name : value;

  return (
    <>
      <PickerField
        label={label}
        value={display}
        placeholder="Choisir un pays"
        leading={current ? <Text style={styles.flag}>{current.emoji}</Text> : <MapPin size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
        error={error}
        helperText={helperText}
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityLabel={label}
        style={style}
      />
      <SheetShell visible={open} title="Choisir un pays" onClose={close} query={query} onQueryChange={setQuery} placeholder="Rechercher un pays">
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={24}
          windowSize={11}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <SectionLabel title={item.title} />
            ) : (
              <OptionRow
                label={item.country.name}
                leading={<Text style={styles.flagLarge}>{item.country.emoji}</Text>}
                selected={current?.code === item.country.code}
                onPress={() => pick(item.country)}
              />
            )
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Aucun pays trouvé</Text>
              <Text style={styles.emptyText}>Vérifiez l’orthographe ou essayez le nom anglais.</Text>
            </View>
          }
        />
      </SheetShell>
    </>
  );
};

// --------------------------------------------------------------------
// SÉLECTEUR DE VILLE (filtré par pays, saisie libre toujours possible)
// --------------------------------------------------------------------
type CityItem =
  | { kind: 'free'; key: string; value: string }
  | { kind: 'city'; key: string; value: string }
  | { kind: 'clear'; key: string; value: string };

export const CityPicker: React.FC<{
  /** Code ISO du pays choisi (ou nom texte : résolu automatiquement) */
  country?: string | null;
  value: string;
  onChange: (city: string) => void;
  label?: string;
  placeholder?: string;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  /** Titre de la feuille modale */
  sheetTitle?: string;
  /** Champ facultatif : propose « Ne pas préciser » pour vider la valeur */
  optional?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ country, value, onChange, label = 'Ville', placeholder = 'Choisir ou saisir une ville', error, helperText, disabled, sheetTitle = 'Choisir une ville', optional, style }) => {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState('');
  const resolved = useMemo(() => getCountry(country) ?? findCountryByName(country), [country]);
  const code = resolved?.code ?? null;

  // Chargement paresseux : la liste des villes n'est lue qu'à l'ouverture,
  // après l'affichage de la feuille (pas de blocage de l'animation).
  useEffect(() => {
    if (!open) {
      setReady(false);
      return;
    }
    const t = setTimeout(() => setReady(true), 30);
    return () => clearTimeout(t);
  }, [open]);

  const hasCities = useMemo(() => (ready && code ? countryHasCities(code) : false), [ready, code]);

  // Pays connu sans aucune ville : champ libre directement (détection différée).
  const [noCityList, setNoCityList] = useState(false);
  useEffect(() => {
    if (!code) {
      setNoCityList(false);
      return;
    }
    const t = setTimeout(() => setNoCityList(!countryHasCities(code)), 0);
    return () => clearTimeout(t);
  }, [code]);

  const items = useMemo<CityItem[]>(() => {
    if (!ready) return [];
    const results = hasCities ? searchCities(code, query, 300) : [];
    const free = freeCityOption(query, results);
    return [
      ...(optional && value ? [{ kind: 'clear' as const, key: 'clear', value: '' }] : []),
      ...(free ? [{ kind: 'free' as const, key: `free-${free}`, value: free }] : []),
      ...results.map((c, i) => ({ kind: 'city' as const, key: `${c}-${i}`, value: c })),
    ];
  }, [ready, hasCities, code, query, optional, value]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (city: string) => {
    onChange(city.replace(/\s+/g, ' ').trim());
    close();
  };

  const submitFree = () => {
    const free = freeCityOption(query, []);
    if (free) pick(free);
  };

  const openSheet = () => {
    setQuery(value ?? '');
    setOpen(true);
  };

  if (noCityList && resolved) {
    return (
      <Input
        staticLabel
        label={label}
        value={value}
        onChangeText={onChange}
        placeholder="Saisir le nom de la ville ou commune"
        editable={!disabled}
        autoCapitalize="words"
        error={error}
        helperText={helperText ?? `Pas de liste de villes pour ${resolved.name} : saisie libre.`}
        leftIcon={<MapPin size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
        containerStyle={style}
        accessibilityLabel={label}
      />
    );
  }

  return (
    <>
      <PickerField
        label={label}
        value={value}
        placeholder={placeholder}
        leading={<MapPin size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
        error={error}
        helperText={helperText}
        disabled={disabled}
        onPress={openSheet}
        accessibilityLabel={label}
        style={style}
      />
      <SheetShell
        visible={open}
        title={sheetTitle}
        onClose={close}
        query={query}
        onQueryChange={setQuery}
        placeholder={hasCities ? `Rechercher une ville${resolved ? ` (${resolved.name})` : ''}` : 'Saisir le nom'}
        onSubmitQuery={submitFree}
      >
        {!ready ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.key}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={20}
            windowSize={9}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              !hasCities ? (
                <View style={styles.notice}>
                  <PenLine size={18} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
                  <Text style={styles.noticeText}>
                    {resolved
                      ? `Aucune liste de villes disponible pour ${resolved.name} : saisissez le nom librement puis validez.`
                      : 'Choisissez d’abord un pays pour voir des suggestions, ou saisissez le nom librement.'}
                  </Text>
                </View>
              ) : null
            }
            renderItem={({ item }) =>
              item.kind === 'clear' ? (
                <OptionRow
                  label="Ne pas préciser"
                  hint="Vider ce champ facultatif"
                  leading={
                    <View style={[styles.freeIcon, { backgroundColor: colors.inputFill }]}>
                      <X size={18} color={colors.textSecondary} strokeWidth={iconStroke.regular} />
                    </View>
                  }
                  onPress={() => {
                    onChange('');
                    close();
                  }}
                />
              ) : item.kind === 'free' ? (
                <OptionRow
                  label={`Utiliser « ${item.value} »`}
                  hint="Saisie libre"
                  emphasis
                  leading={
                    <View style={styles.freeIcon}>
                      <PenLine size={18} color={colors.primary} strokeWidth={iconStroke.regular} />
                    </View>
                  }
                  onPress={() => pick(item.value)}
                />
              ) : (
                <OptionRow
                  label={item.value}
                  leading={<MapPin size={20} color={colors.textSecondary} strokeWidth={iconStroke.regular} />}
                  selected={normalizeSearch(item.value) === normalizeSearch(value)}
                  onPress={() => pick(item.value)}
                />
              )
            }
            ListEmptyComponent={
              hasCities ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyText}>Tapez quelques lettres pour rechercher.</Text>
                </View>
              ) : null
            }
          />
        )}
      </SheetShell>
    </>
  );
};

/**
 * Pays + ville combinés. La ville est filtrée selon le pays choisi ;
 * changer de pays conserve la ville (texte libre compatible).
 */
export const CountryCityPicker: React.FC<{
  country: string;
  city: string;
  onCountryChange: (name: string, country: Country | null) => void;
  onCityChange: (city: string) => void;
  countryLabel?: string;
  cityLabel?: string;
  countryError?: string;
  cityError?: string;
  disabled?: boolean;
}> = ({ country, city, onCountryChange, onCityChange, countryLabel = 'Pays *', cityLabel = 'Ville / commune *', countryError, cityError, disabled }) => (
  <View>
    <CountryPicker label={countryLabel} value={country} onChange={onCountryChange} error={countryError} disabled={disabled} />
    <CityPicker label={cityLabel} country={country} value={city} onChange={onCityChange} error={cityError} disabled={disabled} />
  </View>
);

const styles = StyleSheet.create({
  fieldWrap: { marginBottom: spacing.md, width: '100%' },
  fieldLabel: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.textSecondary, marginBottom: 6, marginLeft: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: colors.inputFill,
    borderWidth: 1,
    borderColor: colors.inputFill,
    paddingHorizontal: spacing.md,
  },
  fieldError: { borderColor: colors.error },
  fieldText: { ...typography.body, flex: 1, color: colors.textPrimary },
  fieldPlaceholder: { color: colors.textMuted },
  errorText: { ...typography.caption, fontSize: 12, color: colors.error, marginTop: 6 },
  helperText: { ...typography.caption, fontSize: 12, marginTop: 6 },
  flag: { fontSize: 20 },
  flagLarge: { fontSize: 26, width: 34, textAlign: 'center' },
  sheet: { flex: 1, backgroundColor: colors.canvas },
  sheetInner: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  sheetTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.extraBold, fontSize: 17, color: colors.textPrimary },
  closeBtn: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: touchTarget / 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.inputFill,
    borderRadius: 12,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.textPrimary, paddingVertical: 10 },
  clearBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  clearDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary, marginTop: spacing.md, marginBottom: 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: 6 },
  optionText: { fontFamily: fonts.regular, fontSize: 16, color: colors.textPrimary },
  optionTextStrong: { fontFamily: fonts.bold },
  optionHint: { ...typography.caption, fontSize: 12, marginTop: 1 },
  checkDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  freeIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.inputFill,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  noticeText: { ...typography.bodySecondary, flex: 1 },
  loading: { paddingTop: spacing.xxl, alignItems: 'center' },
  empty: { alignItems: 'center', paddingTop: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyTitle: { fontFamily: fonts.extraBold, fontSize: 17, color: colors.textPrimary, marginBottom: 4 },
  emptyText: { ...typography.bodySecondary, textAlign: 'center' },
});
