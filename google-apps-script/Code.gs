/**
 * LEMBURKU - GOOGLE APPS SCRIPT UNTUK OVERTIME SHEET (FORM 02-007.03)
 * Langsung terhubung ke tab utama (`Sheet1`) tanpa menyentuh logo, nama, NIK,
 * department, branch, maupun blok tanda tangan (baris 1-5 & baris 36-41).
 *
 * Cara pasang (3 menit):
 * 1. Buka Google Sheet Overtime Anda > menu Extensions (Ekstensi) > Apps Script.
 * 2. Tempel seluruh kode ini dan ganti DEFAULT_SECRET_PIN di bawah dengan PIN rahasia Anda.
 * 3. Jalankan fungsi `setupDatabase` 1x untuk membuat tab `Pengaturan_App` (menyimpan PIN & jatah 40 jam).
 * 4. Klik Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * 5. Salin Web App URL & masukkan bersama PIN Rahasia di halaman Login aplikasi LemburKu.
 */

const DEFAULT_SECRET_PIN = "123456"; // <-- GANTI DENGAN PIN RAHASIA ANDA
const SHEET_SETTINGS = "Pengaturan_App";

const HARI_INDO = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const settingsSheet = ensureSettingsSheet_(ss);
  const map = getSettingsMap_(settingsSheet);

  if (!map.secret_pin) {
    setSetting_(settingsSheet, "secret_pin", DEFAULT_SECRET_PIN);
  }
  if (!map.max_hours) {
    setSetting_(settingsSheet, "max_hours", "40");
  }
  if (!map.quota_scope) {
    setSetting_(settingsSheet, "quota_scope", "workday");
  }

  return {
    ok: true,
    message: "Pengaturan_App siap. Sheet1 (logo, identitas, tanda tangan) tidak diubah."
  };
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: "LemburKu Overtime Sheet API",
    status: "ready"
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: "Body permintaan kosong." });
    }

    const req = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    setupDatabase();

    const settingsSheet = ss.getSheetByName(SHEET_SETTINGS);
    const settings = getSettingsMap_(settingsSheet);
    const expectedPin = String(settings.secret_pin || DEFAULT_SECRET_PIN).trim();

    if (String(req.token || "").trim() !== expectedPin) {
      return jsonResponse_({
        ok: false,
        error: "PIN Rahasia tidak cocok. Periksa kembali PIN Anda."
      });
    }

    switch (req.action) {
      case "syncAll":
        return jsonResponse_(handleSyncAll_(ss, settings));

      case "addEntry":
        return jsonResponse_(handleAddEntry_(ss, settings, req.payload));

      case "updateEntry":
        return jsonResponse_(handleUpdateEntry_(ss, settings, req.payload));

      case "deleteEntry":
        return jsonResponse_(handleDeleteEntry_(ss, settings, req.payload));

      case "updateSettings":
        return jsonResponse_(handleUpdateSettings_(ss, settingsSheet, req.payload));

      case "fixFormulas":
        return jsonResponse_(handleFixFormulas_(ss, settings));

      case "sortTables":
        return jsonResponse_(handleSortTables_(ss, settings));

      case "archiveAndResetPeriod":
        return jsonResponse_(handleArchiveAndReset_(ss, settings, req.payload));

      default:
        return jsonResponse_({ ok: false, error: "Aksi tidak dikenali: " + req.action });
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    lock.releaseLock();
  }
}

