import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpFromLine,
  Check,
  Download,
  FileImage,
  FileSpreadsheet,
  ImagePlus,
  LoaderCircle,
  Minus,
  Palette,
  PencilLine,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  createBoardSvg,
  createPrintPdf,
  DEFAULT_BOARD_COLORS,
  DEFAULT_COLUMN_WIDTHS,
  type BoardColorTheme,
  type ColumnWidthRatios,
} from "@/lib/sports-board-export";
import {
  buildRosterExportRows,
  filterStudents,
  formatCategoryLabel,
  generateSampleStudents,
  groupStudents,
  parseWorkbookSheets,
  splitGroupsByColumns,
  type CategoryGroup,
  type ColumnMapping,
  type RawSheetInput,
  type StudentColumn,
  type StudentEntry,
} from "@/lib/sports-board";

const emptyPreviewGroups: CategoryGroup[] = [
  { category: "BOYS-7", students: [] },
  { category: "BOYS-8", students: [] },
  { category: "BOYS-9", students: [] },
  { category: "BOYS-10", students: [] },
  { category: "BOYS-11", students: [] },
  { category: "BOYS-12", students: [] },
  { category: "BOYS-13", students: [] },
  { category: "BOYS-14", students: [] },
  { category: "BOYS-15", students: [] },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Athletics Kids Cup | UBS — Event Board" },
      {
        name: "description",
        content:
          "Arrange student race entries by category and export a 12 × 8 ft sports event notice board.",
      },
      { property: "og:title", content: "Athletics Kids Cup | UBS — Event Board" },
      {
        property: "og:description",
        content: "Build a category-organized sports notice board from an Excel or CSV roster.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SportsNoticeBoard,
});

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function safeFileName(value: string) {
  const result = value
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return result || "athletics-event-board";
}

