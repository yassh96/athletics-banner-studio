export interface StudentEntry {
  category: string;
  no: string;
  bibNo: string;
  studentName: string;
  schoolName: string;
}

export interface CategoryGroup {
  category: string;
  students: StudentEntry[];
}

export interface StudentParseResult {
  students: StudentEntry[];
  issues: string[];
}

export type StudentColumn = keyof StudentEntry;
export type ColumnMapping = Partial<Record<StudentColumn, number>>;

export interface RawSheetInput {
  name: string;
  rows: unknown[][];
}

export interface ParsedSheetMeta {
  name: string;
  rows: unknown[][];
  headerRowIndex: number;
  headers: string[];
  detectedMapping: ColumnMapping;
}

export interface WorkbookParseResult {
  sheets: ParsedSheetMeta[];
  students: StudentEntry[];
  issues: string[];
  activeMapping: ColumnMapping;
  headers: string[];
}

const columnAliases: Record<string, StudentColumn> = {
  category: "category",
  cat: "category",
  event: "category",
  eventcategory: "category",
  agegroup: "category",
  group: "category",
  division: "category",
  racecategory: "category",
  class: "category",
  no: "no",
  srno: "no",
  sno: "no",
  slno: "no",
  serialno: "no",
  serialnumber: "no",
  serial: "no",
  sr: "no",
  number: "no",
  num: "no",
  bibno: "bibNo",
  bibnumber: "bibNo",
  bib: "bibNo",
  chestno: "bibNo",
  chestnumber: "bibNo",
  raceno: "bibNo",
  tagno: "bibNo",
  nameofstudent: "studentName",
  nameofthestudent: "studentName",
  studentname: "studentName",
  name: "studentName",
  participant: "studentName",
  participantname: "studentName",
  athlete: "studentName",
  athletename: "studentName",
  fullname: "studentName",
  competitor: "studentName",
  player: "studentName",
  school: "schoolName",
  schoolname: "schoolName",
  nameoftheschool: "schoolName",
  nameofschool: "schoolName",
  institution: "schoolName",
  club: "schoolName",
  team: "schoolName",
  academy: "schoolName",
};

function cleanCell(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function matchColumnAlias(value: unknown): StudentColumn | undefined {
  const norm = normalizeHeader(value);
  if (!norm) return undefined;
  if (columnAliases[norm]) return columnAliases[norm];

  // Fuzzy substring matching (check school before generic name)
  if (
    norm.includes("school") ||
    norm.includes("academy") ||
    norm.includes("institution") ||
    norm.includes("college") ||
    norm.includes("club") ||
    norm.includes("team")
  ) {
    return "schoolName";
  }
  if (
    norm.includes("bib") ||
    norm.includes("chest") ||
    norm.includes("tagno") ||
    norm.includes("raceno")
  ) {
    return "bibNo";
  }
  if (
    norm.includes("category") ||
    norm.includes("agegroup") ||
    norm.includes("division") ||
    norm.includes("event") ||
    norm.includes("group")
  ) {
    return "category";
  }
  if (
    norm === "no" ||
    norm.includes("serial") ||
    norm.includes("srno") ||
    norm.includes("slno") ||
    norm.includes("sno")
  ) {
    return "no";
  }
  if (
    norm.includes("student") ||
    norm.includes("participant") ||
    norm.includes("athlete") ||
    norm.includes("competitor") ||
    norm.includes("player") ||
    norm.includes("name")
  ) {
    return "studentName";
  }
  return undefined;
}

export function detectHeaderAndMapping(rows: unknown[][]): {
  headerRowIndex: number;
  headers: string[];
  mapping: ColumnMapping;
} {
  let bestRowIndex = -1;
  let bestScore = 0;
  let bestMapping: ColumnMapping = {};

  const scanLimit = Math.min(rows.length, 20);
  for (let r = 0; r < scanLimit; r += 1) {
    const row = rows[r];
    if (!row) continue;
    const mapping: ColumnMapping = {};
    let score = 0;
    row.forEach((cell, colIdx) => {
      const matched = matchColumnAlias(cell);
      if (matched && mapping[matched] === undefined) {
        mapping[matched] = colIdx;
        score += 1;
      }
    });
    if (score > bestScore) {
      bestScore = score;
      bestRowIndex = r;
      bestMapping = mapping;
    }
  }

  // Fallback: if no header row matched >= 2 aliases, use the first row with >= 2 non-empty cells
  if (bestScore < 2) {
    const fallbackIndex = rows.findIndex(
      (row) => row && row.filter((cell) => cleanCell(cell) !== "").length >= 2,
    );
    bestRowIndex = fallbackIndex >= 0 ? fallbackIndex : 0;
    const fallbackRow = rows[bestRowIndex] ?? [];
    // If we had 1 match on that row, keep it; otherwise assign positional defaults
    const mapping: ColumnMapping = {};
    fallbackRow.forEach((cell, colIdx) => {
      const matched = matchColumnAlias(cell);
      if (matched && mapping[matched] === undefined) {
        mapping[matched] = colIdx;
      }
    });
    if (Object.keys(mapping).length === 0 && fallbackRow.length >= 2) {
      if (fallbackRow.length >= 5) {
        mapping.category = 0;
        mapping.no = 1;
        mapping.bibNo = 2;
        mapping.studentName = 3;
        mapping.schoolName = 4;
      } else if (fallbackRow.length === 4) {
        mapping.no = 0;
        mapping.bibNo = 1;
        mapping.studentName = 2;
        mapping.schoolName = 3;
      } else {
        mapping.studentName = 0;
        mapping.schoolName = 1;
      }
    }
    bestMapping = mapping;
  }

  const headerRow = rows[bestRowIndex] ?? [];
  const maxCols = rows.reduce((max, row) => Math.max(max, row?.length ?? 0), headerRow.length);
  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const label = cleanCell(headerRow[idx]);
    return label || `Column ${idx + 1}`;
  });

  return {
    headerRowIndex: Math.max(0, bestRowIndex),
    headers,
    mapping: bestMapping,
  };
}

