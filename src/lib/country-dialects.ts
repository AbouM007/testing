// Comprehensive country → dialects and currency display variants
// Used across all intake forms (LP, Ad Image, Video)

export interface DialectOption {
  label: string; // Display label (native script preferred)
  value: string; // Machine-readable value sent to backend
}

export interface CurrencyDisplayVariant {
  code: string;   // ISO code e.g. MAD
  symbol: string; // Symbol e.g. د.م
  label: string;  // Human label e.g. "درهم مغربي (MAD)"
}

// ── Country → Dialects ────────────────────────────────────────────
// First dialect is the default for that country.
// English is always appended if not present.
const COUNTRY_DIALECTS: Record<string, DialectOption[]> = {
  // ── Arabic-speaking ──
  'Morocco':       [{ label: 'الدارجة المغربية (Darija)', value: 'Moroccan Darija' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Moroccan French' }],
  'Algeria':       [{ label: 'الدارجة الجزائرية', value: 'Algerian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Algerian French' }],
  'Tunisia':       [{ label: 'الدارجة التونسية', value: 'Tunisian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Tunisian French' }],
  'Egypt':         [{ label: 'مصري (Egyptian Arabic)', value: 'Egyptian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Saudi Arabia':  [{ label: 'لهجة خليجية سعودية (Khaliji)', value: 'Saudi Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'UAE':           [{ label: 'لهجة خليجية إماراتية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Qatar':         [{ label: 'لهجة خليجية قطرية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Kuwait':        [{ label: 'لهجة خليجية كويتية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Bahrain':       [{ label: 'لهجة خليجية بحرينية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Oman':          [{ label: 'لهجة خليجية عُمانية', value: 'Gulf Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Jordan':        [{ label: 'لهجة أردنية (Levantine)', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Lebanon':       [{ label: 'لهجة لبنانية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Lebanese French' }],
  'Syria':         [{ label: 'لهجة شامية سورية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Palestine':     [{ label: 'لهجة فلسطينية', value: 'Levantine Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Iraq':          [{ label: 'لهجة عراقية', value: 'Iraqi Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Libya':         [{ label: 'لهجة ليبية', value: 'Libyan Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Sudan':         [{ label: 'لهجة سودانية', value: 'Sudanese Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'South Sudan':   [{ label: 'لهجة سودانية', value: 'Sudanese Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Yemen':         [{ label: 'لهجة يمنية', value: 'Yemeni Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Somalia':       [{ label: 'Af Soomaali', value: 'Somali' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }],
  'Mauritania':    [{ label: 'لهجة موريتانية', value: 'Mauritanian Arabic' }, { label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'Mauritanian French' }],
  'Djibouti':      [{ label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'French' }],
  'Comoros':       [{ label: 'العربية الفصحى', value: 'Modern Standard Arabic' }, { label: 'Français', value: 'French' }],
  'Chad':          [{ label: 'العربية التشادية', value: 'Chadian Arabic' }, { label: 'Français', value: 'Chadian French' }],
  // ── English-speaking ──
  'United States': [{ label: 'American English', value: 'American English' }, { label: 'Español', value: 'US Spanish' }],
  'United Kingdom': [{ label: 'British English', value: 'British English' }],
  'Canada':        [{ label: 'Canadian English', value: 'Canadian English' }, { label: 'Français Canadien', value: 'Canadian French' }],
  'Australia':     [{ label: 'Australian English', value: 'Australian English' }],
  'New Zealand':   [{ label: 'New Zealand English', value: 'New Zealand English' }],
  'Ireland':       [{ label: 'Irish English', value: 'Irish English' }],
  'South Africa':  [{ label: 'South African English', value: 'South African English' }],
  'Nigeria':       [{ label: 'Nigerian English', value: 'Nigerian English' }],
  'Ghana':         [{ label: 'Ghanaian English', value: 'Ghanaian English' }],
  'Kenya':         [{ label: 'Kenyan English', value: 'Kenyan English' }, { label: 'Kiswahili', value: 'Swahili' }],
  'Uganda':        [{ label: 'Ugandan English', value: 'Ugandan English' }, { label: 'Kiswahili', value: 'Swahili' }],
  'Tanzania':      [{ label: 'Kiswahili', value: 'Swahili' }, { label: 'Tanzanian English', value: 'Tanzanian English' }],
  'Jamaica':       [{ label: 'Jamaican English', value: 'Jamaican English' }],
  'Trinidad and Tobago': [{ label: 'Trinidad English', value: 'Trinidad English' }],
  'Barbados':      [{ label: 'Bajan English', value: 'Barbadian English' }],
  'Bahamas':       [{ label: 'Bahamian English', value: 'Bahamian English' }],
  'Guyana':        [{ label: 'Guyanese English', value: 'Guyanese English' }],
  'Belize':        [{ label: 'Belizean English', value: 'Belizean English' }, { label: 'Español', value: 'Belizean Spanish' }],
  // ── French-speaking ──
  'France':        [{ label: 'Français Métropolitain', value: 'Metropolitan French' }],
  'Belgium':       [{ label: 'Français Belge', value: 'Belgian French' }, { label: 'Nederlands', value: 'Dutch' }, { label: 'Deutsch', value: 'Belgian German' }],
  'Switzerland':   [{ label: 'Français Suisse', value: 'Swiss French' }, { label: 'Schweizerdeutsch', value: 'Swiss German' }, { label: 'Italiano', value: 'Swiss Italian' }],
  'Luxembourg':    [{ label: 'Français', value: 'French' }, { label: 'Deutsch', value: 'German' }],
  'Monaco':        [{ label: 'Français', value: 'French' }],
  'Senegal':       [{ label: 'Français Sénégalais', value: 'Senegalese French' }],
  'Ivory Coast':   [{ label: 'Français Ivoirien', value: 'Ivorian French' }],
  'Cameroon':      [{ label: 'Français Camerounais', value: 'Cameroonian French' }],
  'Congo (DRC)':   [{ label: 'Français Congolais', value: 'Congolese French' }],
  'Congo (Republic)': [{ label: 'Français Congolais', value: 'Congolese French' }],
  'Mali':          [{ label: 'Français Malien', value: 'Malian French' }],
  'Burkina Faso':  [{ label: 'Français Burkinabé', value: 'Burkinabé French' }],
  'Niger':         [{ label: 'Français Nigérien', value: 'Nigerien French' }],
  'Guinea':        [{ label: 'Français Guinéen', value: 'Guinean French' }],
  'Haiti':         [{ label: 'Français Haïtien', value: 'Haitian French' }],
  'Madagascar':    [{ label: 'Français Malgache', value: 'Malagasy French' }],
  'Benin':         [{ label: 'Français Béninois', value: 'Beninese French' }],
  'Togo':          [{ label: 'Français Togolais', value: 'Togolese French' }],
  'Central African Republic': [{ label: 'Français Centrafricain', value: 'Central African French' }],
  'Gabon':         [{ label: 'Français Gabonais', value: 'Gabonese French' }],
  'Rwanda':        [{ label: 'Français Rwandais', value: 'Rwandan French' }, { label: 'Kinyarwanda', value: 'Kinyarwanda' }],
  'Burundi':       [{ label: 'Français Burundais', value: 'Burundian French' }],
  'Guinea-Bissau': [{ label: 'Português', value: 'Portuguese' }],
  'Equatorial Guinea': [{ label: 'Español', value: 'Equatorial Guinean Spanish' }, { label: 'Français', value: 'French' }],
  'Mauritius':     [{ label: 'Français Mauricien', value: 'Mauritian French' }],
  // ── Spanish-speaking ──
  'Spain':         [{ label: 'Español Castellano', value: 'Castilian Spanish' }],
  'Mexico':        [{ label: 'Español Mexicano', value: 'Mexican Spanish' }],
  'Colombia':      [{ label: 'Español Colombiano', value: 'Colombian Spanish' }],
  'Argentina':     [{ label: 'Español Argentino', value: 'Argentine Spanish' }],
  'Chile':         [{ label: 'Español Chileno', value: 'Chilean Spanish' }],
  'Peru':          [{ label: 'Español Peruano', value: 'Peruvian Spanish' }],
  'Venezuela':     [{ label: 'Español Venezolano', value: 'Venezuelan Spanish' }],
  'Ecuador':       [{ label: 'Español Ecuatoriano', value: 'Ecuadorian Spanish' }],
  'Cuba':          [{ label: 'Español Cubano', value: 'Cuban Spanish' }],
  'Dominican Republic': [{ label: 'Español Dominicano', value: 'Dominican Spanish' }],
  'Guatemala':     [{ label: 'Español Guatemalteco', value: 'Guatemalan Spanish' }],
  'Costa Rica':    [{ label: 'Español Costarricense', value: 'Costa Rican Spanish' }],
  'Honduras':      [{ label: 'Español Hondureño', value: 'Honduran Spanish' }],
  'El Salvador':   [{ label: 'Español Salvadoreño', value: 'Salvadoran Spanish' }],
  'Panama':        [{ label: 'Español Panameño', value: 'Panamanian Spanish' }],
  'Uruguay':       [{ label: 'Español Uruguayo', value: 'Uruguayan Spanish' }],
  'Bolivia':       [{ label: 'Español Boliviano', value: 'Bolivian Spanish' }],
  'Paraguay':      [{ label: 'Español Paraguayo', value: 'Paraguayan Spanish' }],
  'Nicaragua':     [{ label: 'Español Nicaragüense', value: 'Nicaraguan Spanish' }],
  // ── Portuguese-speaking ──
  'Portugal':      [{ label: 'Português Europeu', value: 'European Portuguese' }],
  'Brazil':        [{ label: 'Português Brasileiro', value: 'Brazilian Portuguese' }],
  'Angola':        [{ label: 'Português Angolano', value: 'Angolan Portuguese' }],
  'Mozambique':    [{ label: 'Português Moçambicano', value: 'Mozambican Portuguese' }],
  'Cape Verde':    [{ label: 'Português Cabo-Verdiano', value: 'Cape Verdean Portuguese' }],
  // ── German-speaking ──
  'Germany':       [{ label: 'Hochdeutsch', value: 'Standard German' }],
  'Austria':       [{ label: 'Österreichisches Deutsch', value: 'Austrian German' }],
  'Liechtenstein': [{ label: 'Deutsch', value: 'German' }],
  // ── Others ──
  'India':         [{ label: 'हिन्दी (Hindi)', value: 'Hindi' }, { label: 'Indian English', value: 'Indian English' }],
  'Pakistan':      [{ label: 'اردو (Urdu)', value: 'Urdu' }, { label: 'Pakistani English', value: 'Pakistani English' }],
  'Bangladesh':    [{ label: 'বাংলা (Bengali)', value: 'Bengali' }],
  'Nepal':         [{ label: 'नेपाली (Nepali)', value: 'Nepali' }, { label: 'हिन्दी', value: 'Hindi' }],
  'Sri Lanka':     [{ label: 'සිංහල (Sinhala)', value: 'Sinhala' }, { label: 'தமிழ் (Tamil)', value: 'Tamil' }],
  'Philippines':   [{ label: 'Filipino / Tagalog', value: 'Filipino' }, { label: 'Filipino English', value: 'Filipino English' }],
  'Singapore':     [{ label: 'Singaporean English', value: 'Singaporean English' }, { label: '中文', value: 'Mandarin Chinese' }, { label: 'Bahasa Melayu', value: 'Malay' }],
  'Malaysia':      [{ label: 'Bahasa Melayu', value: 'Malaysian Malay' }, { label: 'Malaysian English', value: 'Malaysian English' }],
  'Indonesia':     [{ label: 'Bahasa Indonesia', value: 'Indonesian' }],
  'Thailand':      [{ label: 'ภาษาไทย', value: 'Thai' }],
  'Vietnam':       [{ label: 'Tiếng Việt', value: 'Vietnamese' }],
  'Cambodia':      [{ label: 'ភាសាខ្មែរ (Khmer)', value: 'Khmer' }],
  'Myanmar':       [{ label: 'မြန်မာ (Burmese)', value: 'Burmese' }],
  'Laos':          [{ label: 'ພາສາລາວ (Lao)', value: 'Lao' }],
  'Turkey':        [{ label: 'Türkçe', value: 'Turkish' }],
  'Italy':         [{ label: 'Italiano', value: 'Italian' }],
  'Netherlands':   [{ label: 'Nederlands', value: 'Dutch' }],
  'Russia':        [{ label: 'Русский', value: 'Russian' }],
  'Ukraine':       [{ label: 'Українська', value: 'Ukrainian' }, { label: 'Русский', value: 'Russian' }],
  'Poland':        [{ label: 'Polski', value: 'Polish' }],
  'Romania':       [{ label: 'Română', value: 'Romanian' }],
  'Greece':        [{ label: 'Ελληνικά', value: 'Greek' }],
  'Sweden':        [{ label: 'Svenska', value: 'Swedish' }],
  'Norway':        [{ label: 'Norsk', value: 'Norwegian' }],
  'Denmark':       [{ label: 'Dansk', value: 'Danish' }],
  'Finland':       [{ label: 'Suomi', value: 'Finnish' }],
  'Iceland':       [{ label: 'Íslenska', value: 'Icelandic' }],
  'Czech Republic': [{ label: 'Čeština', value: 'Czech' }],
  'Hungary':       [{ label: 'Magyar', value: 'Hungarian' }],
  'Slovakia':      [{ label: 'Slovenčina', value: 'Slovak' }],
  'Slovenia':      [{ label: 'Slovenščina', value: 'Slovenian' }],
  'Croatia':       [{ label: 'Hrvatski', value: 'Croatian' }],
  'Serbia':        [{ label: 'Српски', value: 'Serbian' }],
  'Bulgaria':      [{ label: 'Български', value: 'Bulgarian' }],
  'Albania':       [{ label: 'Shqip', value: 'Albanian' }],
  'North Macedonia': [{ label: 'Македонски', value: 'Macedonian' }],
  'Montenegro':    [{ label: 'Crnogorski', value: 'Montenegrin' }],
  'Bosnia and Herzegovina': [{ label: 'Bosanski', value: 'Bosnian' }],
  'Moldova':       [{ label: 'Română', value: 'Romanian' }, { label: 'Русский', value: 'Russian' }],
  'Georgia':       [{ label: 'ქართული', value: 'Georgian' }],
  'Armenia':       [{ label: 'Հայերեն', value: 'Armenian' }],
  'Azerbaijan':    [{ label: 'Azərbaycanca', value: 'Azerbaijani' }],
  'Kazakhstan':    [{ label: 'Қазақ тілі', value: 'Kazakh' }, { label: 'Русский', value: 'Russian' }],
  'Uzbekistan':    [{ label: 'Oʻzbek tili', value: 'Uzbek' }],
  'Turkmenistan':  [{ label: 'Türkmen dili', value: 'Turkmen' }],
  'Kyrgyzstan':    [{ label: 'Кыргыз тили', value: 'Kyrgyz' }, { label: 'Русский', value: 'Russian' }],
  'Tajikistan':    [{ label: 'Тоҷикӣ', value: 'Tajik' }],
  'Japan':         [{ label: '日本語', value: 'Japanese' }],
  'South Korea':   [{ label: '한국어', value: 'Korean' }],
  'North Korea':   [{ label: '한국어', value: 'Korean' }],
  'China':         [{ label: '中文 (普通话)', value: 'Mandarin Chinese' }],
  'Taiwan':        [{ label: '中文 (國語)', value: 'Taiwanese Mandarin' }],
  'Mongolia':      [{ label: 'Монгол', value: 'Mongolian' }],
  'Iran':          [{ label: 'فارسی (Farsi)', value: 'Persian' }],
  'Afghanistan':   [{ label: 'دری (Dari)', value: 'Dari' }, { label: 'پښتو (Pashto)', value: 'Pashto' }],
  'Israel':        [{ label: 'עברית (Hebrew)', value: 'Hebrew' }, { label: 'العربية', value: 'Modern Standard Arabic' }],
  'Cyprus':        [{ label: 'Ελληνικά', value: 'Greek' }, { label: 'Türkçe', value: 'Turkish' }],
  'Malta':         [{ label: 'Malti', value: 'Maltese' }, { label: 'English', value: 'English' }],
  'Ethiopia':      [{ label: 'አማርኛ (Amharic)', value: 'Amharic' }],
  'Eritrea':       [{ label: 'ትግርኛ (Tigrinya)', value: 'Tigrinya' }, { label: 'العربية', value: 'Modern Standard Arabic' }],
  // ── Remaining countries with defaults ──
  'Fiji':          [{ label: 'Fijian English', value: 'Fijian English' }, { label: 'हिन्दी', value: 'Fiji Hindi' }],
  'Papua New Guinea': [{ label: 'Tok Pisin', value: 'Tok Pisin' }],
  'Maldives':      [{ label: 'ދިވެހި (Dhivehi)', value: 'Dhivehi' }],
  'Bhutan':        [{ label: 'རྫོང་ཁ (Dzongkha)', value: 'Dzongkha' }],
  'Brunei':        [{ label: 'Bahasa Melayu', value: 'Malay' }],
  'Suriname':      [{ label: 'Nederlands', value: 'Dutch' }],
  'Botswana':      [{ label: 'Setswana', value: 'Tswana' }],
  'Namibia':       [{ label: 'Namibian English', value: 'Namibian English' }],
  'Lesotho':       [{ label: 'Sesotho', value: 'Sesotho' }],
  'Eswatini':      [{ label: 'SiSwati', value: 'Swazi' }],
  'Malawi':        [{ label: 'Chichewa', value: 'Chichewa' }],
  'Zambia':        [{ label: 'Zambian English', value: 'Zambian English' }],
  'Zimbabwe':      [{ label: 'Zimbabwean English', value: 'Zimbabwean English' }],
  'Liberia':       [{ label: 'Liberian English', value: 'Liberian English' }],
  'Sierra Leone':  [{ label: 'Sierra Leonean English', value: 'Sierra Leonean English' }],
  'Gambia':        [{ label: 'Gambian English', value: 'Gambian English' }],
  'Belarus':       [{ label: 'Беларуская', value: 'Belarusian' }, { label: 'Русский', value: 'Russian' }],
  'Latvia':        [{ label: 'Latviešu', value: 'Latvian' }],
  'Lithuania':     [{ label: 'Lietuvių', value: 'Lithuanian' }],
  'Estonia':       [{ label: 'Eesti', value: 'Estonian' }],
  'Andorra':       [{ label: 'Català', value: 'Catalan' }, { label: 'Español', value: 'Spanish' }],
};

const ENGLISH_OPTION: DialectOption = { label: 'English', value: 'English' };

/** Get dialects/languages for a country. English always available. */
export function getDialectsForCountry(country: string): DialectOption[] {
  const local = COUNTRY_DIALECTS[country] || [];
  const hasEnglish = local.some(d => d.value.toLowerCase().includes('english'));
  return hasEnglish ? local : [...local, ENGLISH_OPTION];
}

/** Get default dialect for a country (first in list) */
export function getDefaultDialect(country: string): string {
  const dialects = getDialectsForCountry(country);
  return dialects[0]?.value || 'English';
}

// ── Currency display variants per ISO code ────────────────────────
// Each currency has all known display formats. First is the "default/native".
export const CURRENCY_DISPLAY: Record<string, CurrencyDisplayVariant[]> = {
  MAD: [
    { code: 'MAD', symbol: 'درهم مغربي', label: 'درهم مغربي' },
    { code: 'MAD', symbol: 'د.م', label: 'د.م' },
    { code: 'MAD', symbol: 'MAD', label: 'MAD' },
    { code: 'MAD', symbol: 'DH', label: 'DH' },
  ],
  USD: [
    { code: 'USD', symbol: '$', label: 'Dollar ($)' },
    { code: 'USD', symbol: 'USD', label: 'USD' },
    { code: 'USD', symbol: 'دولار', label: 'دولار أمريكي' },
  ],
  EUR: [
    { code: 'EUR', symbol: '€', label: 'Euro (€)' },
    { code: 'EUR', symbol: 'EUR', label: 'EUR' },
    { code: 'EUR', symbol: 'يورو', label: 'يورو' },
  ],
  GBP: [
    { code: 'GBP', symbol: '£', label: 'Pound (£)' },
    { code: 'GBP', symbol: 'GBP', label: 'GBP' },
    { code: 'GBP', symbol: 'جنيه إسترليني', label: 'جنيه إسترليني' },
  ],
  EGP: [
    { code: 'EGP', symbol: 'جنيه مصري', label: 'جنيه مصري' },
    { code: 'EGP', symbol: 'ج.م', label: 'ج.م' },
    { code: 'EGP', symbol: 'EGP', label: 'EGP' },
    { code: 'EGP', symbol: 'E£', label: 'E£' },
  ],
  SAR: [
    { code: 'SAR', symbol: 'ريال سعودي', label: 'ريال سعودي' },
    { code: 'SAR', symbol: 'ر.س', label: 'ر.س' },
    { code: 'SAR', symbol: 'SAR', label: 'SAR' },
    { code: 'SAR', symbol: 'SR', label: 'SR' },
  ],
  AED: [
    { code: 'AED', symbol: 'درهم إماراتي', label: 'درهم إماراتي' },
    { code: 'AED', symbol: 'د.إ', label: 'د.إ' },
    { code: 'AED', symbol: 'AED', label: 'AED' },
  ],
  QAR: [
    { code: 'QAR', symbol: 'ريال قطري', label: 'ريال قطري' },
    { code: 'QAR', symbol: 'ر.ق', label: 'ر.ق' },
    { code: 'QAR', symbol: 'QAR', label: 'QAR' },
  ],
  KWD: [
    { code: 'KWD', symbol: 'دينار كويتي', label: 'دينار كويتي' },
    { code: 'KWD', symbol: 'د.ك', label: 'د.ك' },
    { code: 'KWD', symbol: 'KWD', label: 'KWD' },
  ],
  BHD: [
    { code: 'BHD', symbol: 'دينار بحريني', label: 'دينار بحريني' },
    { code: 'BHD', symbol: 'د.ب', label: 'د.ب' },
    { code: 'BHD', symbol: 'BHD', label: 'BHD' },
  ],
  OMR: [
    { code: 'OMR', symbol: 'ريال عُماني', label: 'ريال عُماني' },
    { code: 'OMR', symbol: 'ر.ع', label: 'ر.ع' },
    { code: 'OMR', symbol: 'OMR', label: 'OMR' },
  ],
  JOD: [
    { code: 'JOD', symbol: 'دينار أردني', label: 'دينار أردني' },
    { code: 'JOD', symbol: 'د.أ', label: 'د.أ' },
    { code: 'JOD', symbol: 'JOD', label: 'JOD' },
  ],
  LBP: [
    { code: 'LBP', symbol: 'ليرة لبنانية', label: 'ليرة لبنانية' },
    { code: 'LBP', symbol: 'ل.ل', label: 'ل.ل' },
    { code: 'LBP', symbol: 'LBP', label: 'LBP' },
  ],
  IQD: [
    { code: 'IQD', symbol: 'دينار عراقي', label: 'دينار عراقي' },
    { code: 'IQD', symbol: 'د.ع', label: 'د.ع' },
    { code: 'IQD', symbol: 'IQD', label: 'IQD' },
  ],
  SYP: [
    { code: 'SYP', symbol: 'ليرة سورية', label: 'ليرة سورية' },
    { code: 'SYP', symbol: 'ل.س', label: 'ل.س' },
    { code: 'SYP', symbol: 'SYP', label: 'SYP' },
  ],
  LYD: [
    { code: 'LYD', symbol: 'دينار ليبي', label: 'دينار ليبي' },
    { code: 'LYD', symbol: 'د.ل', label: 'د.ل' },
    { code: 'LYD', symbol: 'LYD', label: 'LYD' },
  ],
  SDG: [
    { code: 'SDG', symbol: 'جنيه سوداني', label: 'جنيه سوداني' },
    { code: 'SDG', symbol: 'ج.س', label: 'ج.س' },
    { code: 'SDG', symbol: 'SDG', label: 'SDG' },
  ],
  YER: [
    { code: 'YER', symbol: 'ريال يمني', label: 'ريال يمني' },
    { code: 'YER', symbol: 'ر.ي', label: 'ر.ي' },
    { code: 'YER', symbol: 'YER', label: 'YER' },
  ],
  DZD: [
    { code: 'DZD', symbol: 'دينار جزائري', label: 'دينار جزائري' },
    { code: 'DZD', symbol: 'د.ج', label: 'د.ج' },
    { code: 'DZD', symbol: 'DA', label: 'DA' },
    { code: 'DZD', symbol: 'DZD', label: 'DZD' },
  ],
  TND: [
    { code: 'TND', symbol: 'دينار تونسي', label: 'دينار تونسي' },
    { code: 'TND', symbol: 'د.ت', label: 'د.ت' },
    { code: 'TND', symbol: 'DT', label: 'DT' },
    { code: 'TND', symbol: 'TND', label: 'TND' },
  ],
  MRU: [
    { code: 'MRU', symbol: 'أوقية موريتانية', label: 'أوقية موريتانية' },
    { code: 'MRU', symbol: 'أ.م', label: 'أ.م' },
    { code: 'MRU', symbol: 'MRU', label: 'MRU' },
  ],
  ILS: [
    { code: 'ILS', symbol: 'شيكل', label: 'شيكل' },
    { code: 'ILS', symbol: '₪', label: '₪' },
    { code: 'ILS', symbol: 'ILS', label: 'ILS' },
  ],
  JPY: [
    { code: 'JPY', symbol: '¥', label: '¥' },
    { code: 'JPY', symbol: '円', label: '円' },
    { code: 'JPY', symbol: 'JPY', label: 'JPY' },
  ],
  CAD: [
    { code: 'CAD', symbol: 'C$', label: 'C$' },
    { code: 'CAD', symbol: 'CAD', label: 'CAD' },
  ],
  AUD: [
    { code: 'AUD', symbol: 'A$', label: 'A$' },
    { code: 'AUD', symbol: 'AUD', label: 'AUD' },
  ],
  NZD: [
    { code: 'NZD', symbol: 'NZ$', label: 'NZ$' },
    { code: 'NZD', symbol: 'NZD', label: 'NZD' },
  ],
  BRL: [
    { code: 'BRL', symbol: 'R$', label: 'Real (R$)' },
    { code: 'BRL', symbol: 'BRL', label: 'BRL' },
  ],
  MXN: [
    { code: 'MXN', symbol: 'Peso', label: 'Peso Mexicano' },
    { code: 'MXN', symbol: '$', label: '$' },
    { code: 'MXN', symbol: 'MXN', label: 'MXN' },
  ],
  COP: [
    { code: 'COP', symbol: 'Peso', label: 'Peso Colombiano' },
    { code: 'COP', symbol: '$', label: '$' },
    { code: 'COP', symbol: 'COP', label: 'COP' },
  ],
  ARS: [
    { code: 'ARS', symbol: 'Peso', label: 'Peso Argentino' },
    { code: 'ARS', symbol: '$', label: '$' },
    { code: 'ARS', symbol: 'ARS', label: 'ARS' },
  ],
  CLP: [
    { code: 'CLP', symbol: 'Peso', label: 'Peso Chileno' },
    { code: 'CLP', symbol: '$', label: '$' },
    { code: 'CLP', symbol: 'CLP', label: 'CLP' },
  ],
  PEN: [
    { code: 'PEN', symbol: 'S/', label: 'Sol (S/)' },
    { code: 'PEN', symbol: 'PEN', label: 'PEN' },
  ],
  INR: [
    { code: 'INR', symbol: '₹', label: '₹' },
    { code: 'INR', symbol: 'रु', label: 'रुपया (रु)' },
    { code: 'INR', symbol: 'INR', label: 'INR' },
  ],
  PKR: [
    { code: 'PKR', symbol: 'روپیہ', label: 'روپیہ' },
    { code: 'PKR', symbol: '₨', label: '₨' },
    { code: 'PKR', symbol: 'PKR', label: 'PKR' },
  ],
  BDT: [
    { code: 'BDT', symbol: '৳', label: 'টাকা (৳)' },
    { code: 'BDT', symbol: 'BDT', label: 'BDT' },
  ],
  TRY: [
    { code: 'TRY', symbol: '₺', label: 'Türk Lirası (₺)' },
    { code: 'TRY', symbol: 'TL', label: 'TL' },
    { code: 'TRY', symbol: 'TRY', label: 'TRY' },
  ],
  KRW: [
    { code: 'KRW', symbol: '₩', label: '₩' },
    { code: 'KRW', symbol: '원', label: '원' },
    { code: 'KRW', symbol: 'KRW', label: 'KRW' },
  ],
  CNY: [
    { code: 'CNY', symbol: '¥', label: '¥' },
    { code: 'CNY', symbol: '元', label: '人民币 (元)' },
    { code: 'CNY', symbol: 'CNY', label: 'CNY' },
  ],
  TWD: [
    { code: 'TWD', symbol: 'NT$', label: 'NT$' },
    { code: 'TWD', symbol: 'TWD', label: 'TWD' },
  ],
  THB: [
    { code: 'THB', symbol: '฿', label: 'บาท (฿)' },
    { code: 'THB', symbol: 'THB', label: 'THB' },
  ],
  VND: [
    { code: 'VND', symbol: '₫', label: 'Đồng (₫)' },
    { code: 'VND', symbol: 'VND', label: 'VND' },
  ],
  IDR: [
    { code: 'IDR', symbol: 'Rp', label: 'Rupiah (Rp)' },
    { code: 'IDR', symbol: 'IDR', label: 'IDR' },
  ],
  MYR: [
    { code: 'MYR', symbol: 'RM', label: 'Ringgit (RM)' },
    { code: 'MYR', symbol: 'MYR', label: 'MYR' },
  ],
  PHP: [
    { code: 'PHP', symbol: '₱', label: 'Peso (₱)' },
    { code: 'PHP', symbol: 'PHP', label: 'PHP' },
  ],
  SGD: [
    { code: 'SGD', symbol: 'S$', label: 'S$' },
    { code: 'SGD', symbol: 'SGD', label: 'SGD' },
  ],
  IRR: [
    { code: 'IRR', symbol: 'ریال ایران', label: 'ریال ایران' },
    { code: 'IRR', symbol: 'ریال', label: 'ریال' },
    { code: 'IRR', symbol: 'IRR', label: 'IRR' },
  ],
  NGN: [
    { code: 'NGN', symbol: '₦', label: 'Naira (₦)' },
    { code: 'NGN', symbol: 'NGN', label: 'NGN' },
  ],
  GHS: [
    { code: 'GHS', symbol: 'GH₵', label: 'Cedi (GH₵)' },
    { code: 'GHS', symbol: 'GHS', label: 'GHS' },
  ],
  KES: [
    { code: 'KES', symbol: 'KSh', label: 'Shilling (KSh)' },
    { code: 'KES', symbol: 'KES', label: 'KES' },
  ],
  ZAR: [
    { code: 'ZAR', symbol: 'R', label: 'Rand (R)' },
    { code: 'ZAR', symbol: 'ZAR', label: 'ZAR' },
  ],
  CHF: [
    { code: 'CHF', symbol: 'CHF', label: 'CHF' },
    { code: 'CHF', symbol: 'Fr.', label: 'Franken (Fr.)' },
  ],
  SEK: [
    { code: 'SEK', symbol: 'kr', label: 'Krona (kr)' },
    { code: 'SEK', symbol: 'SEK', label: 'SEK' },
  ],
  NOK: [
    { code: 'NOK', symbol: 'kr', label: 'Krone (kr)' },
    { code: 'NOK', symbol: 'NOK', label: 'NOK' },
  ],
  DKK: [
    { code: 'DKK', symbol: 'kr', label: 'Krone (kr)' },
    { code: 'DKK', symbol: 'DKK', label: 'DKK' },
  ],
  PLN: [
    { code: 'PLN', symbol: 'zł', label: 'Złoty (zł)' },
    { code: 'PLN', symbol: 'PLN', label: 'PLN' },
  ],
  CZK: [
    { code: 'CZK', symbol: 'Kč', label: 'Koruna (Kč)' },
    { code: 'CZK', symbol: 'CZK', label: 'CZK' },
  ],
  HUF: [
    { code: 'HUF', symbol: 'Ft', label: 'Forint (Ft)' },
    { code: 'HUF', symbol: 'HUF', label: 'HUF' },
  ],
  RON: [
    { code: 'RON', symbol: 'lei', label: 'Leu (lei)' },
    { code: 'RON', symbol: 'RON', label: 'RON' },
  ],
  RUB: [
    { code: 'RUB', symbol: '₽', label: 'Рубль (₽)' },
    { code: 'RUB', symbol: 'RUB', label: 'RUB' },
  ],
  UAH: [
    { code: 'UAH', symbol: '₴', label: 'Гривня (₴)' },
    { code: 'UAH', symbol: 'UAH', label: 'UAH' },
  ],
  XOF: [
    { code: 'XOF', symbol: 'CFA', label: 'Franc CFA' },
    { code: 'XOF', symbol: 'FCFA', label: 'FCFA' },
    { code: 'XOF', symbol: 'XOF', label: 'XOF' },
  ],
  XAF: [
    { code: 'XAF', symbol: 'FCFA', label: 'Franc CFA (FCFA)' },
    { code: 'XAF', symbol: 'XAF', label: 'XAF' },
  ],
  SOS: [
    { code: 'SOS', symbol: 'Sh', label: 'Shilling (Sh)' },
    { code: 'SOS', symbol: 'SOS', label: 'SOS' },
  ],
  ETB: [
    { code: 'ETB', symbol: 'Br', label: 'Birr (Br)' },
    { code: 'ETB', symbol: 'ETB', label: 'ETB' },
  ],
  TZS: [
    { code: 'TZS', symbol: 'TSh', label: 'Shilling (TSh)' },
    { code: 'TZS', symbol: 'TZS', label: 'TZS' },
  ],
  UGX: [
    { code: 'UGX', symbol: 'USh', label: 'Shilling (USh)' },
    { code: 'UGX', symbol: 'UGX', label: 'UGX' },
  ],
  // ── Additional currencies from country-data ──
  AFN: [
    { code: 'AFN', symbol: '؋', label: 'Afghani (؋)' },
    { code: 'AFN', symbol: 'AFN', label: 'AFN' },
  ],
  ALL: [
    { code: 'ALL', symbol: 'Lek', label: 'Lek' },
    { code: 'ALL', symbol: 'ALL', label: 'ALL' },
  ],
  AOA: [
    { code: 'AOA', symbol: 'Kz', label: 'Kwanza (Kz)' },
    { code: 'AOA', symbol: 'AOA', label: 'AOA' },
  ],
  AMD: [
    { code: 'AMD', symbol: '֏', label: 'Dram (֏)' },
    { code: 'AMD', symbol: 'AMD', label: 'AMD' },
  ],
  AZN: [
    { code: 'AZN', symbol: '₼', label: 'Manat (₼)' },
    { code: 'AZN', symbol: 'AZN', label: 'AZN' },
  ],
  BSD: [
    { code: 'BSD', symbol: 'B$', label: 'B$' },
    { code: 'BSD', symbol: 'BSD', label: 'BSD' },
  ],
  BBD: [
    { code: 'BBD', symbol: 'Bds$', label: 'Bds$' },
    { code: 'BBD', symbol: 'BBD', label: 'BBD' },
  ],
  BYN: [
    { code: 'BYN', symbol: 'Br', label: 'Рубль (Br)' },
    { code: 'BYN', symbol: 'BYN', label: 'BYN' },
  ],
  BZD: [
    { code: 'BZD', symbol: 'BZ$', label: 'BZ$' },
    { code: 'BZD', symbol: 'BZD', label: 'BZD' },
  ],
  BTN: [
    { code: 'BTN', symbol: 'Nu.', label: 'Ngultrum (Nu.)' },
    { code: 'BTN', symbol: 'BTN', label: 'BTN' },
  ],
  BOB: [
    { code: 'BOB', symbol: 'Bs.', label: 'Boliviano (Bs.)' },
    { code: 'BOB', symbol: 'BOB', label: 'BOB' },
  ],
  BAM: [
    { code: 'BAM', symbol: 'KM', label: 'Marka (KM)' },
    { code: 'BAM', symbol: 'BAM', label: 'BAM' },
  ],
  BWP: [
    { code: 'BWP', symbol: 'P', label: 'Pula (P)' },
    { code: 'BWP', symbol: 'BWP', label: 'BWP' },
  ],
  BND: [
    { code: 'BND', symbol: 'B$', label: 'B$' },
    { code: 'BND', symbol: 'BND', label: 'BND' },
  ],
  BGN: [
    { code: 'BGN', symbol: 'лв', label: 'Лев (лв)' },
    { code: 'BGN', symbol: 'BGN', label: 'BGN' },
  ],
  BIF: [
    { code: 'BIF', symbol: 'FBu', label: 'Franc (FBu)' },
    { code: 'BIF', symbol: 'BIF', label: 'BIF' },
  ],
  KHR: [
    { code: 'KHR', symbol: '៛', label: 'Riel (៛)' },
    { code: 'KHR', symbol: 'KHR', label: 'KHR' },
  ],
  CVE: [
    { code: 'CVE', symbol: 'Esc', label: 'Escudo (Esc)' },
    { code: 'CVE', symbol: 'CVE', label: 'CVE' },
  ],
  CDF: [
    { code: 'CDF', symbol: 'FC', label: 'Franc (FC)' },
    { code: 'CDF', symbol: 'CDF', label: 'CDF' },
  ],
  CRC: [
    { code: 'CRC', symbol: '₡', label: 'Colón (₡)' },
    { code: 'CRC', symbol: 'CRC', label: 'CRC' },
  ],
  CUP: [
    { code: 'CUP', symbol: '₱', label: 'Peso (₱)' },
    { code: 'CUP', symbol: 'CUP', label: 'CUP' },
  ],
  DJF: [
    { code: 'DJF', symbol: 'Fdj', label: 'Franc (Fdj)' },
    { code: 'DJF', symbol: 'DJF', label: 'DJF' },
  ],
  DOP: [
    { code: 'DOP', symbol: 'RD$', label: 'Peso (RD$)' },
    { code: 'DOP', symbol: 'DOP', label: 'DOP' },
  ],
  ERN: [
    { code: 'ERN', symbol: 'Nfk', label: 'Nakfa (Nfk)' },
    { code: 'ERN', symbol: 'ERN', label: 'ERN' },
  ],
  SZL: [
    { code: 'SZL', symbol: 'E', label: 'Lilangeni (E)' },
    { code: 'SZL', symbol: 'SZL', label: 'SZL' },
  ],
  FJD: [
    { code: 'FJD', symbol: 'FJ$', label: 'FJ$' },
    { code: 'FJD', symbol: 'FJD', label: 'FJD' },
  ],
  GMD: [
    { code: 'GMD', symbol: 'D', label: 'Dalasi (D)' },
    { code: 'GMD', symbol: 'GMD', label: 'GMD' },
  ],
  GEL: [
    { code: 'GEL', symbol: '₾', label: 'Lari (₾)' },
    { code: 'GEL', symbol: 'GEL', label: 'GEL' },
  ],
  GTQ: [
    { code: 'GTQ', symbol: 'Q', label: 'Quetzal (Q)' },
    { code: 'GTQ', symbol: 'GTQ', label: 'GTQ' },
  ],
  GNF: [
    { code: 'GNF', symbol: 'FG', label: 'Franc (FG)' },
    { code: 'GNF', symbol: 'GNF', label: 'GNF' },
  ],
  GYD: [
    { code: 'GYD', symbol: 'G$', label: 'G$' },
    { code: 'GYD', symbol: 'GYD', label: 'GYD' },
  ],
  HTG: [
    { code: 'HTG', symbol: 'G', label: 'Gourde (G)' },
    { code: 'HTG', symbol: 'HTG', label: 'HTG' },
  ],
  HNL: [
    { code: 'HNL', symbol: 'L', label: 'Lempira (L)' },
    { code: 'HNL', symbol: 'HNL', label: 'HNL' },
  ],
  ISK: [
    { code: 'ISK', symbol: 'kr', label: 'Króna (kr)' },
    { code: 'ISK', symbol: 'ISK', label: 'ISK' },
  ],
  JMD: [
    { code: 'JMD', symbol: 'J$', label: 'J$' },
    { code: 'JMD', symbol: 'JMD', label: 'JMD' },
  ],
  KZT: [
    { code: 'KZT', symbol: '₸', label: 'Тенге (₸)' },
    { code: 'KZT', symbol: 'KZT', label: 'KZT' },
  ],
  KGS: [
    { code: 'KGS', symbol: 'сом', label: 'Сом' },
    { code: 'KGS', symbol: 'KGS', label: 'KGS' },
  ],
  LAK: [
    { code: 'LAK', symbol: '₭', label: 'Kip (₭)' },
    { code: 'LAK', symbol: 'LAK', label: 'LAK' },
  ],
  LSL: [
    { code: 'LSL', symbol: 'L', label: 'Loti (L)' },
    { code: 'LSL', symbol: 'LSL', label: 'LSL' },
  ],
  LRD: [
    { code: 'LRD', symbol: 'L$', label: 'L$' },
    { code: 'LRD', symbol: 'LRD', label: 'LRD' },
  ],
  MGA: [
    { code: 'MGA', symbol: 'Ar', label: 'Ariary (Ar)' },
    { code: 'MGA', symbol: 'MGA', label: 'MGA' },
  ],
  MWK: [
    { code: 'MWK', symbol: 'MK', label: 'Kwacha (MK)' },
    { code: 'MWK', symbol: 'MWK', label: 'MWK' },
  ],
  MVR: [
    { code: 'MVR', symbol: 'Rf', label: 'Rufiyaa (Rf)' },
    { code: 'MVR', symbol: 'MVR', label: 'MVR' },
  ],
  MUR: [
    { code: 'MUR', symbol: '₨', label: 'Roupie (₨)' },
    { code: 'MUR', symbol: 'MUR', label: 'MUR' },
  ],
  MDL: [
    { code: 'MDL', symbol: 'L', label: 'Leu (L)' },
    { code: 'MDL', symbol: 'MDL', label: 'MDL' },
  ],
  MNT: [
    { code: 'MNT', symbol: '₮', label: 'Тугрик (₮)' },
    { code: 'MNT', symbol: 'MNT', label: 'MNT' },
  ],
  MZN: [
    { code: 'MZN', symbol: 'MT', label: 'Metical (MT)' },
    { code: 'MZN', symbol: 'MZN', label: 'MZN' },
  ],
  MMK: [
    { code: 'MMK', symbol: 'K', label: 'Kyat (K)' },
    { code: 'MMK', symbol: 'MMK', label: 'MMK' },
  ],
  NAD: [
    { code: 'NAD', symbol: 'N$', label: 'N$' },
    { code: 'NAD', symbol: 'NAD', label: 'NAD' },
  ],
  NPR: [
    { code: 'NPR', symbol: 'रु', label: 'रुपैयाँ (रु)' },
    { code: 'NPR', symbol: 'NPR', label: 'NPR' },
  ],
  NIO: [
    { code: 'NIO', symbol: 'C$', label: 'Córdoba (C$)' },
    { code: 'NIO', symbol: 'NIO', label: 'NIO' },
  ],
  KPW: [
    { code: 'KPW', symbol: '₩', label: '₩' },
    { code: 'KPW', symbol: 'KPW', label: 'KPW' },
  ],
  MKD: [
    { code: 'MKD', symbol: 'ден', label: 'Денар (ден)' },
    { code: 'MKD', symbol: 'MKD', label: 'MKD' },
  ],
  PAB: [
    { code: 'PAB', symbol: 'B/.', label: 'Balboa (B/.)' },
    { code: 'PAB', symbol: 'PAB', label: 'PAB' },
  ],
  PGK: [
    { code: 'PGK', symbol: 'K', label: 'Kina (K)' },
    { code: 'PGK', symbol: 'PGK', label: 'PGK' },
  ],
  PYG: [
    { code: 'PYG', symbol: '₲', label: 'Guaraní (₲)' },
    { code: 'PYG', symbol: 'PYG', label: 'PYG' },
  ],
  RSD: [
    { code: 'RSD', symbol: 'дин.', label: 'Динар (дин.)' },
    { code: 'RSD', symbol: 'RSD', label: 'RSD' },
  ],
  SLE: [
    { code: 'SLE', symbol: 'Le', label: 'Leone (Le)' },
    { code: 'SLE', symbol: 'SLE', label: 'SLE' },
  ],
  LKR: [
    { code: 'LKR', symbol: 'Rs', label: 'Rupee (Rs)' },
    { code: 'LKR', symbol: 'LKR', label: 'LKR' },
  ],
  SSP: [
    { code: 'SSP', symbol: '£', label: 'Pound (£)' },
    { code: 'SSP', symbol: 'SSP', label: 'SSP' },
  ],
  SRD: [
    { code: 'SRD', symbol: 'Sr$', label: 'Sr$' },
    { code: 'SRD', symbol: 'SRD', label: 'SRD' },
  ],
  TJS: [
    { code: 'TJS', symbol: 'SM', label: 'Somoni (SM)' },
    { code: 'TJS', symbol: 'TJS', label: 'TJS' },
  ],
  TMT: [
    { code: 'TMT', symbol: 'T', label: 'Manat (T)' },
    { code: 'TMT', symbol: 'TMT', label: 'TMT' },
  ],
  TTD: [
    { code: 'TTD', symbol: 'TT$', label: 'TT$' },
    { code: 'TTD', symbol: 'TTD', label: 'TTD' },
  ],
  UYU: [
    { code: 'UYU', symbol: '$U', label: 'Peso ($U)' },
    { code: 'UYU', symbol: 'UYU', label: 'UYU' },
  ],
  UZS: [
    { code: 'UZS', symbol: 'сўм', label: 'Сўм' },
    { code: 'UZS', symbol: 'UZS', label: 'UZS' },
  ],
  VES: [
    { code: 'VES', symbol: 'Bs.S', label: 'Bolívar (Bs.S)' },
    { code: 'VES', symbol: 'VES', label: 'VES' },
  ],
  ZMW: [
    { code: 'ZMW', symbol: 'ZK', label: 'Kwacha (ZK)' },
    { code: 'ZMW', symbol: 'ZMW', label: 'ZMW' },
  ],
  ZWL: [
    { code: 'ZWL', symbol: 'Z$', label: 'Z$' },
    { code: 'ZWL', symbol: 'ZWL', label: 'ZWL' },
  ],
  KMF: [
    { code: 'KMF', symbol: 'CF', label: 'Franc (CF)' },
    { code: 'KMF', symbol: 'KMF', label: 'KMF' },
  ],
  RWF: [
    { code: 'RWF', symbol: 'FRw', label: 'Franc (FRw)' },
    { code: 'RWF', symbol: 'RWF', label: 'RWF' },
  ],
};

// Fallback: generate a simple entry for unknown currencies
function getFallbackCurrencyDisplay(code: string): CurrencyDisplayVariant[] {
  return [{ code, symbol: code, label: code }];
}

/** Get currency display variants for a given ISO code */
export function getCurrencyVariants(currencyCode: string): CurrencyDisplayVariant[] {
  return CURRENCY_DISPLAY[currencyCode] || getFallbackCurrencyDisplay(currencyCode);
}

/** Get the native/default symbol for a currency */
export function getCurrencySymbol(currencyCode: string): string {
  const variants = CURRENCY_DISPLAY[currencyCode];
  return variants?.[0]?.symbol || currencyCode;
}

/** Derive the base language family from a dialect value (for prompt langKey) */
export function getLanguageFromDialect(dialect: string): string {
  const d = dialect.toLowerCase();
  if (d.includes('darija') || d.includes('arabic') || d === 'modern standard arabic') return 'Arabic';
  if (d.includes('french')) return 'French';
  if (d.includes('english')) return 'English';
  if (d.includes('spanish')) return 'Spanish';
  if (d.includes('portuguese')) return 'Portuguese';
  if (d.includes('german') || d.includes('deutsch') || d.includes('schweizer')) return 'German';
  if (d.includes('dutch')) return 'Dutch';
  if (d.includes('turkish')) return 'Turkish';
  if (d.includes('italian')) return 'Italian';
  if (d.includes('russian')) return 'Russian';
  if (d.includes('japanese')) return 'Japanese';
  if (d.includes('korean')) return 'Korean';
  if (d.includes('thai')) return 'Thai';
  if (d.includes('vietnamese')) return 'Vietnamese';
  if (d.includes('indonesian')) return 'Indonesian';
  if (d.includes('malay')) return 'Malay';
  if (d.includes('polish')) return 'Polish';
  if (d.includes('romanian')) return 'Romanian';
  if (d.includes('greek')) return 'Greek';
  if (d.includes('swedish')) return 'Swedish';
  if (d.includes('norwegian')) return 'Norwegian';
  if (d.includes('danish')) return 'Danish';
  if (d.includes('finnish')) return 'Finnish';
  if (d.includes('czech')) return 'Czech';
  if (d.includes('hungarian')) return 'Hungarian';
  if (d.includes('hindi')) return 'Hindi';
  if (d.includes('urdu')) return 'Urdu';
  if (d.includes('chinese') || d.includes('mandarin')) return 'Chinese';
  if (d.includes('bengali')) return 'Bengali';
  if (d.includes('sinhala')) return 'Sinhala';
  if (d.includes('persian') || d.includes('farsi') || d.includes('dari')) return 'Persian';
  if (d.includes('hebrew')) return 'Hebrew';
  if (d.includes('swahili')) return 'Swahili';
  if (d.includes('amharic')) return 'Amharic';
  if (d.includes('somali')) return 'Somali';
  if (d.includes('filipino') || d.includes('tagalog')) return 'Filipino';
  if (d.includes('ukrainian')) return 'Ukrainian';
  if (d.includes('khmer')) return 'Khmer';
  if (d.includes('burmese')) return 'Burmese';
  if (d.includes('lao')) return 'Lao';
  if (d.includes('nepali')) return 'Nepali';
  if (d.includes('tamil')) return 'Tamil';
  if (d.includes('georgian')) return 'Georgian';
  if (d.includes('armenian')) return 'Armenian';
  if (d.includes('azerbaijani')) return 'Azerbaijani';
  if (d.includes('albanian')) return 'Albanian';
  if (d.includes('serbian')) return 'Serbian';
  if (d.includes('croatian')) return 'Croatian';
  if (d.includes('bosnian')) return 'Bosnian';
  if (d.includes('bulgarian')) return 'Bulgarian';
  if (d.includes('slovak')) return 'Slovak';
  if (d.includes('slovenian')) return 'Slovenian';
  return dialect;
}

/** Check if a dialect/language is RTL */
export function isDialectRTL(dialect: string): boolean {
  const d = dialect.toLowerCase();
  return d.includes('arabic') || d.includes('darija') || d.includes('hebrew') 
    || d.includes('persian') || d.includes('farsi') || d.includes('dari') 
    || d.includes('urdu') || d.includes('pashto') || d.includes('dhivehi');
}

/** Get the best currency symbol for a dialect context */
export function getCurrencyForDialect(currencyCode: string, dialect: string): string {
  const lang = getLanguageFromDialect(dialect);
  const variants = CURRENCY_DISPLAY[currencyCode];
  if (!variants) return currencyCode;
  
  // For Arabic dialects, prefer Arabic symbol
  if (lang === 'Arabic' || lang === 'Persian' || lang === 'Urdu') {
    return variants[0]?.symbol || currencyCode; // First is always the native/Arabic one
  }
  // For Latin-script languages, prefer symbol variant
  const symbolVariant = variants.find(v => v.symbol !== v.code && !v.symbol.match(/[\u0600-\u06FF\u0750-\u077F]/));
  return symbolVariant?.symbol || variants[0]?.symbol || currencyCode;
}
