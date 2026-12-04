import type { CategoryGroup } from "@/lib/sports-board";

export interface BoardColorTheme {
  categoryBg: string;
  categoryText: string;
  headerBg: string;
  headerText: string;
  rowEvenBg: string;
  rowOddBg: string;
  rowText: string;
  borderColor: string;
  titleText: string;
}

export const DEFAULT_BOARD_COLORS: BoardColorTheme = {
  categoryBg: "#FFFFFF",
  categoryText: "#111827",
  headerBg: "#B91C1C",
  headerText: "#FFFFFF",
  rowEvenBg: "#FFFFFF",
  rowOddBg: "#F8FAFC",
  rowText: "#111827",
  borderColor: "#000000",
  titleText: "#111827",
};

export type ColumnWidthRatios = [number, number, number, number];

export const DEFAULT_COLUMN_WIDTHS: ColumnWidthRatios = [7, 14, 32, 47];

export interface BoardExportSettings {
  eventTitle: string;
  organizer: string;
  fontSize: number;
  rowPadding?: number;
  widthFt?: number;
  heightFt?: number;
  columnWidths?: ColumnWidthRatios;
  colors?: Partial<BoardColorTheme>;
  logoDataUrl: string | null;
  categoryRows: CategoryGroup[][];
}

const ROW_GAP = 140;
const COLUMN_GAP = 54;
const WHITE = "#FFFFFF";
const MUTED = "#64748B";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(value: string, maxWidth: number, fontSize: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const maxCharacters = Math.max(1, Math.floor(maxWidth / (fontSize * 0.58)));
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    if (word.length > maxCharacters) {
      if (line) lines.push(line);
      line = "";
      for (let start = 0; start < word.length; start += maxCharacters) {
        const segment = word.slice(start, start + maxCharacters);
        if (segment.length === maxCharacters) lines.push(segment);
        else line = segment;
      }
      continue;
    }

    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length > maxCharacters && line) {
      lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }
  }

  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

function renderCellText(
  x: number,
  y: number,
  width: number,
  height: number,
  value: string,
  fontSize: number,
  color: string,
  weight = 400,
  heightFillRatio = 0.86,
): string {
  const paddingX = Math.max(10, Math.min(26, width * 0.04));
  const usableWidth = Math.max(10, width - paddingX * 2);
  const lines = wrapText(value, usableWidth, fontSize);
  const fittedSize = Math.max(
    4,
    Math.min(fontSize, (height * heightFillRatio) / (lines.length * 1.18)),
  );
  const lineHeight = fittedSize * 1.18;
  const firstBaseline = y + height / 2 - ((lines.length - 1) * lineHeight) / 2 + fittedSize * 0.34;
  return lines
    .map(
      (line, index) =>
        `<text x="${(x + width / 2).toFixed(2)}" y="${(firstBaseline + index * lineHeight).toFixed(2)}" text-anchor="middle" fill="${color}" font-family="Arial, Helvetica, sans-serif" font-size="${fittedSize.toFixed(2)}" font-weight="${weight}">${escapeXml(line)}</text>`,
    )
    .join("");
}

