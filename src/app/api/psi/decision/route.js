import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const VALID_DECISIONS = ["PERPANJANG", "TETAP", "PUTUS"];
const ALLOWED_ROLES = ["MANAGER PRODUKSI", "HC/HRD"];

function parseDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

async function getAuthorizedUser() {
  const cookieStore = await cookies();
  const session = cookieStore.get("spk_session")?.value;

  if (!session) {
    return { error: "Belum login.", status: 401 };
  }

  let sessionUser;

  try {
    sessionUser = JSON.parse(Buffer.from(session, "base64").toString("utf8"));
  } catch {
    return { error: "Session tidak valid.", status: 401 };
  }

  const idUser = Number(sessionUser?.IdUser);

  if (!Number.isInteger(idUser) || idUser <= 0) {
    return { error: "Session tidak valid.", status: 401 };
  }

  const user = await prisma.users.findUnique({
    where: { IdUser: idUser },
    select: { IdRole: true, StatusAktif: true },
  });

  if (!user || !user.StatusAktif) {
    return { error: "Akun tidak aktif atau tidak ditemukan.", status: 401 };
  }

  const role = await prisma.role.findUnique({
    where: { IdRole: user.IdRole },
    select: { NamaRole: true },
  });

  if (
    !ALLOWED_ROLES.includes(
      String(role?.NamaRole || "")
        .trim()
        .toUpperCase(),
    )
  ) {
    return { error: "Role tidak diizinkan menyimpan keputusan.", status: 403 };
  }

  return { user };
}

export async function POST(request) {
  try {
    let body;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Body request harus berupa JSON yang valid.",
        },
        { status: 400 },
      );
    }

    const rawIdPenilaian = body?.idPenilaian;
    const idPenilaian =
      typeof rawIdPenilaian === "number" ||
      (typeof rawIdPenilaian === "string" && rawIdPenilaian.trim() !== "")
        ? Number(rawIdPenilaian)
        : NaN;
    const keputusan =
      typeof body?.keputusan === "string"
        ? body.keputusan.trim().toUpperCase()
        : "";
    const tanggalKontrakMulai =
      keputusan === "PERPANJANG"
        ? parseDateOnly(body?.tanggalKontrakMulai)
        : null;
    const tanggalKontrakSelesai =
      keputusan === "PERPANJANG"
        ? parseDateOnly(body?.tanggalKontrakSelesai)
        : null;

    if (!Number.isInteger(idPenilaian) || idPenilaian <= 0) {
      return NextResponse.json(
        { success: false, message: "idPenilaian wajib berupa ID yang valid." },
        { status: 400 },
      );
    }

    if (!VALID_DECISIONS.includes(keputusan)) {
      return NextResponse.json(
        {
          success: false,
          message: "Keputusan wajib berupa PERPANJANG, TETAP, atau PUTUS.",
        },
        { status: 400 },
      );
    }

    if (
      keputusan === "PERPANJANG" &&
      (!tanggalKontrakMulai || !tanggalKontrakSelesai)
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Tanggal kontrak awal dan akhir yang valid wajib diisi untuk keputusan PERPANJANG.",
        },
        { status: 400 },
      );
    }

    if (
      tanggalKontrakMulai &&
      tanggalKontrakSelesai &&
      tanggalKontrakMulai > tanggalKontrakSelesai
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Tanggal kontrak awal tidak boleh melewati tanggal akhir.",
        },
        { status: 400 },
      );
    }

    const authorization = await getAuthorizedUser();

    if (authorization.error) {
      return NextResponse.json(
        { success: false, message: authorization.error },
        { status: authorization.status },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const penilaian = await tx.penilaian.findUnique({
        where: { IdPenilaian: idPenilaian },
        select: { IdOperator: true },
      });

      if (!penilaian) {
        return { error: "Penilaian tidak ditemukan.", status: 404 };
      }

      const operator = await tx.operator.findUnique({
        where: { IdOperator: penilaian.IdOperator },
        select: {
          IdOperator: true,
          StatusOperator: true,
          TanggalKontrakSelesai: true,
        },
      });

      if (!operator) {
        return { error: "Operator tidak ditemukan.", status: 404 };
      }

      const hasilPSI = await tx.hasilPSI.findUnique({
        where: { IdPenilaian: idPenilaian },
        select: { IdHasilPSI: true },
      });

      if (!hasilPSI) {
        return { error: "Hasil PSI tidak ditemukan.", status: 404 };
      }

      const statusBaru =
        keputusan === "Tetap"
          ? "Tetap"
          : keputusan === "Putus"
            ? "Putus"
            : "Kontrak";
      const tanggalKeputusan = new Date();

      await tx.hasilPSI.update({
        where: { IdPenilaian: idPenilaian },
        data: { KeputusanManager: keputusan },
      });

      await tx.operator.update({
        where: { IdOperator: operator.IdOperator },
        data: {
          StatusOperator: statusBaru,
          ...(keputusan === "PERPANJANG" && {
            TanggalKontrakMulai: tanggalKontrakMulai,
            TanggalKontrakSelesai: tanggalKontrakSelesai,
          }),
        },
      });

      await tx.operatorHistory.create({
        data: {
          ID_OPERATOR: operator.IdOperator,
          STATUS_LAMA: operator.StatusOperator,
          STATUS_BARU: statusBaru,
          KEPUTUSAN: keputusan,
          TANGGAL_KEPUTUSAN: tanggalKeputusan,
          TANGGAL_KONTRAK_LAMA: operator.TanggalKontrakSelesai,
          TANGGAL_KONTRAK_BARU:
            keputusan === "PERPANJANG"
              ? tanggalKontrakSelesai
              : operator.TanggalKontrakSelesai,
          CREATED_BY: "Manager",
        },
      });

      return { statusBaru };
    });

    if (result.error) {
      return NextResponse.json(
        { success: false, message: result.error },
        { status: result.status },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Keputusan berhasil disimpan.",
      data: { idPenilaian, keputusan, statusOperator: result.statusBaru },
    });
  } catch (error) {
    console.error("SAVE PSI DECISION ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal menyimpan keputusan.",
      },
      { status: 500 },
    );
  }
}
