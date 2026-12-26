                                                       

                                  
                
               
                  
 

                                    
                               
                              
                           
                           
                      
                            
                                    
 

                                   
                     
              
                     
                         
                 
                            
                              
                                    
 

                                 
                     
                        
                           
 

                               
                     
                      
                     
                       
                            
                         
                               
 

                                   
                              
                        
 

                               
                       
 

export const MIN_INCORPORATION_YEAR = 1850;

export const STATE_CODES                         = {
  AN: "Andaman and Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CH: "Chandigarh",
  CT: "Chhattisgarh",
  DD: "Daman and Diu",
  DL: "Delhi",
  DN: "Dadra and Nagar Haveli",
  GA: "Goa",
  GJ: "Gujarat",
  HP: "Himachal Pradesh",
  HR: "Haryana",
  JH: "Jharkhand",
  JK: "Jammu and Kashmir",
  KA: "Karnataka",
  KL: "Kerala",
  LD: "Lakshadweep",
  MH: "Maharashtra",
  ML: "Meghalaya",
  MN: "Manipur",
  MP: "Madhya Pradesh",
  MZ: "Mizoram",
  NL: "Nagaland",
  OR: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TG: "Telangana",
  TN: "Tamil Nadu",
  TR: "Tripura",
  UP: "Uttar Pradesh",
  UR: "Uttarakhand",
  WB: "West Bengal",
};

export const COMPANY_TYPES                         = {
  PTC: "Private Limited Company",
  PLC: "Public Limited Company",
  OPC: "One Person Company",
  GOI: "Government of India Company",
  SGC: "State Government Company",
  FTC: "Subsidiary of a Foreign Company",
  FLC: "Financial Lease Company",
  NPL: "Not-for-Profit / Section 8 Company",
  GAP: "General Association Public",
  GAT: "General Association Private",
};

const LISTING_LABELS                         = {
  L: "Listed",
  U: "Unlisted",
};

// Strip zero-width spaces, BOM, and normalize NBSP to regular space before trimming.
const INVISIBLE_CHARS_RE = /[\u200B-\u200D\uFEFF]/g;
const NBSP_RE = /\u00A0/g;
const ALLOWED_CHARS_RE = /^[A-Z0-9-]+$/;

export function normalizeIdentifier(raw        )         {
  return raw
    .replace(INVISIBLE_CHARS_RE, "")
    .replace(NBSP_RE, " ")
    .trim()
    .toUpperCase();
}

function detectEntityKind(normalized        )             {
  if (normalized.includes("-")) return "llp";
  if (normalized.length === 21) return "company";
  if (normalized.length === 8) return "llp";
  if (/^[LU][0-9]/.test(normalized) && normalized.length >= 12) return "company";
  return "unknown";
}