function handleSyncAll_(ss, settings) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);

  const meta = {
    employeeName: String(sheet.getRange("E1").getDisplayValue() || "").trim(),
    nik: String(sheet.getRange("E2").getDisplayValue() || "").trim(),
    department: String(sheet.getRange("E3").getDisplayValue() || "").trim(),
    period: String(sheet.getRange("E4").getDisplayValue() || "").trim(),
    branch: String(sheet.getRange("E5").getDisplayValue() || "").trim(),
    docCode: String(sheet.getRange("H1").getDisplayValue() || "").trim(),
    preparedByName: String(sheet.getRange(layout.sigNameRow, 2).getDisplayValue() || "").replace(/[()]/g, "").trim(),
    preparedByRole: String(sheet.getRange(layout.sigRoleRow, 2).getDisplayValue() || "").trim(),
    reviewedByName: String(sheet.getRange(layout.sigNameRow, 4).getDisplayValue() || "").trim(),
    reviewedByRole: String(sheet.getRange(layout.sigRoleRow, 4).getDisplayValue() || "").trim(),
    approvedByName: String(sheet.getRange(layout.sigNameRow, 5).getDisplayValue() || "").trim(),
    approvedByRole: String(sheet.getRange(layout.sigRoleRow, 5).getDisplayValue() || "").trim()
  };

  const workdayEntries = readTableEntries_(ss, sheet, "workday", layout.workdayFirstRow, layout.workdayLastRow);
  const offdayEntries = readTableEntries_(ss, sheet, "offday", layout.offdayFirstRow, layout.offdayLastRow);

  return {
    ok: true,
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    sheetName: sheet.getName(),
    meta: meta,
    workdayEntries: workdayEntries,
    offdayEntries: offdayEntries,
    tableSlots: {
      workdayMax: layout.workdayLastRow - layout.workdayFirstRow + 1,
      offdayMax: layout.offdayLastRow - layout.offdayFirstRow + 1
    },
    quotaSettings: {
      maxHours: Number(settings.max_hours) || 40,
      quotaScope: settings.quota_scope === "combined" ? "combined" : "workday"
    }
  };
}

function handleAddEntry_(ss, settings, payload) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  const tableType = payload.tableType === "offday" ? "offday" : "workday";
  const firstRow = tableType === "offday" ? layout.offdayFirstRow : layout.workdayFirstRow;
  const lastRow = tableType === "offday" ? layout.offdayLastRow : layout.workdayLastRow;
  const maxSlots = lastRow - firstRow + 1;

  const targetRow = findFirstEmptyRow_(sheet, firstRow, lastRow);
  if (targetRow === -1) {
    throw new Error(
      tableType === "offday"
        ? "Slot tabel Off Day (" + maxSlots + " baris) sudah penuh. Arsipkan & mulai periode baru terlebih dahulu."
        : "Slot tabel Workday (" + maxSlots + " baris) sudah penuh. Arsipkan & mulai periode baru terlebih dahulu."
    );
  }

  writeEntryToRow_(sheet, targetRow, payload);
  sortTableByDate_(ss, sheet, tableType, layout);
  ensureTotalFormulas_(sheet, layout);

  return handleSyncAll_(ss, settings);
}

function handleUpdateEntry_(ss, settings, payload) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  const oldRow = Number(payload.rowIndex);
  const oldTable = oldRow >= layout.offdayFirstRow && oldRow <= layout.offdayLastRow ? "offday" : "workday";
  const newTable = payload.tableType === "offday" ? "offday" : "workday";

  if (oldTable === newTable) {
    validateRowInTable_(oldRow, newTable, layout);
    writeEntryToRow_(sheet, oldRow, payload);
    sortTableByDate_(ss, sheet, newTable, layout);
  } else {
    validateRowInTable_(oldRow, oldTable, layout);
    const destFirst = newTable === "offday" ? layout.offdayFirstRow : layout.workdayFirstRow;
    const destLast = newTable === "offday" ? layout.offdayLastRow : layout.workdayLastRow;
    const destRow = findFirstEmptyRow_(sheet, destFirst, destLast);
    if (destRow === -1) {
      throw new Error("Slot pada tabel tujuan sudah penuh.");
    }
    writeEntryToRow_(sheet, destRow, payload);
    clearRowAndCompact_(sheet, oldRow, oldTable, layout);
    sortTableByDate_(ss, sheet, oldTable, layout);
    sortTableByDate_(ss, sheet, newTable, layout);
  }

  ensureTotalFormulas_(sheet, layout);
  return handleSyncAll_(ss, settings);
}

function handleDeleteEntry_(ss, settings, payload) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  const rowIndex = Number(payload.rowIndex);
  const tableType = rowIndex >= layout.offdayFirstRow && rowIndex <= layout.offdayLastRow ? "offday" : "workday";
  validateRowInTable_(rowIndex, tableType, layout);
  clearRowAndCompact_(sheet, rowIndex, tableType, layout);
  sortTableByDate_(ss, sheet, tableType, layout);
  ensureTotalFormulas_(sheet, layout);
  return handleSyncAll_(ss, settings);
}

