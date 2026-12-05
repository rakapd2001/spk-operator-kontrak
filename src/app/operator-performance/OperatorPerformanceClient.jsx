"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { Search, ShowChart } from "@mui/icons-material";
import AppShell from "@/components/AppShell";
import {
  buildOperatorPerformanceRows,
  isOperatorStatusActive,
  sumProductionOutput,
} from "@/lib/operatorPerformance";

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatNumber(value, maximumFractionDigits = 0) {
  if (!Number.isFinite(value)) return "-";

  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits,
  }).format(value);
}

async function readJsonResponse(response, fallbackMessage) {
  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(fallbackMessage);
  }

  if (!response.ok || !result?.success) {
    throw new Error(result?.message || fallbackMessage);
  }

  return result;
}

function SummaryCard({ label, value, caption }) {
  return (
    <Card sx={{ height: "100%", borderRadius: 3 }}>
      <CardContent>
        <Typography color="text.secondary" variant="body2">
          {label}
        </Typography>
        <Typography variant="h4" fontWeight={700} sx={{ mt: 1 }}>
          {value}
        </Typography>
        <Typography color="text.secondary" variant="caption">
          {caption}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default function OperatorPerformanceClient({ initialMonth, initialYear }) {
  const [month, setMonth] = useState(String(initialMonth));
  const [year, setYear] = useState(String(initialYear));
  const [searchPeriod, setSearchPeriod] = useState(null);
  const [attendanceData, setAttendanceData] = useState([]);
  const [productionData, setProductionData] = useState([]);
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loadedPeriod, setLoadedPeriod] = useState(null);

  useEffect(() => {
    if (!searchPeriod) return undefined;

    const controller = new AbortController();

    async function loadPerformance() {
      setLoading(true);
      setError("");

      try {
        const periodQuery = new URLSearchParams({
          bulan: String(searchPeriod.month),
          tahun: String(searchPeriod.year),
        });
        const [operatorResponse, sourcesResponse] = await Promise.all([
          fetch("/api/operators", {
            cache: "no-store",
            signal: controller.signal,
          }),
          fetch(`/api/operator-performance/sources?${periodQuery}`, {
            cache: "no-store",
            signal: controller.signal,
          }),
        ]);
        const [operatorResult, sourcesResult] = await Promise.all([
          readJsonResponse(
            operatorResponse,
            "Gagal mengambil data operator.",
          ),
          readJsonResponse(
            sourcesResponse,
            "Gagal mengambil data absensi dan produksi.",
          ),
        ]);

        if (!Array.isArray(operatorResult.data)) {
          throw new Error("Format data operator tidak valid.");
        }

        const attendance = sourcesResult.data?.attendance;
        const production = sourcesResult.data?.production;

        if (!Array.isArray(attendance) || !Array.isArray(production)) {
          throw new Error("Format data absensi atau produksi tidak valid.");
        }

        setOperators(operatorResult.data);
        setAttendanceData(attendance);
        setProductionData(production);
        setLoadedPeriod(searchPeriod);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          console.error("LOAD OPERATOR PERFORMANCE ERROR:", loadError);
          setOperators([]);
          setAttendanceData([]);
          setProductionData([]);
          setLoadedPeriod(null);
          setError(
            loadError.message || "Gagal memuat data performa operator.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPerformance();

    return () => controller.abort();
  }, [searchPeriod]);

  const rows = useMemo(() => {
    if (!loadedPeriod) return [];

    return buildOperatorPerformanceRows({
      operators,
      attendanceData,
      productionData,
      year: loadedPeriod.year,
      month: loadedPeriod.month,
    });
  }, [operators, attendanceData, productionData, loadedPeriod]);

  const summary = useMemo(() => {
    const eligibleRows = rows.filter((row) => row.eligibleForPeriod);
    const attendancePercentages = eligibleRows
      .map((row) => row.PersentaseKehadiran)
      .filter((value) => Number.isFinite(value));

    return {
      totalOperators: operators.length,
      activeOperators: eligibleRows.length,
      averageAttendance:
        attendancePercentages.length > 0
          ? attendancePercentages.reduce((total, value) => total + value, 0) /
            attendancePercentages.length
          : null,
      productionOutput: sumProductionOutput(productionData),
    };
  }, [operators.length, productionData, rows]);

  const columns = useMemo(
    () => [
      { field: "NIK", headerName: "NIK", minWidth: 120, flex: 0.8 },
      {
        field: "NamaOperator",
        headerName: "Nama Operator",
        minWidth: 180,
        flex: 1.2,
      },
      { field: "Bagian", headerName: "Bagian", minWidth: 140, flex: 0.9 },
      {
        field: "HariHadir",
        headerName: "Hari Hadir",
        type: "number",
        minWidth: 110,
        valueFormatter: (value) => formatNumber(Number(value)),
      },
      {
        field: "PersentaseKehadiran",
        headerName: "Persentase Kehadiran",
        type: "number",
        minWidth: 180,
        valueFormatter: (value) =>
          Number.isFinite(value) ? `${formatNumber(value, 2)}%` : "-",
      },
      {
        field: "OutputBagian",
        headerName: "Output Bagian",
        type: "number",
        minWidth: 150,
        valueFormatter: (value) =>
          Number.isFinite(value) ? formatNumber(value, 2) : "-",
      },
      {
        field: "StatusOperator",
        headerName: "Status Operator",
        minWidth: 150,
        renderCell: (params) => (
          <Chip
            size="small"
            label={params.value || "Tidak diketahui"}
            color={isOperatorStatusActive(params.value) ? "success" : "default"}
            variant={isOperatorStatusActive(params.value) ? "filled" : "outlined"}
          />
        ),
      },
    ],
    [],
  );

  function handleSearch(event) {
    event.preventDefault();

    const selectedMonth = Number(month);
    const selectedYear = Number(year);

    if (
      !Number.isInteger(selectedMonth) ||
      selectedMonth < 1 ||
      selectedMonth > 12 ||
      !Number.isInteger(selectedYear) ||
      selectedYear < 1900 ||
      selectedYear > 9999
    ) {
      setError("Pilih bulan dan tahun yang valid.");
      return;
    }

    setLoadedPeriod(null);
    setSearchPeriod({ month: selectedMonth, year: selectedYear });
  }

  const yearOptions = useMemo(() => {
    return Array.from(
      { length: 7 },
      (_, index) => initialYear - 5 + index,
    );
  }, [initialYear]);

  return (
    <AppShell>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ xs: "flex-start", sm: "center" }}
          spacing={1}
        >
          <Box>
            <Typography variant="h4" fontWeight={700}>
              Operator Performance
            </Typography>
            <Typography color="text.secondary">
              Ringkasan kehadiran operator dan output tingkat bagian.
            </Typography>
          </Box>
          <ShowChart color="primary" sx={{ fontSize: 36 }} />
        </Stack>

        <Card sx={{ borderRadius: 3 }}>
          <CardContent>
            <Stack
              component="form"
              onSubmit={handleSearch}
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems={{ xs: "stretch", sm: "center" }}
            >
              <TextField
                select
                required
                label="Bulan"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                sx={{ minWidth: { sm: 180 } }}
              >
                {MONTHS.map((monthName, index) => (
                  <MenuItem key={monthName} value={String(index + 1)}>
                    {monthName}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                required
                label="Tahun"
                value={year}
                onChange={(event) => setYear(event.target.value)}
                sx={{ minWidth: { sm: 140 } }}
              >
                {yearOptions.map((yearOption) => (
                  <MenuItem key={yearOption} value={String(yearOption)}>
                    {yearOption}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                type="submit"
                variant="contained"
                startIcon={
                  loading ? (
                    <CircularProgress color="inherit" size={18} />
                  ) : (
                    <Search />
                  )
                }
                disabled={loading || !month || !year}
                sx={{ minHeight: 56 }}
              >
                Cari
              </Button>
            </Stack>
          </CardContent>
        </Card>

        {error && <Alert severity="error">{error}</Alert>}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "repeat(2, minmax(0, 1fr))",
              lg: "repeat(4, minmax(0, 1fr))",
            },
            gap: 2,
          }}
        >
          <SummaryCard
            label="Total Operator"
            value={loadedPeriod ? formatNumber(summary.totalOperators) : "-"}
            caption="Operator dalam data master"
          />
          <SummaryCard
            label="Rata-rata Kehadiran"
            value={
              loadedPeriod && summary.averageAttendance !== null
                ? `${formatNumber(summary.averageAttendance, 2)}%`
                : loadedPeriod
                  ? "0%"
                  : "-"
            }
            caption="Rata-rata operator aktif pada periode"
          />
          <SummaryCard
            label="Total Output Produksi"
            value={
              loadedPeriod ? formatNumber(summary.productionOutput, 2) : "-"
            }
            caption="Akumulasi output seluruh proses"
          />
          <SummaryCard
            label="Operator Aktif"
            value={loadedPeriod ? formatNumber(summary.activeOperators) : "-"}
            caption="Status aktif dan kontrak mencakup periode"
          />
        </Box>

        {loadedPeriod && (
          <Typography variant="body2" color="text.secondary">
            Periode: {MONTHS[loadedPeriod.month - 1]} {loadedPeriod.year}. Hari
            aktif dihitung Senin–Jumat; Sabtu ikut dihitung jika proses bagian
            tersebut memiliki output pada bulan terpilih. Hari libur nasional
            tidak dikurangi.
          </Typography>
        )}

        <Card sx={{ borderRadius: 3 }}>
          <Box sx={{ height: 620, width: "100%" }}>
            <DataGrid
              rows={rows}
              columns={columns}
              getRowId={(row) => row.IdOperator}
              loading={loading}
              disableRowSelectionOnClick
              pageSizeOptions={[10, 25, 50]}
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 } },
              }}
              localeText={{
                noRowsLabel: loadedPeriod
                  ? "Belum ada data operator."
                  : "Pilih periode dan tekan Cari.",
                footerRowSelected: (count) =>
                  `${count.toLocaleString("id-ID")} baris dipilih`,
                footerTotalRows: "Total baris:",
                MuiTablePagination: {
                  labelRowsPerPage: "Baris per halaman:",
                  labelDisplayedRows: ({ from, to, count }) =>
                    `${from}–${to} dari ${
                      count !== -1 ? count.toLocaleString("id-ID") : `lebih dari ${to}`
                    }`,
                },
              }}
              sx={{
                border: 0,
                "& .MuiDataGrid-columnHeaders": {
                  bgcolor: "grey.50",
                  fontWeight: 700,
                },
              }}
            />
          </Box>
        </Card>
      </Stack>
    </AppShell>
  );
}