function validateCin(
  normalized        ,
  currentYear        ,
)   
                            
                              
                                    
  {
  const errors                    = [];
  const warnings                    = [];

  const listingChar = normalized.slice(0, 1);
  const nicCode = normalized.slice(1, 6);
  const stateCode = normalized.slice(6, 8);
  const yearStr = normalized.slice(8, 12);
  const companyTypeCode = normalized.slice(12, 15);
  const regNumber = normalized.slice(15, 21);

  if (listingChar !== "L" && listingChar !== "U") {
    errors.push({
      field: "listingStatus",
      code: "LISTING_STATUS",
      message: `Invalid listing status '${listingChar}' at position 1: expected 'L' (Listed) or 'U' (Unlisted).`,
    });
  }

  if (!/^[0-9]{5}$/.test(nicCode)) {
    errors.push({
      field: "industryCode",
      code: "NIC_CODE",
      message: `Invalid NIC code '${nicCode}' at positions 2–6: expected 5 digits (0–9).`,
    });
  }

  if (!/^[A-Z]{2}$/.test(stateCode)) {
    errors.push({
      field: "stateCode",
      code: "STATE_FORMAT",
      message: `Invalid state code '${stateCode}' at positions 7–8: expected 2 uppercase letters.`,
    });
  } else if (!(stateCode in STATE_CODES)) {
    errors.push({
      field: "stateCode",
      code: "STATE_CODE",
      message: `Unknown state/UT code '${stateCode}' at positions 7–8.`,
    });
  }

  let parsedYear                = null;
  if (!/^[0-9]{4}$/.test(yearStr)) {
    errors.push({
      field: "year",
      code: "YEAR_FORMAT",
      message: `Invalid incorporation year '${yearStr}' at positions 9–12: expected 4 digits.`,
    });
  } else {
    parsedYear = Number(yearStr);
    if (parsedYear < MIN_INCORPORATION_YEAR || parsedYear > currentYear) {
      errors.push({
        field: "year",
        code: "YEAR_RANGE",
        message: `Incorporation year ${parsedYear} is out of range (expected ${MIN_INCORPORATION_YEAR}–${currentYear}).`,
      });
    }
  }

  if (!/^[A-Z]{3}$/.test(companyTypeCode)) {
    errors.push({
      field: "entityType",
      code: "COMPANY_TYPE_FORMAT",
      message: `Invalid company type '${companyTypeCode}' at positions 13–15: expected 3 uppercase letters.`,
    });
  } else if (!(companyTypeCode in COMPANY_TYPES)) {
    errors.push({
      field: "entityType",
      code: "COMPANY_TYPE",
      message: `Unknown company type code '${companyTypeCode}' at positions 13–15.`,
    });
  }

  if (!/^[0-9]{6}$/.test(regNumber)) {
    errors.push({
      field: "registrationNumber",
      code: "REG_NUMBER",
      message: `Invalid registration number '${regNumber}' at positions 16–21: expected 6 digits (0–9).`,
    });
  }

  if (listingChar === "L" && companyTypeCode === "OPC") {
    errors.push({
      field: "listingStatus",
      code: "INVALID_LISTING_TYPE_COMBO",
      message:
        "Invalid combination: a One Person Company (OPC) cannot have Listed ('L') status.",
    });
  } else if (listingChar === "L" && companyTypeCode === "PTC") {
    warnings.push({
      field: "listingStatus",
      code: "LISTED_PRIVATE_COMPANY",
      message:
        "Unusual combination: Private Limited ('PTC') with Listed ('L') status—valid only for debt-listed private companies.",
    });
  }

  const decoded                           =
    errors.length === 0
      ? {
          listingStatus: LISTING_LABELS[listingChar],
          industryCode: nicCode,
          stateCode,
          stateName: STATE_CODES[stateCode],
          year: parsedYear,
          entityType: COMPANY_TYPES[companyTypeCode],
          registrationNumber: regNumber,
        }
      : null;

  return { errors, warnings, decoded };
}

function validateLlpin(normalized        )   
                            
                                    
  {
  const errors                    = [];

  if (normalized.length !== 8 || normalized[3] !== "-") {
    errors.push({
      field: "format",
      code: "LLPIN_FORMAT",
      message:
        "Invalid LLPIN format: expected 'AAA-1234' (3 uppercase letters, hyphen, 4 digits).",
    });
    return { errors, decoded: null };
  }

  const prefix = normalized.slice(0, 3);
  const numberPart = normalized.slice(4, 8);

  if (!/^[A-Z]{3}$/.test(prefix)) {
    errors.push({
      field: "prefix",
      code: "LLPIN_PREFIX",
      message: `Invalid LLPIN prefix '${prefix}': expected 3 uppercase letters (A–Z).`,
    });
  }

  if (!/^[0-9]{4}$/.test(numberPart)) {
    errors.push({
      field: "registrationNumber",
      code: "LLPIN_NUMBER",
      message: `Invalid LLPIN number '${numberPart}': expected 4 digits (0–9).`,
    });
  }

  const decoded                           =
    errors.length === 0
      ? {
          listingStatus: null,
          industryCode: null,
          stateCode: null,
          stateName: null,
          year: null,
          entityType: "Limited Liability Partnership",
          registrationNumber: normalized,
        }
      : null;

  return { errors, decoded };
}

export function parseIdentifier(
  raw        ,
  lineNumber = 1,
  options               = {},
)                   {
  const currentYear = options.currentYear ?? new Date().getFullYear();
  const normalized = normalizeIdentifier(raw);

  if (normalized.length === 0) {
    return {
      lineNumber,
      raw,
      normalized,
      entityKind: "unknown",
      valid: false,
      errors: [
        {
          field: "input",
          code: "EMPTY_INPUT",
          message: "Input line is empty.",
        },
      ],
      warnings: [],
      decoded: null,
    };
  }

  const entityKind = detectEntityKind(normalized);

  if (!ALLOWED_CHARS_RE.test(normalized)) {
    return {
      lineNumber,
      raw,
      normalized,
      entityKind,
      valid: false,
      errors: [
        {
          field: "input",
          code: "INVALID_CHARSET",
          message:
            "Contains invalid characters: only A–Z, 0–9 (and '-' for LLPIN) are allowed.",
        },
      ],
      warnings: [],
      decoded: null,
    };
  }

  if (normalized.includes("-")) {
    const { errors, decoded } = validateLlpin(normalized);
    return {
      lineNumber,
      raw,
      normalized,
      entityKind: "llp",
      valid: errors.length === 0,
      errors,
      warnings: [],
      decoded,
    };
  }

  if (normalized.length === 21) {
    const { errors, warnings, decoded } = validateCin(normalized, currentYear);
    return {
      lineNumber,
      raw,
      normalized,
      entityKind: "company",
      valid: errors.length === 0,
      errors,
      warnings,
      decoded,
    };
  }

  return {
    lineNumber,
    raw,
    normalized,
    entityKind,
    valid: false,
    errors: [
      {
        field: "length",
        code: "INVALID_LENGTH",
        message: `Invalid length (${normalized.length} chars): expected 21 characters for CIN or 8 characters (AAA-1234) for LLPIN.`,
      },
    ],
    warnings: [],
    decoded: null,
  };
}