function handleUpdateSettings_(ss, settingsSheet, payload) {
  const sheet = getMainFormSheet_(ss);
  if (payload.period !== undefined && String(payload.period).trim()) {
    sheet.getRange("E4").setValue(String(payload.period).trim());
  }
  if (payload.maxHours !== undefined && Number(payload.maxHours) > 0) {
    setSetting_(settingsSheet, "max_hours", String(Math.round(Number(payload.maxHours))));
  }
  if (payload.quotaScope === "workday" || payload.quotaScope === "combined") {
    setSetting_(settingsSheet, "quota_scope", payload.quotaScope);
  }
  const updatedSettings = getSettingsMap_(settingsSheet);
  return handleSyncAll_(ss, updatedSettings);
}

function handleFixFormulas_(ss, settings) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  fixTableFormulas_(sheet, layout.workdayFirstRow, layout.workdayLastRow);
  fixTableFormulas_(sheet, layout.offdayFirstRow, layout.offdayLastRow);
  ensureTotalFormulas_(sheet, layout);
  return handleSyncAll_(ss, settings);
}

function handleSortTables_(ss, settings) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  sortTableByDate_(ss, sheet, "workday", layout);
  sortTableByDate_(ss, sheet, "offday", layout);
  ensureTotalFormulas_(sheet, layout);
  return handleSyncAll_(ss, settings);
}

/**
 * Mengurutkan seluruh baris terisi pada tabel Workday / Off Day berdasarkan tanggal terkecil -> terbesar
 * tanpa mengubah nomor urut kolom A, merge D:E, border, logo, maupun blok tanda tangan.
 */
function sortTableByDate_(ss, sheet, tableType, layout) {
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Jakarta";
  const firstRow = tableType === "offday" ? layout.offdayFirstRow : layout.workdayFirstRow;
  const lastRow = tableType === "offday" ? layout.offdayLastRow : layout.workdayLastRow;
  const numRows = lastRow - firstRow + 1;
  const values = sheet.getRange(firstRow, 1, numRows, 8).getValues();

  const items = [];
  for (var i = 0; i < values.length; i++) {
    const b = values[i][1];
    const c = String(values[i][2] || "").trim();
    const d = String(values[i][3] || "").trim();
    const f = values[i][5];
    const g = values[i][6];
    if (!b && !d && !(Number(g) > 0)) continue;

    const dateIso = formatDateCell_(b, tz);
    const startNum = Number(String(f || 0).replace(",", ".")) || 0;
    const endNum = Number(String(g || 0).replace(",", ".")) || 0;
    const hours = computeHoursFromSheetDecimals_(startNum, endNum);

    items.push({
      dateIso: dateIso,
      dayName: c || weekdayFromIso_(dateIso),
      desc: d,
      startNum: startNum,
      endNum: endNum,
      hours: hours
    });
  }

  items.sort(function (a, b) {
    if (a.dateIso !== b.dateIso) {
      return a.dateIso < b.dateIso ? -1 : 1;
    }
    return a.startNum - b.startNum;
  });

  clearTableRowsOnly_(sheet, firstRow, lastRow);

  for (var j = 0; j < items.length; j++) {
    const rTarget = firstRow + j;
    sheet.getRange(rTarget, 2).setValue(items[j].dateIso);
    sheet.getRange(rTarget, 3).setValue(items[j].dayName);
    sheet.getRange(rTarget, 4).setValue(items[j].desc);
    sheet.getRange(rTarget, 6).setValue(items[j].startNum).setNumberFormat("0.00");
    sheet.getRange(rTarget, 7).setValue(items[j].endNum).setNumberFormat("0.00");
    sheet.getRange(rTarget, 8).setValue(items[j].hours).setNumberFormat("0.00");
  }
}

