import {
  COUNTRIES,
  normalizeSearch,
  getCountry,
  findCountryByName,
  searchCountries,
  getFrequentCountries,
  getCitiesForCountry,
  countryHasCities,
  searchCities,
  freeCityOption,
  formatCountryLabel,
  areCitiesLoaded,
  __setCitiesLoaderForTests,
} from '../src/lib/geo';

afterEach(() => __setCitiesLoaderForTests(null));

describe('Pays : données et recherche insensible aux accents', () => {
  it('contient la liste complète triée en français', () => {
    expect(COUNTRIES.length).toBeGreaterThan(240);
    expect(getCountry('ci')?.name).toMatch(/Côte d.Ivoire/);
    expect(getCountry('CI')?.emoji).toBe('🇨🇮');
  });

  it('normalise accents, apostrophes et casse', () => {
    expect(normalizeSearch('  Côte d’Ivoire ')).toBe("cote d'ivoire");
    expect(normalizeSearch('SÉNÉGAL')).toBe('senegal');
  });

  it('trouve un pays sans accents, par nom anglais ou code', () => {
    expect(searchCountries('senegal')[0].code).toBe('SN');
    expect(searchCountries('cote d')[0].code).toBe('CI');
    expect(searchCountries('cameroon')[0].code).toBe('CM');
    expect(searchCountries('ht')[0].code).toBe('HT');
    expect(searchCountries('zzzz')).toHaveLength(0);
  });

  it('résout les valeurs texte existantes en base', () => {
    expect(findCountryByName("Côte d'Ivoire")?.code).toBe('CI');
    expect(findCountryByName('cote divoire')?.code).toBe('CI');
    expect(findCountryByName('RDC')?.code).toBe('CD');
    expect(findCountryByName('France')?.code).toBe('FR');
    expect(findCountryByName('Atlantide')).toBeUndefined();
    expect(findCountryByName('')).toBeUndefined();
    expect(formatCountryLabel('Atlantide')).toBe('Atlantide');
    expect(formatCountryLabel('france')).toBe('🇫🇷 France');
  });

  it('place les pays fréquents dans l’ordre voulu', () => {
    const codes = getFrequentCountries().map((c) => c.code);
    expect(codes.slice(0, 3)).toEqual(['CI', 'FR', 'CM']);
    expect(codes).toHaveLength(16);
  });
});

describe('Villes : chargement paresseux, pays sans villes, saisie libre', () => {
  it('ne charge les villes qu’au premier besoin puis met en cache', () => {
    const loader = jest.fn(() => ({ FR: ['Paris', 'Évry', 'Lyon'], CM: ['Douala', 'Yaoundé'] }));
    __setCitiesLoaderForTests(loader);
    expect(areCitiesLoaded()).toBe(false);
    expect(getCitiesForCountry('fr')).toEqual(['Paris', 'Évry', 'Lyon']);
    getCitiesForCountry('CM');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(areCitiesLoaded()).toBe(true);
  });

  it('recherche une ville sans accents', () => {
    __setCitiesLoaderForTests(() => ({ CM: ['Douala', 'Yaoundé', 'Bafoussam'], FR: ['Évry'] }));
    expect(searchCities('CM', 'yaounde')).toEqual(['Yaoundé']);
    expect(searchCities('FR', 'evry')).toEqual(['Évry']);
    expect(searchCities('CM', 'ou')).toEqual(['Douala', 'Yaoundé', 'Bafoussam']);
  });

  it('gère un pays sans aucune ville (Côte d’Ivoire dans les données réelles)', () => {
    expect(getCitiesForCountry('CI')).toEqual([]);
    expect(countryHasCities('CI')).toBe(false);
    expect(searchCities('CI', 'Abidjan')).toEqual([]);
    expect(freeCityOption('Abidjan', [])).toBe('Abidjan');
    expect(countryHasCities('FR')).toBe(true);
    expect(getCitiesForCountry(null)).toEqual([]);
  });

  it('propose toujours la saisie libre sauf doublon exact', () => {
    expect(freeCityOption('  Cocody   Angré ', [])).toBe('Cocody Angré');
    expect(freeCityOption('yaounde', ['Yaoundé'])).toBeNull();
    expect(freeCityOption('Yaou', ['Yaoundé'])).toBe('Yaou');
    expect(freeCityOption('   ', [])).toBeNull();
  });

  it('reste robuste si le chargement échoue', () => {
    __setCitiesLoaderForTests(() => {
      throw new Error('boom');
    });
    expect(getCitiesForCountry('FR')).toEqual([]);
  });
});
