import { notFound } from "next/navigation";
import Link from "next/link";

export const dynamic = "force-dynamic";

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0
});

export default async function ReceiptVerificationPage({ params }) {
  const { code } = await params;
  if (!/^[a-f0-9]{36}$/i.test(code)) notFound();

  // Prefer the private server-to-server address; API_TARGET keeps this aligned with Next rewrites when no internal URL is configured.
  const backendBase = process.env.BACKEND_INTERNAL_URL || process.env.API_TARGET || "http://127.0.0.1:3000";
  let result = null;
  let verificationError = "";
  try {
    const response = await fetch(new URL(`/api/receipts/verify/${encodeURIComponent(code)}`, backendBase), {
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        result = await response.json();
      } catch {
        verificationError = "Respons dari layanan verifikasi tidak dapat dibaca.";
      }
    }
    if (!response.ok) {
      verificationError = "Layanan verifikasi belum dapat memproses kwitansi ini.";
    } else if (!result?.event || typeof result.event !== "object" || !result.receiptNumber) {
      verificationError = "Data kwitansi belum lengkap sehingga belum dapat diverifikasi.";
    }
  } catch (error) {
    console.error("Receipt verification request failed:", error);
    verificationError = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "Permintaan verifikasi melewati batas waktu. Silakan coba kembali."
      : "Layanan verifikasi sedang tidak dapat dihubungi. Silakan coba kembali.";
  }

  if (verificationError) {
    return (
      <main className="flex min-h-screen items-center bg-slate-50 px-4 py-12 text-slate-900">
        <section className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
          <p className="text-sm font-bold tracking-[0.18em] text-blue-800">REKAP BARIS</p>
          <h1 className="mt-3 text-3xl font-bold">Verifikasi Kwitansi</h1>
          <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900" role="alert">
            Verifikasi belum dapat diproses. {verificationError}
          </p>
          <Link href="/" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800">
            Kembali ke beranda
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
        <p className="text-sm font-bold tracking-[0.18em] text-blue-800">REKAP BARIS</p>
        <h1 className="mt-3 text-3xl font-bold">Verifikasi Kwitansi</h1>
        <p className={`mt-5 inline-flex rounded-full px-4 py-2 text-sm font-bold ${result.verified ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
          {result.status || (result.verified ? "TERVERIFIKASI" : "TIDAK AKTIF")}
        </p>
        <dl className="mt-8 grid gap-5 sm:grid-cols-2">
          <div><dt className="text-sm text-slate-500">Nomor kuitansi</dt><dd className="mt-1 break-all font-semibold">{result.receiptNumber}</dd></div>
          <div><dt className="text-sm text-slate-500">Tanggal diterbitkan</dt><dd className="mt-1 font-semibold">{result.issuedAt ? new Date(result.issuedAt).toLocaleDateString("id-ID", { dateStyle: "long" }) : "—"}</dd></div>
          <div><dt className="text-sm text-slate-500">Event</dt><dd className="mt-1 font-semibold">{result.event.name}</dd></div>
          <div><dt className="text-sm text-slate-500">Penyelenggara</dt><dd className="mt-1 font-semibold">{result.event.institution}</dd></div>
          <div><dt className="text-sm text-slate-500">Tim / peserta</dt><dd className="mt-1 font-semibold">{result.teamName}</dd></div>
          <div><dt className="text-sm text-slate-500">Kategori</dt><dd className="mt-1 font-semibold">{result.event.category || "Umum"}</dd></div>
          <div><dt className="text-sm text-slate-500">Nominal</dt><dd className="mt-1 font-semibold">{currency.format(result.amount)}</dd></div>
        </dl>
        <p className="mt-8 border-t border-slate-200 pt-5 text-sm leading-6 text-slate-600">
          Data ini dicocokkan langsung dengan catatan kuitansi resmi Rekap Baris. Status dokumen mengikuti status pendaftaran pada sistem.
        </p>
      </section>
    </main>
  );
}
