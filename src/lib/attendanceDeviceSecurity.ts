import { prisma } from '@/lib/prisma';
import { DEVICE_INCIDENT_WINDOW_HOURS, getAttendanceDeviceIncidentPolicy } from './attendanceDevicePolicy';

const DEVICE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getAttendanceDeviceRestriction(studentId: string, now = new Date()) {
  return prisma.attendanceDeviceIncident.findFirst({
    where: {
      status: { in: ['PENDING', 'CONFIRMED'] },
      lockUntil: { gt: now },
      OR: [
        { actorStudentId: studentId },
        { deviceOwnerStudentId: studentId, locksDeviceOwner: true },
      ],
    },
    select: {
      id: true,
      level: true,
      lockUntil: true,
      status: true,
    },
    orderBy: [{ lockUntil: 'desc' }, { createdAt: 'desc' }],
  });
}

export function formatAttendanceDeviceRestriction(lockUntil: Date) {
  const until = lockUntil.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Presensi dijeda sampai ${until} WIB. Kasus perangkat Anda sedang menunggu tindak lanjut Guru BK.`;
}

export async function checkAndRegisterAttendanceDevice(
  studentId: string,
  deviceId: string,
  consumeApproval = false,
) {
  const now = new Date();
  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    return { allowed: false as const, error: 'Identitas perangkat tidak valid. Muat ulang halaman lalu coba kembali.' };
  }

  const restriction = await getAttendanceDeviceRestriction(studentId, now);
  if (restriction?.lockUntil) {
    return {
      allowed: false as const,
      error: formatAttendanceDeviceRestriction(restriction.lockUntil),
      lockUntil: restriction.lockUntil,
    };
  }

  let binding = await prisma.studentAttendanceDevice.findUnique({
    where: { deviceId },
    select: { studentId: true },
  });

  if (binding?.studentId === studentId) {
    await prisma.studentAttendanceDevice.update({ where: { deviceId }, data: { lastSeenAt: now } });
    return { allowed: true as const };
  }

  const approval = await prisma.attendanceDeviceIncident.findFirst({
    where: {
      actorStudentId: studentId,
      deviceId,
      status: 'APPROVED',
      allowOneUse: true,
      approvalConsumedAt: null,
      resolvedAt: { gte: new Date(now.getTime() - DEVICE_INCIDENT_WINDOW_HOURS * 60 * 60 * 1000) },
    },
    select: { id: true },
    orderBy: { resolvedAt: 'desc' },
  });

  if (approval) {
    if (consumeApproval) {
      const consumed = await prisma.attendanceDeviceIncident.updateMany({
        where: { id: approval.id, status: 'APPROVED', approvalConsumedAt: null },
        data: { approvalConsumedAt: now },
      });
      if (consumed.count !== 1) {
        return { allowed: false as const, error: 'Persetujuan Guru BK sudah digunakan. Ajukan verifikasi jika masih memerlukan perangkat ini.' };
      }
    }
    return { allowed: true as const };
  }

  if (!binding) {
    const existingStudentDevice = await prisma.studentAttendanceDevice.findFirst({
      where: { studentId },
      select: { id: true },
    });
    if (!existingStudentDevice) {
      try {
        await prisma.studentAttendanceDevice.create({ data: { studentId, deviceId, lastSeenAt: now } });
        return { allowed: true as const };
      } catch (error) {
        const currentBinding = await prisma.studentAttendanceDevice.findUnique({
          where: { deviceId },
          select: { studentId: true },
        });
        if (currentBinding?.studentId === studentId) return { allowed: true as const };
        if (!currentBinding) throw error;
        binding = currentBinding;
      }
    }
  }

  const deviceOwnerStudentId = binding?.studentId ?? studentId;
  const incidentType = binding ? 'CROSS_ACCOUNT' : 'NEW_DEVICE';
  const windowStart = new Date(now.getTime() - DEVICE_INCIDENT_WINDOW_HOURS * 60 * 60 * 1000);
  const recentIncidentCount = await prisma.attendanceDeviceIncident.count({
    where: {
      createdAt: { gte: windowStart },
      OR: [{ deviceId }, { actorStudentId: studentId }],
    },
  });
  const policy = getAttendanceDeviceIncidentPolicy(recentIncidentCount);
  const lockUntil = new Date(now.getTime() + policy.lockMinutes * 60 * 1000);

  await prisma.attendanceDeviceIncident.create({
    data: {
      deviceId,
      actorStudentId: studentId,
      deviceOwnerStudentId,
      incidentType,
      level: policy.level,
      lockUntil,
      locksDeviceOwner: policy.locksDeviceOwner,
    },
  });

  const error = incidentType === 'NEW_DEVICE'
    ? policy.locksDeviceOwner
      ? 'Perangkat baru berulang kali digunakan untuk presensi. Presensi kedua akun dijeda 24 jam sambil menunggu Guru BK.'
      : 'Perangkat baru perlu divalidasi Guru BK. Presensi dijeda selama 60 menit.'
    : policy.locksDeviceOwner
      ? 'Perangkat terdaftar pada akun siswa lain dan terdeteksi digunakan kembali. Presensi kedua akun dijeda 24 jam sambil menunggu Guru BK.'
      : 'Perangkat ini terdaftar pada akun siswa lain. Presensi dijeda selama 60 menit dan kasus dikirim ke Guru BK.';

  return { allowed: false as const, error, lockUntil };
}