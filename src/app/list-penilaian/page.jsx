"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import { Add, Assessment, Refresh } from "@mui/icons-material";
import { DataGrid } from "@mui/x-data-grid";

import AppShell from "@/components/AppShell";

function formatTanggal(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export default function ListPenilaianPage() {
  const [data, setData] = useState([]);
  const [daftarPeriode, setDaftarPeriode] = useState([]);
  const [periode, setPeriode] = useState("");
  const [statusPenilaian, setStatusPenilaian] = useState("SEMUA");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const query = new URLSearchParams({ list: "true" });

      if (periode) {
        query.set("periode", periode);
      }

      const response = await fetch(`/api/penilaian?${query}`, {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mengambil daftar penilaian.");
      }

      setData(Array.isArray(result.data) ? result.data : []);
      setDaftarPeriode(Array.isArray(result.periods) ? result.periods : []);
    } catch (loadError) {
      console.error("LOAD DAFTAR PENILAIAN ERROR:", loadError);
      setError(loadError.message || "Gagal mengambil daftar penilaian.");
      setData([]);
      setDaftarPeriode([]);
    } finally {
      setLoading(false);
    }
  }, [periode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadData]);

  const filteredData = useMemo(() => {
      if (statusPenilaian === "SUDAH") {
        return data.filter((item) => item.SudahDinilai);
      }

      if (statusPenilaian === "BELUM") {
        return data.filter((item) => !item.SudahDinilai);
      }

      return data;
    }, [data, statusPenilaian]);

  const columns = useMemo(
    () => [
      {
        field: "NamaOperator",
        headerName: "Operator",
        minWidth: 220,
        flex: 1,
        valueGetter: (_, row) => row?.Operator?.NamaOperator || "-",
      },
      {
        field: "NIK",
        headerName: "NIK",
        minWidth: 140,
        valueGetter: (_, row) => row?.Operator?.NIK || "-",
      },
      {
        field: "Bagian",
        headerName: "Bagian",
        minWidth: 150,
        valueGetter: (_, row) => row?.Operator?.Bagian || "-",
      },
      {
        field: "Periode",
        headerName: "Periode Penilaian",
        minWidth: 170,
      },
      {
        field: "TanggalPenilaian",
        headerName: "Tanggal Penilaian",
        minWidth: 180,
        renderCell: (params) => formatTanggal(params.value),
      },
      {
        field: "Supervisor",
        headerName: "Supervisor",
        minWidth: 180,
        valueGetter: (_, row) => row?.Supervisor?.NamaLengkap || "-",
      },
      {
        field: "SudahDinilai",
        headerName: "Status",
        minWidth: 140,
        renderCell: (params) => (
          <Chip
            size="small"
            label={params.value ? "Sudah dinilai" : "Belum dinilai"}
            color={params.value ? "success" : "warning"}
            variant="outlined"
          />
        ),
      },
      {
        field: "aksi",
        headerName: "Aksi",
        minWidth: 120,
        sortable: false,
        filterable: false,
        renderCell: (params) =>
          params.row.SudahDinilai ? (
            <Typography variant="body2" color="text.secondary">
              -
            </Typography>
          ) : (
            <Button
              component={Link}
              href={`/input-penilaian?IdOperator=${params.row.IdOperator}${periode ? `&Periode=${encodeURIComponent(periode)}` : ""}`}
              size="small"
              variant="contained"
            >
              Nilai
            </Button>
          ),
      },
    ],
    [periode],
  );

  return (
    <AppShell>
      <Box sx={{ width: "100%", maxWidth: 1600, mx: "auto" }}>
        <Card
          sx={{
            mb: 2.5,
            borderRadius: 3,
            overflow: "hidden",
            color: "#fff",
            background: "linear-gradient(135deg, #123d8d 0%, #2f6fed 100%)",
          }}
        >
          <CardContent>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems={{ xs: "flex-start", sm: "center" }}
              justifyContent="space-between"
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Assessment />
                <Box>
                  <Typography variant="h5" fontWeight={800}>
                    Daftar Penilaian Operator
                  </Typography>
                  <Typography variant="body2" sx={{ opacity: 0.9 }}>
                    Lihat data penilaian berdasarkan periode.
                  </Typography>
                </Box>
              </Stack>

              <Button
                component={Link}
                href="/input-penilaian"
                variant="contained"
                color="secondary"
                startIcon={<Add />}
                sx={{ fontWeight: 700 }}
              >
                Input Penilaian
              </Button>
            </Stack>
          </CardContent>
        </Card>

        <Paper
          elevation={0}
          sx={{
            mb: 2.5,
            p: { xs: 2, sm: 2.5 },
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 3,
          }}
        >
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", sm: "center" }}
          >
            <FormControl size="small" sx={{ minWidth: { sm: 260 } }}>
              <InputLabel id="periode-penilaian-label">
                Periode Penilaian
              </InputLabel>
              <Select
                labelId="periode-penilaian-label"
                value={periode}
                label="Periode Penilaian"
                onChange={(event) => setPeriode(event.target.value)}
              >
                <MenuItem value="">Semua Periode</MenuItem>
                {daftarPeriode.map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: { sm: 220 } }}>
              <InputLabel id="status-penilaian-label">
                Status Penilaian
              </InputLabel>
              <Select
                labelId="status-penilaian-label"
                value={statusPenilaian}
                label="Status Penilaian"
                onChange={(event) => setStatusPenilaian(event.target.value)}
              >
                <MenuItem value="SEMUA">Semua Status</MenuItem>
                <MenuItem value="SUDAH">Sudah Dinilai</MenuItem>
                <MenuItem value="BELUM">Belum Dinilai</MenuItem>
              </Select>
            </FormControl>

            <Button
              variant="outlined"
              onClick={loadData}
              disabled={loading}
              startIcon={loading ? <CircularProgress size={18} /> : <Refresh />}
              sx={{ minHeight: 40 }}
            >
              Refresh
            </Button>
          </Stack>
        </Paper>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Paper
          elevation={0}
          sx={{
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 3,
            overflow: "hidden",
          }}
        >
          <Box sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Typography variant="h6" fontWeight={800}>
              Data Penilaian ({filteredData.length})
            </Typography>
          </Box>
          <DataGrid
            rows={filteredData}
            columns={columns}
            getRowId={(row) => row.IdPenilaian}
            loading={loading}
            showColumnVerticalBorder
            showCellVerticalBorder
            showToolbar
            autoHeight
            disableRowSelectionOnClick
            pageSizeOptions={[10, 25, 50]}
            initialState={{
              filter: {
                filterModel: {
                  items: [],
                },
              },
              pagination: {
                paginationModel: { pageSize: 10, page: 0 },
              },
            }}
            localeText={{
              noRowsLabel: "Belum ada data penilaian pada periode ini.",
            }}
            sx={{
              border: 0,
              "& .MuiDataGrid-columnHeaderTitle": { fontWeight: 700 },
            }}
          />
        </Paper>
      </Box>
    </AppShell>
  );
}