function handleArchiveAndReset_(ss, settings, payload) {
  const sheet = getMainFormSheet_(ss);
  const layout = detectSheetLayout_(sheet);
  const currentPeriod = String(sheet.getRange("E4").getDisplayValue() || "Periode").trim();
  const nextPeriod = String(payload.nextPeriod || "").trim();
  if (!nextPeriod) {
    throw new Error("Nama periode bulan baru wajib diisi.");
  }

  // Duplikasi Sheet1 menjadi tab Arsip agar data & tanda tangan bulan lama tersimpan aman
  var archiveName = "Arsip - " + currentPeriod;
  var counter = 2;
  while (ss.getSheetByName(archiveName)) {
    archiveName = "Arsip - " + currentPeriod + " (" + counter + ")";
    counter++;
  }
  const copied = sheet.copyTo(ss);
  copied.setName(archiveName);

  // Kosongkan HANYA isi data tabel Workday dan Off Day sesuai posisi baris yang terdeteksi otomatis
  clearTableRowsOnly_(sheet, layout.workdayFirstRow, layout.workdayLastRow);
  clearTableRowsOnly_(sheet, layout.offdayFirstRow, layout.offdayLastRow);
  sheet.getRange("E4").setValue(nextPeriod);
  ensureTotalFormulas_(sheet, layout);

  return handleSyncAll_(ss, settings);
}

function readTableEntries_(ss, sheet, tableType, firstRow, lastRow) {
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Jakarta";
  const numRows = lastRow - firstRow + 1;
  const values = sheet.getRange(firstRow, 1, numRows, 8).getValues();
  const list = [];

  for (var i = 0; i < values.length; i++) {
    const rowIndex = firstRow + i;
    const dateRaw = values[i][1];
    const dayRaw = String(values[i][2] || "").trim();
    const descRaw = String(values[i][3] || "").trim();
    const startRaw = values[i][5];
    const endRaw = values[i][6];
    const hoursRaw = Number(values[i][7]) || 0;

    if (!dateRaw && !descRaw && !(Number(endRaw) > 0)) continue;

    const dateIso = formatDateCell_(dateRaw, tz);
    const startTime = parseSheetTimeToHHMM_(startRaw, tableType === "offday" ? "08:30" : "17:30", tz);
    const endTime = parseSheetTimeToHHMM_(endRaw, "19:00", tz);
    const realMinutes = Math.max(0, hhmmToMinutes_(endTime) - hhmmToMinutes_(startTime));
    const accurateHours = Math.round((realMinutes / 60) * 100) / 100;

    list.push({
      rowIndex: rowIndex,
      no: Number(values[i][0]) || (i + 1),
      tableType: tableType,
      date: dateIso,
      dayName: dayRaw || weekdayFromIso_(dateIso),
      description: descRaw,
      startTime: startTime,
      endTime: endTime,
      sheetHours: Math.round(hoursRaw * 100) / 100,
      accurateHours: accurateHours,
      durationMinutes: realMinutes
    });
  }
  return list;
}

function writeEntryToRow_(sheet, rowIndex, payload) {
  const dateIso = String(payload.date || "").trim();
  const desc = String(payload.description || "").trim();
  const startTime = String(payload.startTime || "17:30").trim();
  const endTime = String(payload.endTime || "").trim();

  if (!dateIso || !desc || !endTime) {
    throw new Error("Tanggal, deskripsi, dan jam selesai wajib diisi.");
  }

  const startMin = hhmmToMinutes_(startTime);
  const endMin = hhmmToMinutes_(endTime);
  if (endMin <= startMin) {
    throw new Error("Jam selesai harus lebih besar daripada jam mulai.");
  }

  const parts = dateIso.split("-").map(Number);
  const utcDate = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1));
  const dayName = String(payload.dayName || "").trim() || HARI_INDO[utcDate.getUTCDay()];

  const startNum = hhmmToSheetDecimal_(startTime);
  const endNum = hhmmToSheetDecimal_(endTime);
  const accurateHours = Math.round(((endMin - startMin) / 60) * 100) / 100;

  // Tulis string ISO "YYYY-MM-DD" langsung agar Google Sheet mem-parsing tanggal
  // di zona waktu Sheet itu sendiri (100% kebal pergeseran H-1 beda timezone)
  sheet.getRange(rowIndex, 2).setValue(dateIso);
  sheet.getRange(rowIndex, 3).setValue(dayName);
  sheet.getRange(rowIndex, 4).setValue(desc); // D:E di-merge, tulis di D saja
  sheet.getRange(rowIndex, 6).setValue(startNum).setNumberFormat("0.00");
  sheet.getRange(rowIndex, 7).setValue(endNum).setNumberFormat("0.00");
  // Tulis angka jam akurat langsung agar bebas #ERROR! di semua locale Google Sheet (Indonesia/US)
  sheet.getRange(rowIndex, 8).setValue(accurateHours).setNumberFormat("0.00");
}

