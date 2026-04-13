export type ParsedCsv = {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
};

export function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

export function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase();
}

const DELIMITERS = ["\t", ",", ";", "|"] as const;

function countUnquotedDelimiters(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && char === delimiter) {
      count += 1;
    }
  }

  return count;
}

function detectDelimiter(line: string): string {
  if (countUnquotedDelimiters(line, "\t") > 0) {
    return "\t";
  }

  let selectedDelimiter = ",";
  let selectedScore = -1;

  for (const delimiter of DELIMITERS) {
    const score = countUnquotedDelimiters(line, delimiter);
    if (score > selectedScore) {
      selectedScore = score;
      selectedDelimiter = delimiter;
    }
  }

  return selectedDelimiter;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === delimiter && !inQuotes) {
      out.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  out.push(current);
  return out.map((value) => value.trim());
}

export function parseCsvText(csvText: string): ParsedCsv {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return {
      headers: [],
      rows: [],
      errors: ["CSV is empty"]
    };
  }

  const delimiter = detectDelimiter(lines[0]);
  const rawHeaders = parseDelimitedLine(lines[0], delimiter);
  const normalizedHeaders = rawHeaders.map(normalizeHeader);
  const rows: Record<string, string>[] = [];
  const errors: string[] = [];

  const headerSet = new Set<string>();
  normalizedHeaders.forEach((header, index) => {
    if (!header) {
      errors.push(`Header at index ${index} is empty`);
      return;
    }

    if (headerSet.has(header)) {
      errors.push(`Duplicate header: ${header}`);
      return;
    }

    headerSet.add(header);
  });

  for (let lineIndex = 1; lineIndex < lines.length; lineIndex += 1) {
    const values = parseDelimitedLine(lines[lineIndex], delimiter);

    if (values.length > normalizedHeaders.length) {
      errors.push(
        `Row ${lineIndex + 1} has ${values.length} columns, expected ${normalizedHeaders.length}`
      );
      continue;
    }

    const row: Record<string, string> = {};
    normalizedHeaders.forEach((header, colIndex) => {
      row[header] = values[colIndex] ?? "";
    });

    rows.push(row);
  }

  return {
    headers: normalizedHeaders,
    rows,
    errors
  };
}

export function selectIdColumn(headers: string[], requestedIdColumn?: string): string {
  const normalizedRequested = requestedIdColumn ? normalizeHeader(requestedIdColumn) : "";
  const normalizedHeaders = headers.map(normalizeHeader);

  if (normalizedRequested && normalizedHeaders.includes(normalizedRequested)) {
    return normalizedRequested;
  }

  const knownCandidates = ["student_id", "studentid", "id", "roll_no", "roll_number"];
  const detected = knownCandidates.find((candidate) => normalizedHeaders.includes(candidate));

  if (!detected) {
    throw new Error("Unable to detect student ID column from CSV headers");
  }

  return detected;
}
