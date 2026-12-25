import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_SEED !== 'true') {
    throw new Error('Refusing to run dev seed in production without ALLOW_DEV_SEED=true.');
  }

  const defaultSeedPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!defaultSeedPassword && process.env.ALLOW_DEV_SEED === 'true') {
    throw new Error('SEED_DEFAULT_PASSWORD must be set when ALLOW_DEV_SEED=true.');
  }
  const hashedSeedPassword = await bcrypt.hash(defaultSeedPassword || 'password123', 12);
  // 1. School Setting (Titik Sekolah & Waktu Presensi)
  const schoolSetting = await prisma.schoolSetting.upsert({
    where: { id: 'default' },
    update: {
      schoolName: 'SMK Negeri 1 kandanghaur',
      schoolLat: -6.9175,
      schoolLng: 107.6191,
      radiusMeters: 200.0,
      checkInStartTime: '06:30',
      checkInLateTime: '07:00',
      checkOutStartTime: '15:00',
    },
    create: {
      id: 'default',
      schoolName: 'SMK Negeri 1 kandanghaur',
      schoolLat: -6.9175,
      schoolLng: 107.6191,
      radiusMeters: 200.0,
      checkInStartTime: '06:30',
      checkInLateTime: '07:00',
      checkOutStartTime: '15:00',
    },
  });

  // 2. Classrooms
  const classes = [
    { name: 'X TEKNIK KIMIA INDUSTRI', code: 'NESAKA-X-TKI', level: '10' },
    { name: 'X TKJ 1', code: 'NESAKA-X-TKJ-1', level: '10' },
    { name: 'XI TEKNIK KIMIA INDUSTRI', code: 'NESAKA-XI-TKI', level: '11' },
    { name: 'XII TEKNIK KIMIA INDUSTRI', code: 'NESAKA-XII-TKI', level: '12' },
  ];

  for (const c of classes) {
    await prisma.classroom.upsert({
      where: { name: c.name },
      update: { code: c.code, level: c.level },
      create: c,
    });
  }

  // 3. User Accounts for All Roles
  const usersToSeed = [
    {
      name: 'Super Administrator',
      email: 'admin@sekolah.com',
      password: hashedSeedPassword,
      role: 'ADMIN',
    },
    {
      name: 'Staf Tata Usaha',
      email: 'tu@sekolah.com',
      password: hashedSeedPassword,
      role: 'TU',
    },
    {
      name: 'Dr. H. Ahmad Kepsek, M.Pd.',
      email: 'kepsek@sekolah.com',
      password: hashedSeedPassword,
      role: 'KEPSEK',
    },
    {
      name: 'Siti Rahmawati, S.Pd. (Wali Kelas)',
      email: 'walikelas@sekolah.com',
      password: hashedSeedPassword,
      role: 'WALI_KELAS',
      waliKelasOf: 'X TEKNIK KIMIA INDUSTRI',
    },
    {
      name: 'Budi Guru Pengajar, M.Kom',
      email: 'guru@sekolah.com',
      password: hashedSeedPassword,
      role: 'TEACHER',
    },
    {
      name: 'Waka Kurikulum',
      email: 'waka.kurikulum@sekolah.com',
      password: hashedSeedPassword,
      role: 'WAKA_KURIKULUM',
    },
    {
      name: 'Waka Kesiswaan',
      email: 'waka.kesiswaan@sekolah.com',
      password: hashedSeedPassword,
      role: 'WAKA_KESISWAAN',
    },
    {
      name: 'Waka Sarana & Prasarana',
      email: 'waka.sarpras@sekolah.com',
      password: hashedSeedPassword,
      role: 'WAKA_SARPRAS',
    },
    {
      name: 'Waka Hubungan Industri (Hubdin)',
      email: 'waka.hubdin@sekolah.com',
      password: hashedSeedPassword,
      role: 'WAKA_HUBDIN',
    },
    {
      name: 'Andi Pratama (Siswa)',
      email: 'siswa@sekolah.com',
      password: hashedSeedPassword,
      role: 'STUDENT',
      studentClass: 'X TEKNIK KIMIA INDUSTRI',
      nipOrNis: '20241001',
    },
  ];

  for (const u of usersToSeed) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        waliKelasOf: u.waliKelasOf || null,
        studentClass: u.studentClass || null,
        nipOrNis: u.nipOrNis || null,
      },
      create: u,
    });
  }

  console.log('Seed executed successfully with all roles & classroom barcodes!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