function clearRowAndCompact_(sheet, rowIndex, tableType, layout) {
  const firstRow = tableType === "offday" ? layout.offdayFirstRow : layout.workdayFirstRow;
  const lastRow = tableType === "offday" ? layout.offdayLastRow : layout.workdayLastRow;

  const remaining = [];
  for (var r = firstRow; r <= lastRow; r++) {
    if (r === rowIndex) continue;
    const b = sheet.getRange(r, 2).getValue();
    const d = String(sheet.getRange(r, 4).getValue() || "").trim();
    const g = sheet.getRange(r, 7).getValue();
    if (!b && !d && !(Number(g) > 0)) continue;
    remaining.push({
      b: b,
      c: sheet.getRange(r, 3).getValue(),
      d: d,
      f: sheet.getRange(r, 6).getValue(),
      g: g
    });
  }

  clearTableRowsOnly_(sheet, firstRow, lastRow);

  for (var i = 0; i < remaining.length; i++) {
    const rTarget = firstRow + i;
    const accurateHours = computeHoursFromSheetDecimals_(remaining[i].f, remaining[i].g);
    sheet.getRange(rTarget, 2).setValue(remaining[i].b);
    sheet.getRange(rTarget, 3).setValue(remaining[i].c);
    sheet.getRange(rTarget, 4).setValue(remaining[i].d);
    sheet.getRange(rTarget, 6).setValue(remaining[i].f).setNumberFormat("0.00");
    sheet.getRange(rTarget, 7).setValue(remaining[i].g).setNumberFormat("0.00");
    sheet.getRange(rTarget, 8).setValue(accurateHours).setNumberFormat("0.00");
  }
}

function clearTableRowsOnly_(sheet, firstRow, lastRow) {
  for (var r = firstRow; r <= lastRow; r++) {
    sheet.getRange(r, 2).clearContent();
    sheet.getRange(r, 3).clearContent();
    sheet.getRange(r, 4).clearContent();
    sheet.getRange(r, 6).clearContent();
    sheet.getRange(r, 7).clearContent();
    sheet.getRange(r, 8).setValue(0).setNumberFormat("0.00");
  }
}

function fixTableFormulas_(sheet, firstRow, lastRow) {
  for (var r = firstRow; r <= lastRow; r++) {
    const f = sheet.getRange(r, 6).getValue();
    const g = sheet.getRange(r, 7).getValue();
    const accurateHours = computeHoursFromSheetDecimals_(f, g);
    sheet.getRange(r, 8).setValue(accurateHours).setNumberFormat("0.00");
  }
}

function computeHoursFromSheetDecimals_(startVal, endVal) {
  const f = Number(String(startVal || 0).replace(",", ".")) || 0;
  const g = Number(String(endVal || 0).replace(",", ".")) || 0;
  if (f <= 0 || g <= 0) return 0;
  const startH = Math.floor(f);
  const startM = Math.round((f - startH) * 100);
  const endH = Math.floor(g);
  const endM = Math.round((g - endH) * 100);
  const diffMin = (endH * 60 + endM) - (startH * 60 + startM);
  if (diffMin <= 0) return 0;
  return Math.round((diffMin / 60) * 100) / 100;
}

function ensureTotalFormulas_(sheet, layout) {
  sheet
    .getRange(layout.workdayTotalRow, 8)
    .setFormula("=SUM(H" + layout.workdayFirstRow + ":H" + layout.workdayLastRow + ")")
    .setNumberFormat("0.00");
  sheet
    .getRange(layout.offdayTotalRow, 8)
    .setFormula("=SUM(H" + layout.offdayFirstRow + ":H" + layout.offdayLastRow + ")")
    .setNumberFormat("0.00");

  // Pulihkan header kolom H pada baris header Off Day jika sebelumnya sempat tertimpa rumus Total
  const odHeaderH = sheet.getRange(layout.offdayHeaderRow, 8);
  if (odHeaderH.getFormula()) {
    odHeaderH.setValue("Total");
  }
}

