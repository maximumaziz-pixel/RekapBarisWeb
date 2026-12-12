import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0
});

export default async function ReceiptVerificationPage({ params }) {
  const { code } = await params;
  if (!/^[a-f0-9]{36}$/i.test(code)) notFound();

  const registration = await prisma.eventRegistration.findFirst({
    where: { receiptVerificationCode: code },
    select: {
      receiptNumber: true,
      receiptIssuedAt: true,
      registrationFee: true,
      teamName: true,
      participantName: true,
      status: true,
      event: { select: { name: true, institution: true, category: true } }
    }
  });
  if (!registration?.receiptNumber) notFound();

  const verified = registration.status === "APPROVED";
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
        <p className="text-sm font-bold tracking-[0.18em] text-blue-800">REKAP BARIS</p>
        <h1 className="mt-3 text-3xl font-bold">Verifikasi Kwitansi</h1>
        <p className={`mt-5 inline-flex rounded-full px-4 py-2 text-sm font-bold ${verified ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
          {verified ? "DOKUMEN TERVERIFIKASI" : "DOKUMEN TIDAK AKTIF"}
        </p>
        <dl className="mt-8 grid gap-5 sm:grid-cols-2">
          <div><dt className="text-sm text-slate-500">Nomor kuitansi</dt><dd className="mt-1 break-all font-semibold">{registration.receiptNumber}</dd></div>
          <div><dt className="text-sm text-slate-500">Tanggal diterbitkan</dt><dd className="mt-1 font-semibold">{registration.receiptIssuedAt?.toLocaleDateString("id-ID", { dateStyle: "long" }) || "—"}</dd></div>
          <div><dt className="text-sm text-slate-500">Event</dt><dd className="mt-1 font-semibold">{registration.event.name}</dd></div>
          <div><dt className="text-sm text-slate-500">Penyelenggara</dt><dd className="mt-1 font-semibold">{registration.event.institution}</dd></div>
          <div><dt className="text-sm text-slate-500">Tim / peserta</dt><dd className="mt-1 font-semibold">{registration.teamName || registration.participantName}</dd></div>
          <div><dt className="text-sm text-slate-500">Kategori</dt><dd className="mt-1 font-semibold">{registration.event.category || "Umum"}</dd></div>
          <div><dt className="text-sm text-slate-500">Nominal</dt><dd className="mt-1 font-semibold">{currency.format(registration.registrationFee)}</dd></div>
        </dl>
        <p className="mt-8 border-t border-slate-200 pt-5 text-sm leading-6 text-slate-600">
          Data ini dicocokkan langsung dengan catatan kuitansi resmi Rekap Baris. Status dokumen mengikuti status pendaftaran pada sistem.
        </p>
      </section>
    </main>
  );
}
