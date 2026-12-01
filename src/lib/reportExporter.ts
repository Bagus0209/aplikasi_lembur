import {
  computeOvertimeSummary,
  formatDateShortIndo,
  OFFDAY_MAX_SLOTS,
  WORKDAY_MAX_SLOTS
} from './overtimeEngine';
import type { OvertimeEntry, OvertimeState } from './types';

function hhmmToExcelDecimal(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  return Number((h + m / 100).toFixed(2));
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

  // Tabel 1: Workday (Baris 6 header, 7-21 data, 23 Total)
  writeTableHeader(6, 'Workday');
  writeTableRows(7, WORKDAY_MAX_SLOTS, state.workdayEntries);

  const wdTotLbl = ws.getCell('G23');
  wdTotLbl.value = 'Total';
  wdTotLbl.fill = blackHeaderFill;
  wdTotLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  wdTotLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  wdTotLbl.border = thinBorder;

  const wdTotVal = ws.getCell('H23');
  wdTotVal.value = { formula: 'SUM(H7:H21)', result: s.workdayHours };
  wdTotVal.numFmt = '0.00';
  wdTotVal.font = { name: 'Calibri', size: 10, bold: true };
  wdTotVal.alignment = { horizontal: 'center', vertical: 'middle' };
  wdTotVal.border = thinBorder;

  // Tabel 2: Off Day (Baris 26 header, 27-33 data, 34 Total)
  writeTableHeader(26, 'Off Day');
  writeTableRows(27, OFFDAY_MAX_SLOTS, state.offdayEntries);

  const odTotLbl = ws.getCell('G34');
  odTotLbl.value = 'Total';
  odTotLbl.fill = blackHeaderFill;
  odTotLbl.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  odTotLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  odTotLbl.border = thinBorder;

  const odTotVal = ws.getCell('H34');
  odTotVal.value = { formula: 'SUM(H27:H33)', result: s.offdayHours };
  odTotVal.numFmt = '0.00';
  odTotVal.font = { name: 'Calibri', size: 10, bold: true };
  odTotVal.alignment = { horizontal: 'center', vertical: 'middle' };
  odTotVal.border = thinBorder;

  // Blok Persetujuan / Tanda Tangan (Baris 36-41) persis seperti Sheet1 asli
  ws.mergeCells('B36:C36');
  ws.mergeCells('B37:C38');
  ws.mergeCells('D37:D38');
  ws.mergeCells('E37:E38');
  ws.mergeCells('B39:C39');
  ws.mergeCells('B40:C40');
  ws.mergeCells('B41:C41');
  ws.mergeCells('G41:I41');

  ws.getRow(36).height = 20;
  ws.getRow(37).height = 28;
  ws.getRow(38).height = 26;
  ws.getRow(39).height = 24;
  ws.getRow(40).height = 19;
  ws.getRow(41).height = 16;

  // Terapkan border kotak penuh untuk semua sel tanda tangan (B36:E41)
  for (let r = 36; r <= 41; r++) {
    for (let c = 2; c <= 5; c++) {
      ws.getCell(r, c).border = thinBorder;
    }
  }

  const sigHeaders: Array<[string, string]> = [
    ['B36', 'Dibuat Oleh'],
    ['D36', 'Mengetahui'],
    ['E36', 'Menyetujui']
  ];
  for (const [ref, text] of sigHeaders) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  const sigNames: Array<[string, string]> = [
    ['B39', `( ${state.meta.preparedByName || state.meta.employeeName || 'Karyawan'} )`],
    ['D39', state.meta.reviewedByName || ''],
    ['E39', state.meta.approvedByName || '']
  ];
  for (const [ref, text] of sigNames) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  const sigRoles: Array<[string, string]> = [
    ['B40', state.meta.preparedByRole || state.meta.department || ''],
    ['D40', state.meta.reviewedByRole || ''],
    ['E40', state.meta.approvedByRole || '']
  ];
  for (const [ref, text] of sigRoles) {
    const cell = ws.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 9 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // Catatan kaki baris 41 sesuai Sheet1
  const foot1 = ws.getCell('B41');
  foot1.value = 'Karyawan yang Mengajukan';
  foot1.font = { name: 'Calibri', size: 8, italic: true };
  foot1.alignment = { horizontal: 'center', vertical: 'middle' };

  const foot2 = ws.getCell('D41');
  foot2.value = '*BSS paraf kecil';
  foot2.font = { name: 'Calibri', size: 8, italic: true };
  foot2.alignment = { horizontal: 'center', vertical: 'middle' };

  const foot3 = ws.getCell('G41');
  foot3.value = '*hanya untuk Logistik & SND';
  foot3.font = { name: 'Calibri', size: 8, italic: true };
  foot3.alignment = { horizontal: 'left', vertical: 'middle' };

  // Sematkan gambar tanda tangan karyawan di dalam kotak B37:C38 jika tersedia
  if (signatureDataUrl && signatureDataUrl.startsWith('data:image/')) {
    const extMatch = signatureDataUrl.match(/^data:image\/(png|jpeg|jpg)/i);
    const extension = extMatch && extMatch[1].toLowerCase() !== 'png' ? 'jpeg' : 'png';
    const imageId = workbook.addImage({
      base64: signatureDataUrl,
      extension
    });
    ws.addImage(imageId, {
      tl: { col: 1.35, row: 36.15 },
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

export async function exportOvertimePdf(
  state: OvertimeState,
  signatureDataUrl?: string
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTable = autoTableMod.default;
  const s = computeOvertimeSummary(state);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(30, 58, 95);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('OVERTIME SHEET', 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Periode: ${state.meta.period || '-'}  |  Form: ${state.meta.docCode || '02-007.03'}`, 14, 18);

  // Identitas Karyawan
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(`Name of Employee : ${state.meta.employeeName || '-'}`, 14, 32);
  doc.text(`NIK Karyawan     : ${state.meta.nik || '-'}`, 14, 37);
  doc.text(`Department       : ${state.meta.department || '-'}`, 110, 32);
  doc.text(`Branch           : ${state.meta.branch || '-'}`, 110, 37);

  // Tabel 1: Workday
  doc.setFont('helvetica', 'bold');
  doc.text(`1. Lembur Hari Kerja (Workday) - Total: ${s.workdayHours.toFixed(2)} Jam`, 14, 46);

  autoTable(doc, {
    startY: 49,
    head: [['No.', 'Date', 'Workday', 'Description', 'Start', 'End', 'Total Hours']],
    body: state.workdayEntries.map((item, idx) => [
      String(idx + 1),
      formatDateShortIndo(item.date),
      item.dayName,
      item.description,
      item.startTime.replace(':', '.'),
      item.endTime.replace(':', '.'),
      item.accurateHours.toFixed(2)
    ]),
    foot: [['', '', '', '', '', 'Total', s.workdayHours.toFixed(2)]],
    styles: { fontSize: 8.2, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' }
  });

  const afterWorkdayY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;

  // Tabel 2: Off Day
  doc.setFont('helvetica', 'bold');
  doc.text(
    `2. Lembur Hari Libur (Off Day) - Total: ${s.offdayHours.toFixed(2)} Jam`,
    14,
    afterWorkdayY + 9
  );

  autoTable(doc, {
    startY: afterWorkdayY + 12,
    head: [['No.', 'Date', 'Off Day', 'Description', 'Start', 'End', 'Total Hours']],
    body: state.offdayEntries.map((item, idx) => [
      String(idx + 1),
      formatDateShortIndo(item.date),
      item.dayName,
      item.description,
      item.startTime.replace(':', '.'),
      item.endTime.replace(':', '.'),
      item.accurateHours.toFixed(2)
    ]),
    foot: [['', '', '', '', '', 'Total', s.offdayHours.toFixed(2)]],
    styles: { fontSize: 8.2, cellPadding: 2 },
    headStyles: { fillColor: [180, 83, 9], textColor: 255 },
    footStyles: { fillColor: [255, 251, 235], textColor: [15, 23, 42], fontStyle: 'bold' }
  });

  const afterOffdayY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 195;

  // Blok Tanda Tangan berkotak sesuai Sheet1
  const sigY = Math.min(248, afterOffdayY + 10);
  const colX = [14, 72, 130];
  const colW = 58;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.25);

  const labels = ['Dibuat Oleh', 'Mengetahui', 'Menyetujui'];
  const names = [
    `( ${state.meta.preparedByName || state.meta.employeeName || 'Karyawan'} )`,
    state.meta.reviewedByName || '',
    state.meta.approvedByName || ''
  ];
  const roles = [
    state.meta.preparedByRole || state.meta.department || '',
    state.meta.reviewedByRole || '',
    state.meta.approvedByRole || ''
  ];

  for (let i = 0; i < 3; i++) {
    const x = colX[i];
    const cx = x + colW / 2;
    doc.rect(x, sigY, colW, 7);
    doc.rect(x, sigY + 7, colW, 18);
    doc.rect(x, sigY + 25, colW, 7);
    doc.rect(x, sigY + 32, colW, 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(labels[i], cx, sigY + 4.8, { align: 'center' });
    doc.text(names[i], cx, sigY + 29.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(roles[i], cx, sigY + 36.2, { align: 'center' });
  }

  if (signatureDataUrl && signatureDataUrl.startsWith('data:image/')) {
    try {
      const fmt = signatureDataUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(signatureDataUrl, fmt, colX[0] + 14, sigY + 8.5, 30, 15);
    } catch {
      // Abaikan jika gambar tidak valid
    }
  }

  const safePeriod = (state.meta.period || 'Overtime').replace(/[^\w-]+/g, '_');
  doc.save(`Overtime_Sheet_${safePeriod}.pdf`);
}