function compareEntries(left: StudentEntry, right: StudentEntry): number {
  const leftNumber = Number.parseFloat(left.no);
  const rightNumber = Number.parseFloat(right.no);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }
  return left.no.localeCompare(right.no, "en", { numeric: true, sensitivity: "base" });
}

export function extractStudentsFromSheet(
  sheetName: string,
  rows: unknown[][],
  headerRowIndex: number,
  mapping: ColumnMapping,
  defaultCategoryFallback = "ALL PARTICIPANTS",
): { students: StudentEntry[]; issues: string[] } {
  const students: StudentEntry[] = [];
  const issues: string[] = [];

  for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row || row.every((cell) => cleanCell(cell) === "")) continue;

    const read = (column: StudentColumn) => {
      const columnIndex = mapping[column];
      return columnIndex === undefined || columnIndex < 0 ? "" : cleanCell(row[columnIndex]);
    };

    const rawCategory = read("category");
    const category = rawCategory || cleanCell(sheetName) || defaultCategoryFallback;
    const studentName = read("studentName");

    // Skip rows missing student name (or category when category column was explicitly mapped)
    if (!studentName) {
      issues.push(
        `Row ${index + 1} (${sheetName}) was skipped because Name of the Student is empty.`,
      );
      continue;
    }
    if (mapping.category !== undefined && mapping.category >= 0 && !rawCategory) {
      issues.push(`Row ${index + 1} (${sheetName}) was skipped because Category is empty.`);
      continue;
    }

    students.push({
      category,
      no: read("no"),
      bibNo: read("bibNo"),
      studentName,
      schoolName: read("schoolName"),
    });
  }

  return { students, issues };
}

export function parseWorkbookSheets(
  rawSheets: RawSheetInput[],
  manualMapping?: ColumnMapping,
): WorkbookParseResult {
  const parsedSheets: ParsedSheetMeta[] = [];
  const allStudents: StudentEntry[] = [];
  const allIssues: string[] = [];

  for (const sheet of rawSheets) {
    const hasData = sheet.rows.some((row) => row && row.some((cell) => cleanCell(cell) !== ""));
    if (!hasData) continue;
    const detected = detectHeaderAndMapping(sheet.rows);
    parsedSheets.push({
      name: sheet.name,
      rows: sheet.rows,
      headerRowIndex: detected.headerRowIndex,
      headers: detected.headers,
      detectedMapping: detected.mapping,
    });
  }

  const primarySheet = parsedSheets[0];
  const activeMapping = manualMapping ?? primarySheet?.detectedMapping ?? {};
  const headers = primarySheet?.headers ?? [];

  for (const sheet of parsedSheets) {
    const sheetMapping = manualMapping ?? sheet.detectedMapping;
    const { students, issues } = extractStudentsFromSheet(
      sheet.name,
      sheet.rows,
      sheet.headerRowIndex,
      sheetMapping,
    );
    allStudents.push(...students);
    allIssues.push(...issues);
  }

  if (allStudents.length === 0 && allIssues.length === 0) {
    allIssues.push("No student rows were found beneath the column headings.");
  }

  return {
    sheets: parsedSheets,
    students: allStudents,
    issues: allIssues,
    activeMapping,
    headers,
  };
}

export function parseStudentMatrix(rows: unknown[][]): StudentParseResult {
  const { headerRowIndex, mapping } = detectHeaderAndMapping(rows);
  if (mapping.studentName === undefined) {
    return {
      students: [],
      issues: ["Could not locate a student name column in the spreadsheet."],
    };
  }

  const { students, issues } = extractStudentsFromSheet("", rows, headerRowIndex, mapping, "");
  // Keep strict check for single-matrix rows missing category when no sheet tab exists
  const validStudents: StudentEntry[] = [];
  for (const student of students) {
    if (!student.category) {
      issues.push("A row was skipped because Category is empty.");
      continue;
    }
    validStudents.push(student);
  }

  if (validStudents.length === 0 && issues.length === 0) {
    issues.push("No student rows were found beneath the column headings.");
  }

  return { students: validStudents, issues };
}

