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
  categoryText: "#000000",
  headerBg: "#B91C1C",
  headerText: "#FFFFFF",
  rowEvenBg: "#FFFFFF",
  rowOddBg: "#FFFFFF",
  rowText: "#000000",
  borderColor: "#000000",
  titleText: "#B91C1C",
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
  sponsorLogoDataUrl?: string | null;
  categoryRows: CategoryGroup[][];
}

const ROW_GAP = 160;
const COLUMN_GAP = 72;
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
  const maxCharacters = Math.max(1, Math.floor(maxWidth / (fontSize * 0.56)));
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
  heightFillRatio = 0.84,
  align: "center" | "left" = "center",
): string {
  const paddingX = Math.max(12, Math.min(28, width * 0.04));
  const usableWidth = Math.max(10, width - paddingX * 2);
  const lines = wrapText(value, usableWidth, fontSize);
  const fittedSize = Math.max(
    4,
    Math.min(fontSize, (height * heightFillRatio) / (lines.length * 1.15)),
  );
  const lineHeight = fittedSize * 1.15;
  const firstBaseline = y + height / 2 - ((lines.length - 1) * lineHeight) / 2 + fittedSize * 0.34;
  const textX = align === "left" ? x + paddingX : x + width / 2;
  const anchor = align === "left" ? "start" : "middle";
  return lines
    .map(
      (line, index) =>
        `<text x="${textX.toFixed(2)}" y="${(firstBaseline + index * lineHeight).toFixed(2)}" text-anchor="${anchor}" fill="${color}" font-family="Arial, Helvetica, sans-serif" font-size="${fittedSize.toFixed(2)}" font-weight="${weight}">${escapeXml(line)}</text>`,
    )
    .join("");
}