export function parseIdentifiers(
  input        ,
  options               = {},
)                   {
  const lines = input.split(/\r\n|\n|\r/);
  const seen = new Map                        ();
  const results                     = [];

  let blankLinesSkipped = 0;
  let duplicateCount = 0;
  let validCount = 0;
  let invalidCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const raw = lines[i];
    const normalized = normalizeIdentifier(raw);

    if (normalized.length === 0) {
      blankLinesSkipped++;
      continue;
    }

    const existing = seen.get(normalized);
    if (existing) {
      duplicateCount++;
      existing.duplicateLines.push(lineNumber);
      continue;
    }

    seen.set(normalized, {
      normalized,
      firstSeenLine: lineNumber,
      duplicateLines: [],
    });

    const parsed = parseIdentifier(raw, lineNumber, options);
    results.push(parsed);
    if (parsed.valid) {
      validCount++;
    } else {
      invalidCount++;
    }
  }

  const duplicates = Array.from(seen.values()).filter(
    (entry) => entry.duplicateLines.length > 0,
  );

  return {
    results,
    summary: {
      totalLines: lines.length,
      uniqueCount: results.length,
      validCount,
      invalidCount,
      blankLinesSkipped,
      duplicateCount,
      duplicates,
    },
  };
}

function escapeCsvCell(value                                              )         {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Neutralize spreadsheet formula injection at export boundary.
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportResultsAsCsv(batch                  )         {
  const headers = [
    "lineNumber",
    "raw",
    "normalized",
    "entityKind",
    "valid",
    "listingStatus",
    "industryCode",
    "stateCode",
    "stateName",
    "year",
    "entityType",
    "registrationNumber",
    "errors",
    "warnings",
  ];

  const rows = batch.results.map((r) =>
    [
      r.lineNumber,
      r.raw,
      r.normalized,
      r.entityKind,
      r.valid,
      r.decoded?.listingStatus ?? "",
      r.decoded?.industryCode ?? "",
      r.decoded?.stateCode ?? "",
      r.decoded?.stateName ?? "",
      r.decoded?.year ?? "",
      r.decoded?.entityType ?? "",
      r.decoded?.registrationNumber ?? "",
      r.errors.map((e) => e.message).join("; "),
      r.warnings.map((w) => w.message).join("; "),
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return [headers.join(","), ...rows].join("\n");
}

export function exportResultsAsJson(batch                  )         {
  return JSON.stringify(batch, null, 2);
}

export const SAMPLE_FIXTURES           = [
  // Valid CINs
  "L17110MH1973PLC019786",
  "u72900ka2018ptc112233",
  "U74999DL2020OPC365432",
  "U85300TN2015NPL100200",
  // Valid LLPINs
  "AAA-1234",
  "  aab-9876  ",
  // Blank line
  "",
  // Duplicate (whitespace + case variant)
  "  L17110MH1973PLC019786 ",
  // Typos & bad characters
  "U72900MH 2020PTC123456",
  "U72900MH2020PTC12345",
  "X72900MH2020PTC123456",
  "U72A00MH2020PTC123456",
  // Invalid state
  "U72900XX2020PTC123456",
  // Future year & pre-1850 year
  "U72900MH2099PTC123456",
  "U72900MH1800PTC123456",
  // Invalid company type & listed OPC
  "U72900MH2020XYZ123456",
  "L74999DL2020OPC365432",
  // Invalid LLPINs
  "AA-12345",
  "A1B-1234",
  "AAA-12A4",
];

export const SAMPLE_FIXTURE_TEXT = SAMPLE_FIXTURES.join("\n");
