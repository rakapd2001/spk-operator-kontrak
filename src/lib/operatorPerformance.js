export function normalizeProcessName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function toDateParts(value) {
  const dateText =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);

  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function getNonNegativeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export function isOperatorStatusActive(status) {
  return ["kontrak", "tetap", "aktif", "active"].includes(
    String(status || "")
      .trim()
      .toLowerCase(),
  );
}

export function createAttendanceByNik(attendanceData) {
  const attendanceByNik = new Map();

  for (const attendance of attendanceData) {
    const nik = String(attendance?.NIK || "")
      .trim()
      .toUpperCase();

    if (!nik) continue;

    attendanceByNik.set(
      nik,
      (attendanceByNik.get(nik) || 0) +
        getNonNegativeNumber(attendance?.HariHadir),
    );
  }

  return attendanceByNik;
}

export function createOutputByProcess(productionData) {
  const outputByProcess = new Map();

  for (const process of productionData) {
    const processName = normalizeProcessName(process?.NAMA_PROSES);

    if (!processName) continue;

    outputByProcess.set(
      processName,
      (outputByProcess.get(processName) || 0) +
        getNonNegativeNumber(process?.TOTAL_OUTPUT),
    );
  }

  return outputByProcess;
}

export function addDepartmentOutput(operators, productionData) {
  const outputByProcess = createOutputByProcess(productionData);

  return operators.map((operator) => {
    const processName = normalizeProcessName(operator.Bagian);

    // Output is measured per process, so each matching operator sees the same
    // department total; attendance is never used to allocate this value.
    return {
      ...operator,
      OutputBagian: outputByProcess.get(processName) ?? null,
    };
  });
}

export function countActiveWorkdays(
  contractStart,
  contractEnd,
  year,
  month,
  includeSaturdays,
) {
  const start = toDateParts(contractStart);
  const end = toDateParts(contractEnd);

  if (!start || !end) return 0;

  const periodStart = Date.UTC(year, month - 1, 1);
  const periodEnd = Date.UTC(year, month, 0);
  const contractStartDate = Date.UTC(start.year, start.month - 1, start.day);
  const contractEndDate = Date.UTC(end.year, end.month - 1, end.day);
  const activeStart = Math.max(periodStart, contractStartDate);
  const activeEnd = Math.min(periodEnd, contractEndDate);

  if (activeStart > activeEnd) return 0;

  let activeWorkdays = 0;

  for (let timestamp = activeStart; timestamp <= activeEnd; ) {
    const dayOfWeek = new Date(timestamp).getUTCDay();

    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      activeWorkdays++;
    } else if (dayOfWeek === 6 && includeSaturdays) {
      activeWorkdays++;
    }

    timestamp += 24 * 60 * 60 * 1000;
  }

  return activeWorkdays;
}

export function buildOperatorPerformanceRows({
  operators,
  attendanceData,
  productionData,
  year,
  month,
}) {
  const attendanceByNik = createAttendanceByNik(attendanceData);
  const operatorsWithOutput = addDepartmentOutput(operators, productionData);

  return operatorsWithOutput.map((operator) => {
    // Attendance is matched to the individual operator by NIK.
    const nik = String(operator.NIK || "")
      .trim()
      .toUpperCase();
    const isActive = isOperatorStatusActive(operator.StatusOperator);
    const activeWorkdays = isActive
      ? countActiveWorkdays(
          operator.TanggalKontrakMulai,
          operator.TanggalKontrakSelesai,
          year,
          month,
          operator.OutputBagian > 0,
        )
      : 0;
    const attendanceDays = attendanceByNik.get(nik) || 0;
    const eligibleForPeriod = isActive && activeWorkdays > 0;

    return {
      ...operator,
      HariHadir: attendanceDays,
      HariAktifOperator: activeWorkdays,
      PersentaseKehadiran:
        activeWorkdays > 0 ? (attendanceDays / activeWorkdays) * 100 : null,
      eligibleForPeriod,
    };
  });
}

export function sumProductionOutput(productionData) {
  return productionData.reduce(
    (total, process) => total + getNonNegativeNumber(process?.TOTAL_OUTPUT),
    0,
  );
}
