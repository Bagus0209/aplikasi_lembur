import { computeOvertimeSummary, formatDateShortIndo } from './overtimeEngine';
import type { OvertimeState } from './types';

export async function exportOvertimePdf(state: OvertimeState): Promise<void> {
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

  // Blok Tanda Tangan sesuai Sheet1
  const sigY = Math.min(255, afterOffdayY + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Dibuat Oleh', 20, sigY);
  doc.text('Mengetahui', 88, sigY);
  doc.text('Menyetujui', 148, sigY);

  doc.setFont('helvetica', 'bold');
  doc.text(`( ${state.meta.preparedByName || state.meta.employeeName || 'Karyawan'} )`, 16, sigY + 20);
  doc.text(state.meta.reviewedByName || 'Team Leader', 88, sigY + 20);
  doc.text(state.meta.approvedByName || 'Chief', 148, sigY + 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(state.meta.preparedByRole || state.meta.department || '', 20, sigY + 25);
  doc.text(state.meta.reviewedByRole || '', 88, sigY + 25);
  doc.text(state.meta.approvedByRole || '', 148, sigY + 25);

  const safePeriod = (state.meta.period || 'Overtime').replace(/[^\w-]+/g, '_');
  doc.save(`Overtime_Sheet_${safePeriod}.pdf`);
}
