// Membuat respons JSON untuk endpoint dan menyediakan akses ke database melalui Prisma.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Menentukan rekomendasi berdasarkan posisi ranking dalam seluruh data yang diproses.
function getRecommendationLabel(ranking, total) {
  // Tidak ada hasil yang bisa direkomendasikan jika jumlah data kosong.
  if (total === 0) {
    return "TIDAK DIREKOMENDASIKAN";
  }

  // Gunakan 20% teratas untuk rekomendasi karyawan tetap dan 20% terbawah
  // untuk rekomendasi tidak memperpanjang kontrak. Minimal satu data per kelompok.
  const topThreshold = Math.max(1, Math.ceil(total * 0.2));
  const bottomThreshold = Math.max(1, Math.ceil(total * 0.2));

  // Ranking dengan angka lebih kecil menunjukkan posisi yang lebih baik.
  if (ranking <= topThreshold) {
    return "DIREKOMENDASIKAN KARYAWAN TETAP";
  }

  if (ranking > total - bottomThreshold) {
    return "TIDAK DIREKOMENDASIKAN PERPANJANG KONTRAK";
  }

  return "DIREKOMENDASIKAN PERPANJANG KONTRAK";
}

// Menjalankan perhitungan PSI untuk seluruh penilaian yang sudah dikirim.
export async function POST() {
  try {
    // Ambil penilaian berstatus SUBMITTED; data terbaru ditempatkan lebih dahulu.
    const penilaianList = await prisma.Penilaian.findMany({
      where: {
        StatusPenilaian: "SUBMITTED",
      },
      orderBy: {
        TanggalPenilaian: "desc",
      },
    });

    // Kembalikan hasil sukses dengan jumlah nol jika belum ada penilaian terkirim.
    if (penilaianList.length === 0) {
      return NextResponse.json({
        success: true,
        totalData: 0,
        totalProcessed: 0,
        message: "Belum ada data yang bisa diproses.",
      });
    }

    // Siapkan ID penilaian untuk mengambil semua rincian nilainya sekaligus.
    const penilaianIds = penilaianList.map((item) => item.IdPenilaian);

    const allDetails = await prisma.PenilaianDetail.findMany({
      where: {
        IdPenilaian: {
          in: penilaianIds,
        },
      },
    });

    // Bentuk daftar kriteria unik sebagai kolom-kolom dalam matriks keputusan.
    const criteriaList = [
      ...new Set(allDetails.map((detail) => Number(detail.IdKriteria))),
    ].sort((a, b) => a - b);

    // Tidak ada perhitungan yang dapat dilakukan tanpa kriteria penilaian.
    if (criteriaList.length === 0) {
      return NextResponse.json({
        success: true,
        totalData: penilaianList.length,
        totalProcessed: 0,
        message: "Tidak ada kriteria penilaian untuk diproses.",
      });
    }

    // Bentuk matriks keputusan: setiap baris mewakili satu penilaian/operator,
    // sementara setiap kolom mewakili kriteria. Nilai yang tidak tersedia diisi 0.
    const decisionMatrix = penilaianList.map((penilaian) => {
      const scoreByCriteria = {};

      for (const idKriteria of criteriaList) {
        scoreByCriteria[idKriteria] = 0;
      }

      for (const detail of allDetails) {
        if (detail.IdPenilaian !== penilaian.IdPenilaian) {
          continue;
        }

        scoreByCriteria[Number(detail.IdKriteria)] = Number(detail.Nilai || 0);
      }

      return {
        IdPenilaian: penilaian.IdPenilaian,
        IdOperator: penilaian.IdOperator,
        scores: scoreByCriteria,
      };
    });

    // ======================================================
    // NORMALISASI (Sesuai Bab II)
    // ======================================================

    const normalizedMatrix = decisionMatrix.map((row) => {
      const normalized = {};

      for (const idKriteria of criteriaList) {
        const maxValue = Math.max(
          ...decisionMatrix.map((item) => Number(item.scores[idKriteria] || 0)),
        );

        normalized[idKriteria] =
          maxValue === 0 ? 0 : Number(row.scores[idKriteria] || 0) / maxValue;
      }

      return {
        ...row,
        normalized,
      };
    });

    // ======================================================
    // HITUNG RATA-RATA NORMALISASI
    // ======================================================

    const meanByCriteria = {};

    for (const idKriteria of criteriaList) {
      const total = normalizedMatrix.reduce(
        (sum, row) => sum + Number(row.normalized[idKriteria] || 0),
        0,
      );

      meanByCriteria[idKriteria] =
        normalizedMatrix.length === 0 ? 0 : total / normalizedMatrix.length;
    }

    // ======================================================
    // PREFERENCE VARIATION
    // PVij = |rij - rj|
    // ======================================================

    const preferenceVariationMatrix = normalizedMatrix.map((row) => {
      const variation = {};

      for (const idKriteria of criteriaList) {
        variation[idKriteria] = Math.abs(
          Number(row.normalized[idKriteria] || 0) -
            Number(meanByCriteria[idKriteria] || 0),
        );
      }

      return {
        IdPenilaian: row.IdPenilaian,
        IdOperator: row.IdOperator,
        variation,
      };
    });

    // ======================================================
    // DPV PER KRITERIA
    // DPVj = ΣPVij
    // ======================================================

    const dpvByCriteria = {};

    for (const idKriteria of criteriaList) {
      dpvByCriteria[idKriteria] = preferenceVariationMatrix.reduce(
        (sum, row) => sum + Number(row.variation[idKriteria] || 0),
        0,
      );
    }

    // ======================================================
    // BOBOT KRITERIA
    // Wj = DPVj / ΣDPVj
    // ======================================================

    const totalDPV = Object.values(dpvByCriteria).reduce(
      (sum, value) => sum + value,
      0,
    );

    const weights = {};

    for (const idKriteria of criteriaList) {
      weights[idKriteria] =
        totalDPV === 0
          ? 1 / criteriaList.length
          : dpvByCriteria[idKriteria] / totalDPV;
    }

    // ======================================================
    // HITUNG NILAI PSI
    // PSIi = Σ(Wj × (1 - PVij))
    // ======================================================

    const preferenceIndexResults = preferenceVariationMatrix.map((row) => {
      let psi = 0;

      for (const idKriteria of criteriaList) {
        psi +=
          Number(weights[idKriteria] || 0) *
          (1 - Number(row.variation[idKriteria] || 0));
      }

      return {
        IdPenilaian: row.IdPenilaian,
        IdOperator: row.IdOperator,
        NilaiPSI: Number(psi.toFixed(6)),
      };
    });

    // Urutkan nilai PSI dari terbesar ke terkecil; nilai terbesar mendapat
    // ranking pertama, lalu tambahkan ranking dan label rekomendasi.
    const rankedData = [...preferenceIndexResults].sort(
      (a, b) => b.NilaiPSI - a.NilaiPSI,
    );

    const processedRows = rankedData.map((item, index) => ({
      IdPenilaian: item.IdPenilaian,
      IdOperator: item.IdOperator,
      NilaiPSI: item.NilaiPSI,
      Ranking: index + 1,
      Rekomendasi: getRecommendationLabel(index + 1, rankedData.length),
    }));

    // Simpan seluruh hasil dalam satu transaksi agar perubahan berhasil
    // bersama-sama atau dibatalkan bersama-sama jika terjadi kegagalan.
    const results = await prisma.$transaction(async (tx) => {
      const saved = [];

      for (const item of processedRows) {
        // Perbarui hasil yang sudah ada untuk penilaian ini, atau buat hasil baru.
        const savedItem = await tx.HasilPSI.upsert({
          where: {
            IdPenilaian: item.IdPenilaian,
          },
          update: {
            NilaiPSI: item.NilaiPSI,
            Ranking: item.Ranking,
            Rekomendasi: item.Rekomendasi,
            TanggalPerhitungan: new Date(),
          },
          create: {
            IdPenilaian: item.IdPenilaian,
            NilaiPSI: item.NilaiPSI,
            Ranking: item.Ranking,
            Rekomendasi: item.Rekomendasi,
            TanggalPerhitungan: new Date(),
          },
        });

        saved.push(savedItem);
      }

      return saved;
    });

    // Laporkan jumlah data yang dihitung dan berhasil disimpan.
    return NextResponse.json({
      success: true,
      totalData: penilaianList.length,
      totalProcessed: results.length,
      message: "Perhitungan PSI berhasil dilakukan.",
    });
  } catch (error) {
    // Catat detail kesalahan di server dan kirim respons kegagalan HTTP 500.
    console.error("PSI PROCESS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Gagal menjalankan proses PSI.",
      },
      {
        status: 500,
      },
    );
  }
}
