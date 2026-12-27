# FileSure CIN & LLPIN Checker

A zero-dependency, client-side validator and decoder for Indian 21-character **Corporate Identification Numbers (CIN)** and 8-character **Limited Liability Partnership Identification Numbers (LLPIN)**, designed for chartered accountants, lawyers, and business owners.

## Screenshot

![FileSure CIN & LLPIN Checker Demo](./screenshots/cin-llpin-checker-demo.png)

## Features

- **100% Client-Side Processing**: Runs entirely in the browser with no external runtime dependencies or server calls.
- **21-Character CIN Decoding & Validation**: Parses listing status (`L`/`U`), 5-digit NIC code, 2-letter RoC state/UT code, 4-digit incorporation year (`1850`–current year), 3-letter company structure code, and 6-digit registration number, plus cross-field checks (e.g., `L` + `OPC` error, `L` + `PTC` warning).
- **LLPIN Validation**: Validates `AAA-1234` format, 3-letter prefix, and 4-digit registration number.
- **Field-Level Errors & Inline Highlights**: Evaluates all segments in a single pass, highlights exact invalid characters, and provides plain-English explanations and fix hints.
- **Batch Hygiene & Scale**: Normalizes whitespace/case/invisible characters, skips blank lines, deduplicates entries with line-number tracking, and uses 150 ms debounced parsing with 50-row pagination so 2,000+ line pastes remain responsive.
- **Exports & Sample Data**: One-click sample batch loader, clipboard copy for valid IDs, and RFC-4180 CSV (with spreadsheet formula-injection neutralization) and JSON exports.

## Project Structure

```text
├── index.html                      # Application shell & semantic layout
├── package.json                    # Scripts (dev, build, test)
├── tsconfig.json                   # TypeScript configuration
├── scripts/
│   ├── serve.mjs                   # Local dev server (http://127.0.0.1:4173)
│   └── build.mjs                   # Static dist/ bundler using Node stripTypeScriptTypes
├── src/
│   ├── main.ts                     # UI state, pagination, filters, and DOM rendering
│   ├── styles.css                  # Responsive styles (360px+) & prefers-reduced-motion
│   └── lib/
│       ├── identifierParser.ts     # Pure parser, normalizer, sample fixtures & CSV/JSON export
│       └── identifierParser.test.ts# Node built-in unit tests (22 tests)
├── dist/                           # Built static bundle (ready for static hosting)
├── screenshots/
│   └── cin-llpin-checker-demo.png  # Live browser screenshot (KPIs & expanded rows)
└── ai-chats/
    └── session-transcript.md       # Unedited AI chat transcript
```

## Getting Started

**Prerequisites:** Node.js `>= 22.6` (tested on `v26.13.1`; uses built-in `node --test` and `stripTypeScriptTypes`, no `npm install` required).

```bash
# Run unit tests
npm test

# Start local dev server (http://127.0.0.1:4173)
npm run dev

# Build static production bundle to dist/
npm run build
```

## Deployment

`npm run build` outputs a self-contained static site to `dist/` using relative `./` asset paths, compatible with:

- **Vercel / Netlify**: Set build command to `npm run build` and output/publish directory to `dist` (Node `>= 22.6`).
- **GitHub Pages**: Publish the `dist/` directory via GitHub Actions.

## Compliance Disclaimer

This tool performs structural and format verification against standard MCA CIN/LLPIN rules. It does **not** query live MCA V3 master data, verify active or strike-off status, or replace statutory filings.