function findFirstEmptyRow_(sheet, firstRow, lastRow) {
  for (var r = firstRow; r <= lastRow; r++) {
    const b = sheet.getRange(r, 2).getValue();
    const d = String(sheet.getRange(r, 4).getValue() || "").trim();
    if (!b && !d) return r;
  }
  return -1;
}

function validateRowInTable_(rowIndex, tableType, layout) {
  const minR = tableType === "offday" ? layout.offdayFirstRow : layout.workdayFirstRow;
  const maxR = tableType === "offday" ? layout.offdayLastRow : layout.workdayLastRow;
  if (!Number.isFinite(rowIndex) || rowIndex < minR || rowIndex > maxR) {
    throw new Error("Nomor baris tidak valid pada Sheet utama.");
  }
}

function isDarkColor_(hex) {
  if (!hex || typeof hex !== "string") return false;
  var clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length !== 6) return false;
  var r = parseInt(clean.slice(0, 2), 16);
  var g = parseInt(clean.slice(2, 4), 16);
  var b = parseInt(clean.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 120;
}

/**
 * Deteksi otomatis posisi baris tabel Workday, tabel Off Day, baris Total,
 * dan blok tanda tangan dari struktur Sheet — kompatibel untuk variasi jumlah baris
 * (misal Workday 15/14 baris, Off Day 7/10 baris, dst).
 */
function detectSheetLayout_(sheet) {
  var maxScan = Math.min(Math.max(sheet.getLastRow() + 5, 45), 70);
  var values = sheet.getRange(1, 1, maxScan, 8).getDisplayValues();
  var bgs = sheet.getRange(1, 1, maxScan, 8).getBackgrounds();

  var workdayHeaderRow = 6;
  for (var r = 1; r <= maxScan; r++) {
    var colC = String(values[r - 1][2] || "").trim().toLowerCase();
    var colA = String(values[r - 1][0] || "").trim().toLowerCase();
    if (colC === "workday" || (colA === "no." && colC.indexOf("work") !== -1)) {
      workdayHeaderRow = r;
      break;
    }
  }

  var offdayHeaderRow = 26;
  for (var r2 = workdayHeaderRow + 2; r2 <= maxScan; r2++) {
    var colC2 = String(values[r2 - 1][2] || "").trim().toLowerCase();
    if (
      colC2 === "off day" ||
      colC2 === "offday" ||
      (colC2.indexOf("off") !== -1 && isDarkColor_(bgs[r2 - 1][2]))
    ) {
      offdayHeaderRow = r2;
      break;
    }
  }

  var workdayFirstRow = workdayHeaderRow + 1;
  var workdayTotalRow = -1;
  var workdayLastRow = workdayFirstRow;

  for (var rw = workdayFirstRow; rw < offdayHeaderRow; rw++) {
    var gText = String(values[rw - 1][6] || "").trim().toLowerCase();
    var gDark = isDarkColor_(bgs[rw - 1][6]);
    if (gText === "total" || gDark) {
      workdayTotalRow = rw;
      break;
    }
    var aNum = Number(String(values[rw - 1][0] || "").trim());
    if (aNum > 0) {
      workdayLastRow = rw;
    }
  }
  if (workdayTotalRow === -1) {
    workdayTotalRow = Math.min(workdayLastRow + 1, offdayHeaderRow - 1);
  }
  if (workdayLastRow >= workdayTotalRow) {
    workdayLastRow = workdayTotalRow - 1;
  }

  var offdayFirstRow = offdayHeaderRow + 1;
  var offdayTotalRow = -1;
  var offdayLastRow = offdayFirstRow;

  for (var ro = offdayFirstRow; ro <= maxScan; ro++) {
    var gTextO = String(values[ro - 1][6] || "").trim().toLowerCase();
    var gDarkO = isDarkColor_(bgs[ro - 1][6]);
    var bTextO = String(values[ro - 1][1] || "").trim().toLowerCase();
    if (gTextO === "total" || gDarkO) {
      offdayTotalRow = ro;
      break;
    }
    if (bTextO.indexOf("dibuat") !== -1) {
      offdayTotalRow = ro - 1;
      break;
    }
    var aNumO = Number(String(values[ro - 1][0] || "").trim());
    if (aNumO > 0) {
      offdayLastRow = ro;
    }
  }
  if (offdayTotalRow === -1) {
    offdayTotalRow = offdayLastRow + 1;
  }
  if (offdayLastRow >= offdayTotalRow) {
    offdayLastRow = offdayTotalRow - 1;
  }

  var sigHeaderRow = Math.min(offdayTotalRow + 2, maxScan);
  for (var rs = offdayTotalRow + 1; rs <= maxScan; rs++) {
    var bTextS = String(values[rs - 1][1] || "").trim().toLowerCase();
    var dTextS = String(values[rs - 1][3] || "").trim().toLowerCase();
    if (bTextS.indexOf("dibuat") !== -1 || dTextS.indexOf("mengetahui") !== -1) {
      sigHeaderRow = rs;
      break;
    }
  }

  var sigNameRow = Math.min(sigHeaderRow + 3, maxScan);
  for (var rn = sigHeaderRow + 1; rn <= Math.min(sigHeaderRow + 6, maxScan); rn++) {
    var bVal = String(values[rn - 1][1] || "").trim();
    var dVal = String(values[rn - 1][3] || "").trim();
    var eVal = String(values[rn - 1][4] || "").trim();
    if (bVal || dVal || eVal) {
      sigNameRow = rn;
      break;
    }
  }
  var sigRoleRow = Math.min(sigNameRow + 1, maxScan);

  return {
    workdayHeaderRow: workdayHeaderRow,
    workdayFirstRow: workdayFirstRow,
    workdayLastRow: workdayLastRow,
    workdayTotalRow: workdayTotalRow,
    offdayHeaderRow: offdayHeaderRow,
    offdayFirstRow: offdayFirstRow,
    offdayLastRow: offdayLastRow,
    offdayTotalRow: offdayTotalRow,
    sigHeaderRow: sigHeaderRow,
    sigNameRow: sigNameRow,
    sigRoleRow: sigRoleRow
  };
}

