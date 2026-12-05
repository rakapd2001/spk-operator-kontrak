import { NextResponse } from "next/server";

const COMPANY_API = "https://obor.trimas-sgi.com";

async function fetchCompanyData(path, sourceName, month, year) {
  const url = new URL(path, COMPANY_API);
  url.searchParams.set("bulan", String(month));
  url.searchParams.set("tahun", String(year));

  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data ${sourceName} perusahaan.`);
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(`Respons data ${sourceName} perusahaan tidak valid.`);
  }

  if (result?.status !== true || !Array.isArray(result.data)) {
    throw new Error(`Format data ${sourceName} perusahaan tidak valid.`);
  }

  return result.data;
}

export async function GET(request) {
  const searchParams = new URL(request.url).searchParams;
  const month = Number(searchParams.get("bulan"));
  const year = Number(searchParams.get("tahun"));

  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 9999
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Bulan atau tahun tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const [attendance, production] = await Promise.all([
      fetchCompanyData("/absensi", "absensi", month, year),
      fetchCompanyData("/outputProduksi", "output produksi", month, year),
    ]);

    return NextResponse.json({
      success: true,
      data: { attendance, production },
    });
  } catch (error) {
    console.error("GET OPERATOR PERFORMANCE SOURCES ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: error.message || "Gagal mengambil data performa operator.",
      },
      { status: 502 },
    );
  }
}
