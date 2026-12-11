"use client";

import { useState } from 'react';
import { AlertTriangle, RefreshCw, Users } from 'lucide-react';
import { getStudentDashboardBolos } from '@/app/actions/attendance';

type BolosSnapshot = Awaited<ReturnType<typeof getStudentDashboardBolos>>;

function formatDate(date: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export default function StudentBolosAnnouncement({ initialSnapshot }: { initialSnapshot: BolosSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  async function refreshSnapshot() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      setSnapshot(await getStudentDashboardBolos());
      setRefreshError(null);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Kesalahan tidak diketahui.');
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <section aria-labelledby="student-bolos-title" className="overflow-hidden rounded-3xl border border-orange-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-orange-600 to-rose-600 px-5 py-4 text-white sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h3 id="student-bolos-title" className="font-bold">Informasi kehadiran hari ini</h3>
            <p className="text-xs text-orange-50">{formatDate(snapshot.date)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={refreshSnapshot}
          disabled={isRefreshing}
          aria-label="Perbarui daftar siswa bolos"
          className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20 disabled:cursor-wait disabled:opacity-70"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          Perbarui
        </button>
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">Siswa tercatat bolos</p>
            <p className="mt-1 text-xs text-slate-500">Daftar siswa yang tercatat bolos hari ini.</p>
          </div>
          <span className="rounded-2xl bg-orange-50 px-4 py-2 text-2xl font-black tabular-nums text-orange-700">
            {snapshot.students.length}
          </span>
        </div>

        {refreshError && (
          <p role="status" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
            Gagal memperbarui daftar: {refreshError}
          </p>
        )}

        {snapshot.students.length > 0 ? (
          <ul className="mt-4 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
            {snapshot.students.map((student) => (
              <li key={student.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-orange-100 bg-orange-50/60 px-3.5 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                  <Users className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">{student.name}</span>
                  <span className="block truncate text-xs text-slate-500">{student.studentClass || 'Kelas belum ditentukan'}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/60 px-4 py-5 text-center">
            <p className="text-sm font-semibold text-emerald-800">Belum ada siswa yang tercatat bolos.</p>
            <p className="mt-1 text-xs text-emerald-700">Data kehadiran akan diperbarui saat presensi dicatat.</p>
          </div>
        )}
      </div>
    </section>
  );
}
