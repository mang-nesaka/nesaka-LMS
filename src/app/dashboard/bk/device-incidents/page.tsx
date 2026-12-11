export const instant = false;

import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/auth';
import { resolveAttendanceDeviceIncident } from '@/app/actions/attendanceSecurity';

export default async function GuruBkDeviceIncidentsPage() {
  await requireRole('GURU_BK');
  const incidents = await prisma.attendanceDeviceIncident.findMany({
    include: {
      actor: { select: { name: true, email: true, studentClass: true } },
      deviceOwner: { select: { name: true, email: true, studentClass: true } },
      resolvedBy: { select: { name: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });
  const pendingCount = incidents.filter((incident) => incident.status === 'PENDING').length;
  const orderedIncidents = [...incidents].sort((first, second) => {
    const pendingOrder = Number(second.status === 'PENDING') - Number(first.status === 'PENDING');
    return pendingOrder || second.createdAt.getTime() - first.createdAt.getTime();
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase text-teal-700">Guru Bimbingan dan Konseling</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Validasi Penggunaan Perangkat</h1>
        <p className="mt-1 text-sm text-slate-600">Tinjau identitas pemilik perangkat, siswa yang mencoba presensi, dan tindak lanjut setiap kasus.</p>
      </header>

      <section className="flex items-center justify-between border-b border-slate-200 pb-3">
        <h2 className="font-semibold text-slate-900">Kasus perangkat</h2>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{pendingCount} menunggu validasi</span>
      </section>

      {orderedIncidents.length ? orderedIncidents.map((incident) => (
        <article key={incident.id} className="space-y-4 border-b border-slate-200 pb-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">
                {incident.incidentType === 'NEW_DEVICE' ? 'Perangkat baru' : 'Perangkat terdaftar dipakai akun lain'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Akun presensi: <strong>{incident.actor.name}</strong> · {incident.actor.studentClass || 'Kelas belum diatur'} ({incident.actor.email})
              </p>
              <p className="text-xs text-slate-600">
                Terdaftar atas nama: <strong>{incident.deviceOwner.name}</strong> · {incident.deviceOwner.studentClass || 'Kelas belum diatur'} ({incident.deviceOwner.email})
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-400">ID perangkat: {incident.deviceId.slice(0, 8)}…</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${incident.status === 'PENDING' ? 'bg-amber-100 text-amber-900' : incident.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'}`}>
              {incident.status === 'PENDING' ? 'Menunggu BK' : incident.status === 'APPROVED' ? 'Disetujui satu kali' : 'Pelanggaran dikonfirmasi'}
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Tercatat {new Date(incident.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
            {incident.lockUntil ? ` · Pembatasan sampai ${new Date(incident.lockUntil).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` : ''}
          </p>

          {incident.status === 'PENDING' ? (
            <form action={resolveAttendanceDeviceIncident} className="space-y-3">
              <input type="hidden" name="incidentId" value={incident.id} />
              <label className="block text-xs font-medium text-slate-700">
                Catatan validasi / tindak lanjut
                <textarea name="resolutionNote" maxLength={1000} rows={2} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Tuliskan hasil konfirmasi dengan siswa atau wali..." />
              </label>
              <div className="flex flex-wrap gap-2">
                <button name="decision" value="APPROVE_ONCE" className="rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Setujui satu kali presensi</button>
                <button name="decision" value="CONFIRM_VIOLATION" className="rounded-md bg-rose-700 px-3 py-2 text-xs font-semibold text-white">Konfirmasi pelanggaran · batasi 24 jam</button>
              </div>
            </form>
          ) : (
            <div className="border-l-2 border-slate-300 pl-3 text-xs text-slate-600">
              <p>Ditindaklanjuti oleh {incident.resolvedBy?.name || 'Guru BK'} pada {incident.resolvedAt ? new Date(incident.resolvedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}</p>
              {incident.resolutionNote && <p className="mt-1">{incident.resolutionNote}</p>}
            </div>
          )}
        </article>
      )) : (
        <p className="border-b border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">Belum ada kasus perangkat untuk divalidasi.</p>
      )}
    </div>
  );
}