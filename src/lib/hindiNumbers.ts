const UNITS_0_TO_99: string[] = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सतासी', 'अठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
];

function belowHundred(n: number): string {
  const safe = Math.max(0, Math.min(99, Math.floor(n)));
  return UNITS_0_TO_99[safe] ?? String(safe);
}

/**
 * Deterministic Indian numbering converter (rupees integer -> natural Hindi words).
 * Example: 500 -> "पाँच सौ", 1250 -> "एक हज़ार दो सौ पचास", 10000 -> "दस हज़ार".
 */
export function numberToHindiWords(num: number): string {
  const rounded = Math.round(Math.abs(num));
  if (rounded === 0) return 'शून्य';
  if (rounded > 999_999_999) return `${rounded}`;

  const parts: string[] = [];
  let n = rounded;

  const crore = Math.floor(n / 10_000_000);
  if (crore > 0) {
    parts.push(`${belowHundred(crore)} करोड़`);
    n %= 10_000_000;
  }

  const lakh = Math.floor(n / 100_000);
  if (lakh > 0) {
    parts.push(`${belowHundred(lakh)} लाख`);
    n %= 100_000;
  }

  const thousand = Math.floor(n / 1000);
  if (thousand > 0) {
    parts.push(`${belowHundred(thousand)} हज़ार`);
    n %= 1000;
  }

  const hundred = Math.floor(n / 100);
  if (hundred > 0) {
    parts.push(`${belowHundred(hundred)} सौ`);
    n %= 100;
  }

  if (n > 0) {
    parts.push(belowHundred(n));
  }

  return parts.join(' ');
}

export function paiseToHindiRupees(paise: number): string {
  const rupees = Math.round(paise / 100);
  if (rupees < 0) {
    return `माइनस ${numberToHindiWords(Math.abs(rupees))} रुपये`;
  }
  return `${numberToHindiWords(rupees)} रुपये`;
}
