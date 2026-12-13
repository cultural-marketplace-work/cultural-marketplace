import { VALID_ARTISAN_ID_TYPES } from './validArtisanIdTypes';

export interface OcrApplicantFields {
  id_number: string | null;
  full_name: string | null;
  dob: string | null;
  address: string | null;
  id_expiry_date: string | null;
  id_expiry_label_found: boolean;
  ocr_readable: boolean;
  detected_id_type: string | null;
}

export interface OcrFields extends OcrApplicantFields {
  raw_text: string;
}

const ID_PATTERNS = [
  // PhilSys PCN (16 digits grouped by 4)
  /\b(\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4})\b/,
  // Driver's License (LTO: e.g. N01-12-345678)
  /\b([A-Z]\d{2}[- ]\d{2}[- ]\d{6})\b/i,
  // UMID CRN (e.g. 0000-0000000-0)
  /\b(\d{4}[- ]\d{7}[- ]\d)\b/,
  // Postal ID PRN (3 letters + 10-12 digits, or PRN + digits)
  /\b([A-Z]{2,3}\d{9,13})\b/i,
  // Explicitly labeled ID numbers
  /\b(?:PCN|CRN|PRN|UMID|PHILSYS\s+CARD(?:\s+(?:NO|NUMBER))?|LICENSE(?:\s+(?:NO|NUMBER))?|DL\s*NO)\s*(?:[:]|[.#-])*\s*([A-Z0-9-]{8,24})\b/i,
  // Generic hyphen/space grouped ID numbers
  /\b([A-Z]{0,2}\d{2,4}[- ]\d{2,4}[- ]\d{4,8})\b/i,
  /\b(\d{3,4}[- ]\d{3,4}[- ]\d{3,4}(?:[- ]\d{3,4})?)\b/,
];

const LABELED_ID_PATTERN =
  /\b(?:ID(?!ENT(?:ITY|IFICATION)\b)|IDENTIFICATION)(?:\s*(?:NO|NUMBER))?(?:[:]|[\s.#-])*([A-Z0-9-]{6,24})\b/i;

const FIELD_LABEL =
  /^(?:FULL\s+NAME|NAME|PANGALAN|MGA\s+PANGALAN|LAST\s+NAME|SURNAME|APELYIDO|FIRST\s+NAME|GIVEN\s+NAMES?|MIDDLE\s+NAME|GITNANG\s+APELYIDO|PRESENT\s+ADDRESS|RESIDENTIAL\s+ADDRESS|PERMANENT\s+ADDRESS|ADDRESS|TIRAHAN|DOB|DATE\s+OF\s+BIRTH|BIRTH\s*DATE|BIRTHDATE|KAPANGANAKAN|PETSA\s+NG\s+KAPANGANAKAN|SEX|KASARIAN|GENDER|NATIONALITY|CITIZENSHIP|WEIGHT|HEIGHT|EYES|BLOOD\s+TYPE|PLACE\s+OF\s+BIRTH|POB|ID\s+NUMBER|ID\s+NO|PCN|CRN|PRN|LICENSE\s+NO|DATE\s+OF\s+(?:EXPIRATION|EXPIRY)|EXPIRATION\s+DATE|EXPIRY\s+DATE|VALID\s+(?:UNTIL|THROUGH|THRU)|EXPIRES|EXPIRATION|EXPIRY|ISSUED|DATE\s+ISSUED|RESTRICTIONS|DL\s+CODES|CONDITIONS|AGENCY\s+CODE)\b/i;

// Inline trailing field labels on the same horizontal row (e.g. "Date of Birth: 1995/05/12 Sex: M")
const TRAILING_SIBLING_LABEL =
  /\s+\b(?:SEX|KASARIAN|GENDER|NATIONALITY|CITIZENSHIP|WEIGHT|HEIGHT|EYES|BLOOD\s+TYPE|MARITAL\s+STATUS|CIVIL\s+STATUS|RESTRICTIONS|DL\s+CODES|CONDITIONS|AGENCY\s+CODE|VALID\s+(?:UNTIL|THRU)|EXPIR(?:ATION|Y|ES))\b.*$/i;

function stripTrailingSiblingLabels(value: string): string {
  return value.replace(TRAILING_SIBLING_LABEL, '').trim();
}

function readLabeledValue(lines: string[], label: RegExp, allowNextLine = true): string | null {
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(label);
    if (!match || match.index == null) continue;

    const afterMatch = lines[i].slice(match.index + match[0].length);
    const inline = stripTrailingSiblingLabels(
      afterMatch.replace(/^(?:[:]|[\s/;.#-])+/g, '').trim()
    );
    if (inline && !FIELD_LABEL.test(inline)) {
      return inline.replace(/\s+/g, ' ').trim();
    }

    if (allowNextLine && lines[i + 1] && !FIELD_LABEL.test(lines[i + 1])) {
      return stripTrailingSiblingLabels(lines[i + 1]).replace(/\s+/g, ' ').trim();
    }
  }
  return null;
}

function readMultiLineAddress(lines: string[]): string | null {
  const addrLabel =
    /(?:^|\/\s*)(?:PRESENT\s+ADDRESS|RESIDENTIAL\s+ADDRESS|PERMANENT\s+ADDRESS|TIRAHAN|ADDRESS)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(addrLabel);
    if (!match || match.index == null) continue;

    const parts: string[] = [];
    const inline = stripTrailingSiblingLabels(
      lines[i].slice(match.index + match[0].length).replace(/^(?:[:]|[\s/;.#-])+/g, '').trim()
    );
    if (inline && !FIELD_LABEL.test(inline)) {
      parts.push(inline);
    }

    for (let j = i + 1; j < Math.min(lines.length, i + 4); j++) {
      const candidate = lines[j].trim();
      if (!candidate || FIELD_LABEL.test(candidate)) break;
      // Stop if line looks like a standalone ID number or expiry date
      if (/^(?:PCN|CRN|PRN|ID\s*NO)\b/i.test(candidate)) break;
      parts.push(stripTrailingSiblingLabels(candidate));
      if (parts.join(' ').length >= 160) break;
    }

    const joined = parts.filter(Boolean).join(', ').replace(/\s+/g, ' ').trim();
    if (joined) return joined;
  }

  return (
    lines.find((line) =>
      /(?:purok|sitio|barangay|brgy|municipality|province|agusan|city)/i.test(line)
    ) ?? null
  );
}

function validIsoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`;
}

function normalizeNumericDate(text: string): string | null {
  const numeric = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d{2})\b/);
  if (!numeric) return null;

  const first = Number(numeric[1]);
  const second = Number(numeric[2]);
  const year = Number(numeric[3]);
  if (first > 12) return validIsoDate(year, second, first);
  return validIsoDate(year, first, second);
}

function normalizeDate(text: string): string | null {
  const iso = text.match(/\b((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return validIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = normalizeNumericDate(text);
  if (numeric) return numeric;

  const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const textual = text.match(
    /\b(\d{1,2})\s+([A-Za-z]{3,9})[,]?\s+((?:19|20)\d{2})\b|\b([A-Za-z]{3,9})\s+(\d{1,2})[,]?\s+((?:19|20)\d{2})\b/
  );
  if (!textual) return null;

  const day = Number(textual[1] ?? textual[5]);
  const monthText = (textual[2] ?? textual[4]).slice(0, 3).toLowerCase();
  const year = Number(textual[3] ?? textual[6]);
  const month = monthNames.indexOf(monthText) + 1;
  return month ? validIsoDate(year, month, day) : null;
}

function normalizeExpiryDate(text: string): string | null {
  const iso = text.match(/\b((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return validIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  return normalizeNumericDate(text) ?? normalizeDate(text);
}

function extractExpiryDate(lines: string[]): { date: string | null; labelFound: boolean } {
  const label =
    /\b(?:DATE\s+OF\s+(?:EXPIRATION|EXPIRY)|EXPIRATION\s+DATE|EXPIRY\s+DATE|VALID\s+(?:UNTIL|THROUGH|THRU)|EXPIRES|EXPIRATION|EXPIRY)\b/i;
  for (let index = 0; index < lines.length; index++) {
    const match = lines[index].match(label);
    if (!match || match.index == null) continue;

    const inline = lines[index].slice(match.index + match[0].length);
    const nextLine = lines[index + 1];
    const date =
      normalizeExpiryDate(inline) ??
      (nextLine && !FIELD_LABEL.test(nextLine) ? normalizeExpiryDate(nextLine) : null);
    return { date, labelFound: true };
  }
  return { date: null, labelFound: false };
}

function cleanValue(value: string | null, maxLength: number): string | null {
  const cleaned = value
    ?.replace(/\s+/g, ' ')
    .replace(/^(?:[:]|[\s,;#/-])+|(?:[:]|[\s,;#/-])+$/g, '')
    .trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function detectIdType(rawText: string): string | null {
  const normalized = rawText.replace(/\s+/g, ' ');
  const rules: Array<{ type: string; signals: Array<{ pattern: RegExp; weight: number }> }> = [
    {
      type: VALID_ARTISAN_ID_TYPES[0], // 'PhilSys / National ID'
      signals: [
        { pattern: /\b(?:PHILSYS|PH[I1]LSYS|EPHILID)\b/i, weight: 4 },
        { pattern: /\bPAMBANSANG\s+PAGKAKAKILANLAN\b/i, weight: 4 },
        { pattern: /\bPHILIPPINE\s+IDENTIFICATION\s+(?:SYSTEM|CARD)\b/i, weight: 4 },
        { pattern: /\bPHILIPPINE\s+STATISTICS\s+AUTHORITY\b/i, weight: 3 },
        { pattern: /\b(?:NATIONAL\s+ID|PCN)\b/i, weight: 2 },
        { pattern: /\b(?:MGA\s+PANGALAN|GITNANG\s+APELYIDO|PETSA\s+NG\s+KAPANGANAKAN)\b/i, weight: 2 },
        { pattern: /\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/, weight: 2 },
      ],
    },
    {
      type: VALID_ARTISAN_ID_TYPES[1], // "Driver's License"
      signals: [
        { pattern: /\bLAND\s+TRANSPORTATION\s+OFFICE\b/i, weight: 4 },
        { pattern: /\b(?:DRIVER'?S\s+LICENSE|DRIVING\s+LICENSE)\b/i, weight: 4 },
        { pattern: /\bLTO\b/i, weight: 3 },
        { pattern: /\b[A-Z]\d{2}[- ]\d{2}[- ]\d{6}\b/i, weight: 3 },
        { pattern: /\b(?:NON[- ]?PROFESSIONAL|DL\s+CODES|AGENCY\s+CODE|RESTRICTIONS)\b/i, weight: 2 },
      ],
    },
    {
      type: VALID_ARTISAN_ID_TYPES[2], // 'UMID'
      signals: [
        { pattern: /\bUNIFIED\s+MULTI[- ]?PURPOSE\s+ID\b/i, weight: 4 },
        { pattern: /\bUMID\b/i, weight: 4 },
        { pattern: /\bCOMMON\s+REFERENCE\s+NUMBER\b/i, weight: 3 },
        { pattern: /\bCRN(?:\s|:|-)*\d{4}[- ]\d{7}[- ]\d\b/i, weight: 3 },
        { pattern: /\b\d{4}[- ]\d{7}[- ]\d\b/, weight: 2 },
        { pattern: /\b(?:SSS|GSIS|PHILHEALTH|PAG[- ]?IBIG)\b/i, weight: 1 },
      ],
    },
    {
      type: VALID_ARTISAN_ID_TYPES[3], // 'Postal ID'
      signals: [
        { pattern: /\b(?:POSTAL\s+ID|PHLPOST|PHILPOST|PHILIPPINE\s+POSTAL\s+CORPORATION)\b/i, weight: 4 },
        { pattern: /\bPOSTAL\s+REFERENCE\s+(?:NUMBER|NO)\b/i, weight: 3 },
        { pattern: /\b(?:PRN|POSTMASTER)\b/i, weight: 2 },
      ],
    },
  ];

  const scored = rules
    .map((rule) => ({
      type: rule.type,
      score: rule.signals.reduce(
        (sum, signal) => sum + (signal.pattern.test(normalized) ? signal.weight : 0),
        0
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;
  if (scored.length > 1 && scored[0].score === scored[1].score) return null;
  return scored[0].type;
}

function extractName(lines: string[]): string | null {
  let fullName = readLabeledValue(lines, /(?:^|\/\s*)(?:FULL\s+NAME|NAME|PANGALAN)\b/i);
  if (fullName) return fullName;

  const first = readLabeledValue(
    lines,
    /(?:^|\/\s*)(?:FIRST\s+NAME|GIVEN\s+NAMES?|MGA\s+PANGALAN)\b/i
  );
  const middle = readLabeledValue(
    lines,
    /(?:^|\/\s*)(?:MIDDLE\s+NAME|GITNANG\s+APELYIDO)\b/i
  );
  const last = readLabeledValue(
    lines,
    /(?:^|\/\s*)(?:LAST\s+NAME|SURNAME|APELYIDO)\b/i
  );

  if (first && last) {
    return [first, middle, last].filter(Boolean).join(' ');
  }

  // Driver's License format: "DELA CRUZ, JUAN SANTOS"
  const nameLine = lines.find((line) =>
    /^[A-Z][A-Z'’.-]+(?:\s+[A-Z][A-Z'’.-]+)*,\s*[A-Z][A-Z'’ .-]+$/.test(line)
  );
  const commaName = nameLine?.match(/^([^,]+),\s*(.+)$/);
  if (commaName) {
    fullName = `${commaName[2]} ${commaName[1]}`;
  }

  return fullName;
}

export function extractOcrFields(rawText: string): OcrFields {
  const raw = rawText.replace(/\r/g, '\n').trim();
  const lines = raw
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const fullName = extractName(lines);

  const labeledDob = readLabeledValue(
    lines,
    /(?:^|\/\s*)(?:DOB|DATE\s+OF\s+BIRTH|BIRTH\s*DATE|BIRTHDATE|PETSA\s+NG\s+KAPANGANAKAN|KAPANGANAKAN)\b/i
  );
  const dob = labeledDob ? normalizeDate(labeledDob) : null;

  const idNumber =
    ID_PATTERNS.map((pattern) => raw.match(pattern)?.[1]).find(
      (candidate): candidate is string =>
        candidate !== undefined &&
        candidate.toUpperCase() !== 'ENTITY' &&
        !normalizeDate(candidate)
    ) ??
    raw.match(LABELED_ID_PATTERN)?.[1] ??
    null;

  const address = readMultiLineAddress(lines);
  const expiry = extractExpiryDate(lines);
  const ocrReadable = raw.replace(/[^A-Z0-9]/gi, '').length >= 5;

  return {
    raw_text: raw.slice(0, 10000),
    id_number: cleanValue(idNumber, 40),
    full_name: cleanValue(fullName, 100),
    dob,
    address: cleanValue(address, 200),
    id_expiry_date: expiry.date,
    id_expiry_label_found: expiry.labelFound,
    ocr_readable: ocrReadable,
    detected_id_type: detectIdType(raw),
  };
}
