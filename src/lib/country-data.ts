// Complete world countries data with currencies and languages
// Countries are sorted A-Z by English name, Morocco is default

export interface CountryData {
  name: string;
  nameAr: string;
  currencies: string[]; // first is primary
  languages: string[]; // spoken languages available for LP
}

// USD and EUR are global and always appended
export const GLOBAL_CURRENCIES = ['USD', 'EUR'];

// English is always available
export const GLOBAL_LANGUAGES = ['English'];

export const COUNTRY_DATA: CountryData[] = [
  { name: 'Afghanistan', nameAr: 'أفغانستان', currencies: ['AFN'], languages: ['Arabic', 'Hindi'] },
  { name: 'Albania', nameAr: 'ألبانيا', currencies: ['ALL'], languages: ['Italian'] },
  { name: 'Algeria', nameAr: 'الجزائر', currencies: ['DZD'], languages: ['Arabic', 'Arabic (Darija)', 'French'] },
  { name: 'Andorra', nameAr: 'أندورا', currencies: ['EUR'], languages: ['Spanish', 'French'] },
  { name: 'Angola', nameAr: 'أنغولا', currencies: ['AOA'], languages: ['Portuguese'] },
  { name: 'Argentina', nameAr: 'الأرجنتين', currencies: ['ARS'], languages: ['Spanish'] },
  { name: 'Armenia', nameAr: 'أرمينيا', currencies: ['AMD'], languages: [] },
  { name: 'Australia', nameAr: 'أستراليا', currencies: ['AUD'], languages: [] },
  { name: 'Austria', nameAr: 'النمسا', currencies: ['EUR'], languages: ['German'] },
  { name: 'Azerbaijan', nameAr: 'أذربيجان', currencies: ['AZN'], languages: ['Turkish'] },
  { name: 'Bahamas', nameAr: 'الباهاما', currencies: ['BSD'], languages: [] },
  { name: 'Bahrain', nameAr: 'البحرين', currencies: ['BHD'], languages: ['Arabic'] },
  { name: 'Bangladesh', nameAr: 'بنغلاديش', currencies: ['BDT'], languages: ['Hindi'] },
  { name: 'Barbados', nameAr: 'بربادوس', currencies: ['BBD'], languages: [] },
  { name: 'Belarus', nameAr: 'بيلاروسيا', currencies: ['BYN'], languages: [] },
  { name: 'Belgium', nameAr: 'بلجيكا', currencies: ['EUR'], languages: ['French', 'Dutch', 'German'] },
  { name: 'Belize', nameAr: 'بليز', currencies: ['BZD'], languages: ['Spanish'] },
  { name: 'Benin', nameAr: 'بنين', currencies: ['XOF'], languages: ['French'] },
  { name: 'Bhutan', nameAr: 'بوتان', currencies: ['BTN'], languages: [] },
  { name: 'Bolivia', nameAr: 'بوليفيا', currencies: ['BOB'], languages: ['Spanish'] },
  { name: 'Bosnia and Herzegovina', nameAr: 'البوسنة والهرسك', currencies: ['BAM'], languages: [] },
  { name: 'Botswana', nameAr: 'بوتسوانا', currencies: ['BWP'], languages: [] },
  { name: 'Brazil', nameAr: 'البرازيل', currencies: ['BRL'], languages: ['Portuguese'] },
  { name: 'Brunei', nameAr: 'بروناي', currencies: ['BND'], languages: [] },
  { name: 'Bulgaria', nameAr: 'بلغاريا', currencies: ['BGN'], languages: [] },
  { name: 'Burkina Faso', nameAr: 'بوركينا فاسو', currencies: ['XOF'], languages: ['French'] },
  { name: 'Burundi', nameAr: 'بوروندي', currencies: ['BIF'], languages: ['French'] },
  { name: 'Cambodia', nameAr: 'كمبوديا', currencies: ['KHR'], languages: [] },
  { name: 'Cameroon', nameAr: 'الكاميرون', currencies: ['XAF'], languages: ['French'] },
  { name: 'Canada', nameAr: 'كندا', currencies: ['CAD'], languages: ['French'] },
  { name: 'Cape Verde', nameAr: 'الرأس الأخضر', currencies: ['CVE'], languages: ['Portuguese'] },
  { name: 'Central African Republic', nameAr: 'جمهورية أفريقيا الوسطى', currencies: ['XAF'], languages: ['French'] },
  { name: 'Chad', nameAr: 'تشاد', currencies: ['XAF'], languages: ['French', 'Arabic'] },
  { name: 'Chile', nameAr: 'تشيلي', currencies: ['CLP'], languages: ['Spanish'] },
  { name: 'China', nameAr: 'الصين', currencies: ['CNY'], languages: [] },
  { name: 'Colombia', nameAr: 'كولومبيا', currencies: ['COP'], languages: ['Spanish'] },
  { name: 'Comoros', nameAr: 'جزر القمر', currencies: ['KMF'], languages: ['Arabic', 'French'] },
  { name: 'Congo (DRC)', nameAr: 'الكونغو الديمقراطية', currencies: ['CDF'], languages: ['French'] },
  { name: 'Congo (Republic)', nameAr: 'جمهورية الكونغو', currencies: ['XAF'], languages: ['French'] },
  { name: 'Costa Rica', nameAr: 'كوستاريكا', currencies: ['CRC'], languages: ['Spanish'] },
  { name: 'Croatia', nameAr: 'كرواتيا', currencies: ['EUR'], languages: [] },
  { name: 'Cuba', nameAr: 'كوبا', currencies: ['CUP'], languages: ['Spanish'] },
  { name: 'Cyprus', nameAr: 'قبرص', currencies: ['EUR'], languages: ['Turkish'] },
  { name: 'Czech Republic', nameAr: 'التشيك', currencies: ['CZK'], languages: [] },
  { name: 'Denmark', nameAr: 'الدنمارك', currencies: ['DKK'], languages: [] },
  { name: 'Djibouti', nameAr: 'جيبوتي', currencies: ['DJF'], languages: ['Arabic', 'French'] },
  { name: 'Dominican Republic', nameAr: 'جمهورية الدومينيكان', currencies: ['DOP'], languages: ['Spanish'] },
  { name: 'Ecuador', nameAr: 'الإكوادور', currencies: ['USD'], languages: ['Spanish'] },
  { name: 'Egypt', nameAr: 'مصر', currencies: ['EGP'], languages: ['Arabic'] },
  { name: 'El Salvador', nameAr: 'السلفادور', currencies: ['USD'], languages: ['Spanish'] },
  { name: 'Equatorial Guinea', nameAr: 'غينيا الاستوائية', currencies: ['XAF'], languages: ['Spanish', 'French'] },
  { name: 'Eritrea', nameAr: 'إريتريا', currencies: ['ERN'], languages: ['Arabic'] },
  { name: 'Estonia', nameAr: 'إستونيا', currencies: ['EUR'], languages: [] },
  { name: 'Eswatini', nameAr: 'إسواتيني', currencies: ['SZL'], languages: [] },
  { name: 'Ethiopia', nameAr: 'إثيوبيا', currencies: ['ETB'], languages: [] },
  { name: 'Fiji', nameAr: 'فيجي', currencies: ['FJD'], languages: ['Hindi'] },
  { name: 'Finland', nameAr: 'فنلندا', currencies: ['EUR'], languages: [] },
  { name: 'France', nameAr: 'فرنسا', currencies: ['EUR'], languages: ['French'] },
  { name: 'Gabon', nameAr: 'الغابون', currencies: ['XAF'], languages: ['French'] },
  { name: 'Gambia', nameAr: 'غامبيا', currencies: ['GMD'], languages: [] },
  { name: 'Georgia', nameAr: 'جورجيا', currencies: ['GEL'], languages: [] },
  { name: 'Germany', nameAr: 'ألمانيا', currencies: ['EUR'], languages: ['German'] },
  { name: 'Ghana', nameAr: 'غانا', currencies: ['GHS'], languages: [] },
  { name: 'Greece', nameAr: 'اليونان', currencies: ['EUR'], languages: [] },
  { name: 'Guatemala', nameAr: 'غواتيمالا', currencies: ['GTQ'], languages: ['Spanish'] },
  { name: 'Guinea', nameAr: 'غينيا', currencies: ['GNF'], languages: ['French'] },
  { name: 'Guinea-Bissau', nameAr: 'غينيا بيساو', currencies: ['XOF'], languages: ['Portuguese'] },
  { name: 'Guyana', nameAr: 'غيانا', currencies: ['GYD'], languages: [] },
  { name: 'Haiti', nameAr: 'هايتي', currencies: ['HTG'], languages: ['French'] },
  { name: 'Honduras', nameAr: 'هندوراس', currencies: ['HNL'], languages: ['Spanish'] },
  { name: 'Hungary', nameAr: 'المجر', currencies: ['HUF'], languages: [] },
  { name: 'Iceland', nameAr: 'آيسلندا', currencies: ['ISK'], languages: [] },
  { name: 'India', nameAr: 'الهند', currencies: ['INR'], languages: ['Hindi'] },
  { name: 'Indonesia', nameAr: 'إندونيسيا', currencies: ['IDR'], languages: [] },
  { name: 'Iran', nameAr: 'إيران', currencies: ['IRR'], languages: ['Arabic'] },
  { name: 'Iraq', nameAr: 'العراق', currencies: ['IQD'], languages: ['Arabic'] },
  { name: 'Ireland', nameAr: 'أيرلندا', currencies: ['EUR'], languages: [] },
  { name: 'Israel', nameAr: 'إسرائيل', currencies: ['ILS'], languages: ['Arabic'] },
  { name: 'Italy', nameAr: 'إيطاليا', currencies: ['EUR'], languages: ['Italian'] },
  { name: 'Ivory Coast', nameAr: 'ساحل العاج', currencies: ['XOF'], languages: ['French'] },
  { name: 'Jamaica', nameAr: 'جامايكا', currencies: ['JMD'], languages: [] },
  { name: 'Japan', nameAr: 'اليابان', currencies: ['JPY'], languages: ['Japanese'] },
  { name: 'Jordan', nameAr: 'الأردن', currencies: ['JOD'], languages: ['Arabic'] },
  { name: 'Kazakhstan', nameAr: 'كازاخستان', currencies: ['KZT'], languages: [] },
  { name: 'Kenya', nameAr: 'كينيا', currencies: ['KES'], languages: [] },
  { name: 'Kuwait', nameAr: 'الكويت', currencies: ['KWD'], languages: ['Arabic'] },
  { name: 'Kyrgyzstan', nameAr: 'قيرغيزستان', currencies: ['KGS'], languages: [] },
  { name: 'Laos', nameAr: 'لاوس', currencies: ['LAK'], languages: [] },
  { name: 'Latvia', nameAr: 'لاتفيا', currencies: ['EUR'], languages: [] },
  { name: 'Lebanon', nameAr: 'لبنان', currencies: ['LBP'], languages: ['Arabic', 'French'] },
  { name: 'Lesotho', nameAr: 'ليسوتو', currencies: ['LSL'], languages: [] },
  { name: 'Liberia', nameAr: 'ليبيريا', currencies: ['LRD'], languages: [] },
  { name: 'Libya', nameAr: 'ليبيا', currencies: ['LYD'], languages: ['Arabic'] },
  { name: 'Liechtenstein', nameAr: 'ليختنشتاين', currencies: ['CHF'], languages: ['German'] },
  { name: 'Lithuania', nameAr: 'ليتوانيا', currencies: ['EUR'], languages: [] },
  { name: 'Luxembourg', nameAr: 'لوكسمبورغ', currencies: ['EUR'], languages: ['French', 'German'] },
  { name: 'Madagascar', nameAr: 'مدغشقر', currencies: ['MGA'], languages: ['French'] },
  { name: 'Malawi', nameAr: 'مالاوي', currencies: ['MWK'], languages: [] },
  { name: 'Malaysia', nameAr: 'ماليزيا', currencies: ['MYR'], languages: [] },
  { name: 'Maldives', nameAr: 'المالديف', currencies: ['MVR'], languages: [] },
  { name: 'Mali', nameAr: 'مالي', currencies: ['XOF'], languages: ['French'] },
  { name: 'Malta', nameAr: 'مالطا', currencies: ['EUR'], languages: ['Italian'] },
  { name: 'Mauritania', nameAr: 'موريتانيا', currencies: ['MRU'], languages: ['Arabic', 'French'] },
  { name: 'Mauritius', nameAr: 'موريشيوس', currencies: ['MUR'], languages: ['French'] },
  { name: 'Mexico', nameAr: 'المكسيك', currencies: ['MXN'], languages: ['Spanish'] },
  { name: 'Moldova', nameAr: 'مولدوفا', currencies: ['MDL'], languages: [] },
  { name: 'Monaco', nameAr: 'موناكو', currencies: ['EUR'], languages: ['French'] },
  { name: 'Mongolia', nameAr: 'منغوليا', currencies: ['MNT'], languages: [] },
  { name: 'Montenegro', nameAr: 'الجبل الأسود', currencies: ['EUR'], languages: [] },
  { name: 'Morocco', nameAr: 'المغرب', currencies: ['MAD'], languages: ['Arabic (Darija)', 'Arabic', 'French'] },
  { name: 'Mozambique', nameAr: 'موزمبيق', currencies: ['MZN'], languages: ['Portuguese'] },
  { name: 'Myanmar', nameAr: 'ميانمار', currencies: ['MMK'], languages: [] },
  { name: 'Namibia', nameAr: 'ناميبيا', currencies: ['NAD'], languages: [] },
  { name: 'Nepal', nameAr: 'نيبال', currencies: ['NPR'], languages: ['Hindi'] },
  { name: 'Netherlands', nameAr: 'هولندا', currencies: ['EUR'], languages: ['Dutch'] },
  { name: 'New Zealand', nameAr: 'نيوزيلندا', currencies: ['NZD'], languages: [] },
  { name: 'Nicaragua', nameAr: 'نيكاراغوا', currencies: ['NIO'], languages: ['Spanish'] },
  { name: 'Niger', nameAr: 'النيجر', currencies: ['XOF'], languages: ['French'] },
  { name: 'Nigeria', nameAr: 'نيجيريا', currencies: ['NGN'], languages: [] },
  { name: 'North Korea', nameAr: 'كوريا الشمالية', currencies: ['KPW'], languages: ['Korean'] },
  { name: 'North Macedonia', nameAr: 'مقدونيا الشمالية', currencies: ['MKD'], languages: [] },
  { name: 'Norway', nameAr: 'النرويج', currencies: ['NOK'], languages: [] },
  { name: 'Oman', nameAr: 'عُمان', currencies: ['OMR'], languages: ['Arabic'] },
  { name: 'Pakistan', nameAr: 'باكستان', currencies: ['PKR'], languages: ['Arabic', 'Hindi'] },
  { name: 'Palestine', nameAr: 'فلسطين', currencies: ['ILS'], languages: ['Arabic'] },
  { name: 'Panama', nameAr: 'بنما', currencies: ['PAB', 'USD'], languages: ['Spanish'] },
  { name: 'Papua New Guinea', nameAr: 'بابوا غينيا الجديدة', currencies: ['PGK'], languages: [] },
  { name: 'Paraguay', nameAr: 'باراغواي', currencies: ['PYG'], languages: ['Spanish'] },
  { name: 'Peru', nameAr: 'بيرو', currencies: ['PEN'], languages: ['Spanish'] },
  { name: 'Philippines', nameAr: 'الفلبين', currencies: ['PHP'], languages: [] },
  { name: 'Poland', nameAr: 'بولندا', currencies: ['PLN'], languages: [] },
  { name: 'Portugal', nameAr: 'البرتغال', currencies: ['EUR'], languages: ['Portuguese'] },
  { name: 'Qatar', nameAr: 'قطر', currencies: ['QAR'], languages: ['Arabic'] },
  { name: 'Romania', nameAr: 'رومانيا', currencies: ['RON'], languages: [] },
  { name: 'Russia', nameAr: 'روسيا', currencies: ['RUB'], languages: [] },
  { name: 'Rwanda', nameAr: 'رواندا', currencies: ['RWF'], languages: ['French'] },
  { name: 'Saudi Arabia', nameAr: 'المملكة العربية السعودية', currencies: ['SAR'], languages: ['Arabic'] },
  { name: 'Senegal', nameAr: 'السنغال', currencies: ['XOF'], languages: ['French'] },
  { name: 'Serbia', nameAr: 'صربيا', currencies: ['RSD'], languages: [] },
  { name: 'Sierra Leone', nameAr: 'سيراليون', currencies: ['SLE'], languages: [] },
  { name: 'Singapore', nameAr: 'سنغافورة', currencies: ['SGD'], languages: [] },
  { name: 'Slovakia', nameAr: 'سلوفاكيا', currencies: ['EUR'], languages: [] },
  { name: 'Slovenia', nameAr: 'سلوفينيا', currencies: ['EUR'], languages: [] },
  { name: 'Somalia', nameAr: 'الصومال', currencies: ['SOS'], languages: ['Arabic'] },
  { name: 'South Africa', nameAr: 'جنوب أفريقيا', currencies: ['ZAR'], languages: [] },
  { name: 'South Korea', nameAr: 'كوريا الجنوبية', currencies: ['KRW'], languages: ['Korean'] },
  { name: 'South Sudan', nameAr: 'جنوب السودان', currencies: ['SSP'], languages: ['Arabic'] },
  { name: 'Spain', nameAr: 'إسبانيا', currencies: ['EUR'], languages: ['Spanish'] },
  { name: 'Sri Lanka', nameAr: 'سريلانكا', currencies: ['LKR'], languages: [] },
  { name: 'Sudan', nameAr: 'السودان', currencies: ['SDG'], languages: ['Arabic'] },
  { name: 'Suriname', nameAr: 'سورينام', currencies: ['SRD'], languages: ['Dutch'] },
  { name: 'Sweden', nameAr: 'السويد', currencies: ['SEK'], languages: [] },
  { name: 'Switzerland', nameAr: 'سويسرا', currencies: ['CHF'], languages: ['French', 'German', 'Italian'] },
  { name: 'Syria', nameAr: 'سوريا', currencies: ['SYP'], languages: ['Arabic'] },
  { name: 'Taiwan', nameAr: 'تايوان', currencies: ['TWD'], languages: [] },
  { name: 'Tajikistan', nameAr: 'طاجيكستان', currencies: ['TJS'], languages: [] },
  { name: 'Tanzania', nameAr: 'تنزانيا', currencies: ['TZS'], languages: [] },
  { name: 'Thailand', nameAr: 'تايلاند', currencies: ['THB'], languages: [] },
  { name: 'Togo', nameAr: 'توغو', currencies: ['XOF'], languages: ['French'] },
  { name: 'Trinidad and Tobago', nameAr: 'ترينيداد وتوباغو', currencies: ['TTD'], languages: [] },
  { name: 'Tunisia', nameAr: 'تونس', currencies: ['TND'], languages: ['Arabic', 'Arabic (Darija)', 'French'] },
  { name: 'Turkey', nameAr: 'تركيا', currencies: ['TRY'], languages: ['Turkish'] },
  { name: 'Turkmenistan', nameAr: 'تركمانستان', currencies: ['TMT'], languages: [] },
  { name: 'UAE', nameAr: 'الإمارات', currencies: ['AED'], languages: ['Arabic'] },
  { name: 'Uganda', nameAr: 'أوغندا', currencies: ['UGX'], languages: [] },
  { name: 'Ukraine', nameAr: 'أوكرانيا', currencies: ['UAH'], languages: [] },
  { name: 'United Kingdom', nameAr: 'المملكة المتحدة', currencies: ['GBP'], languages: [] },
  { name: 'United States', nameAr: 'الولايات المتحدة', currencies: ['USD'], languages: ['Spanish'] },
  { name: 'Uruguay', nameAr: 'أوروغواي', currencies: ['UYU'], languages: ['Spanish'] },
  { name: 'Uzbekistan', nameAr: 'أوزبكستان', currencies: ['UZS'], languages: [] },
  { name: 'Venezuela', nameAr: 'فنزويلا', currencies: ['VES'], languages: ['Spanish'] },
  { name: 'Vietnam', nameAr: 'فيتنام', currencies: ['VND'], languages: [] },
  { name: 'Yemen', nameAr: 'اليمن', currencies: ['YER'], languages: ['Arabic'] },
  { name: 'Zambia', nameAr: 'زامبيا', currencies: ['ZMW'], languages: [] },
  { name: 'Zimbabwe', nameAr: 'زيمبابوي', currencies: ['ZWL'], languages: [] },
];

/** Get currencies for a country (country currencies + USD + EUR, deduplicated) */
export function getCurrenciesForCountry(countryName: string): string[] {
  const country = COUNTRY_DATA.find(c => c.name === countryName);
  const local = country?.currencies || [];
  const all = [...local];
  if (!all.includes('USD')) all.push('USD');
  if (!all.includes('EUR')) all.push('EUR');
  return all;
}

/** Get languages for a country (country languages + English, deduplicated) */
export function getLanguagesForCountry(countryName: string): string[] {
  const country = COUNTRY_DATA.find(c => c.name === countryName);
  const local = country?.languages || [];
  const all = [...local];
  if (!all.includes('English')) all.push('English');
  return all;
}

/** Get default currency for a country */
export function getDefaultCurrency(countryName: string): string {
  const country = COUNTRY_DATA.find(c => c.name === countryName);
  return country?.currencies[0] || 'USD';
}

/** Get default language for a country */
export function getDefaultLanguage(countryName: string): string {
  const country = COUNTRY_DATA.find(c => c.name === countryName);
  return country?.languages[0] || 'English';
}
