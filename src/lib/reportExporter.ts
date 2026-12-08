import {
  computeOvertimeSummary,
  formatDateShortIndo
} from './overtimeEngine';
import type { OvertimeEntry, OvertimeState } from './types';

function hhmmToExcelDecimal(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return Number((h + m / 100).toFixed(2));
}

function formatHoursSummaryValue(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0$/, '').replace('.', ',');
}

export function buildOvertimeSummaryText(state: OvertimeState): string {
  const s = computeOvertimeSummary(state);
  const name = state.meta.employeeName || state.meta.preparedByName || 'Karyawan';
  const wdDays = state.workdayEntries.length;
  const odDays = state.offdayEntries.length;

  return [
    name,
    '',
    `WORK DAY (Hari/Jam) : ${wdDays} Hari / ${formatHoursSummaryValue(s.workdayHours)} Jam`,
    `Off day (Hari/Jam) : ${odDays} Hari / ${formatHoursSummaryValue(s.offdayHours)} Jam`
  ].join('\n');
}

export function buildGoogleSheetXlsxUrl(spreadsheetUrl?: string): string | null {
  if (!spreadsheetUrl) return null;
  const match = spreadsheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match || !match[1]) return null;
  return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
}

export async function exportOvertimeExcel(
  state: OvertimeState,
  signatureDataUrl?: string
): Promise<void> {
  const ExcelJSMod = await import('exceljs');
  const ExcelJS = ExcelJSMod.default ?? ExcelJSMod;
  const s = computeOvertimeSummary(state);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LemburKu - Overtime Sheet';
  workbook.created = new Date();

  const ws = workbook.addWorksheet(state.meta.period || 'Overtime Sheet', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1
    }
  });

  ws.columns = [
    { width: 6 },  // A: No.
    { width: 14 }, // B: Date
    { width: 12 }, // C: Workday / Off Day
    { width: 26 }, // D: Description (merged D:E)
    { width: 24 }, // E: Description
    { width: 14 }, // F: Starting Time
    { width: 14 }, // G: Ending Time
    { width: 13 }, // H: Total Hours
    { width: 18 }  // I: Authorized Signature
  ];

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FF000000' } },
    left: { style: 'thin' as const, color: { argb: 'FF000000' } },
    bottom: { style: 'thin' as const, color: { argb: 'FF000000' } },
    right: { style: 'thin' as const, color: { argb: 'FF000000' } }
  };

  const blackHeaderFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FF0F172A' }
  };

  // Identitas Karyawan (Baris 1-5)
  const metaRows: Array<[number, string, string]> = [
    [1, 'Name of Employee', state.meta.employeeName || '-'],
    [2, 'NIK Karyawan', state.meta.nik || '-'],
    [3, 'Department', state.meta.department || '-'],
    [4, 'Overtime Sheet (Periode)', state.meta.period || '-'],
    [5, 'Branch', state.meta.branch || '-']
  ];

  for (const [r, label, value] of metaRows) {
    ws.mergeCells(r, 5, r, 7); // E:G
    const lblCell = ws.getCell(r, 4);
    lblCell.value = label;
    lblCell.font = { name: 'Calibri', size: 10, bold: true };
    lblCell.border = thinBorder;

    const valCell = ws.getCell(r, 5);
    valCell.value = value;
    valCell.font = { name: 'Calibri', size: 10, bold: true };
    for (let c = 5; c <= 7; c++) {
      ws.getCell(r, c).border = thinBorder;
    }
  }

  // Kode Dokumen H1:I5
  ws.mergeCells('H1:I5');
  const codeCell = ws.getCell('H1');
  codeCell.value = state.meta.docCode || '02-007.03';
  codeCell.font = { name: 'Calibri', size: 10, bold: true };
  codeCell.alignment = { horizontal: 'center', vertical: 'top' };
  for (let r = 1; r <= 5; r++) {
    for (let c = 8; c <= 9; c++) {
      ws.getCell(r, c).border = thinBorder;
    }
  }

  const writeTableHeader = (rowIdx: number, dayColTitle: string) => {
    ws.mergeCells(rowIdx, 4, rowIdx, 5);
    const headers: Array<[number, string]> = [
      [1, 'No.'],
      [2, 'Date'],
      [3, dayColTitle],
      [4, 'Description'],
      [6, 'Starting Time'],
      [7, 'Ending Time'],
      [8, 'Total Hours'],
      [9, 'Authorized Signature']
    ];
    for (let c = 1; c <= 9; c++) {
      const cell = ws.getCell(rowIdx, c);
      cell.fill = blackHeaderFill;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    }
    for (const [col, text] of headers) {
      ws.getCell(rowIdx, col).value = text;
    }
    ws.getRow(rowIdx).height = 24;
  };

  const writeTableRows = (firstRow: number, maxSlots: number, entries: OvertimeEntry[]) => {
    for (let i = 0; i < maxSlots; i++) {
      const r = firstRow + i;
      const item = entries[i];
      ws.mergeCells(r, 4, r, 5);

      const noCell = ws.getCell(r, 1);
      noCell.value = i + 1;
      noCell.alignment = { horizontal: 'center', vertical: 'middle' };

      const dateCell = ws.getCell(r, 2);
      dateCell.value = item ? formatDateShortIndo(item.date) : '';
      dateCell.alignment = { horizontal: 'center', vertical: 'middle' };

      const dayCell = ws.getCell(r, 3);
      dayCell.value = item ? item.dayName : '';
      dayCell.alignment = { horizontal: 'center', vertical: 'middle' };

      const descCell = ws.getCell(r, 4);
      descCell.value = item ? item.description : '';
      descCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const startCell = ws.getCell(r, 6);
      startCell.value = item ? hhmmToExcelDecimal(item.startTime) : null;
      startCell.numFmt = '0.00';
      startCell.alignment = { horizontal: 'center', vertical: 'middle' };

      const endCell = ws.getCell(r, 7);
      endCell.value = item ? hhmmToExcelDecimal(item.endTime) : null;
      endCell.numFmt = '0.00';
      endCell.alignment = { horizontal: 'center', vertical: 'middle' };

      const hrsCell = ws.getCell(r, 8);
      hrsCell.value = item ? item.accurateHours : 0;
      hrsCell.numFmt = '0.00';
      hrsCell.alignment = { horizontal: 'center', vertical: 'middle' };

      for (let c = 1; c <= 9; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { name: 'Calibri', size: 10 };
        cell.border = thinBorder;
      }
      ws.getRow(r).height = 20;
    }
  };

  // Hitung posisi baris tabel secara dinamis agar mendukung variasi jumlah slot (misal 15/7 maupun 14/10)
  const wdSlots = Math.max(s.workdaySlotsMax, state.workdayEntries.length);
  const odSlots = Math.max(s.offdaySlotsMax, state.offdayEntries.length);
  const wdFirstRow = 7;
  const wdLastRow = wdFirstRow + wdSlots - 1;
  const wdTotalRow = wdLastRow + 2;
  const odHeaderRow = wdTotalRow + 3;
  const odFirstRow = odHeaderRow + 1;
  const odLastRow = odFirstRow + odSlots - 1;
  const odTotalRow = odLastRow + 1;
  const sigStart = odTotalRow + 2;

  // Tabel 1: Workday
  writeTableHeader(6, 'Workday');
  writeTableRows(wdFirstRow, wdSlots, state.workdayEntries);

  const wdTotLbl = ws.getCell(`G${wdTotalRow}`);
  wdTotLbl.value = 'Total';
  wdTotLbl.fill = blackHeaderFill;
  wdTotLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  wdTotLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  wdTotLbl.border = thinBorder;

  const wdTotVal = ws.getCell(`H${wdTotalRow}`);
  wdTotVal.value = { formula: `SUM(H${wdFirstRow}:H${wdLastRow})`, result: s.workdayHours };
  wdTotVal.numFmt = '0.00';
  wdTotVal.font = { name: 'Calibri', size: 10, bold: true };
  wdTotVal.alignment = { horizontal: 'center', vertical: 'middle' };
  wdTotVal.border = thinBorder;

  // Tabel 2: Off Day
  writeTableHeader(odHeaderRow, 'Off Day');
  writeTableRows(odFirstRow, odSlots, state.offdayEntries);

  const odTotLbl = ws.getCell(`G${odTotalRow}`);
  odTotLbl.value = 'Total';
  odTotLbl.fill = blackHeaderFill;
  odTotLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  odTotLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  odTotLbl.border = thinBorder;

  const odTotVal = ws.getCell(`H${odTotalRow}`);
  odTotVal.value = { formula: `SUM(H${odFirstRow}:H${odLastRow})`, result: s.offdayHours };
  odTotVal.numFmt = '0.00';
  odTotVal.font = { name: 'Calibri', size: 10, bold: true };
  odTotVal.alignment = { horizontal: 'center', vertical: 'middle' };
  odTotVal.border = thinBorder;

  // Blok Persetujuan / Tanda Tangan (6 baris: sigStart .. sigStart+5) persis seperti Sheet1 asli
  ws.mergeCells(`B${sigStart}:C${sigStart}`);
  ws.mergeCells(`B${sigStart + 1}:C${sigStart + 2}`);
  ws.mergeCells(`D${sigStart + 1}:D${sigStart + 2}`);
  ws.mergeCells(`E${sigStart + 1}:E${sigStart + 2}`);
  ws.mergeCells(`B${sigStart + 3}:C${sigStart + 3}`);
  ws.mergeCells(`B${sigStart + 4}:C${sigStart + 4}`);
  ws.mergeCells(`B${sigStart + 5}:C${sigStart + 5}`);
  ws.mergeCells(`G${sigStart + 5}:I${sigStart + 5}`);

  ws.getRow(sigStart).height = 20;
  ws.getRow(sigStart + 1).height = 28;
  ws.getRow(sigStart + 2).height = 26;
  ws.getRow(sigStart + 3).height = 24;
  ws.getRow(sigStart + 4).height = 19;
  ws.getRow(sigStart + 5).height = 16;

  // Terapkan border kotak penuh untuk semua sel tanda tangan
  for (let r = sigStart; r <= sigStart + 5; r++) {
    for (let c = 2; c <= 5; c++) {
      ws.getCell(r, c).border = thinBorder;
    }
  }

  const sigHeaders: Array<[string, string]> = [
    [`B${sigStart}`, 'Dibuat Oleh'],
    [`D${sigStart}`, 'Mengetahui'],
    [`E${sigStart}`, 'Menyetujui']
  ];
  for (const [ref, text] of sigHeaders) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  const sigNames: Array<[string, string]> = [
    [`B${sigStart + 3}`, `( ${state.meta.preparedByName || state.meta.employeeName || 'Karyawan'} )`],
    [`D${sigStart + 3}`, state.meta.reviewedByName || ''],
    [`E${sigStart + 3}`, state.meta.approvedByName || '']
  ];
  for (const [ref, text] of sigNames) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  const sigRoles: Array<[string, string]> = [
    [`B${sigStart + 4}`, state.meta.preparedByRole || state.meta.department || ''],
    [`D${sigStart + 4}`, state.meta.reviewedByRole || ''],
    [`E${sigStart + 4}`, state.meta.approvedByRole || '']
  ];
  for (const [ref, text] of sigRoles) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 9 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // Catatan kaki sesuai Sheet1
  const foot1 = ws.getCell(`B${sigStart + 5}`);
  foot1.value = 'Karyawan yang Mengajukan';
  foot1.font = { name: 'Calibri', size: 8, italic: true };
  foot1.alignment = { horizontal: 'center', vertical: 'middle' };

  const foot2 = ws.getCell(`D${sigStart + 5}`);
  foot2.value = '*BSS paraf kecil';
  foot2.font = { name: 'Calibri', size: 8, italic: true };
  foot2.alignment = { horizontal: 'center', vertical: 'middle' };

  const foot3 = ws.getCell(`G${sigStart + 5}`);
  foot3.value = '*hanya untuk Logistik & SND';
  foot3.font = { name: 'Calibri', size: 8, italic: true };
  foot3.alignment = { horizontal: 'left', vertical: 'middle' };

  // Sematkan gambar tanda tangan karyawan di dalam kotak B(sigStart+1):C(sigStart+2) jika tersedia
  if (signatureDataUrl && signatureDataUrl.startsWith('data:image/')) {
    const extMatch = signatureDataUrl.match(/^data:image\/(png|jpeg|jpg)/i);
    const extension = extMatch && extMatch[1].toLowerCase() !== 'png' ? 'jpeg' : 'png';
    const imageId = workbook.addImage({
      base64: signatureDataUrl,
      extension
    });
    ws.addImage(imageId, {
      tl: { col: 1.35, row: sigStart + 0.15 },
      ext: { width: 108, height: 62 }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safePeriod = (state.meta.period || 'Overtime').replace(/[^\w-]+/g, '_');
  link.href = url;
  link.download = `Overtime_Sheet_${safePeriod}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatDateDashIndo(isoDate: string): string {
  const short = formatDateShortIndo(isoDate);
  return short.replace(/ /g, '-');
}

function formatTimeDot(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = mStr || '00';
  if (!Number.isFinite(h)) return hhmm.replace(':', '.');
  return `${h}.${m}`;
}

export async function buildOvertimePdfDoc(
  state: OvertimeState,
  signatureDataUrl?: string
) {
  const { jsPDF } = await import('jspdf');
  const s = computeOvertimeSummary(state);

  // A4 Landscape (297mm x 210mm) persis seperti Form Overtime resmi kantor
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const marginX = 18;
  const totalW = 261; // 297 - 36

  // Lebar 8 kolom tabel (jumlah = 261mm)
  const colW = [8, 22, 27, 108, 28, 28, 17, 23];
  const colX: number[] = [];
  let accX = marginX;
  for (const w of colW) {
    colX.push(accX);
    accX += w;
  }

  // Batas kolom header atas yang sejajar lurus dengan tabel & blok tanda tangan:
  // - Kotak kiri kosong: A..C (colX[0] .. colX[3], lebar 57mm)
  // - Label identitas (Name of Employee dst): colX[3] .. colX[3]+44 (lebar 44mm)
  // - Nilai identitas (Bagus Sulistyo dst): colX[3]+44 .. colX[6] (lebar 120mm)
  // - Kotak kanan kosong: colX[6] .. marginX+totalW (lebar 40mm)
  const metaLabelX = colX[3];
  const metaLabelW = 44;
  const metaValX = metaLabelX + metaLabelW;
  const metaValW = colX[6] - metaValX;
  const rightBoxX = colX[6];
  const rightBoxW = colW[6] + colW[7];

  const drawTextCentered = (
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fontSize: number,
    bold = false,
    color: [number, number, number] = [0, 0, 0]
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, Math.max(4, w - 2));
    const lineH = fontSize * 0.38;
    const blockH = lines.length * lineH;
    const startY = y + (h - blockH) / 2 + lineH * 0.78;
    for (let i = 0; i < lines.length; i++) {
      doc.text(String(lines[i]), x + w / 2, startY + i * lineH, { align: 'center' });
    }
  };

  const drawTextLeft = (
    text: string,
    x: number,
    y: number,
    h: number,
    fontSize: number,
    bold = false,
    padLeft = 1.5
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(0, 0, 0);
    doc.text(text, x + padLeft, y + h / 2 + fontSize * 0.13);
  };

  // Sesuaikan tinggi baris secara dinamis agar seluruh form muat rapi dalam 1 halaman A4 Landscape
  const wdCount = Math.max(1, state.workdayEntries.length);
  const odCount = Math.max(1, state.offdayEntries.length);
  const totalDataRows = wdCount + odCount;
  const rowH = totalDataRows > 18 ? 4.3 : totalDataRows > 15 ? 4.7 : 5.0;

  let curY = 20;

  // =========================================================================
  // 1. BLOK IDENTITAS KARYAWAN (Baris 1-5)
  // =========================================================================
  const metaRowH = 4.6;
  const metaBlockH = metaRowH * 5;
  const metaItems: Array<[string, string]> = [
    ['Name of Employee', state.meta.employeeName || ''],
    ['NIK Karyawan', state.meta.nik || ''],
    ['Department', state.meta.department || ''],
    ['Overtime Sheet (Periode)', state.meta.period || ''],
    ['Branch', state.meta.branch || '']
  ];

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.25);

  // Kotak kiri & kotak kanan
  doc.rect(colX[0], curY, colX[3] - colX[0], metaBlockH);
  doc.rect(rightBoxX, curY, rightBoxW, metaBlockH);

  // 5 baris identitas di tengah
  for (let i = 0; i < metaItems.length; i++) {
    const ry = curY + i * metaRowH;
    doc.rect(metaLabelX, ry, metaLabelW, metaRowH);
    doc.rect(metaValX, ry, metaValW, metaRowH);
    drawTextLeft(metaItems[i][0], metaLabelX, ry, metaRowH, 7.8, true, 1.4);
    drawTextLeft(metaItems[i][1], metaValX, ry, metaRowH, 7.8, true, 1.4);
  }

  // Bingkai luar agak tebal di sekeliling blok identitas (persis PDF contoh)
  doc.setLineWidth(0.5);
  doc.rect(colX[0], curY, totalW, metaBlockH);
  doc.setLineWidth(0.22);

  curY += metaBlockH;

  // =========================================================================
  // 2. TABEL ATAS: WORKDAY (Menempel langsung di bawah blok identitas)
  // =========================================================================
  const wdHeaderH = 8.2;
  doc.setFillColor(0, 0, 0);
  doc.rect(colX[0], curY, totalW, wdHeaderH, 'F');
  const wdHeaders = [
    'No.',
    'Date',
    'Workday',
    'Description',
    'Starting Time',
    'Ending Time',
    'Total\nHours',
    'Authorized\nSignature'
  ];
  for (let c = 0; c < wdHeaders.length; c++) {
    drawTextCentered(wdHeaders[c], colX[c], curY, colW[c], wdHeaderH, 7.6, true, [255, 255, 255]);
  }
  curY += wdHeaderH;

  const wdRowsToRender: Array<OvertimeEntry | null> =
    state.workdayEntries.length > 0 ? state.workdayEntries : [null];

  for (let i = 0; i < wdRowsToRender.length; i++) {
    const item = wdRowsToRender[i];
    const vals = item
      ? [
          String(i + 1),
          formatDateDashIndo(item.date),
          item.dayName,
          item.description,
          formatTimeDot(item.startTime),
          formatTimeDot(item.endTime),
          item.accurateHours.toFixed(2),
          ''
        ]
      : [String(i + 1), '', '', '', '', '', '0.00', ''];

    for (let c = 0; c < colW.length; c++) {
      doc.rect(colX[c], curY, colW[c], rowH);
      if (vals[c]) {
        drawTextCentered(vals[c], colX[c], curY, colW[c], rowH, 7.2, false, [0, 0, 0]);
      }
    }
    curY += rowH;
  }

  // Baris Total Workday (Ending Time kotak hitam "Total", Total Hours angka, Authorized kotak kosong)
  const wdTotalH = 5.2;
  doc.setFillColor(0, 0, 0);
  doc.rect(colX[5], curY, colW[5], wdTotalH, 'F');
  drawTextCentered('Total', colX[5], curY, colW[5], wdTotalH, 7.5, true, [255, 255, 255]);
  doc.rect(colX[6], curY, colW[6], wdTotalH);
  drawTextCentered(s.workdayHours.toFixed(2), colX[6], curY, colW[6], wdTotalH, 7.5, true, [0, 0, 0]);
  doc.rect(colX[7], curY, colW[7], wdTotalH);

  curY += wdTotalH + 5.5;

  // =========================================================================
  // 3. TABEL BAWAH: OFF DAY
  // =========================================================================
  const odHeaderH = 5.4;
  doc.setFillColor(0, 0, 0);
  doc.rect(colX[0], curY, totalW, odHeaderH, 'F');
  const odHeaders = [
    'No.',
    'Date',
    'Off Day',
    'Description',
    'Starting Time',
    'Ending Time',
    'Total',
    'Authorized'
  ];
  for (let c = 0; c < odHeaders.length; c++) {
    drawTextCentered(odHeaders[c], colX[c], curY, colW[c], odHeaderH, 7.6, true, [255, 255, 255]);
  }
  curY += odHeaderH;

  const odRowsToRender: Array<OvertimeEntry | null> =
    state.offdayEntries.length > 0 ? state.offdayEntries : [null];

  for (let i = 0; i < odRowsToRender.length; i++) {
    const item = odRowsToRender[i];
    const vals = item
      ? [
          String(i + 1),
          formatDateDashIndo(item.date),
          item.dayName,
          item.description,
          formatTimeDot(item.startTime),
          formatTimeDot(item.endTime),
          item.accurateHours.toFixed(2),
          ''
        ]
      : [String(i + 1), '', '', '', '', '', '0.00', ''];

    for (let c = 0; c < colW.length; c++) {
      doc.rect(colX[c], curY, colW[c], rowH);
      if (vals[c]) {
        drawTextCentered(vals[c], colX[c], curY, colW[c], rowH, 7.2, false, [0, 0, 0]);
      }
    }
    curY += rowH;
  }

  // Baris Total Off Day (kotak hitam agak tinggi persis seperti PDF contoh)
  const odTotalH = 9.5;
  doc.setFillColor(0, 0, 0);
  doc.rect(colX[5], curY, colW[5], odTotalH, 'F');
  drawTextCentered('Total', colX[5], curY, colW[5], odTotalH, 7.6, true, [255, 255, 255]);
  drawTextCentered(s.offdayHours.toFixed(2), colX[6], curY, colW[6], odTotalH, 7.6, false, [0, 0, 0]);
  doc.rect(colX[7], curY, colW[7], odTotalH);

  // =========================================================================
  // 4. BLOK TANDA TANGAN (Persis sejajar dengan kolom PDF contoh)
  //    - Tanpa tanda tangan atasan (Mengetahui & Menyetujui kosong)
  //    - Tetap memasukkan tanda tangan karyawan (Dibuat Oleh)
  // =========================================================================
  const sigTopY = Math.min(162, curY + odTotalH + 5);
  const sigSpacerW = colW[0]; // 8mm kolom kiri kosong
  const sigColW = [colW[1] + colW[2], metaLabelW, 64]; // 49mm, 44mm, 64mm
  const sigColX = [
    colX[0] + sigSpacerW,
    colX[0] + sigSpacerW + sigColW[0],
    colX[0] + sigSpacerW + sigColW[0] + sigColW[1]
  ];

  const rHdrH = 5.5;
  const rBoxH = 16.5;
  const rNameH = 6.5;
  const rRoleH = 5.5;
  const rFootH = 4.5;

  // Kolom spacer kiri sempit (persis seperti baris A36..A40 di template contoh)
  doc.rect(colX[0], sigTopY, sigSpacerW, rHdrH);
  doc.rect(colX[0], sigTopY + rHdrH, sigSpacerW, rBoxH / 2);
  doc.rect(colX[0], sigTopY + rHdrH + rBoxH / 2, sigSpacerW, rBoxH / 2);
  doc.rect(colX[0], sigTopY + rHdrH + rBoxH, sigSpacerW, rNameH);
  doc.rect(colX[0], sigTopY + rHdrH + rBoxH + rNameH, sigSpacerW, rRoleH);

  const sigLabels = ['Dibuat Oleh', 'Mengetahui', 'Menyetujui'];
  const sigNames = [
    `(          ${state.meta.preparedByName || state.meta.employeeName || 'Karyawan'}          )`,
    state.meta.reviewedByName || '',
    state.meta.approvedByName || ''
  ];
  const sigRoles = [
    state.meta.preparedByRole || state.meta.department || '',
    state.meta.reviewedByRole || '',
    state.meta.approvedByRole || ''
  ];

  for (let i = 0; i < 3; i++) {
    const x = sigColX[i];
    const w = sigColW[i];

    // Header (Dibuat Oleh / Mengetahui / Menyetujui)
    doc.rect(x, sigTopY, w, rHdrH);
    drawTextCentered(sigLabels[i], x, sigTopY, w, rHdrH, 7.6, false, [0, 0, 0]);

    // Kotak ruang tanda tangan
    doc.rect(x, sigTopY + rHdrH, w, rBoxH);

    // Nama
    doc.rect(x, sigTopY + rHdrH + rBoxH, w, rNameH);
    drawTextCentered(sigNames[i], x, sigTopY + rHdrH + rBoxH, w, rNameH, 7.6, false, [0, 0, 0]);

    // Jabatan
    doc.rect(x, sigTopY + rHdrH + rBoxH + rNameH, w, rRoleH);
    drawTextCentered(sigRoles[i], x, sigTopY + rHdrH + rBoxH + rNameH, w, rRoleH, 7.5, false, [0, 0, 0]);
  }

  // Sematkan HANYA tanda tangan karyawan di kotak "Dibuat Oleh" (Mengetahui & Menyetujui dibiarkan kosong)
  if (signatureDataUrl && signatureDataUrl.startsWith('data:image/')) {
    try {
      const fmt = signatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
      const imgW = 19;
      const imgH = 13.5;
      const imgX = sigColX[0] + (sigColW[0] - imgW) / 2;
      const imgY = sigTopY + rHdrH + (rBoxH - imgH) / 2;
      doc.addImage(signatureDataUrl, fmt, imgX, imgY, imgW, imgH);
    } catch {
      // Abaikan jika gambar tidak valid
    }
  }

  // Baris catatan kaki paling bawah (persis template contoh)
  const footY = sigTopY + rHdrH + rBoxH + rNameH + rRoleH;
  doc.line(colX[0], footY + rFootH, colX[0] + totalW, footY + rFootH);
  doc.line(colX[0], footY, colX[0], footY + rFootH);
  doc.line(sigColX[1], footY, sigColX[1], footY + rFootH);
  doc.line(sigColX[2], footY, sigColX[2], footY + rFootH);
  doc.line(colX[5], footY, colX[5], footY + rFootH);
  doc.line(colX[0] + totalW, footY, colX[0] + totalW, footY + rFootH);

  drawTextLeft('Karyawan yang Mengajukan', colX[0], footY, rFootH, 7.0, false, 1.0);
  drawTextCentered('*BSS paraf kecil', sigColX[1], footY, sigColW[1], rFootH, 7.0, false, [0, 0, 0]);
  drawTextLeft('*hanya untuk Logistik & SND', colX[5], footY, rFootH, 7.0, false, 1.0);

  return doc;
}

export async function exportOvertimePdf(
  state: OvertimeState,
  signatureDataUrl?: string
): Promise<void> {
  const doc = await buildOvertimePdfDoc(state, signatureDataUrl);
  const safePeriod = (state.meta.period || 'Overtime').replace(/[^\w-]+/g, '_');
  const safeName = (state.meta.employeeName || 'Karyawan').split(' ')[0].replace(/[^\w-]+/g, '');
  doc.save(`Form_Overtime_${safePeriod}_${safeName}.pdf`);
}
