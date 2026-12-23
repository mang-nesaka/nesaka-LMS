import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Link from 'next/link';
import { Download, Smartphone } from 'lucide-react';

export default function ExambroInstallPage() {
  const apkAvailable = existsSync(join(process.cwd(), 'public', 'downloads', 'nesaka-exambro.apk'));

  return (
    <main className="min-h-dvh bg-slate-50 flex items-center justify-center p-4">
      <section className="max-w-lg w-full bg-white border border-slate-200 rounded-3xl p-7 sm:p-9 shadow-sm space-y-6">
        <div className="w-14 h-14 bg-indigo-100 text-indigo-700 rounded-2xl flex items-center justify-center">
          <Smartphone className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">Pasang Nesaka Exambro</h1>
          <p className="text-sm leading-6 text-slate-600">
            Aplikasi ini hanya untuk Android. Setelah pemasangan selesai, kembali ke daftar ujian dan tekan
            <strong> Mulai Ujian CBT</strong> lagi agar tiket sesi baru dibuat.
          </p>
        </div>
        {apkAvailable ? (
          <a
            href="/downloads/nesaka-exambro.apk"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            <Download className="w-5 h-5" />
            Unduh APK Nesaka Exambro
          </a>
        ) : (
          <p role="status" className="rounded-xl bg-slate-100 px-5 py-3 text-center text-sm text-slate-600">
            APK belum tersedia. Admin perlu menerbitkan dan menandatangani APK rilis terlebih dahulu.
          </p>
        )}
        <p className="text-xs leading-5 text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
          BYOD: semat layar Android bersifat opsional dan dapat dihentikan siswa. Aplikasi ini tidak dapat
          sepenuhnya memblokir aplikasi lain, split-screen, atau perangkat kedua. APK harus ditandatangani
          dengan kunci rilis sebelum didistribusikan sebagai versi produksi.
        </p>
        <Link href="/dashboard/exams" className="block text-center text-sm font-medium text-indigo-700 hover:underline">
          Kembali ke daftar ujian
        </Link>
      </section>
    </main>
  );
}
