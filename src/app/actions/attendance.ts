"use server";

import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import {
  calculateDistanceMeters,
  canUpdateSchoolLocation,
  DEFAULT_SCHOOL_LOCATION,
  getSchoolCoordinatesForUpdate,
  isLegacySchoolLocation,
  isValidCoordinate,
  isWithinAttendanceRadius,
  getNextAttendanceType,
} from '@/lib/attendance';
import { requireRole } from '@/lib/auth';
import { buildStudentAttendanceSummary, getStudentAttendanceDateRanges } from '@/lib/studentAttendanceSummary';
import {
  checkAndRegisterAttendanceDevice,
  formatAttendanceDeviceRestriction,
  getAttendanceDeviceRestriction,
} from '@/lib/attendanceDeviceSecurity';


// Format local date YYYY-MM-DD
function getLocalDateString(): string {
  const now = new Date();
  // Adjust to local time (WIB / UTC+7)
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibDate = new Date(utc + 7 * 3600000);
  const year = wibDate.getFullYear();
  const month = String(wibDate.getMonth() + 1).padStart(2, '0');
  const day = String(wibDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getSchoolSetting() {
  let setting = await prisma.schoolSetting.findUnique({
    where: { id: 'default' },
  });

  if (!setting) {
    setting = await prisma.schoolSetting.create({
      data: {
        id: 'default',
        schoolName: 'SMK Nesaka (SMKN 1)',
        schoolLat: DEFAULT_SCHOOL_LOCATION.lat,
        schoolLng: DEFAULT_SCHOOL_LOCATION.lng,
        radiusMeters: 200.0,
        checkInStartTime: '06:30',
        checkInLateTime: '07:00',
        checkOutStartTime: '15:00',
      },
    });
  } else if (isLegacySchoolLocation(setting.schoolLat, setting.schoolLng)) {
    setting = await prisma.schoolSetting.update({
      where: { id: 'default' },
      data: {
        schoolLat: DEFAULT_SCHOOL_LOCATION.lat,
        schoolLng: DEFAULT_SCHOOL_LOCATION.lng,
      },
    });
  }

  return setting;
}

export async function updateSchoolSetting(formData: FormData) {
  const currentUser = await requireRole('TU', 'ADMIN');

  const currentSetting = await getSchoolSetting();
  const schoolName = formData.get('schoolName') as string;
  const submittedLat = Number(formData.get('schoolLat'));
  const submittedLng = Number(formData.get('schoolLng'));
  const isAdmin = canUpdateSchoolLocation(currentUser.role);
  const coordinates = getSchoolCoordinatesForUpdate(
    currentUser.role,
    { lat: submittedLat, lng: submittedLng },
    { lat: currentSetting.schoolLat, lng: currentSetting.schoolLng },
  );
  const schoolLat = coordinates.lat;
  const schoolLng = coordinates.lng;

  if (isAdmin && !isValidCoordinate(schoolLat, schoolLng)) {
    throw new Error('Koordinat sekolah tidak valid.');
  }

  const radiusMeters = parseFloat(formData.get('radiusMeters') as string) || 200.0;
  const checkInStartTime = formData.get('checkInStartTime') as string || '06:30';
  const checkInLateTime = formData.get('checkInLateTime') as string || '07:00';
  const checkOutStartTime = formData.get('checkOutStartTime') as string || '15:00';

  await prisma.schoolSetting.upsert({
    where: { id: 'default' },
    update: {
      schoolName,
      schoolLat,
      schoolLng,
      radiusMeters,
      checkInStartTime,
      checkInLateTime,
      checkOutStartTime,
    },
    create: {
      id: 'default',
      schoolName,
      schoolLat,
      schoolLng,
      radiusMeters,
      checkInStartTime,
      checkInLateTime,
      checkOutStartTime,
    },
  });

  revalidatePath('/dashboard/settings/school');
  return { success: true, message: 'Pengaturan lokasi & jam sekolah berhasil diperbarui.' };
}

export async function getStudentTodayAttendance() {
  const { id: studentId } = await requireRole('STUDENT');
  const dateStr = getLocalDateString();
  const [attendance, restriction] = await Promise.all([prisma.studentAttendance.findUnique({
    where: {
      studentId_date: {
        studentId,
        date: dateStr,
      },
    },
    select: {
      id: true,
      studentId: true,
      date: true,
      checkInTime: true,
      checkInStatus: true,
      checkInLateMinutes: true,
      checkOutTime: true,
      checkOutStatus: true,
    },
  }), getAttendanceDeviceRestriction(studentId)]);

  const setting = await getSchoolSetting();

  return {
    attendance,
    setting,
    today: dateStr,
    securityRestriction: restriction?.lockUntil
      ? {
          level: restriction.level,
          lockUntil: restriction.lockUntil,
          message: formatAttendanceDeviceRestriction(restriction.lockUntil),
        }
      : null,
  };
}

export async function getStudentAttendanceSummary() {
  const { id: studentId } = await requireRole('STUDENT');
  const today = getLocalDateString();
  const { semester } = getStudentAttendanceDateRanges(today);
  const attendanceRecords = await prisma.studentAttendance.findMany({
    where: {
      studentId,
      date: { gte: semester.startDate, lte: today },
    },
    select: { date: true, checkInStatus: true },
  });

  return buildStudentAttendanceSummary(attendanceRecords, today);
}

export async function getDashboardAttendanceSnapshot() {
  await requireRole(
    'ADMIN',
    'TU',
    'KEPSEK',
    'WAKA_KESISWAAN',
    'WAKA_KURIKULUM',
    'WAKA_SARPRAS',
    'WAKA_HUBDIN',
  );
  const today = getLocalDateString();
  const students = await prisma.user.findMany({
    where: { role: 'STUDENT', graduationYear: null },
    select: {
      id: true,
      name: true,
      studentClass: true,
      attendances: {
        where: { date: today },
        select: {
          checkInStatus: true,
          checkOutStatus: true,
          checkInTime: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  return {
    date: today,
    students: students.map((student) => ({
      id: student.id,
      name: student.name,
      studentClass: student.studentClass,
      attendance: student.attendances[0] ?? null,
    })),
  };
}

export async function getStudentDashboardBolos() {
  await requireRole('STUDENT');
  const today = getLocalDateString();
  const students = await prisma.user.findMany({
    where: {
      role: 'STUDENT',
      graduationYear: null,
      attendances: {
        some: { date: today, checkOutStatus: 'BOLOS' },
      },
    },
    select: {
      id: true,
      name: true,
      studentClass: true,
    },
    orderBy: { name: 'asc' },
  });

  return { date: today, students };
}

export async function submitStudentAttendance(data: {
  lat: number;
  lng: number;
  photoBase64: string;
  deviceId: string;
}) {
  const { id: studentId } = await requireRole('STUDENT');
  const { lat, lng, photoBase64, deviceId } = data;
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photoBase64) || photoBase64.length > 1_400_000) {
    throw new Error('Foto presensi tidak valid atau terlalu besar.');
  }
  const deviceCheck = await checkAndRegisterAttendanceDevice(studentId, deviceId);
  if (!deviceCheck.allowed) return { error: deviceCheck.error };

  const dateStr = getLocalDateString();
  const existingAttendance = await prisma.studentAttendance.findUnique({
    where: { studentId_date: { studentId, date: dateStr } },
    select: { checkInTime: true, checkOutTime: true },
  });
  const type = getNextAttendanceType(existingAttendance);
  if (!type) return { error: 'Presensi masuk dan pulang hari ini sudah tercatat.' };

  const setting = await getSchoolSetting();

  // 1. Validasi Radius Geolocation
  if (!isWithinAttendanceRadius(lat, lng, setting.schoolLat, setting.schoolLng, setting.radiusMeters)) {
    const validCoordinates = isValidCoordinate(lat, lng) &&
      isValidCoordinate(setting.schoolLat, setting.schoolLng);
    const distanceMeters = validCoordinates
      ? calculateDistanceMeters(lat, lng, setting.schoolLat, setting.schoolLng)
      : Number.NaN;

    return {
      error: Number.isFinite(distanceMeters)
        ? `Presensi Ditolak! Anda berada di luar radius sekolah. Jarak Anda saat ini: ${distanceMeters} meter (Maksimal diperbolehkan: ${setting.radiusMeters} meter).`
        : 'Presensi Ditolak! Koordinat lokasi Anda tidak valid.',
    };
  }

  const distanceMeters = calculateDistanceMeters(lat, lng, setting.schoolLat, setting.schoolLng);

  // Waktu sekarang WIB
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibDate = new Date(utc + 7 * 3600000);
  const currentHour = wibDate.getHours();
  const currentMinute = wibDate.getMinutes();
  const currentTotalMinutes = currentHour * 60 + currentMinute;

  if (type === 'IN') {
    // Parse checkInStartTime (default 06:30)
    const [startH, startM] = setting.checkInStartTime.split(':').map(Number);
    const startTotalMinutes = startH * 60 + startM;

    if (currentTotalMinutes < startTotalMinutes) {
      return {
        error: `Presensi pagi belum dibuka. Presensi masuk dimulai pukul ${setting.checkInStartTime} WIB.`,
      };
    }

    // Parse checkInLateTime (default 07:00)
    const [lateH, lateM] = setting.checkInLateTime.split(':').map(Number);
    const lateTotalMinutes = lateH * 60 + lateM;

    let checkInStatus = 'HADIR';
    let checkInLateMinutes = 0;

    if (currentTotalMinutes >= lateTotalMinutes) {
      checkInStatus = 'TERLAMBAT';
      checkInLateMinutes = currentTotalMinutes - lateTotalMinutes;
    }

    const approvalCheck = await checkAndRegisterAttendanceDevice(studentId, deviceId, true);
    if (!approvalCheck.allowed) return { error: approvalCheck.error };

    await prisma.studentAttendance.upsert({
      where: {
        studentId_date: {
          studentId,
          date: dateStr,
        },
      },
      update: {
        checkInTime: now,
        checkInPhoto: photoBase64,
        checkInLat: lat,
        checkInLng: lng,
        checkInDistance: distanceMeters,
        checkInStatus,
        checkInLateMinutes,
      },
      create: {
        studentId,
        date: dateStr,
        checkInTime: now,
        checkInPhoto: photoBase64,
        checkInLat: lat,
        checkInLng: lng,
        checkInDistance: distanceMeters,
        checkInStatus,
        checkInLateMinutes,
      },
    });

    revalidatePath('/dashboard/attendance');
    return {
      success: true,
      status: checkInStatus,
      lateMinutes: checkInLateMinutes,
      message: checkInStatus === 'TERLAMBAT'
        ? `Presensi Masuk Berhasil! Anda tercatat TERLAMBAT (${checkInLateMinutes} menit). Jarak: ${distanceMeters}m.`
        : `Presensi Masuk Berhasil Tepat Waktu (HADIR)! Jarak: ${distanceMeters}m.`,
    };
  } else {
    // Presensi Pulang (OUT)
    const [outH, outM] = setting.checkOutStartTime.split(':').map(Number);
    const outTotalMinutes = outH * 60 + outM;

    let checkOutStatus = 'PULANG';
    if (currentTotalMinutes < outTotalMinutes) {
      checkOutStatus = 'BOLOS'; // Siswa pulang sebelum jam 15:00
    }

    const approvalCheck = await checkAndRegisterAttendanceDevice(studentId, deviceId, true);
    if (!approvalCheck.allowed) return { error: approvalCheck.error };

    await prisma.studentAttendance.upsert({
      where: {
        studentId_date: {
          studentId,
          date: dateStr,
        },
      },
      update: {
        checkOutTime: now,
        checkOutPhoto: photoBase64,
        checkOutLat: lat,
        checkOutLng: lng,
        checkOutStatus,
      },
      create: {
        studentId,
        date: dateStr,
        checkOutTime: now,
        checkOutPhoto: photoBase64,
        checkOutLat: lat,
        checkOutLng: lng,
        checkOutStatus,
        checkInStatus: 'ALPA', // Tidak pernah absen masuk
      },
    });

    revalidatePath('/dashboard/attendance');
    return {
      success: true,
      status: checkOutStatus,
      message: checkOutStatus === 'BOLOS'
        ? `Presensi Pulang Tercatat: Anda absen sebelum pukul ${setting.checkOutStartTime} WIB (Status: BOLOS / Pulang Lebih Awal).`
        : `Presensi Pulang Berhasil! Terima kasih dan hati-hati di jalan.`,
    };
  }
}

export async function getClassAttendanceRecap(options: {
  className?: string;
  classroomId?: string;
  period: 'daily' | 'weekly' | 'monthly' | 'semester';
  date?: string;
}) {
  const currentUser = await requireRole('WALI_KELAS', 'ADMIN', 'KEPSEK', 'WAKA_KESISWAAN', 'TU');
  const { className, classroomId, period } = options;
  const todayStr = getLocalDateString();

  // Query students
  const studentWhere: Prisma.UserWhereInput = { role: 'STUDENT', graduationYear: null };
  if (currentUser.role === 'WALI_KELAS') {
    studentWhere.classroomId = currentUser.homeroomClassId ?? '__no_assigned_class__';
  } else if (classroomId) {
    studentWhere.classroomId = classroomId;
  } else if (className && className !== 'ALL') {
    studentWhere.studentClass = className;
  }

  const students = await prisma.user.findMany({
    where: studentWhere,
    select: {
      id: true,
      name: true,
      email: true,
      studentClass: true,
      nipOrNis: true,
      attendances: {
        orderBy: { date: 'desc' },
        take: period === 'daily' ? 1 : period === 'weekly' ? 7 : period === 'monthly' ? 30 : 120,
        select: {
          date: true,
          checkInTime: true,
          checkInStatus: true,
          checkInLateMinutes: true,
          checkOutTime: true,
          checkOutStatus: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  return { students, today: todayStr };
}