function renderSportTilesMark(x: number, y: number, size: number, primaryColor: string): string {
  const gap = size * 0.08;
  const tile = (size - gap * 2) / 3;
  const colors = [primaryColor, "#0284C7", "#16A34A"];
  const r = tile * 0.16;
  let svg = "";

  colors.forEach((fill, idx) => {
    const tx = x + idx * (tile + gap);
    const ty = y + (size - tile) / 2;
    const cx = tx + tile / 2;
    const cy = ty + tile / 2;
    svg += `<rect x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" width="${tile.toFixed(2)}" height="${tile.toFixed(2)}" rx="${r.toFixed(2)}" fill="${fill}"/>`;
    // Stylized white athlete silhouette per tile
    svg += `<circle cx="${(cx + tile * 0.06).toFixed(2)}" cy="${(cy - tile * 0.22).toFixed(2)}" r="${(tile * 0.1).toFixed(2)}" fill="${WHITE}"/>`;
    svg += `<path d="M ${(cx - tile * 0.2).toFixed(2)} ${(cy + tile * 0.05).toFixed(2)} L ${(cx + tile * 0.04).toFixed(2)} ${(cy - tile * 0.08).toFixed(2)} L ${(cx + tile * 0.22).toFixed(2)} ${(cy + tile * 0.04).toFixed(2)} M ${(cx + tile * 0.02).toFixed(2)} ${(cy - tile * 0.06).toFixed(2)} L ${(cx - tile * 0.12).toFixed(2)} ${(cy + tile * 0.24).toFixed(2)} M ${(cx + tile * 0.02).toFixed(2)} ${(cy + tile * 0.08).toFixed(2)} L ${(cx + tile * 0.18).toFixed(2)} ${(cy + tile * 0.26).toFixed(2)}" fill="none" stroke="${WHITE}" stroke-width="${(tile * 0.085).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  });

  return svg;
}

function renderSponsorCrest(cx: number, cy: number, size: number, strokeColor: string): string {
  const s = size * 0.36;
  const sw = Math.max(3, size * 0.055);
  return `<g stroke="${strokeColor}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="${(cx - s).toFixed(2)}" y1="${(cy + s).toFixed(2)}" x2="${(cx + s).toFixed(2)}" y2="${(cy - s).toFixed(2)}"/><line x1="${(cx + s).toFixed(2)}" y1="${(cy + s).toFixed(2)}" x2="${(cx - s).toFixed(2)}" y2="${(cy - s).toFixed(2)}"/><line x1="${cx.toFixed(2)}" y1="${(cy - s * 1.15).toFixed(2)}" x2="${cx.toFixed(2)}" y2="${(cy + s * 1.15).toFixed(2)}"/><circle cx="${(cx - s * 0.72).toFixed(2)}" cy="${(cy + s * 0.72).toFixed(2)}" r="${(s * 0.22).toFixed(2)}"/><circle cx="${(cx + s * 0.72).toFixed(2)}" cy="${(cy + s * 0.72).toFixed(2)}" r="${(s * 0.22).toFixed(2)}"/></g>`;
}

function renderCategoryBlock(
  group: CategoryGroup,
  x: number,
  y: number,
  width: number,
  maxBandHeight: number,
  fontScale: number,
  rowPadding: number,
  ratios: ColumnWidthRatios,
  colors: BoardColorTheme,
): string {
  const titleHeight = Math.min(180, Math.max(84, maxBandHeight * 0.056));
  const columnHeaderHeight = Math.min(165, Math.max(76, maxBandHeight * 0.048));
  const bodyY = y + titleHeight + columnHeaderHeight;
  const maxBodyHeight = Math.max(80, maxBandHeight - titleHeight - columnHeaderHeight);
  const entries = group.students.length > 0 ? group.students : null;
  const bodyRows = entries ?? [null];

  const idealRowHeight = Math.max(56, 76 * (0.65 + rowPadding * 0.35));
  const bodyRowHeight = Math.min(idealRowHeight, maxBodyHeight / bodyRows.length);
  const actualHeight = titleHeight + columnHeaderHeight + bodyRowHeight * bodyRows.length;

  const safeRatios = ratios.map((r) => Math.max(2, r));
  const ratioTotal = safeRatios.reduce((total, ratio) => total + ratio, 0);
  const columnWidths = safeRatios.map((ratio) => (width * ratio) / ratioTotal);
  const columnStarts = [x];
  for (const columnWidth of columnWidths.slice(0, -1)) {
    columnStarts.push((columnStarts.at(-1) ?? x) + columnWidth);
  }

  const titleFontSize = Math.min(titleHeight * 0.56, fontScale * 10);
  const headerFontSize = Math.min(columnHeaderHeight * 0.42, fontScale * 6.8);
  const baseRowFontSize = fontScale * 5.8;
  const heightFillRatio = Math.max(0.55, Math.min(0.88, 0.92 - rowPadding * 0.08));

  let svg = `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${actualHeight.toFixed(2)}" fill="${WHITE}" stroke="${colors.borderColor}" stroke-width="3"/><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${titleHeight.toFixed(2)}" fill="${colors.categoryBg}"/>`;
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
    0.8,
    "center",
  );

  let headerX = x;
  const columnLabels = ["No.", "Bib No.", "Name of the Student", "School Name"];
  const columnAligns: Array<"center" | "left"> = ["center", "center", "left", "left"];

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
      0.8,
      columnAligns[index] ?? "center",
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
        Math.min(baseRowFontSize, (bodyRowHeight * heightFillRatio) / (widestCellLines * 1.15)),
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
          columnAligns[cellIndex] ?? "center",
        );
      });
    } else {
      svg += renderCellText(
        x,
        rowY,
        width,
        bodyRowHeight,
        "Upload a roster or load sample data",
        Math.min(baseRowFontSize, bodyRowHeight * 0.36),
        MUTED,
      );
    }
    svg += `<line x1="${x.toFixed(2)}" y1="${(rowY + bodyRowHeight).toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${(rowY + bodyRowHeight).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/>`;
  });

  let verticalX = x;
  for (const columnWidth of columnWidths.slice(0, -1)) {
    verticalX += columnWidth;
    svg += `<line x1="${verticalX.toFixed(2)}" y1="${(y + titleHeight).toFixed(2)}" x2="${verticalX.toFixed(2)}" y2="${(y + actualHeight).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2"/>`;
  }
  svg += `<line x1="${x.toFixed(2)}" y1="${(y + titleHeight).toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${(y + titleHeight).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2.5"/><line x1="${x.toFixed(2)}" y1="${bodyY.toFixed(2)}" x2="${(x + width).toFixed(2)}" y2="${bodyY.toFixed(2)}" stroke="${colors.borderColor}" stroke-width="2.5"/>`;
  svg += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${width.toFixed(2)}" height="${actualHeight.toFixed(2)}" fill="none" stroke="${colors.borderColor}" stroke-width="3"/>`;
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

  const headerBandHeight = Math.round(pageHeight * 0.088);
  const headerCenterY = pageMargin + Math.round(headerBandHeight * 0.48);
  const bodyTop = pageMargin + headerBandHeight + Math.round(pageHeight * 0.012);
  const bodyBottom = pageHeight - pageMargin;

  const availableHeight = Math.max(200, bodyBottom - bodyTop - ROW_GAP * (rowCount - 1));
  const bandHeight = availableHeight / rowCount;

  const isStackedTitle = /^athletics\s+.+/i.test(title);
  const mainTitleSize = Math.round(Math.min(pageHeight * 0.028, pageWidth * 0.019));
  const subTitleSize = Math.round(mainTitleSize * 0.56);
  const organizerSize = Math.round(mainTitleSize * 1.25);
  const iconBoxWidth = settings.logoDataUrl
    ? Math.round(mainTitleSize * 1.6)
    : Math.round(mainTitleSize * 4.2);
  const iconBoxHeight = Math.round(mainTitleSize * 1.5);

  const titlePrimaryText = isStackedTitle ? title.replace(/^athletics\s+/i, "") : title;
  const titleSecondaryText = isStackedTitle ? (title.split(/\s+/)[0] ?? "Athletics") : "";
  const titleTextWidth = isStackedTitle
    ? Math.max(
        titleSecondaryText.length * subTitleSize * 0.56,
        titlePrimaryText.length * mainTitleSize * 0.58,
      )
    : title.length * mainTitleSize * 0.58;

  const hasSponsorCrest = Boolean(settings.sponsorLogoDataUrl) || organizer.toUpperCase() === "UBS";
  const sponsorIconWidth = hasSponsorCrest ? Math.round(organizerSize * 1.05) : 0;
  const sponsorGap = hasSponsorCrest ? Math.round(organizerSize * 0.25) : 0;
  const organizerTextWidth = organizer.length * organizerSize * 0.62;

  const gapAfterEventIcon = Math.round(mainTitleSize * 0.42);
  const gapAroundDivider = Math.round(mainTitleSize * 0.72);
  const groupWidth =
    iconBoxWidth +
    gapAfterEventIcon +
    titleTextWidth +
    gapAroundDivider * 2 +
    sponsorIconWidth +
    sponsorGap +
    organizerTextWidth;
  const groupStart = Math.max(pageMargin, (pageWidth - groupWidth) / 2);

  const iconX = groupStart;
  const iconY = headerCenterY - iconBoxHeight / 2;
  const titleX = iconX + iconBoxWidth + gapAfterEventIcon;
  const dividerX = titleX + titleTextWidth + gapAroundDivider;
  const sponsorX = dividerX + gapAroundDivider;
  const organizerX = sponsorX + sponsorIconWidth + sponsorGap;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${widthInches}in" height="${heightInches}in" viewBox="0 0 ${pageWidth} ${pageHeight}"><rect width="${pageWidth}" height="${pageHeight}" fill="${WHITE}"/>`;

  if (settings.logoDataUrl) {
    svg += `<image x="${iconX.toFixed(2)}" y="${iconY.toFixed(2)}" width="${iconBoxWidth}" height="${iconBoxHeight}" href="${settings.logoDataUrl}" preserveAspectRatio="xMidYMid meet"/>`;
  } else {
    svg += renderSportTilesMark(iconX, iconY, iconBoxWidth, colors.headerBg);
  }

  if (isStackedTitle) {
    svg += `<text x="${titleX.toFixed(2)}" y="${(headerCenterY - mainTitleSize * 0.14).toFixed(2)}" fill="${colors.titleText}" font-family="Arial, Helvetica, sans-serif" font-size="${subTitleSize}" font-weight="600">${escapeXml(titleSecondaryText)}</text>`;
    svg += `<text x="${titleX.toFixed(2)}" y="${(headerCenterY + mainTitleSize * 0.85).toFixed(2)}" fill="${colors.titleText}" font-family="Arial, Helvetica, sans-serif" font-size="${mainTitleSize}" font-weight="800">${escapeXml(titlePrimaryText)}</text>`;
  } else {
    svg += `<text x="${titleX.toFixed(2)}" y="${(headerCenterY + mainTitleSize * 0.34).toFixed(2)}" fill="${colors.titleText}" font-family="Arial, Helvetica, sans-serif" font-size="${mainTitleSize}" font-weight="800">${escapeXml(title)}</text>`;
  }

  svg += `<line x1="${dividerX.toFixed(2)}" y1="${(headerCenterY - iconBoxHeight * 0.65).toFixed(2)}" x2="${dividerX.toFixed(2)}" y2="${(headerCenterY + iconBoxHeight * 0.65).toFixed(2)}" stroke="${colors.borderColor}" stroke-width="6"/>`;

  if (settings.sponsorLogoDataUrl) {
    svg += `<image x="${sponsorX.toFixed(2)}" y="${iconY.toFixed(2)}" width="${sponsorIconWidth}" height="${iconBoxHeight}" href="${settings.sponsorLogoDataUrl}" preserveAspectRatio="xMidYMid meet"/>`;
  } else if (organizer.toUpperCase() === "UBS") {
    svg += renderSponsorCrest(
      sponsorX + sponsorIconWidth / 2,
      headerCenterY,
      sponsorIconWidth,
      colors.borderColor,
    );
  }

  svg += `<text x="${organizerX.toFixed(2)}" y="${(headerCenterY + organizerSize * 0.34).toFixed(2)}" fill="${colors.titleText}" font-family="Georgia, 'Times New Roman', serif" font-size="${organizerSize}" font-weight="700">${escapeXml(organizer)}</text>`;

  const maxRowCols = Math.max(1, ...rows.map((r) => r.length));
  const usableWidth = pageWidth - pageMargin * 2;
  const uniformBlockWidth = (usableWidth - COLUMN_GAP * (maxRowCols - 1)) / maxRowCols;

  rows.forEach((categoryRow, rowIndex) => {
    const rowY = bodyTop + rowIndex * (bandHeight + ROW_GAP);
    const rowTotalWidth =
      categoryRow.length * uniformBlockWidth + COLUMN_GAP * Math.max(0, categoryRow.length - 1);
    const rowStartX = pageMargin + (usableWidth - rowTotalWidth) / 2;

    categoryRow.forEach((group, groupIndex) => {
      const x = rowStartX + groupIndex * (uniformBlockWidth + COLUMN_GAP);
      svg += renderCategoryBlock(
        group,
        x,
        rowY,
        uniformBlockWidth,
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
