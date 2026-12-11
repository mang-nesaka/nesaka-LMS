"use client";

import { useState } from 'react';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  HeartPulse,
  RefreshCw,
  UserRoundX,
  Users,
} from 'lucide-react';
import { getDashboardAttendanceSnapshot } from '@/app/actions/attendance';

type Snapshot = Awaited<ReturnType<typeof getDashboardAttendanceSnapshot>>;
type AttendanceCategory = 'HADIR' | 'IZIN' | 'SAKIT' | 'ALPA' | 'BOLOS' | 'BELUM_TERCATAT';

const categories: {
  key: AttendanceCategory;
  label: string;
  icon: typeof Users;
  color: string;
  active: string;
}[] = [
  { key: 'ALPA', label: 'Tidak hadir', icon: UserRoundX, color: 'text-rose-700 bg-rose-50 border-rose-100', active: 'ring-2 ring-rose-300' },
  { key: 'IZIN', label: 'Izin', icon: CalendarDays, color: 'text-sky-700 bg-sky-50 border-sky-100', active: 'ring-2 ring-sky-300' },
  { key: 'SAKIT', label: 'Sakit', icon: HeartPulse, color: 'text-amber-700 bg-amber-50 border-amber-100', active: 'ring-2 ring-amber-300' },
  { key: 'BOLOS', label: 'Bolos', icon: CircleAlert, color: 'text-orange-700 bg-orange-50 border-orange-100', active: 'ring-2 ring-orange-300' },
  { key: 'BELUM_TERCATAT', label: 'Belum presensi', icon: Clock3, color: 'text-slate-700 bg-slate-100 border-slate-200', active: 'ring-2 ring-slate-300' },
  { key: 'HADIR', label: 'Hadir', icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50 border-emerald-100', active: 'ring-2 ring-emerald-300' },
];

function getCategory(student: Snapshot['students'][number]): AttendanceCategory {
  const { checkInStatus, checkOutStatus } = student.attendance ?? {};
  if (checkOutStatus === 'BOLOS') return 'BOLOS';
  if (checkInStatus === 'IZIN') return 'IZIN';
  if (checkInStatus === 'SAKIT') return 'SAKIT';
  if (checkInStatus === 'ALPA') return 'ALPA';
  if (checkInStatus === 'HADIR' || checkInStatus === 'TERLAMBAT') return 'HADIR';
  return 'BELUM_TERCATAT';
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export default function AttendanceAnnouncement({ initialSnapshot }: { initialSnapshot: Snapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [activeCategory, setActiveCategory] = useState<AttendanceCategory>('BOLOS');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const categorizedStudents = snapshot.students.map((student) => ({
    ...student,
    category: getCategory(student),
  }));
  const selectedCategory = categories.find(({ key }) => key === activeCategory);
  if (!selectedCategory) throw new Error(`Kategori kehadiran tidak dikenal: ${activeCategory}`);
  const selectedStudents = categorizedStudents.filter(({ category }) => category === activeCategory);
  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${snapshot.date}T00:00:00.000Z`));

  async function refreshSnapshot() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      setSnapshot(await getDashboardAttendanceSnapshot());
      setLastUpdated(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      setRefreshError(null);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Kesalahan tidak diketahui.');
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <section aria-labelledby="attendance-announcement-title" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-sky-900 px-5 py-5 text-white sm:px-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-100">
              <Activity className="h-3.5 w-3.5" />
              Pengumuman kehadiran
            </span>
            <h3 id="attendance-announcement-title" className="mt-3 text-xl font-black tracking-tight sm:text-2xl">
              Pantauan siswa hari ini
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-indigo-100/80">
              <CalendarDays className="h-3.5 w-3.5" />
              {formattedDate} · {snapshot.students.length} siswa aktif
            </p>
          </div>
          <button
            type="button"
            onClick={refreshSnapshot}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:cursor-wait disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Perbarui
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {categories.map(({ key, label, icon: Icon, color, active }) => {
            const count = categorizedStudents.filter(({ category }) => category === key).length;
            const isSelected = activeCategory === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveCategory(key)}
                className={`rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${color} ${isSelected ? active : ''}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <Icon className="h-4 w-4" />
                  <span className="text-2xl font-black tabular-nums">{count}</span>
                </span>
                <span className="mt-2 block text-[11px] font-bold">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${selectedCategory.color}`}>
                <selectedCategory.icon className="h-4 w-4" />
              </span>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Pengumuman: {selectedCategory.label}</h4>
                <p className="text-[11px] text-slate-500">{selectedStudents.length} siswa</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500" aria-live="polite">
              {refreshError
                ? `Gagal memperbarui data: ${refreshError}`
                : lastUpdated
                  ? `Diperbarui pukul ${lastUpdated}`
                  : 'Pilih kategori untuk melihat daftar siswa'}
            </p>
          </div>

          {selectedStudents.length > 0 ? (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {selectedStudents.map((student) => (
                <li key={student.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{student.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{student.studentClass || 'Kelas belum ditentukan'}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${selectedCategory.color}`}>
                    {student.category === 'HADIR' && student.attendance?.checkInTime
                      ? `Masuk ${formatTime(student.attendance.checkInTime)}`
                      : selectedCategory.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Tidak ada siswa dalam kategori ini</p>
              <p className="mt-1 text-xs text-slate-500">Data kehadiran kategori {selectedCategory.label.toLowerCase()} sudah bersih.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
