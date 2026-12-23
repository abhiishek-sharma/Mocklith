const regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
const aliases: Record<string, string> = {
  uk: "GB", britain: "GB", "great britain": "GB", england: "GB", scotland: "GB",
  wales: "GB", "northern ireland": "GB", usa: "US", uae: "AE",
  "south korea": "KR", "czech republic": "CZ", "the netherlands": "NL",
};

function normalize(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const countries = new Map<string, string>();
for (const first of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  for (const second of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const code = first + second;
    const name = regionNames.of(code);
    if (name && name !== code) countries.set(normalize(name), new Intl.Locale(`und-${code}`).region ?? code);
  }
}

export function countryCode(value: string): string | undefined {
  const label = normalize(value);
  if (Object.hasOwn(aliases, label)) return aliases[label];
  if (/^[a-z]{2}$/.test(label) && regionNames.of(label.toUpperCase())) return new Intl.Locale(`und-${label}`).region;
  return countries.get(label) ?? countries.get(label.replace(/^the /, ""));
}

export function countryName(value: string): string | undefined {
  const code = countryCode(value);
  return code && regionNames.of(code);
}

export function remoteMarket(location: string): string | undefined {
  const match = location.trim().match(/^remote\s+(.+)$|^(.+?)\s+remote$/i);
  return match ? countryName(match[1] ?? match[2]) : undefined;
}

const marketCities: Record<string, string> = {
  london: "GB", manchester: "GB", edinburgh: "GB", bristol: "GB", glasgow: "GB",
  gurugram: "IN", gurgaon: "IN", bengaluru: "IN", bangalore: "IN", mumbai: "IN",
  delhi: "IN", "new delhi": "IN", noida: "IN", hyderabad: "IN", chennai: "IN", pune: "IN", kolkata: "IN",
  "greater noida": "IN", ghaziabad: "IN", faridabad: "IN", "navi mumbai": "IN", thane: "IN", ahmedabad: "IN", jaipur: "IN",
  chandigarh: "IN", mohali: "IN", lucknow: "IN", indore: "IN", nagpur: "IN", kochi: "IN", coimbatore: "IN", mysuru: "IN",
  bhubaneswar: "IN", vadodara: "IN", thiruvananthapuram: "IN", trivandrum: "IN", karnataka: "IN", maharashtra: "IN",
  "tamil nadu": "IN", telangana: "IN", haryana: "IN", "uttar pradesh": "IN", kerala: "IN", gujarat: "IN", rajasthan: "IN",
  toronto: "CA", vancouver: "CA", sydney: "AU", melbourne: "AU",
  berlin: "DE", munich: "DE", paris: "FR", amsterdam: "NL",
};

// US states whose abbreviation is also a country's code, such as IN for Indiana and India.
const stateOrCountry = /^(?:al|ar|az|ca|co|de|ga|id|il|in|ky|la|ma|md|me|mn|mo|ms|mt|nc|ne|pa|sc|sd|tn|va)$/;

export function isInMarket(locations: string[], market: string): boolean {
  const target = countryCode(market);
  return !!target && locations.some((location) => {
    const labels = location.split(/[,;|/()]/)
      .map((part) => normalize(part.replace(/\b(?:remote|hybrid|on-site)\b/gi, ""))).filter(Boolean);
    return labels.some((label) => {
      const city = Object.hasOwn(marketCities, label) ? marketCities[label] : undefined;
      // "Fort Wayne, IN" is in Indiana. A lone "IN", or one beside an Indian city, is India.
      if (stateOrCountry.test(label) && labels.length > 1) return false;
      return (city ?? countryCode(label)) === target;
    });
  });
}

export interface RemoteEligibility {
  countries: string[];
  worldwide: boolean;
  excludes: string[];
}

export function remoteEligibility(
  description: string, structuredCountries: string[] = [], listedLocations: string[] = [],
): RemoteEligibility {
  const structured = structuredCountries.flatMap((name) => countryCode(name) ?? []);
  const countries = new Set(structured);
  const excludes = new Set<string>();
  const restrictions: string[][] = structured.length ? [structured] : [];
  let worldwide = structuredCountries.some((item) => /^(?:worldwide|anywhere)$/i.test(item.trim()));
  const lines = description.split(/[\n.!?;]+/).filter(Boolean);
  for (const line of lines) {
    const text = line.trim();
    const restriction = text.match(
      /\bmust\s+(?:be\s+(?:based|located|resident)\s+in|be\s+eligible\s+to\s+work\s+in|reside\s+in|(?:have|hold)\s+(?:existing\s+)?(?:work authori[sz]ation|(?:the )?right to work)\s+in)\s+(.+)/i,
    );
    const only = text.match(/^(?:remote\s*(?:from|[:–,-])?\s*)?(.+?)[\s-]+only$/i);
    const negative = text.match(/\b(?:except|excluding|but not|not hiring in|unable to hire in|not open to (?:candidates|applicants) (?:in|from))\b\s+(.+)/i);
    const allowed = text.match(
      /\b(?:work remotely from|work from anywhere in|remote work from|remote from|remote\s*[:–-]|hiring in|open to (?:candidates|applicants)(?: based)? (?:in|from)|(?:candidates|applicants) (?:based|located) in)\s*(.+)/i,
    );
    const listed = (restriction?.[1] ?? only?.[1] ?? allowed?.[1] ?? "").split(/\b(?:except|excluding|but not)\b/i)[0];
    const codes = listed.split(/[,/()]|\band\b|\bor\b/i).flatMap((place) => countryCode(place) ?? []);
    if (restriction || (only && (codes.length || /\b(?:europe|emea|apac|asia|north america|americas|european union)\b/i.test(listed)))) restrictions.push(codes);
    else if (!negative || !allowed || (negative.index ?? 0) > (allowed.index ?? 0)) {
      for (const code of codes) countries.add(code);
    }
    if (negative) {
      for (const place of negative[1].split(/[,/()]|\band\b|\bor\b/i)) {
        const code = countryCode(place);
        if (code) excludes.add(code);
      }
    }
    if (/\b(?:worldwide remote|remote worldwide|work from anywhere(?:\s+in the world\b|(?!\s+(?:in|within|across|around)\b))|open worldwide)\b/i.test(text)) {
      worldwide = true;
    }
  }
  for (const location of listedLocations) {
    const remote = location.match(/^remote\s*[,–:-]\s*(.+)$/i);
    const code = remote && countryCode(remote[1]);
    if (code) countries.add(code);
    if (/^(?:remote\s*[,–:-]?\s*)?(?:worldwide|anywhere)$/i.test(location.trim())) worldwide = true;
  }
  if (restrictions.length) {
    const allowed = restrictions[0].filter((code) => restrictions.every((set) => set.includes(code)));
    return { countries: allowed, worldwide: false, excludes: [...excludes] };
  }
  return { countries: [...countries], worldwide, excludes: [...excludes] };
}

export function canWorkRemotelyFrom(eligibility: RemoteEligibility | undefined, country: string): boolean {
  const code = countryCode(country);
  return !!code && !!eligibility && !eligibility.excludes.includes(code) &&
    (eligibility.countries.includes(code) || eligibility.worldwide);
}
