// Countries for the country picker. Names are written out (rather than taken
// from Intl.DisplayNames) so the server and every browser render the same text.
const COUNTRIES: Record<string, string> = {
  AE: "United Arab Emirates", AR: "Argentina", AT: "Austria", AU: "Australia", BD: "Bangladesh",
  BE: "Belgium", BR: "Brazil", CA: "Canada", CH: "Switzerland", CL: "Chile", CN: "China",
  CO: "Colombia", CZ: "Czechia", DE: "Germany", DK: "Denmark", EG: "Egypt", ES: "Spain",
  FI: "Finland", FR: "France", GB: "United Kingdom", GH: "Ghana", GR: "Greece", HK: "Hong Kong",
  HU: "Hungary", ID: "Indonesia", IE: "Ireland", IL: "Israel", IN: "India", IT: "Italy",
  JP: "Japan", KE: "Kenya", KR: "South Korea", LK: "Sri Lanka", MA: "Morocco", MX: "Mexico",
  MY: "Malaysia", NG: "Nigeria", NL: "Netherlands", NO: "Norway", NP: "Nepal", NZ: "New Zealand",
  PE: "Peru", PH: "Philippines", PK: "Pakistan", PL: "Poland", PT: "Portugal", QA: "Qatar",
  RO: "Romania", RU: "Russia", SA: "Saudi Arabia", SE: "Sweden", SG: "Singapore", TH: "Thailand",
  TR: "Turkey", TW: "Taiwan", UA: "Ukraine", US: "United States", VN: "Vietnam", ZA: "South Africa",
};

export function countryName(code: string): string {
  return COUNTRIES[code] ?? code;
}

export function countryFlag(code: string): string {
  return code
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

export const COUNTRY_OPTIONS = Object.entries(COUNTRIES)
  .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
  .map(([code, name]) => ({ code, label: `${countryFlag(code)} ${name}` }));
