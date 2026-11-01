// ====================================================================
// ÉVANGILE CONNECT — PAYS & VILLES
// Recherche insensible aux accents, résolution des valeurs texte
// existantes (colonnes churches.country / churches.city en TEXTE) et
// chargement PARESSEUX de la liste des villes (~930 Ko) au premier besoin.
// Données : src/data/geo (licence MIT, voir LICENSES.md).
// ====================================================================

import countriesData from '../data/geo/countries.json';

export interface Country {
  /** Code ISO 3166-1 alpha-2 */
  code: string;
  /** Nom français (valeur enregistrée en base) */
  name: string;
  nameEn: string;
  /** Drapeau emoji */
  emoji: string;
}

export type CitiesIndex = Record<string, string[]>;

export const COUNTRIES: ReadonlyArray<Country> = countriesData as Country[];

/** Pays fréquents affichés en tête du sélecteur (ordre voulu). */
export const FREQUENT_COUNTRY_CODES: ReadonlyArray<string> = [
  'CI', 'FR', 'CM', 'SN', 'CD', 'CG', 'BJ', 'TG', 'BF', 'ML', 'GA', 'GN', 'CA', 'BE', 'CH', 'HT',
];

/** Pays proposé par défaut (historique du schéma : DEFAULT 'Côte d''Ivoire'). */
export const DEFAULT_COUNTRY_CODE = 'CI';

/**
 * Normalise une chaîne pour la recherche : minuscules, sans accents,
 * apostrophes typographiques unifiées, espaces et tirets compactés.
 */
export function normalizeSearch(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const countryByCode = new Map<string, Country>(COUNTRIES.map((c) => [c.code, c]));

const countryKeys = COUNTRIES.map((c) => ({
  country: c,
  fr: normalizeSearch(c.name),
  en: normalizeSearch(c.nameEn),
  code: c.code.toLowerCase(),
}));

/** Alias usuels (saisies historiques libres) → code ISO. */
const COUNTRY_ALIASES: Record<string, string> = {
  rdc: 'CD',
  'rd congo': 'CD',
  'congo kinshasa': 'CD',
  'republique democratique du congo': 'CD',
  'congo brazzaville': 'CG',
  'republique du congo': 'CG',
  'cote divoire': 'CI',
  'ivory coast': 'CI',
  usa: 'US',
  'etats unis': 'US',
  uk: 'GB',
  angleterre: 'GB',
};

export function getCountry(code?: string | null): Country | undefined {
  if (!code) return undefined;
  return countryByCode.get(code.trim().toUpperCase());
}

/**
 * Retrouve un pays à partir d'une valeur texte existante (nom français,
 * anglais, code ISO ou alias courant), sans tenir compte des accents.
 */
export function findCountryByName(value?: string | null): Country | undefined {
  const q = normalizeSearch(value);
  if (!q) return undefined;
  if (q.length === 2) {
    const byCode = getCountry(q);
    if (byCode) return byCode;
  }
  const exact = countryKeys.find((k) => k.fr === q || k.en === q);
  if (exact) return exact.country;
  const alias = COUNTRY_ALIASES[q] ?? COUNTRY_ALIASES[q.replace(/'/g, '')];
  if (alias) return getCountry(alias);
  const compact = q.replace(/[' ]/g, '');
  const loose = countryKeys.find((k) => k.fr.replace(/[' ]/g, '') === compact || k.en.replace(/[' ]/g, '') === compact);
  return loose?.country;
}

/** Pays fréquents, dans l'ordre défini. */
export function getFrequentCountries(): Country[] {
  return FREQUENT_COUNTRY_CODES.map((code) => countryByCode.get(code)).filter((c): c is Country => Boolean(c));
}

/**
 * Recherche de pays (nom FR/EN ou code ISO), insensible aux accents.
 * Les noms commençant par la saisie sont classés en premier.
 */
export function searchCountries(query?: string | null, limit = Number.POSITIVE_INFINITY): Country[] {
  const q = normalizeSearch(query);
  if (!q) return COUNTRIES.slice(0, Math.min(limit, COUNTRIES.length));
  const starts: Country[] = [];
  const contains: Country[] = [];
  for (const k of countryKeys) {
    if (k.code === q || k.fr.startsWith(q) || k.en.startsWith(q)) starts.push(k.country);
    else if (k.fr.includes(q) || k.en.includes(q)) contains.push(k.country);
  }
  return [...starts, ...contains].slice(0, limit);
}

// --------------------------------------------------------------------
// VILLES (chargement paresseux + cache mémoire)
// --------------------------------------------------------------------
let citiesCache: CitiesIndex | null = null;
let citiesLoader: () => CitiesIndex = () =>
  // `require` dans la fonction : le JSON (~930 Ko) n'est évalué qu'au premier besoin.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require('../data/geo/cities.json') as CitiesIndex;

/** Remplace la source des villes (tests unitaires). Vide le cache. */
export function __setCitiesLoaderForTests(loader: (() => CitiesIndex) | null): void {
  citiesCache = null;
  if (loader) citiesLoader = loader;
  else citiesLoader = () => require('../data/geo/cities.json') as CitiesIndex;
}

/** Indique si la liste des villes a déjà été chargée en mémoire. */
export function areCitiesLoaded(): boolean {
  return citiesCache !== null;
}

function loadCities(): CitiesIndex {
  if (!citiesCache) {
    try {
      citiesCache = citiesLoader() ?? {};
    } catch {
      citiesCache = {};
    }
  }
  return citiesCache;
}

/** Villes connues d'un pays (tableau vide si aucune donnée : saisie libre). */
export function getCitiesForCountry(code?: string | null): string[] {
  if (!code) return [];
  return loadCities()[code.trim().toUpperCase()] ?? [];
}

export function countryHasCities(code?: string | null): boolean {
  return getCitiesForCountry(code).length > 0;
}

/** Recherche de villes d'un pays, insensible aux accents. */
export function searchCities(code: string | null | undefined, query?: string | null, limit = 200): string[] {
  const cities = getCitiesForCountry(code);
  const q = normalizeSearch(query);
  if (!q) return cities.slice(0, limit);
  const starts: string[] = [];
  const contains: string[] = [];
  for (const city of cities) {
    const n = normalizeSearch(city);
    if (n.startsWith(q)) starts.push(city);
    else if (n.includes(q)) contains.push(city);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * Libellé de saisie libre : renvoie la valeur nettoyée si elle n'est pas
 * déjà présente (à l'accent près) dans les résultats, sinon `null`.
 */
export function freeCityOption(query: string | null | undefined, results: ReadonlyArray<string>): string | null {
  const clean = (query ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length < 1) return null;
  const n = normalizeSearch(clean);
  return results.some((r) => normalizeSearch(r) === n) ? null : clean;
}

/** Valeur à enregistrer en base pour un pays (colonne TEXTE : nom français). */
export function countryStorageValue(country?: Country | null): string {
  return country?.name ?? '';
}

/** Libellé d'affichage d'une valeur de pays existante (drapeau si reconnu). */
export function formatCountryLabel(value?: string | null): string {
  const c = findCountryByName(value);
  return c ? `${c.emoji} ${c.name}` : (value ?? '').trim();
}
