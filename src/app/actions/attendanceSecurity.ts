'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/auth';
import { checkAndRegisterAttendanceDevice } from '@/lib/attendanceDeviceSecurity';

export async function registerStudentAttendanceDevice(deviceId: string) {
  const student = await requireRole('STUDENT');
  const result = await checkAndRegisterAttendanceDevice(student.id, deviceId);
  return result.allowed ? { success: true } : { error: result.error };
}

export async function resolveAttendanceDeviceIncident(formData: FormData) {
  const reviewer = await requireRole('GURU_BK');
  const incidentId = String(formData.get('incidentId') ?? '').trim();
  const decision = String(formData.get('decision') ?? '');
  const resolutionNote = String(formData.get('resolutionNote') ?? '').trim();

  if (!incidentId || !['APPROVE_ONCE', 'CONFIRM_VIOLATION'].includes(decision)) {
    throw new Error('Kasus atau keputusan Guru BK tidak valid.');
  }
  if (resolutionNote.length > 1000) throw new Error('Catatan tindak lanjut maksimal 1.000 karakter.');

  const incident = await prisma.attendanceDeviceIncident.findUnique({
    where: { id: incidentId },
    select: { id: true, status: true },
  });
  if (!incident || incident.status !== 'PENDING') {
    throw new Error('Kasus sudah ditindaklanjuti atau tidak ditemukan. Muat ulang halaman.');
  }

  const now = new Date();
  if (decision === 'APPROVE_ONCE') {
    const updated = await prisma.attendanceDeviceIncident.updateMany({
      where: { id: incidentId, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        lockUntil: null,
        locksDeviceOwner: false,
        allowOneUse: true,
        resolvedById: reviewer.id,
        resolvedAt: now,
        resolutionNote: resolutionNote || 'Guru BK menyetujui satu kali presensi dari perangkat ini.',
      },
    });
    if (updated.count !== 1) throw new Error('Kasus sudah ditindaklanjuti oleh petugas lain. Muat ulang halaman.');
  } else {
    const updated = await prisma.attendanceDeviceIncident.updateMany({
      where: { id: incidentId, status: 'PENDING' },
      data: {
        status: 'CONFIRMED',
        level: 'LOCK_24H',
        lockUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        locksDeviceOwner: true,
        allowOneUse: false,
        resolvedById: reviewer.id,
        resolvedAt: now,
        resolutionNote: resolutionNote || 'Guru BK mengonfirmasi pelanggaran dan menerapkan pembatasan 24 jam.',
      },
    });
    if (updated.count !== 1) throw new Error('Kasus sudah ditindaklanjuti oleh petugas lain. Muat ulang halaman.');
  }

  revalidatePath('/dashboard/bk/device-incidents');
  revalidatePath('/dashboard/attendance');
}