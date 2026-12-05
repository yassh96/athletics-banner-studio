import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import {
  buildRosterExportRows,
  filterStudents,
  generateSampleStudents,
  groupStudents,
  parseStudentMatrix,
  parseWorkbookSheets,
  splitGroupsByColumns,
} from "@/lib/sports-board";
import {
  createBoardSvg,
  DEFAULT_BOARD_COLORS,
  DEFAULT_COLUMN_WIDTHS,
} from "@/lib/sports-board-export";

describe("sports event roster", () => {
  it("groups categories in natural order and places four categories above the remaining five", () => {
    const students = Array.from({ length: 9 }, (_, index) => ({
      category: `BOYS-${index + 7}`,
      no: "1",
      bibNo: `B-${index + 7}`,
      studentName: `Student ${index + 7}`,
      schoolName: "Sample School",
    }));

    const groups = groupStudents([...students].reverse());
    const rows = splitGroupsByColumns(groups, 4);

    expect(groups.map((group) => group.category)).toEqual([
      "BOYS-7",
      "BOYS-8",
      "BOYS-9",
      "BOYS-10",
      "BOYS-11",
      "BOYS-12",
      "BOYS-13",
      "BOYS-14",
      "BOYS-15",
    ]);
    expect(rows.map((row) => row.map((group) => group.category))).toEqual([
      ["BOYS-7", "BOYS-8", "BOYS-9", "BOYS-10"],
      ["BOYS-11", "BOYS-12", "BOYS-13", "BOYS-14", "BOYS-15"],
    ]);
  });

  it("reads the required spreadsheet columns and skips rows missing a name or category", () => {
    const result = parseStudentMatrix([
      ["Category", "No", "Bib No", "Name of the Student", "School Name"],
      ["BOYS-7", 1, "A-7", "Aarav Rao", "North School"],
      ["BOYS-7", 2, "A-8", "", "North School"],
      ["", 3, "A-9", "Mira Das", "North School"],
    ]);

    expect(result.students).toEqual([
      {
        category: "BOYS-7",
        no: "1",
        bibNo: "A-7",
        studentName: "Aarav Rao",
        schoolName: "North School",
      },
    ]);
    expect(result.issues).toHaveLength(2);
  });

  it("handles messy headers, extra spaces, and missing serial numbers gracefully", () => {
    const result = parseStudentMatrix([
      ["  Event  Category ", " Bib # ", " Participant   Name ", " School / Club "],
      ["  boys -  7 ", " B-101 ", "  Rohan   Sharma ", "  St. Xavier's  School "],
      ["  BOYS-7 ", " B-102 ", "  Aarav   Patel ", "  Delhi Public School "],
    ]);

    expect(result.issues).toHaveLength(0);
    expect(result.students).toHaveLength(2);
    const groups = groupStudents(result.students);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.students.map((s) => s.no)).toEqual(["1", "2"]);
    expect(groups[0]?.students[0]?.studentName).toBe("Rohan Sharma");
  });

  it("generates 500+ sample rows and renders a standalone vector SVG", () => {
    const sample = generateSampleStudents(60);
    expect(sample.length).toBeGreaterThanOrEqual(500);
    const groups = groupStudents(sample);
    const categoryRows = splitGroupsByColumns(groups, 4);
    const svg = createBoardSvg({
      eventTitle: "Athletics Kids Cup",
      organizer: "UBS",
      fontSize: 10,
      widthFt: 12,
      heightFt: 8,
      logoDataUrl: null,
      categoryRows,
    });

    expect(svg).toContain('width="144in" height="96in"');
    expect(svg).toContain("<rect ");
    expect(svg).toContain("<text ");
    expect(svg).toContain("BOYS - 7");
    expect(svg).toContain(">Athletics</text>");
    expect(svg).toContain(">Kids Cup</text>");
    expect(svg).toContain(">No.</text>");
    expect(svg).toContain(">Bib No.</text>");
    expect(svg).toContain('text-anchor="start"');
    expect(svg).toContain('text-anchor="middle"');
  });

  it("wraps arbitrary category counts cleanly by columns per row", () => {
    const groups = Array.from({ length: 12 }, (_, i) => ({
      category: `BOYS - ${i + 7}`,
      students: [],
    }));
    const rows = splitGroupsByColumns(groups, 4);
    expect(rows.map((r) => r.length)).toEqual([4, 4, 4]);
  });

  it("parses multi-sheet .xlsx files with messy title rows and fuzzy headers using sheet names as categories", () => {
    const wb = XLSX.utils.book_new();
    const sheet7 = XLSX.utils.aoa_to_sheet([
      ["ANNUAL SPORTS MEET 2026"],
      ["Venue: Main Ground"],
      ["Sr.", "Bib", "Athlete", "Institution"],
      [1, "701", "Vivaan Verma", "National Public Academy"],
      [2, "702", "Aditya Nair", "St. Xavier's High School"],
    ]);
    const sheet8 = XLSX.utils.aoa_to_sheet([
      ["Sr.", "Bib", "Athlete", "Institution"],
      [1, "801", "Kabir Mehta", "Delhi Public School"],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet7, "BOYS-7");
    XLSX.utils.book_append_sheet(wb, sheet8, "BOYS-8");

    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const readWb = XLSX.read(buffer, { type: "array" });
    const rawSheets = readWb.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json<unknown[]>(readWb.Sheets[name]!, {
        header: 1,
        raw: false,
        defval: "",
      }),
    }));

    const parsed = parseWorkbookSheets(rawSheets);
    expect(parsed.students).toHaveLength(3);
    const groups = groupStudents(parsed.students);
    expect(groups.map((g) => g.category)).toEqual(["BOYS-7", "BOYS-8"]);
    expect(groups[0]?.students[0]?.studentName).toBe("Vivaan Verma");
    expect(groups[1]?.students[0]?.schoolName).toBe("Delhi Public School");
  });

  it("applies custom column widths and custom color theme in vector SVG output", () => {
    const groups = groupStudents([
      {
        category: "BOYS-7",
        no: "1",
        bibNo: "B-101",
        studentName: "Aarav Sharma",
        schoolName: "Podar International School",
      },
    ]);
    const svg = createBoardSvg({
      eventTitle: "Athletics Kids Cup",
      organizer: "UBS",
      fontSize: 10,
      widthFt: 12,
      heightFt: 8,
      columnWidths: DEFAULT_COLUMN_WIDTHS,
      colors: {
        ...DEFAULT_BOARD_COLORS,
        categoryBg: "#F3F4F6",
        headerBg: "#991B1B",
        borderColor: "#111111",
      },
      logoDataUrl: null,
      categoryRows: [groups],
    });

    expect(svg).toContain('fill="#F3F4F6"');
    expect(svg).toContain('fill="#991B1B"');
    expect(svg).toContain('stroke="#111111"');
    expect(svg).not.toContain("#2B303A");
  });

  it("supports search filtering, No auto-renumber toggle (keeping Bib No intact), and roster export rows", () => {
    const entries = [
      {
        category: "BOYS-7",
        no: "10",
        bibNo: "B-901",
        studentName: "Aarav Rao",
        schoolName: "North School",
      },
      {
        category: "BOYS-7",
        no: "25",
        bibNo: "B-902",
        studentName: "Kabir Das",
        schoolName: "South School",
      },
    ];

    const renumbered = groupStudents(entries, { autoRenumber: true });
    expect(renumbered[0]?.students.map((s) => s.no)).toEqual(["1", "2"]);
    expect(renumbered[0]?.students.map((s) => s.bibNo)).toEqual(["B-901", "B-902"]);

    const preserved = groupStudents(entries, { autoRenumber: false });
    expect(preserved[0]?.students.map((s) => s.no)).toEqual(["10", "25"]);

    expect(filterStudents(entries, "kabir")).toHaveLength(1);
    expect(buildRosterExportRows(renumbered)).toEqual([
      ["Category", "No", "Bib No", "Name of the Student", "School Name"],
      ["BOYS - 7", "1", "B-901", "Aarav Rao", "North School"],
      ["BOYS - 7", "2", "B-902", "Kabir Das", "South School"],
    ]);
  });
});