function renderTrophyMark(cx: number, cy: number, size: number, badgeColor: string): string {
  const radius = size / 2;
  const strokeWidth = size * 0.055;
  return `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${radius.toFixed(2)}" fill="${badgeColor}"/><path d="M ${cx - size * 0.2} ${cy - size * 0.2} H ${cx + size * 0.2} V ${cy + size * 0.02} C ${cx + size * 0.2} ${cy + size * 0.18}, ${cx + size * 0.1} ${cy + size * 0.28}, ${cx} ${cy + size * 0.28} C ${cx - size * 0.1} ${cy + size * 0.28}, ${cx - size * 0.2} ${cy + size * 0.18}, ${cx - size * 0.2} ${cy + size * 0.02} Z M ${cx - size * 0.16} ${cy + size * 0.3} H ${cx + size * 0.16} M ${cx - size * 0.23} ${cy + size * 0.38} H ${cx + size * 0.23} M ${cx - size * 0.2} ${cy - size * 0.12} H ${cx - size * 0.31} V ${cy - size * 0.02} Q ${cx - size * 0.31} ${cy + size * 0.1}, ${cx - size * 0.19} ${cy + size * 0.1} M ${cx + size * 0.2} ${cy - size * 0.12} H ${cx + size * 0.31} V ${cy - size * 0.02} Q ${cx + size * 0.31} ${cy + size * 0.1}, ${cx + size * 0.19} ${cy + size * 0.1}" fill="none" stroke="${WHITE}" stroke-width="${strokeWidth.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function renderCategoryBlock(
  group: CategoryGroup,
  x: number,
  y: number,
  width: number,
  height: number,
  fontScale: number,
  rowPadding: number,
  ratios: ColumnWidthRatios,
  colors: BoardColorTheme,
): string {
  const titleHeight = Math.min(240, Math.max(90, height * 0.075));
  const columnHeaderHeight = Math.min(280, Math.max(110, height * 0.088));
  const bodyY = y + titleHeight + columnHeaderHeight;
  const bodyHeight = Math.max(0, height - titleHeight - columnHeaderHeight);
  const entries = group.students.length > 0 ? group.students : null;
  const bodyRows = entries ?? [null];
  const bodyRowHeight = bodyHeight / bodyRows.length;

  const safeRatios = ratios.map((r) => Math.max(2, r));
  const ratioTotal = safeRatios.reduce((total, ratio) => total + ratio, 0);
  const columnWidths = safeRatios.map((ratio) => (width * ratio) / ratioTotal);
  const columnStarts = [x];
  for (const columnWidth of columnWidths.slice(0, -1)) {
    columnStarts.push((columnStarts.at(-1) ?? x) + columnWidth);
  }

  const titleFontSize = Math.min(titleHeight * 0.56, fontScale * 11);
  const headerFontSize = Math.min(columnHeaderHeight * 0.34, fontScale * 7.8);
  const baseRowFontSize = fontScale * 6.8;
  const heightFillRatio = Math.max(0.55, Math.min(0.92, 0.94 - rowPadding * 0.08));

  let svg = `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}" fill="${WHITE}" stroke="${colors.borderColor}" stroke-width="3"/><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${titleHeight.toFixed(2)}" fill="${colors.categoryBg}"/>`;
  svg += renderCellText(
    x,
    y,
    width,
    titleHeight,
    group.category
      .trim()
      .replace(/\s*-\s*/g, " - ")
      .replace(/\s+/g, " ")
      .toUpperCase(),
    titleFontSize,
    colors.categoryText,
    700,
  );

  let headerX = x;
  const columnLabels = ["No", "Bib No", "Name of the Student", "School Name"];
  for (let index = 0; index < columnWidths.length; index += 1) {
    const columnWidth = columnWidths[index] ?? 0;
    svg += `<rect x="${headerX.toFixed(2)}" y="${(y + titleHeight).toFixed(2)}" width="${columnWidth.toFixed(2)}" height="${columnHeaderHeight.toFixed(2)}" fill="${colors.headerBg}"/>`;
    svg += renderCellText(
      headerX,
      y + titleHeight,
      columnWidth,
      columnHeaderHeight,
      columnLabels[index] ?? "",
      headerFontSize,
      colors.headerText,
      700,
    );
    headerX += columnWidth;
  }

  bodyRows.forEach((student, rowIndex) => {
    const rowY = bodyY + rowIndex * bodyRowHeight;
    const fill = rowIndex % 2 === 0 ? colors.rowEvenBg : colors.rowOddBg;
    svg += `<rect x="${x.toFixed(2)}" y="${rowY.toFixed(2)}" width="${width.toFixed(2)}" height="${bodyRowHeight.toFixed(2)}" fill="${fill}"/>`;
    if (student) {
      const values = [student.no, student.bibNo, student.studentName, student.schoolName];
      const nameUsableWidth = Math.max(10, (columnWidths[2] ?? 0) - 24);
      const schoolUsableWidth = Math.max(10, (columnWidths[3] ?? 0) - 24);
      const widestCellLines = Math.max(
        wrapText(student.studentName, nameUsableWidth, baseRowFontSize).length,
        wrapText(student.schoolName, schoolUsableWidth, baseRowFontSize).length,
      );
      const rowFontSize = Math.max(
        4,
        Math.min(baseRowFontSize, (bodyRowHeight * heightFillRatio) / (widestCellLines * 1.18)),
      );
      values.forEach((value, cellIndex) => {
        const cellX = columnStarts[cellIndex] ?? x;
        const cellWidth = columnWidths[cellIndex] ?? 0;
        svg += renderCellText(
          cellX,
          rowY,
          cellWidth,
          bodyRowHeight,
          value,
          rowFontSize,
          colors.rowText,
          400,
          heightFillRatio,
        );
      });
    } else {
      svg += renderCellText(
        x,
        rowY,
        width,
        bodyRowHeight,
        "Upload a roster or load sample data",
        Math.min(baseRowFontSize, bodyRowHeight * 0.35),
        MUTED,
      );
    }
    svg += `<line x1="${x.toFixed(2)}" y1="${(rowY + bodyRowHeight).toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${(rowY + bodyRowHeight).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/>`;
  });

  let verticalX = x;
  for (const columnWidth of columnWidths.slice(0, -1)) {
    verticalX += columnWidth;
    svg += `<line x1="${verticalX.toFixed(2)}" y1="${(y + titleHeight).toFixed(2)}" x2="${verticalX.toFixed(2)}" y2="${(y + height).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/>`;
  }
  svg += `<line x1="${x.toFixed(2)}" y1="${(y + titleHeight).toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${(y + titleHeight).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/><line x1="${x.toFixed(2)}" y1="${bodyY.toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${bodyY.toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/>`;
  return svg;
}