export function groupStudents(
  students: StudentEntry[],
  options?: { autoRenumber?: boolean },
): CategoryGroup[] {
  const autoRenumber = options?.autoRenumber ?? false;
  const categories = new Map<string, CategoryGroup>();

  for (const student of students) {
    const label = cleanCell(student.category);
    if (!label) continue;
    const key = formatCategoryLabel(label);
    const current = categories.get(key);
    if (current) current.students.push(student);
    else categories.set(key, { category: label, students: [student] });
  }

  return Array.from(categories.values())
    .sort((left, right) =>
      left.category.localeCompare(right.category, "en", { numeric: true, sensitivity: "base" }),
    )
    .map((group) => {
      const sorted = [...group.students].sort(compareEntries);
      return {
        ...group,
        students: sorted.map((student, index) => ({
          ...student,
          no: autoRenumber ? String(index + 1) : student.no || String(index + 1),
        })),
      };
    });
}

export function filterStudents(students: StudentEntry[], query: string): StudentEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return students;
  return students.filter(
    (s) =>
      s.category.toLowerCase().includes(needle) ||
      s.no.toLowerCase().includes(needle) ||
      s.bibNo.toLowerCase().includes(needle) ||
      s.studentName.toLowerCase().includes(needle) ||
      s.schoolName.toLowerCase().includes(needle),
  );
}

export function buildRosterExportRows(groups: CategoryGroup[]): string[][] {
  const rows: string[][] = [["Category", "No", "Bib No", "Name of the Student", "School Name"]];
  for (const group of groups) {
    const cat = formatCategoryLabel(group.category);
    for (const s of group.students) {
      rows.push([cat, s.no, s.bibNo, s.studentName, s.schoolName]);
    }
  }
  return rows;
}

export function splitGroupsByColumns(
  groups: CategoryGroup[],
  columnsPerRow: number,
): CategoryGroup[][] {
  if (groups.length === 0) return [];
  const cols = Math.max(1, Math.floor(columnsPerRow));
  if (groups.length === 9 && cols === 4) {
    return [groups.slice(0, 4), groups.slice(4)];
  }
  const rows: CategoryGroup[][] = [];
  for (let index = 0; index < groups.length; index += cols) {
    rows.push(groups.slice(index, index + cols));
  }
  return rows;
}

export function formatCategoryLabel(category: string): string {
  return category
    .trim()
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

const SAMPLE_FIRST_NAMES = [
  "Aarav",
  "Vivaan",
  "Aditya",
  "Vihaan",
  "Arjun",
  "Sai",
  "Reyansh",
  "Ayaan",
  "Krishna",
  "Ishaan",
  "Shaurya",
  "Atharv",
  "Advik",
  "Pranav",
  "Kabir",
  "Rohan",
  "Siddharth",
  "Karan",
  "Devansh",
  "Harshvardhan",
  "Nikhil",
  "Tanmay",
  "Yash",
  "Manav",
];

const SAMPLE_LAST_NAMES = [
  "Sharma",
  "Verma",
  "Patel",
  "Rao",
  "Nair",
  "Kulkarni",
  "Deshmukh",
  "Chatterjee",
  "Subramanian",
  "Bhattacharya",
  "Reddy",
  "Iyer",
  "Menon",
  "Mehta",
  "Joshi",
  "Malhotra",
  "Krishnamurthy",
  "Venkataraman",
  "Choudhary",
  "Agarwal",
];

const SAMPLE_SCHOOLS = [
  "St. Xavier's High School",
  "Delhi Public School",
  "National Public Academy",
  "Kendriya Vidyalaya",
  "Bishop Cotton Boys' School",
  "Podar International School",
  "Ryan International Academy",
  "Greenwood High International",
  "Oakridge Public School",
  "Carmel Convent High School",
  "Modern Vidya Niketan",
  "Sardar Patel Vidyalaya",
];

export function generateSampleStudents(perCategory = 60): StudentEntry[] {
  const categories = Array.from({ length: 9 }, (_, i) => `BOYS - ${i + 7}`);
  const entries: StudentEntry[] = [];
  let bibCounter = 1001;

  categories.forEach((category, catIdx) => {
    for (let i = 0; i < perCategory; i += 1) {
      const first = SAMPLE_FIRST_NAMES[(i * 7 + catIdx * 3) % SAMPLE_FIRST_NAMES.length] ?? "Aarav";
      const last = SAMPLE_LAST_NAMES[(i * 11 + catIdx * 5) % SAMPLE_LAST_NAMES.length] ?? "Sharma";
      const school =
        SAMPLE_SCHOOLS[(i * 5 + catIdx * 2) % SAMPLE_SCHOOLS.length] ?? "Public School";
      entries.push({
        category,
        no: String(i + 1),
        bibNo: `B-${bibCounter++}`,
        studentName: `${first} ${last}`,
        schoolName: school,
      });
    }
  });

  return entries;
}
