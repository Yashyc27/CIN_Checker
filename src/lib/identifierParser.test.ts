import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  exportResultsAsCsv,
  exportResultsAsJson,
  normalizeIdentifier,
  parseIdentifier,
  parseIdentifiers,
  SAMPLE_FIXTURE_TEXT,
} from "./identifierParser.ts";

const FIXED_YEAR = 2026;

describe("normalizeIdentifier", () => {
  it("trims, uppercases, and strips zero-width / BOM / NBSP characters", () => {
    assert.equal(
      normalizeIdentifier("\uFEFF\u00A0 u72900mh2020ptc123456\u200B "),
      "U72900MH2020PTC123456",
    );
  });
});

describe("parseIdentifier - valid CINs", () => {
  it("decodes a valid Listed PLC CIN", () => {
    const res = parseIdentifier("L17110MH1973PLC019786", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, true);
    assert.equal(res.entityKind, "company");
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.warnings, []);
    assert.deepEqual(res.decoded, {
      listingStatus: "Listed",
      industryCode: "17110",
      stateCode: "MH",
      stateName: "Maharashtra",
      year: 1973,
      entityType: "Public Limited Company",
      registrationNumber: "019786",
    });
  });

  it("normalizes lowercase and surrounding whitespace on valid CIN", () => {
    const res = parseIdentifier("  u72900ka2018ptc112233  ", 3, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, true);
    assert.equal(res.lineNumber, 3);
    assert.equal(res.normalized, "U72900KA2018PTC112233");
    assert.equal(res.decoded?.stateName, "Karnataka");
  });

  it("accepts boundary years 1850 and currentYear", () => {
    const minYear = parseIdentifier("U12345MH1850PLC000001", 1, {
      currentYear: FIXED_YEAR,
    });
    const maxYear = parseIdentifier(`U12345MH${FIXED_YEAR}PLC000001`, 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(minYear.valid, true);
    assert.equal(maxYear.valid, true);
  });

  it("allows L + PTC with a non-blocking warning", () => {
    const res = parseIdentifier("L72900MH2020PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, true);
    assert.equal(res.errors.length, 0);
    assert.equal(res.warnings.length, 1);
    assert.equal(res.warnings[0].code, "LISTED_PRIVATE_COMPANY");
  });
});

describe("parseIdentifier - valid LLPINs", () => {
  it("decodes a valid LLPIN", () => {
    const res = parseIdentifier("  aab-9876 ", 2, { currentYear: FIXED_YEAR });
    assert.equal(res.valid, true);
    assert.equal(res.entityKind, "llp");
    assert.equal(res.normalized, "AAB-9876");
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.decoded, {
      listingStatus: null,
      industryCode: null,
      stateCode: null,
      stateName: null,
      year: null,
      entityType: "Limited Liability Partnership",
      registrationNumber: "AAB-9876",
    });
  });
});