function CategoryTable({
  group,
  fontSize,
  rowPadding,
}: {
  group: CategoryGroup;
  fontSize: number;
  rowPadding: number;
}) {
  const rowFontSize =
    group.students.length > 0
      ? Math.min(
          fontSize * 0.82,
          Math.max(3.6, (165 / group.students.length) * (1.1 - rowPadding * 0.1)),
        )
      : fontSize * 0.82;

  return (
    <section
      className="category-block"
      aria-label={`${formatCategoryLabel(group.category)} participants`}
    >
      <h3 className="category-title">{formatCategoryLabel(group.category)}</h3>
      <div className="category-table" role="table" aria-label={`${group.category} student list`}>
        <div className="category-table-head board-grid-cells" role="row">
          <div className="grid-cell" role="columnheader">
            No.
          </div>
          <div className="grid-cell" role="columnheader">
            Bib No.
          </div>
          <div className="grid-cell grid-cell-left" role="columnheader">
            Name of the Student
          </div>
          <div className="grid-cell grid-cell-left" role="columnheader">
            School Name
          </div>
        </div>
        <div
          className="category-table-body"
          role="rowgroup"
          style={{ "--row-font-size": `${rowFontSize}px` } as CSSProperties}
        >
          {group.students.length > 0 ? (
            group.students.map((student, index) => (
              <div
                className="participant-row board-grid-cells"
                role="row"
                key={`${student.no}-${student.bibNo}-${index}`}
              >
                <div className="grid-cell" role="cell">
                  {student.no || "—"}
                </div>
                <div className="grid-cell" role="cell">
                  {student.bibNo || "—"}
                </div>
                <div className="grid-cell grid-cell-left student-name-cell" role="cell">
                  {student.studentName}
                </div>
                <div className="grid-cell grid-cell-left student-school-cell" role="cell">
                  {student.schoolName || "—"}
                </div>
              </div>
            ))
          ) : (
            <div className="participant-row board-grid-cells empty-preview-row" role="row">
              <div className="grid-cell" role="cell">
                —
              </div>
              <div className="grid-cell" role="cell">
                —
              </div>
              <div className="grid-cell grid-cell-left" role="cell">
                —
              </div>
              <div className="grid-cell grid-cell-left" role="cell">
                —
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function SportsNoticeBoard() {
  const rosterInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const sponsorLogoInput = useRef<HTMLInputElement>(null);
  const [students, setStudents] = useState<StudentEntry[]>([]);
  const [rosterName, setRosterName] = useState("");
  const [rosterStatus, setRosterStatus] = useState("");
  const [rosterStatusKind, setRosterStatusKind] = useState<"success" | "error" | "">("");
  const [readingRoster, setReadingRoster] = useState(false);
  const [draggingRoster, setDraggingRoster] = useState(false);
  const [eventTitle, setEventTitle] = useState("Athletics Kids Cup");
  const [organizer, setOrganizer] = useState("UBS");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState("");
  const [sponsorLogoDataUrl, setSponsorLogoDataUrl] = useState<string | null>(null);
  const [sponsorLogoName, setSponsorLogoName] = useState("");
  const [fontSize, setFontSize] = useState(10);
  const [rowPadding, setRowPadding] = useState(1);
  const [widthFt, setWidthFt] = useState(12);
  const [heightFt, setHeightFt] = useState(8);
  const [columnsPerRow, setColumnsPerRow] = useState(4);
  const [columnWidths, setColumnWidths] = useState<ColumnWidthRatios>(DEFAULT_COLUMN_WIDTHS);
  const [colors, setColors] = useState<BoardColorTheme>(DEFAULT_BOARD_COLORS);
  const [rawSheets, setRawSheets] = useState<RawSheetInput[]>([]);
  const [sheetHeaders, setSheetHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [autoRenumber, setAutoRenumber] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [newStudent, setNewStudent] = useState<StudentEntry>({
    category: "BOYS - 7",
    no: "",
    bibNo: "",
    studentName: "",
    schoolName: "",
  });
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [printAsset, setPrintAsset] = useState<{ svgMarkup: string; blob: Blob } | null>(null);
  const [pdfError, setPdfError] = useState("");

  const filteredStudents = useMemo(
    () => filterStudents(students, searchQuery),
    [students, searchQuery],
  );
  const groups = useMemo(
    () =>
      students.length > 0 ? groupStudents(filteredStudents, { autoRenumber }) : emptyPreviewGroups,
    [students.length, filteredStudents, autoRenumber],
  );
  const allGroups = useMemo(
    () => (students.length > 0 ? groupStudents(students, { autoRenumber }) : []),
    [students, autoRenumber],
  );
  const categoryRows = useMemo(
    () => splitGroupsByColumns(groups, columnsPerRow),
    [groups, columnsPerRow],
  );
  const maxRowCols = useMemo(
    () => Math.max(1, ...categoryRows.map((row) => row.length)),
    [categoryRows],
  );
  const svgMarkup = useMemo(
    () =>
      createBoardSvg({
        eventTitle,
        organizer,
        fontSize,
        rowPadding,
        widthFt,
        heightFt,
        columnWidths,
        colors,
        logoDataUrl,
        sponsorLogoDataUrl,
        categoryRows,
      }),
    [
      eventTitle,
      organizer,
      fontSize,
      rowPadding,
      widthFt,
      heightFt,
      columnWidths,
      colors,
      logoDataUrl,
      sponsorLogoDataUrl,
      categoryRows,
    ],
  );

  function loadSampleRoster() {
    const sample = generateSampleStudents(60);
    setRawSheets([]);
    setSheetHeaders([]);
    setColumnMapping({});
    setStudents(sample);
    setRosterName("sample-athletics-540-rows.xlsx");
    setRosterStatus(
      `Loaded ${sample.length} sample students across ${groupStudents(sample).length} categories.`,
    );
    setRosterStatusKind("success");
    setPdfError("");
  }

  function updateColumnMapping(field: StudentColumn, value: string) {
    const nextIndex = value === "auto" ? undefined : Number.parseInt(value, 10);
    const nextMapping: ColumnMapping = { ...columnMapping };
    if (nextIndex === undefined || Number.isNaN(nextIndex)) {
      delete nextMapping[field];
    } else {
      nextMapping[field] = nextIndex;
    }
    setColumnMapping(nextMapping);
    if (rawSheets.length > 0) {
      const parsed = parseWorkbookSheets(rawSheets, nextMapping);
      setStudents(parsed.students);
      setRosterStatus(
        parsed.students.length > 0
          ? `Mapped ${parsed.students.length} students across ${groupStudents(parsed.students).length} categories.`
          : (parsed.issues[0] ?? "No rows matched this mapping."),
      );
      setRosterStatusKind(parsed.students.length > 0 ? "success" : "error");
    }
  }

  function updateColumnWidth(index: 0 | 1 | 2 | 3, value: number) {
    setColumnWidths((prev) => {
      const next: ColumnWidthRatios = [...prev];
      next[index] = Math.max(3, Math.min(75, value));
      return next;
    });
  }

  function updateColor(key: keyof BoardColorTheme, value: string) {
    setColors((prev) => ({ ...prev, [key]: value }));
  }

  function addStudentRow() {
    if (!newStudent.category.trim() || !newStudent.studentName.trim()) return;
    setStudents((prev) => [
      ...prev,
      {
        category: newStudent.category.trim(),
        no: newStudent.no.trim() || String(prev.length + 1),
        bibNo: newStudent.bibNo.trim(),
        studentName: newStudent.studentName.trim(),
        schoolName: newStudent.schoolName.trim(),
      },
    ]);
    setNewStudent((prev) => ({ ...prev, no: "", bibNo: "", studentName: "", schoolName: "" }));
  }

  function updateStudentRow(index: number, field: keyof StudentEntry, value: string) {
    setStudents((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  }

  function deleteStudentRow(index: number) {
    setStudents((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function downloadExcelRoster() {
    if (allGroups.length === 0) return;
    const XLSX = await import("xlsx");
    const rows = buildRosterExportRows(allGroups);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Roster");
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
    saveBlob(
      new Blob([out], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      `${safeFileName(eventTitle)}-roster.xlsx`,
    );
  }

  function downloadCsvRoster() {
    if (allGroups.length === 0) return;
    const rows = buildRosterExportRows(allGroups);
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    saveBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      `${safeFileName(eventTitle)}-roster.csv`,
    );
  }

  async function importRoster(file: File) {
    setReadingRoster(true);
    setRosterStatus("");
    setRosterStatusKind("");
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const loadedSheets: RawSheetInput[] = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        const rows = sheet
          ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "" })
          : [];
        return { name, rows };
      });
      if (loadedSheets.length === 0) throw new Error("No worksheet was found.");

      const result = parseWorkbookSheets(loadedSheets);
      setRawSheets(loadedSheets);
      setSheetHeaders(result.headers);
      setColumnMapping(result.activeMapping);
      setRosterName(file.name);

      if (result.students.length === 0) {
        setRosterStatus(
          result.issues[0] ??
            "No student rows were detected automatically. Use the Column Mapper below.",
        );
        setRosterStatusKind("error");
        return;
      }

      setStudents(result.students);
      const sheetInfo = result.sheets.length > 1 ? ` from ${result.sheets.length} sheets` : "";
      setRosterStatus(
        `Loaded ${result.students.length} students in ${groupStudents(result.students).length} categories${sheetInfo}${result.issues.length ? ` · skipped ${result.issues.length} empty rows` : ""}.`,
      );
      setRosterStatusKind("success");
    } catch {
      setRosterStatus(
        "This file could not be read. Use an .xlsx, .xls, or .csv roster with the required columns.",
      );
      setRosterStatusKind("error");
    } finally {
      setReadingRoster(false);
    }
  }

  function handleRosterDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDraggingRoster(false);
    const file = event.dataTransfer.files[0];
    if (file) void importRoster(file);
  }

  function handleLogoFile(file: File | undefined, target: "event" | "sponsor" = "event") {
    if (!file) return;
    const acceptedType = file.type === "image/png" || file.type === "image/jpeg";
    const acceptedExtension = /\.(png|jpe?g)$/i.test(file.name);
    if (!acceptedType && !acceptedExtension) {
      setRosterStatus("Use a PNG or JPEG image for the logo.");
      setRosterStatusKind("error");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        if (target === "sponsor") {
          setSponsorLogoDataUrl(reader.result);
          setSponsorLogoName(file.name);
        } else {
          setLogoDataUrl(reader.result);
          setLogoName(file.name);
        }
      }
    };
    reader.onerror = () => {
      setRosterStatus("The logo image could not be opened.");
      setRosterStatusKind("error");
    };
    reader.readAsDataURL(file);
  }

  function downloadSvg() {
    const fileName = `${safeFileName(eventTitle)}-${widthFt}x${heightFt}ft.svg`;
    saveBlob(new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" }), fileName);
  }

  async function downloadPdf() {
    if (students.length === 0 || generatingPdf) return;
    setPdfError("");
    if (printAsset && printAsset.svgMarkup === svgMarkup) {
      saveBlob(printAsset.blob, `${safeFileName(eventTitle)}-${widthFt}x${heightFt}ft.pdf`);
      return;
    }

    setGeneratingPdf(true);
    try {
      const blob = await createPrintPdf(svgMarkup, widthFt, heightFt);
      setPrintAsset({ svgMarkup, blob });
      saveBlob(blob, `${safeFileName(eventTitle)}-${widthFt}x${heightFt}ft.pdf`);
    } catch {
      setPdfError("The print PDF could not be generated. Try downloading the Vector SVG instead.");
    } finally {
      setGeneratingPdf(false);
    }
  }

  const categoryCount = students.length > 0 ? groups.length : 9;

  return (
    <main className="sports-app">
      <header className="app-topbar">
        <div className="app-identity">
          <div className="app-mark" aria-hidden="true">
            <Trophy />
          </div>
          <div>
            <p className="app-kicker">SPORTS MEET STUDIO</p>
            <h1>Event notice board</h1>
          </div>
        </div>
        <div className="topbar-spec">
          <span className="spec-indicator" aria-hidden="true" />
          {widthFt} × {heightFt} FT <span className="spec-divider" />{" "}
          {widthFt >= heightFt ? "LANDSCAPE" : "PORTRAIT"}
        </div>
      </header>

      <div className="workspace-main">
        <aside className="control-column" aria-label="Board settings">
          <section className="control-panel roster-panel">
            <div className="panel-heading">
              <div className="panel-icon">
                <FileSpreadsheet aria-hidden="true" />
              </div>
              <div>
                <h2>Student roster</h2>
                <p>
                  {students.length > 0
                    ? `${students.length} participants · ${groups.length} categories`
                    : "Add your event list"}
                </p>
              </div>
            </div>

            <input
              ref={rosterInput}
              className="visually-hidden-input"
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label="Upload student spreadsheet"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void importRoster(file);
                event.currentTarget.value = "";
              }}
            />
            <div
              className={`upload-dropzone${draggingRoster ? " is-dragging" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDraggingRoster(true);
              }}
              onDragLeave={() => setDraggingRoster(false)}
              onDrop={handleRosterDrop}
            >
              <div className="upload-symbol">
                <ArrowUpFromLine aria-hidden="true" />
              </div>
              <Button
                type="button"
                className="upload-action"
                onClick={() => rosterInput.current?.click()}
                disabled={readingRoster}
              >
                {readingRoster ? (
                  <LoaderCircle className="spin-icon" aria-hidden="true" />
                ) : (
                  <Plus aria-hidden="true" />
                )}
                {readingRoster
                  ? "Reading roster"
                  : rosterName
                    ? "Replace roster"
                    : "Choose spreadsheet"}
              </Button>
              <span className="file-types">Excel .xlsx, .xls, or .csv</span>
              {rosterName && <span className="file-name">{rosterName}</span>}
            </div>
            <Button
              type="button"
              variant="outline"
              className="sample-action"
              onClick={loadSampleRoster}
              disabled={readingRoster}
            >
              Load Sample 500+ Rows
            </Button>
            {rosterStatus && (
              <p className={`status-message ${rosterStatusKind}`} role="status">
                {rosterStatusKind === "success" ? (
                  <Check aria-hidden="true" />
                ) : (
                  <X aria-hidden="true" />
                )}
                <span>{rosterStatus}</span>
              </p>
            )}
            {sheetHeaders.length > 0 && (
              <div className="mapper-box">
                <div className="mapper-header">
                  <span>Manual Column Mapper</span>
                </div>
                <div className="mapper-grid">
                  {(
                    [
                      ["category", "Category"],
                      ["no", "No / Sr."],
                      ["bibNo", "Bib No"],
                      ["studentName", "Student Name"],
                      ["schoolName", "School Name"],
                    ] as const
                  ).map(([field, label]) => (
                    <label className="mapper-row" key={field}>
                      <span>{label}</span>
                      <select
                        className="mapper-select"
                        value={
                          columnMapping[field] !== undefined ? String(columnMapping[field]) : "auto"
                        }
                        onChange={(event) => updateColumnMapping(field, event.target.value)}
                      >
                        <option value="auto">
                          {field === "category" ? "Use Sheet Tab Name" : "— Unmapped —"}
                        </option>
                        {sheetHeaders.map((header, idx) => (
                          <option key={`${field}-${idx}`} value={String(idx)}>
                            {header} (Col {idx + 1})
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="control-panel header-panel">
            <div className="panel-heading compact-heading">
              <div className="panel-icon">
                <ImagePlus aria-hidden="true" />
              </div>
              <div>
                <h2>Board header</h2>
                <p>Event and school identity</p>
              </div>
            </div>
            <label className="field-control">
              <span>Event title</span>
              <Input
                value={eventTitle}
                maxLength={70}
                onChange={(event) => setEventTitle(event.target.value)}
              />
            </label>
            <label className="field-control">
              <span>School or organiser</span>
              <Input
                value={organizer}
                maxLength={24}
                onChange={(event) => setOrganizer(event.target.value)}
              />
            </label>
            <div className="logo-control-row">
              <input
                ref={logoInput}
                className="visually-hidden-input"
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                aria-label="Upload event logo"
                onChange={(event) => {
                  handleLogoFile(event.currentTarget.files?.[0], "event");
                  event.currentTarget.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="logo-upload-button"
                onClick={() => logoInput.current?.click()}
              >
                <ImagePlus aria-hidden="true" /> {logoName ? "Change event logo" : "Event logo"}
              </Button>
              {logoName && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="remove-logo-button"
                  aria-label="Remove uploaded event logo"
                  title="Remove event logo"
                  onClick={() => {
                    setLogoDataUrl(null);
                    setLogoName("");
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
              <span className="logo-file-name">{logoName || "PNG/JPEG"}</span>
            </div>
            <div className="logo-control-row">
              <input
                ref={sponsorLogoInput}
                className="visually-hidden-input"
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                aria-label="Upload sponsor logo"
                onChange={(event) => {
                  handleLogoFile(event.currentTarget.files?.[0], "sponsor");
                  event.currentTarget.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="logo-upload-button"
                onClick={() => sponsorLogoInput.current?.click()}
              >
                <ImagePlus aria-hidden="true" />{" "}
                {sponsorLogoName ? "Change sponsor logo" : "Sponsor logo"}
              </Button>
              {sponsorLogoName && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="remove-logo-button"
                  aria-label="Remove uploaded sponsor logo"
                  title="Remove sponsor logo"
                  onClick={() => {
                    setSponsorLogoDataUrl(null);
                    setSponsorLogoName("");
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
              <span className="logo-file-name">{sponsorLogoName || "PNG/JPEG"}</span>
            </div>
          </section>

          <section className="control-panel layout-panel">
            <div className="panel-heading compact-heading">
              <div className="panel-icon">
                <FileImage aria-hidden="true" />
              </div>
              <div>
                <h2>Print layout</h2>
                <p>Dimensions, scale, and grid</p>
              </div>
            </div>
            <div className="dimensions-grid">
              <label className="field-control">
                <span>Width (ft)</span>
                <Input
                  type="number"
                  min={2}
                  max={40}
                  step={1}
                  value={widthFt}
                  onChange={(event) => {
                    const next = Number.parseFloat(event.target.value);
                    if (Number.isFinite(next) && next >= 2 && next <= 40) setWidthFt(next);
                  }}
                />
              </label>
              <label className="field-control">
                <span>Height (ft)</span>
                <Input
                  type="number"
                  min={2}
                  max={40}
                  step={1}
                  value={heightFt}
                  onChange={(event) => {
                    const next = Number.parseFloat(event.target.value);
                    if (Number.isFinite(next) && next >= 2 && next <= 40) setHeightFt(next);
                  }}
                />
              </label>
            </div>
            <div className="setting-control">
              <div className="setting-label-row">
                <label htmlFor="font-size-slider">Text size</label>
                <span className="setting-value">{fontSize} px</span>
              </div>
              <Slider
                id="font-size-slider"
                min={7}
                max={14}
                step={1}
                value={[fontSize]}
                onValueChange={(values) => {
                  const value = values[0];
                  if (value !== undefined) setFontSize(value);
                }}
                aria-label="Text size"
              />
              <div className="range-ends">
                <span>Compact</span>
                <span>Large</span>
              </div>
            </div>
            <div className="setting-control columns-setting">
              <div className="setting-label-row">
                <span>Columns per row</span>
                <span className="setting-value">{columnsPerRow}</span>
              </div>
              <div className="stepper-control">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Fewer columns per row"
                  disabled={columnsPerRow <= 2}
                  onClick={() => setColumnsPerRow((value) => Math.max(2, value - 1))}
                >
                  <Minus aria-hidden="true" />
                </Button>
                <Slider
                  min={2}
                  max={6}
                  step={1}
                  value={[columnsPerRow]}
                  onValueChange={(values) => {
                    const value = values[0];
                    if (value !== undefined) setColumnsPerRow(value);
                  }}
                  aria-label="Columns per row"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="More columns per row"
                  disabled={columnsPerRow >= 6}
                  onClick={() => setColumnsPerRow((value) => Math.min(6, value + 1))}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </div>
              <div className="range-ends">
                <span>2</span>
                <span>6</span>
              </div>
            </div>
            <div className="setting-control">
              <div className="setting-label-row">
                <label htmlFor="row-padding-slider">Row height / padding</label>
                <span className="setting-value">{rowPadding.toFixed(1)}×</span>
              </div>
              <Slider
                id="row-padding-slider"
                min={0.4}
                max={2}
                step={0.1}
                value={[rowPadding]}
                onValueChange={(values) => {
                  const value = values[0];
                  if (value !== undefined) setRowPadding(value);
                }}
                aria-label="Row height and padding"
              />
              <div className="range-ends">
                <span>Tight</span>
                <span>Spacious</span>
              </div>
            </div>
            <div className="mapper-box">
              <div className="mapper-header">
                <span>Column Widths (%)</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() => setColumnWidths(DEFAULT_COLUMN_WIDTHS)}
                >
                  <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" /> Reset
                </Button>
              </div>
              <div className="col-widths-grid">
                {(
                  [
                    [0, "No"],
                    [1, "Bib No"],
                    [2, "Name of the Student"],
                    [3, "School Name"],
                  ] as const
                ).map(([idx, label]) => {
                  const total = columnWidths.reduce((a, b) => a + b, 0);
                  const pct = Math.round(((columnWidths[idx] ?? 0) / total) * 100);
                  return (
                    <div className="col-width-row" key={label}>
                      <div className="setting-label-row">
                        <span>{label}</span>
                        <span className="setting-value">{pct}%</span>
                      </div>
                      <Slider
                        min={3}
                        max={75}
                        step={1}
                        value={[columnWidths[idx] ?? 10]}
                        onValueChange={(values) => {
                          const v = values[0];
                          if (v !== undefined) updateColumnWidth(idx, v);
                        }}
                        aria-label={`${label} column width`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="control-panel color-panel">
            <div className="panel-heading compact-heading">
              <div className="panel-icon">
                <Palette aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h2>Board colors</h2>
                <p>Customize table &amp; border theme</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setColors(DEFAULT_BOARD_COLORS)}
              >
                <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" /> Reset
              </Button>
            </div>
            <div className="color-pickers-grid">
              {(
                [
                  ["categoryBg", "Category Bg"],
                  ["categoryText", "Category Text"],
                  ["headerBg", "Sub-Header Bg"],
                  ["headerText", "Sub-Header Text"],
                  ["rowEvenBg", "Even Row Bg"],
                  ["rowOddBg", "Odd Row Bg"],
                  ["rowText", "Row Text"],
                  ["borderColor", "Grid Border"],
                  ["titleText", "Header Text"],
                ] as const
              ).map(([key, label]) => (
                <label className="color-picker-item" key={key}>
                  <span>{label}</span>
                  <div className="color-input-wrap">
                    <input
                      type="color"
                      className="color-swatch-input"
                      value={colors[key]}
                      onChange={(event) => updateColor(key, event.target.value)}
                    />
                    <span className="color-hex-label">{colors[key]}</span>
                  </div>
                </label>
              ))}
            </div>
          </section>

          <section className="control-panel export-panel">
            <div className="export-heading">
              <div>
                <h2>Print files</h2>
                <p>
                  Full-size artwork · {widthFt} × {heightFt} ft
                </p>
              </div>
              <span className="vector-tag">VECTOR</span>
            </div>
            <Button
              type="button"
              variant="outline"
              className="export-button"
              onClick={downloadSvg}
              disabled={students.length === 0}
            >
              <Download aria-hidden="true" /> Download Vector SVG
            </Button>
            <Button
              type="button"
              className="export-button pdf-export-button"
              onClick={() => void downloadPdf()}
              disabled={students.length === 0 || generatingPdf}
            >
              {generatingPdf ? (
                <LoaderCircle className="spin-icon" aria-hidden="true" />
              ) : (
                <Download aria-hidden="true" />
              )}
              {generatingPdf ? "Generating PDF…" : `Download Print PDF (${widthFt}×${heightFt} ft)`}
            </Button>
            <div className="export-grid-2">
              <Button
                type="button"
                variant="outline"
                className="export-button"
                onClick={() => void downloadExcelRoster()}
                disabled={students.length === 0}
              >
                <FileSpreadsheet aria-hidden="true" /> Excel (.xlsx)
              </Button>
              <Button
                type="button"
                variant="outline"
                className="export-button"
                onClick={downloadCsvRoster}
                disabled={students.length === 0}
              >
                <Download aria-hidden="true" /> CSV (.csv)
              </Button>
            </div>
            <p className={`export-footnote${pdfError ? " export-error" : ""}`} role="status">
              {pdfError ||
                (students.length === 0
                  ? "Upload a roster or load sample data to export."
                  : "True vector <text>/<rect> SVG for CorelDRAW & Illustrator.")}
            </p>
          </section>
        </aside>

        <section className="preview-column" aria-label="Print board preview">
          <div className="preview-heading">
            <div>
              <span className="preview-kicker">LIVE COMPOSITION</span>
              <h2>Notice board preview</h2>
            </div>
            <div className="preview-counts">
              <span>
                {categoryCount} {categoryCount === 1 ? "category" : "categories"}
              </span>
              <span className="count-divider" />
              <span>
                {filteredStudents.length} {filteredStudents.length === 1 ? "student" : "students"}
              </span>
            </div>
          </div>
          <div className="preview-toolbar">
            <div className="preview-toolbar-left">
              <div className="preview-search-wrap">
                <Search className="preview-search-icon" aria-hidden="true" />
                <Input
                  className="preview-search-input"
                  placeholder="Search name, bib, school, category…"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  aria-label="Search roster"
                />
              </div>
              {searchQuery && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setSearchQuery("")}>
                  Clear
                </Button>
              )}
            </div>
            <div className="preview-toolbar-right">
              <label className="renumber-toggle">
                <Switch
                  checked={autoRenumber}
                  onCheckedChange={setAutoRenumber}
                  aria-label="Auto-renumber No column"
                />
                <span>Auto-renumber No (keep Bib No)</span>
              </label>
              <Button
                type="button"
                variant={showEditor ? "default" : "outline"}
                size="sm"
                onClick={() => setShowEditor((v) => !v)}
              >
                <PencilLine className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {showEditor ? "Hide Roster Editor" : "Edit / Add Rows"}
              </Button>
            </div>
          </div>
          {showEditor && (
            <div className="roster-editor-card">
              <div className="add-row-form">
                <Input
                  placeholder="Category (e.g. BOYS - 7)"
                  value={newStudent.category}
                  onChange={(e) => setNewStudent((p) => ({ ...p, category: e.target.value }))}
                />
                <Input
                  placeholder="No"
                  value={newStudent.no}
                  onChange={(e) => setNewStudent((p) => ({ ...p, no: e.target.value }))}
                />
                <Input
                  placeholder="Bib No"
                  value={newStudent.bibNo}
                  onChange={(e) => setNewStudent((p) => ({ ...p, bibNo: e.target.value }))}
                />
                <Input
                  placeholder="Name of the Student"
                  value={newStudent.studentName}
                  onChange={(e) => setNewStudent((p) => ({ ...p, studentName: e.target.value }))}
                />
                <Input
                  placeholder="School Name"
                  value={newStudent.schoolName}
                  onChange={(e) => setNewStudent((p) => ({ ...p, schoolName: e.target.value }))}
                />
                <Button type="button" size="sm" onClick={addStudentRow}>
                  <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Add
                </Button>
              </div>
              <div className="roster-table-scroll">
                <table className="roster-editor-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>No</th>
                      <th>Bib No</th>
                      <th>Name of the Student</th>
                      <th>School Name</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student, idx) => {
                      const needle = searchQuery.trim().toLowerCase();
                      if (
                        needle &&
                        !student.category.toLowerCase().includes(needle) &&
                        !student.no.toLowerCase().includes(needle) &&
                        !student.bibNo.toLowerCase().includes(needle) &&
                        !student.studentName.toLowerCase().includes(needle) &&
                        !student.schoolName.toLowerCase().includes(needle)
                      ) {
                        return null;
                      }
                      return (
                        <tr key={`edit-row-${idx}`}>
                          <td>
                            <input
                              className="roster-cell-input"
                              value={student.category}
                              onChange={(e) => updateStudentRow(idx, "category", e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="roster-cell-input"
                              value={student.no}
                              disabled={autoRenumber}
                              title={
                                autoRenumber
                                  ? "Disable Auto-renumber to edit No manually"
                                  : undefined
                              }
                              onChange={(e) => updateStudentRow(idx, "no", e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="roster-cell-input"
                              value={student.bibNo}
                              onChange={(e) => updateStudentRow(idx, "bibNo", e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="roster-cell-input"
                              value={student.studentName}
                              onChange={(e) => updateStudentRow(idx, "studentName", e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="roster-cell-input"
                              value={student.schoolName}
                              onChange={(e) => updateStudentRow(idx, "schoolName", e.target.value)}
                            />
                          </td>
                          <td>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600"
                              aria-label="Delete row"
                              onClick={() => deleteStudentRow(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {students.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-500">
                          No rows yet. Upload a spreadsheet, load sample data, or add a row above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="canvas-stage">
            <div
              className="notice-board"
              style={{
                fontSize: `${fontSize}px`,
                ["--board-aspect" as string]: `${widthFt} / ${heightFt}`,
                ["--board-col-template" as string]: `${columnWidths[0]}fr ${columnWidths[1]}fr ${columnWidths[2]}fr ${columnWidths[3]}fr`,
                ["--board-row-padding" as string]: String(rowPadding),
                ["--board-category-bg" as string]: colors.categoryBg,
                ["--board-category-text" as string]: colors.categoryText,
                ["--board-header-bg" as string]: colors.headerBg,
                ["--board-header-text" as string]: colors.headerText,
                ["--board-row-even-bg" as string]: colors.rowEvenBg,
                ["--board-row-odd-bg" as string]: colors.rowOddBg,
                ["--board-row-text" as string]: colors.rowText,
                ["--board-border-color" as string]: colors.borderColor,
                ["--board-title-text" as string]: colors.titleText,
              }}
            >
              <div className="board-branding">
                <div className="board-brand-line">
                  <div className="board-brand-left">
                    {logoDataUrl ? (
                      <span className="board-icon-slot" aria-hidden="true">
                        <img className="board-slot-logo" src={logoDataUrl} alt="" />
                      </span>
                    ) : (
                      <div className="board-sport-tiles" aria-hidden="true">
                        <span className="sport-tile" style={{ backgroundColor: colors.headerBg }}>
                          <Trophy />
                        </span>
                        <span className="sport-tile" style={{ backgroundColor: "#0284C7" }}>
                          <Trophy />
                        </span>
                        <span className="sport-tile" style={{ backgroundColor: "#16A34A" }}>
                          <Trophy />
                        </span>
                      </div>
                    )}
                    {/^athletics\s+.+/i.test(eventTitle.trim()) ? (
                      <div className="board-title-stack">
                        <span className="board-title-kicker">
                          {eventTitle.trim().split(/\s+/)[0]}
                        </span>
                        <span className="board-event-title">
                          {eventTitle.trim().replace(/^athletics\s+/i, "")}
                        </span>
                      </div>
                    ) : (
                      <span className="board-event-title">{eventTitle || "Event title"}</span>
                    )}
                  </div>
                  <span className="board-divider" aria-hidden="true" />
                  <div className="board-brand-right">
                    {sponsorLogoDataUrl ? (
                      <span className="board-icon-slot" aria-hidden="true">
                        <img className="board-slot-logo" src={sponsorLogoDataUrl} alt="" />
                      </span>
                    ) : (organizer || "").trim().toUpperCase() === "UBS" ? (
                      <svg
                        className="board-sponsor-crest"
                        viewBox="0 0 36 36"
                        fill="none"
                        aria-hidden="true"
                      >
                        <line
                          x1="7"
                          y1="29"
                          x2="29"
                          y2="7"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <line
                          x1="29"
                          y1="29"
                          x2="7"
                          y2="7"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <line
                          x1="18"
                          y1="4"
                          x2="18"
                          y2="32"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <circle cx="10" cy="26" r="3" stroke="currentColor" strokeWidth="2" />
                        <circle cx="26" cy="26" r="3" stroke="currentColor" strokeWidth="2" />
                      </svg>
                    ) : null}
                    <span className="board-organizer">{organizer || "Organiser"}</span>
                  </div>
                </div>
              </div>
              <div
                className="category-rows"
                style={{ ["--max-row-cols" as string]: String(maxRowCols) }}
              >
                {categoryRows.map((row, rowIndex) => (
                  <div className="category-row" key={`category-row-${rowIndex}`}>
                    {row.map((group) => (
                      <CategoryTable
                        key={group.category}
                        group={group}
                        fontSize={fontSize}
                        rowPadding={rowPadding}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="preview-caption">
            <span className="caption-dot" aria-hidden="true" />
            <span>
              {students.length > 0
                ? `Showing ${students.length} roster entries`
                : "Example category layout · upload a roster to fill the board"}
            </span>
            <span className="caption-dimensions">
              {widthFt * 12} × {heightFt * 12} in
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