export function createBoardSvg(settings: BoardExportSettings): string {
  const widthFt = Math.max(2, settings.widthFt ?? 12);
  const heightFt = Math.max(2, settings.heightFt ?? 8);
  const widthInches = widthFt * 12;
  const heightInches = heightFt * 12;
  const pageWidth = widthInches * 100;
  const pageHeight = heightInches * 100;
  const pageMargin = Math.round(Math.min(pageWidth, pageHeight) * 0.025);
  const colors: BoardColorTheme = { ...DEFAULT_BOARD_COLORS, ...settings.colors };
  const columnWidths: ColumnWidthRatios = settings.columnWidths ?? DEFAULT_COLUMN_WIDTHS;
  const rowPadding = settings.rowPadding ?? 1;

  const title = settings.eventTitle.trim() || "Athletics Kids Cup";
  const organizer = settings.organizer.trim() || "UBS";
  const rows = settings.categoryRows;
  const rowCount = Math.max(1, rows.length);

  const headerFontSize = Math.round(Math.min(pageHeight * 0.028, pageWidth * 0.02));
  const organizerFontSize = Math.round(headerFontSize * 0.92);
  const iconSize = Math.round(headerFontSize * 1.45);
  const headerCenterY = pageMargin + Math.round(iconSize * 0.65);
  const headerBottomY = pageMargin + Math.round(iconSize * 1.38);
  const bodyTop = headerBottomY + Math.round(pageHeight * 0.018);
  const bodyBottom = pageHeight - pageMargin;

  const availableHeight = Math.max(200, bodyBottom - bodyTop - ROW_GAP * (rowCount - 1));
  const bandHeight = availableHeight / rowCount;

  const eventTitleWidth = title.length * headerFontSize * 0.56;
  const organizerWidth = organizer.length * organizerFontSize * 0.56;
  const gapAfterIcon = Math.round(headerFontSize * 0.45);
  const gapAroundDivider = Math.round(headerFontSize * 0.42);
  const groupWidth =
    iconSize + gapAfterIcon + eventTitleWidth + gapAroundDivider * 2 + organizerWidth;
  const groupStart = Math.max(pageMargin, (pageWidth - groupWidth) / 2);

  const iconX = groupStart;
  const iconY = headerCenterY - iconSize / 2;
  const titleX = iconX + iconSize + gapAfterIcon;
  const textBaselineY = headerCenterY + headerFontSize * 0.34;
  const dividerX = titleX + eventTitleWidth + gapAroundDivider;
  const organizerX = dividerX + gapAroundDivider;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${widthInches}in" height="${heightInches}in" viewBox="0 0 ${pageWidth} ${pageHeight}"><rect width="${pageWidth}" height="${pageHeight}" fill="${WHITE}"/>`;

  if (settings.logoDataUrl) {
    svg += `<image x="${iconX.toFixed(2)}" y="${iconY.toFixed(2)}" width="${iconSize}" height="${iconSize}" href="${settings.logoDataUrl}" preserveAspectRatio="xMidYMid meet"/>`;
  } else {
    svg += renderTrophyMark(iconX + iconSize / 2, headerCenterY, iconSize, colors.headerBg);
  }

  svg += `<text x="${titleX.toFixed(2)}" y="${textBaselineY.toFixed(2)}" fill="${colors.titleText}" font-family="Arial, Helvetica, sans-serif" font-size="${headerFontSize}" font-weight="700">${escapeXml(title)}</text>`;
  svg += `<line x1="${dividerX.toFixed(2)}" y1="${(headerCenterY - headerFontSize * 0.58).toFixed(2)}" x2="${dividerX.toFixed(2)}" y2="${(headerCenterY + headerFontSize * 0.58).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="5"/>`;
  svg += `<text x="${organizerX.toFixed(2)}" y="${textBaselineY.toFixed(2)}" fill="${colors.titleText}" font-family="Arial, Helvetica, sans-serif" font-size="${organizerFontSize}" font-weight="700">${escapeXml(organizer)}</text>`;
  svg += `<line x1="${pageMargin}" y1="${headerBottomY}" x2="${pageWidth - pageMargin}" y2="${headerBottomY}" stroke="${colors.borderColor}" stroke-width="4"/>`;

  rows.forEach((categoryRow, rowIndex) => {
    const rowY = bodyTop + rowIndex * (bandHeight + ROW_GAP);
    const totalGaps = COLUMN_GAP * Math.max(0, categoryRow.length - 1);
    const blockWidth = (pageWidth - pageMargin * 2 - totalGaps) / categoryRow.length;
    categoryRow.forEach((group, groupIndex) => {
      const x = pageMargin + groupIndex * (blockWidth + COLUMN_GAP);
      svg += renderCategoryBlock(
        group,
        x,
        rowY,
        blockWidth,
        bandHeight,
        settings.fontSize,
        rowPadding,
        columnWidths,
        colors,
      );
    });
  });

  return `${svg}</svg>`;
}

export async function createPrintPdf(svgMarkup: string, widthFt = 12, heightFt = 8): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const widthPt = Math.max(2, widthFt) * 12 * 72;
  const heightPt = Math.max(2, heightFt) * 12 * 72;
  const pdf = new jsPDF({
    orientation: widthPt >= heightPt ? "landscape" : "portrait",
    unit: "pt",
    format: [widthPt, heightPt],
    compress: true,
  });
  const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  const svgElement = doc.documentElement;
  if (svgElement.localName !== "svg")
    throw new Error("The board could not be prepared for PDF export.");
  await svg2pdf(svgElement, pdf, {
    x: 0,
    y: 0,
    width: widthPt,
    height: heightPt,
    loadImages: true,
  });
  return pdf.output("blob");
}