describe("parseIdentifier - error conditions", () => {
  it("flags empty input", () => {
    const res = parseIdentifier("   ", 1);
    assert.equal(res.valid, false);
    assert.equal(res.errors[0].code, "EMPTY_INPUT");
  });

  it("flags invalid characters (internal space or symbol)", () => {
    const spaceRes = parseIdentifier("U72900MH 2020PTC123456", 1);
    assert.equal(spaceRes.valid, false);
    assert.equal(spaceRes.errors[0].code, "INVALID_CHARSET");

    const symRes = parseIdentifier("U72900MH@2020PTC12345", 1);
    assert.equal(symRes.valid, false);
    assert.equal(symRes.errors[0].code, "INVALID_CHARSET");
  });

  it("flags wrong length", () => {
    const shortRes = parseIdentifier("U72900MH2020PTC12345", 1);
    assert.equal(shortRes.valid, false);
    assert.equal(shortRes.errors[0].code, "INVALID_LENGTH");

    const longRes = parseIdentifier("U72900MH2020PTC1234567", 1);
    assert.equal(longRes.valid, false);
    assert.equal(longRes.errors[0].code, "INVALID_LENGTH");
  });

  it("flags invalid listing status", () => {
    const res = parseIdentifier("X72900MH2020PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, false);
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ["LISTING_STATUS"],
    );
  });

  it("flags invalid NIC code", () => {
    const res = parseIdentifier("U72A00MH2020PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, false);
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ["NIC_CODE"],
    );
  });

  it("flags unknown state code and non-alpha state format", () => {
    const unknown = parseIdentifier("U72900XX2020PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(unknown.valid, false);
    assert.deepEqual(
      unknown.errors.map((e) => e.code),
      ["STATE_CODE"],
    );

    const badFormat = parseIdentifier("U72900M12020PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(badFormat.valid, false);
    assert.deepEqual(
      badFormat.errors.map((e) => e.code),
      ["STATE_FORMAT"],
    );
  });

  it("flags invalid year format, pre-1850 year, and future year", () => {
    const badFmt = parseIdentifier("U72900MH20A0PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      badFmt.errors.map((e) => e.code),
      ["YEAR_FORMAT"],
    );

    const tooOld = parseIdentifier("U72900MH1849PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      tooOld.errors.map((e) => e.code),
      ["YEAR_RANGE"],
    );

    const future = parseIdentifier("U72900MH2027PTC123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      future.errors.map((e) => e.code),
      ["YEAR_RANGE"],
    );
  });

  it("flags unknown company type and non-alpha type format", () => {
    const unknown = parseIdentifier("U72900MH2020XYZ123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      unknown.errors.map((e) => e.code),
      ["COMPANY_TYPE"],
    );

    const badFmt = parseIdentifier("U72900MH2020P1C123456", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      badFmt.errors.map((e) => e.code),
      ["COMPANY_TYPE_FORMAT"],
    );
  });

  it("flags invalid registration number", () => {
    const res = parseIdentifier("U72900MH2020PTC12345A", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ["REG_NUMBER"],
    );
  });

  it("flags listed OPC combination", () => {
    const res = parseIdentifier("L74999DL2020OPC365432", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, false);
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ["INVALID_LISTING_TYPE_COMBO"],
    );
  });

  it("reports multiple field errors on a single 21-char CIN", () => {
    const res = parseIdentifier("X72A00XX2099XYZ12345A", 1, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(res.valid, false);
    assert.deepEqual(
      res.errors.map((e) => e.code),
      [
        "LISTING_STATUS",
        "NIC_CODE",
        "STATE_CODE",
        "YEAR_RANGE",
        "COMPANY_TYPE",
        "REG_NUMBER",
      ],
    );
  });

  it("flags invalid LLPIN format, prefix, and number", () => {
    const badFmt = parseIdentifier("AA-12345", 1);
    assert.equal(badFmt.entityKind, "llp");
    assert.deepEqual(
      badFmt.errors.map((e) => e.code),
      ["LLPIN_FORMAT"],
    );

    const badPrefix = parseIdentifier("A1B-1234", 1);
    assert.deepEqual(
      badPrefix.errors.map((e) => e.code),
      ["LLPIN_PREFIX"],
    );

    const badNum = parseIdentifier("AAA-12A4", 1);
    assert.deepEqual(
      badNum.errors.map((e) => e.code),
      ["LLPIN_NUMBER"],
    );
  });
});

describe("parseIdentifiers - batch normalization, blanks, duplicates, scale", () => {
  it("handles CRLF/CR/LF, skips blanks, deduplicates, and preserves line numbers", () => {
    const input = [
      "L17110MH1973PLC019786",
      "",
      "   ",
      "  l17110mh1973plc019786 ",
      "AAA-1234",
      "U72900XX2020PTC123456",
    ].join("\r\n");

    const batch = parseIdentifiers(input, { currentYear: FIXED_YEAR });
    assert.equal(batch.summary.totalLines, 6);
    assert.equal(batch.summary.uniqueCount, 3);
    assert.equal(batch.summary.validCount, 2);
    assert.equal(batch.summary.invalidCount, 1);
    assert.equal(batch.summary.blankLinesSkipped, 2);
    assert.equal(batch.summary.duplicateCount, 1);
    assert.deepEqual(batch.summary.duplicates, [
      {
        normalized: "L17110MH1973PLC019786",
        firstSeenLine: 1,
        duplicateLines: [4],
      },
    ]);
    assert.deepEqual(
      batch.results.map((r) => r.lineNumber),
      [1, 5, 6],
    );
  });

  it("parses 1,500 lines cleanly", () => {
    const lines = Array.from({ length: 1500 }, (_, i) => {
      const reg = String(i + 1).padStart(6, "0");
      return `U72900MH2020PTC${reg}`;
    }).join("\n");

    const batch = parseIdentifiers(lines, { currentYear: FIXED_YEAR });
    assert.equal(batch.summary.uniqueCount, 1500);
    assert.equal(batch.summary.validCount, 1500);
    assert.equal(batch.summary.invalidCount, 0);
  });

  it("parses SAMPLE_FIXTURE_TEXT with expected counts", () => {
    const batch = parseIdentifiers(SAMPLE_FIXTURE_TEXT, {
      currentYear: FIXED_YEAR,
    });
    assert.equal(batch.summary.validCount, 6);
    assert.equal(batch.summary.invalidCount, 12);
    assert.equal(batch.summary.blankLinesSkipped, 1);
    assert.equal(batch.summary.duplicateCount, 1);
  });
});

describe("export helpers", () => {
  it("exports valid JSON and RFC-4180 CSV with formula-injection protection", () => {
    const batch = parseIdentifiers("=CMD()\nL17110MH1973PLC019786", {
      currentYear: FIXED_YEAR,
    });

    const json = exportResultsAsJson(batch);
    const reparsed = JSON.parse(json);
    assert.equal(reparsed.summary.validCount, 1);
    assert.equal(reparsed.summary.invalidCount, 1);

    const csv = exportResultsAsCsv(batch);
    const csvLines = csv.split("\n");
    assert.equal(csvLines.length, 3);
    assert.ok(csvLines[0].startsWith("lineNumber,raw,normalized,"));
    // '=CMD() neutralized with leading apostrophe
    assert.ok(csvLines[1].includes("'=CMD()"));
  });
});