function getMainFormSheet_(ss) {
  const s1 = ss.getSheetByName("Sheet1");
  if (s1) return s1;
  const sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getName() !== SHEET_SETTINGS) return sheets[i];
  }
  return sheets[0];
}

function hhmmToMinutes_(hhmm) {
  const parts = String(hhmm || "00:00").split(":");
  const h = Number(parts[0]) || 0;
  const m = Number(parts[1]) || 0;
  return h * 60 + m;
}

function hhmmToSheetDecimal_(hhmm) {
  const parts = String(hhmm || "00:00").split(":");
  const h = Number(parts[0]) || 0;
  const m = Number(parts[1]) || 0;
  return Number((h + m / 100).toFixed(2));
}

function parseSheetTimeToHHMM_(val, fallback, tz) {
  if (val === "" || val === null || val === undefined) return fallback;
  if (Object.prototype.toString.call(val) === "[object Date]") {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone(), "HH:mm");
  }
  const str = String(val).trim();
  if (str.indexOf(":") !== -1) {
    const p = str.split(":");
    return pad2_(Number(p[0]) || 0) + ":" + pad2_(Number(p[1]) || 0);
  }
  const num = Number(str.replace(",", "."));
  if (isNaN(num) || num <= 0) return fallback;
  const h = Math.floor(num);
  const m = Math.round((num - h) * 100);
  return pad2_(h) + ":" + pad2_(Math.min(59, m));
}

function pad2_(n) {
  return n < 10 ? "0" + n : String(n);
}

function weekdayFromIso_(iso) {
  if (!iso || iso.indexOf("-") === -1) return "";
  const p = iso.split("-").map(Number);
  const d = new Date(Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1));
  return HARI_INDO[d.getUTCDay()] || "";
}

function formatDateCell_(val, tz) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]") {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(val).replace(/^'/, "");
}

function ensureSettingsSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_SETTINGS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_SETTINGS);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["kunci", "nilai"]);
    sheet.getRange(1, 1, 1, 2).setBackground("#1E3A5F").setFontColor("#FFFFFF").setFontWeight("bold");
  }
  return sheet;
}

function getSettingsMap_(sheet) {
  const rows = sheet.getDataRange().getValues();
  const map = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0]) map[String(rows[i][0])] = String(rows[i][1]);
  }
  return map;
}

function setSetting_(sheet, key, value) {
  const rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === key) {
      sheet.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value]);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
