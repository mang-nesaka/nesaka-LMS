export const instant = false;

import { prisma } from '@/lib/prisma';
import { getSessionUserId } from '@/lib/auth';
import Link from 'next/link';
import { deleteExam, publishExam, toggleExamBrowserRequirement } from '@/app/actions/exam';
import CreateExamModal from './CreateExamModal';
import ExambroLaunchButton from './ExambroLaunchButton';
import { 
  Laptop, Clock, FileQuestion, Users, AlertTriangle, 
  CheckCircle2, Play, Trash2, ExternalLink, ShieldAlert, ShieldCheck, Smartphone, ChevronRight
} from 'lucide-react';


export default async function ExamsPage() {
  const userId = await getSessionUserId();

  const currentUser = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  const isTeacherOrAdmin = currentUser?.role === 'TEACHER' || currentUser?.role === 'ADMIN';
  const canManagePublication = ['ADMIN', 'TU', 'WAKA_KURIKULUM'].includes(currentUser?.role ?? '');
  const canSubmitQuestions = currentUser?.role === 'TEACHER';
  const isStudent = currentUser?.role === 'STUDENT';

  // Guru/Admin Courses
  let myCourses: { id: string; title: string }[] = [];
  if (isTeacherOrAdmin && userId) {
    myCourses = await prisma.course.findMany({
      where: currentUser?.role === 'ADMIN' ? {} : { teacherId: userId },
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    });
  }

  // Jika Guru/Admin: Ambil seluruh ujian yang diajar beserta hasil submission siswa
  const teacherExams = (isTeacherOrAdmin || canManagePublication) && userId
    ? await prisma.exam.findMany({
      where: currentUser?.role === 'TEACHER' ? {
        course: { teacherId: userId }
      } : {},
      include: {
        course: { select: { title: true, teacher: { select: { name: true } } } },
        questions: { select: { id: true } },
        results: {
          include: {
            student: { select: { name: true, email: true } },
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    : [];

  const teacherSubmissionStatuses = canManagePublication
    ? await prisma.user.findMany({
      where: { role: 'TEACHER' },
      select: {
        id: true,
        name: true,
        email: true,
        coursesAsTeacher: {
          select: {
            id: true,
            title: true,
            exams: {
              select: { id: true, title: true, isPublished: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    })
    : [];
  const submissionRows = teacherSubmissionStatuses.flatMap((teacher) =>
    teacher.coursesAsTeacher.length > 0
      ? teacher.coursesAsTeacher.map((course) => ({
        id: course.id,
        teacherName: teacher.name,
        teacherEmail: teacher.email,
        courseTitle: course.title,
        exams: course.exams,
      }))
      : [{
        id: teacher.id,
        teacherName: teacher.name,
        teacherEmail: teacher.email,
        courseTitle: 'Belum ada mata pelajaran',
        exams: [],
      }],
  );

  // Jika Siswa: Ambil ujian dari kelas yang diikutinya
  const studentExams = isStudent && userId
    ? await prisma.exam.findMany({
      where: {
        isPublished: true,
        course: {
          enrollments: {
            some: { studentId: userId },
          },
        },
      },
      include: {
        course: { select: { title: true } },
        questions: { select: { id: true } },
        results: {
          where: { studentId: userId },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
              <Laptop className="w-6 h-6" />
            </span>
            <h2 className="text-2xl font-bold text-slate-800">
              {canManagePublication ? 'Publikasi Ujian CBT' : isTeacherOrAdmin ? 'Ujian CBT (Computer Based Test)' : 'Ujian CBT Saya'}
            </h2>
          </div>
          <p className="text-slate-500 mt-1">
            {canManagePublication
              ? 'Pantau pengumpulan soal guru dan publikasikan ujian CBT yang siap.'
              : isTeacherOrAdmin
              ? 'Kelola ujian daring berbasis komputer, unggah soal via Excel, dan pantau kejujuran siswa.'
              : 'Daftar ujian CBT daring terjadwal untuk kelas yang Anda ikuti.'}
          </p>
        </div>

        {/* Modal Buat Ujian hanya untuk Guru/Admin */}
        {canSubmitQuestions && (
          <CreateExamModal courses={myCourses} />
        )}
      </div>

      {/* TAMPILAN SISWA */}
      {isStudent && (
        <div className="space-y-6">
          {/* Petunjuk & Peraturan CBT */}
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-amber-900">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-sm">
                <h4 className="font-bold text-amber-950">Aturan Keamanan Sistem CBT (Anti-Kecurangan)</h4>
                <ul className="list-disc list-inside text-xs sm:text-sm text-amber-800 space-y-1">
                  <li>Ujian yang mewajibkan Exam Browser dibuka di aplikasi Android; semat layar bersifat opsional pada HP pribadi.</li>
                  <li>Jangan berpindah aplikasi/tab, membuka split-screen, floating app, atau asisten layar.</li>
                  <li><strong>Dua pelanggaran layar yang terdeteksi akan mengumpulkan jawaban secara otomatis.</strong></li>
                  <li>Mode BYOD tidak dapat sepenuhnya memblokir aplikasi lain, split-screen, atau penggunaan perangkat kedua.</li>
                </ul>
              </div>
            </div>
          </div>

          <Link
            href="/dashboard/exams/exambro"
            className="flex items-center gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-950 transition-colors hover:bg-indigo-100"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-700">
              <Smartphone className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Unduh Aplikasi Nesaka Exambro</span>
              <span className="mt-0.5 block text-sm text-indigo-800">
                Pasang di Android untuk mengikuti ujian yang mewajibkan Exam Browser.
              </span>
            </span>
            <span className="hidden shrink-0 items-center gap-1 text-sm font-semibold sm:inline-flex">
              Lihat unduhan
              <ChevronRight className="h-4 w-4" />
            </span>
          </Link>

          {/* List Ujian Siswa */}
          {studentExams.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-sm">
              <Laptop className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700">Belum Ada Ujian CBT</h3>
              <p className="text-sm text-slate-400 mt-1 max-w-sm mx-auto">
                Saat ini belum ada jadwal ujian CBT aktif untuk mata pelajaran yang Anda ikuti.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {studentExams.map((exam) => {
                const result = exam.results?.[0];
                const hasTaken = Boolean(result);

                return (
                  <div
                    key={exam.id}
                    className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs font-semibold">
                            {exam.course.title}
                          </span>
                          {exam.requireExamBrowser && (
                            <span className="px-2.5 py-1 bg-violet-50 text-violet-700 border border-violet-200 rounded-full text-[11px] font-semibold inline-flex items-center gap-1">
                              <Smartphone className="w-3 h-3" />
                              Wajib Exam Browser
                            </span>
                          )}
                        </div>
                        {hasTaken ? (
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Selesai
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
                            Siap Dikerjakan
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-slate-800 line-clamp-1">{exam.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {exam.description || 'Ujian CBT pilihan ganda'}
                      </p>

                      <div className="grid grid-cols-2 gap-3 mt-4 py-3 border-y border-slate-100 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-slate-400" />
                          <span>{exam.durationMinutes} Menit</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <FileQuestion className="w-4 h-4 text-slate-400" />
                          <span>{exam.questions.length} Butir Soal</span>
                        </div>
                      </div>

                      {hasTaken && (
                        <div className="mt-4 p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                          <div>
                            <span className="text-xs text-slate-400 block">Nilai Anda:</span>
                            <span className="text-2xl font-black text-blue-600">{result.score}</span>
                            <span className="text-xs text-slate-400 ml-1">/ 100</span>
                          </div>
                          <div className="text-right text-xs">
                            <span className="text-slate-500 block">
                              Benar: <strong>{result.totalCorrect}</strong> / {result.totalQuestions}
                            </span>
                            <span className={result.violationsCount > 0 ? 'text-amber-600 font-semibold' : 'text-emerald-600'}>
                              {result.violationsCount}x Pelanggaran
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-3">
                      {hasTaken ? (
                        <Link
                          href={`/dashboard/exams/${exam.id}`}
                          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors"
                        >
                          Lihat Rincian Nilai
                          <ChevronRight className="w-4 h-4" />
                        </Link>
                      ) : (
                        exam.requireExamBrowser ? (
                          <ExambroLaunchButton examId={exam.id} />
                        ) : (
                          <Link
                            href={`/dashboard/exams/${exam.id}`}
                            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition-colors shadow-sm"
                          >
                            <Play className="w-4 h-4 fill-current" />
                            Mulai Ujian CBT
                          </Link>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAMPILAN GURU / ADMIN */}
      {canManagePublication && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-800">Status Pengumpulan Soal Guru</h3>
            <span className="text-sm text-slate-500">
              {submissionRows.filter((item) => item.exams.length > 0).length} / {submissionRows.length} mata pelajaran terkumpul
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Guru</th>
                  <th className="px-4 py-3 font-semibold">Mata Pelajaran / Kelas</th>
                  <th className="px-4 py-3 font-semibold">Status Soal</th>
                  <th className="px-4 py-3 font-semibold">Status CBT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissionRows.map((item) => {
                  const submittedExam = item.exams[0];
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {item.teacherName}
                        <span className="block text-xs font-normal text-slate-500">{item.teacherEmail}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{item.courseTitle}</td>
                      <td className="px-4 py-3">
                        {submittedExam ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" />Sudah mengumpulkan</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="h-4 w-4" />Belum mengumpulkan</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {submittedExam ? (submittedExam.isPublished ? 'Sudah dipublikasikan' : 'Menunggu publikasi') : '-'}
                      </td>
                    </tr>
                  );
                })}
                {submissionRows.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">Belum ada guru atau mata pelajaran terdaftar.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(isTeacherOrAdmin || canManagePublication) && (
        <div className="space-y-6">
          {teacherExams.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 shadow-sm max-w-xl mx-auto">
              <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Laptop className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">Belum Ada Ujian CBT</h3>
              <p className="text-sm text-slate-500 mt-2">
                {canSubmitQuestions
                  ? 'Belum ada soal yang dikumpulkan. Unduh template Excel, isi butir soal, lalu unggah untuk diteruskan ke petugas publikasi.'
                  : 'Belum ada soal CBT yang dikumpulkan guru.'}
              </p>
              {canSubmitQuestions && <div className="mt-6 flex flex-wrap justify-center gap-3">
                <a
                  href="/api/exams/template"
                  download
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
                >
                  Unduh Template Excel
                </a>
              </div>}
            </div>
          ) : (
            <div className="space-y-6">
              {teacherExams.map((exam) => {
                const totalStudentsTaken = exam.results.length;

                return (
                  <div
                    key={exam.id}
                    className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-100 shadow-sm space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="px-3 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-xs font-semibold">
                            {exam.course.title}
                          </span>
                          {canManagePublication && <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${exam.isPublished ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {exam.isPublished ? 'Dipublikasikan' : 'Menunggu publikasi'}
                          </span>}
                          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${exam.requireExamBrowser ? 'bg-violet-50 text-violet-700 border border-violet-200' : 'bg-slate-100 text-slate-600'}`}>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {exam.requireExamBrowser ? 'Wajib APK Exam Browser' : 'Browser Bebas'}
                          </span>
                          <span className="text-xs text-slate-400">
                            Dibuat:{' '}
                            {new Date(exam.createdAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900">{exam.title}</h3>
                        {canManagePublication && <p className="text-xs text-slate-500 mt-1">Guru: {exam.course.teacher.name}</p>}
                        {exam.description && (
                          <p className="text-sm text-slate-500 mt-0.5">{exam.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(canManagePublication || (currentUser?.role === 'TEACHER' && !exam.isPublished)) && (
                          <form action={toggleExamBrowserRequirement}>
                            <input type="hidden" name="id" value={exam.id} />
                            <button
                              type="submit"
                              className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                                exam.requireExamBrowser
                                  ? 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                              title="Ubah kewajiban APK Exam Browser untuk ujian ini"
                            >
                              {exam.requireExamBrowser ? 'Mode: Wajib Exam Browser' : 'Mode: Browser Bebas'}
                            </button>
                          </form>
                        )}
                        {canManagePublication && !exam.isPublished && <form action={publishExam}>
                          <input type="hidden" name="id" value={exam.id} />
                          <button type="submit" className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors">
                            Publikasikan
                          </button>
                        </form>}
                        <Link
                          href={`/dashboard/exams/${exam.id}`}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Pratinjau CBT
                        </Link>
                        {(currentUser?.role === 'ADMIN' || (currentUser?.role === 'TEACHER' && !exam.isPublished)) && (
                          <form action={deleteExam}>
                            <input type="hidden" name="id" value={exam.id} />
                            <button
                              type="submit"
                              className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"
                              title="Hapus Ujian CBT"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Stats Ringkasan Ujian */}
                    <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 rounded-2xl text-xs sm:text-sm">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-indigo-500 shrink-0" />
                        <div>
                          <span className="text-slate-400 block text-xs">Durasi</span>
                          <span className="font-bold text-slate-700">{exam.durationMinutes} Menit</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <FileQuestion className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div>
                          <span className="text-slate-400 block text-xs">Jumlah Soal</span>
                          <span className="font-bold text-slate-700">{exam.questions.length} Butir</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-blue-500 shrink-0" />
                        <div>
                          <span className="text-slate-400 block text-xs">Selesai Mengerjakan</span>
                          <span className="font-bold text-slate-700">{totalStudentsTaken} Siswa</span>
                        </div>
                      </div>
                    </div>

                    {/* Tabel Rekap Nilai & Pelanggaran Siswa */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                        Rekap Nilai & Pantauan Kejujuran Siswa
                      </h4>
                      {totalStudentsTaken === 0 ? (
                        <div className="text-xs text-slate-400 italic py-2">
                          Belum ada siswa yang menyelesaikan ujian ini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs sm:text-sm">
                            <thead>
                              <tr className="border-b border-slate-100 text-slate-400 font-medium">
                                <th className="pb-2">Nama Siswa</th>
                                <th className="pb-2">Nilai Akhir</th>
                                <th className="pb-2">Jawaban Benar</th>
                                <th className="pb-2">Pelanggaran CBT</th>
                                <th className="pb-2 text-right">Waktu Submit</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {exam.results.map((res) => (
                                <tr key={res.id} className="hover:bg-slate-50/50">
                                  <td className="py-2.5 font-semibold text-slate-800">
                                    {res.student.name}
                                    <span className="block text-[11px] font-normal text-slate-400">
                                      {res.student.email}
                                    </span>
                                  </td>
                                  <td className="py-2.5">
                                    <span className="font-bold text-blue-600 text-base">{res.score}</span>
                                    <span className="text-slate-400 text-xs"> / 100</span>
                                  </td>
                                  <td className="py-2.5 text-slate-600">
                                    {res.totalCorrect} dari {res.totalQuestions} soal
                                    {typeof res.durationSeconds === 'number' && (
                                      <span className="block text-[11px] text-slate-400">
                                        Durasi: {Math.floor(res.durationSeconds / 60)}m {res.durationSeconds % 60}d
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5">
                                    {res.violationsCount === 0 ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        <CheckCircle2 className="w-3 h-3" />
                                        0 Pelanggaran (Jujur)
                                      </span>
                                    ) : res.violationsCount >= 3 ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                        <AlertTriangle className="w-3 h-3" />
                                        {res.violationsCount}x (Auto-Submit)
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                        <AlertTriangle className="w-3 h-3" />
                                        {res.violationsCount}x Pelanggaran
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 text-right text-slate-400 text-xs">
                                    {new Date(res.submittedAt).toLocaleDateString('id-ID', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })} WIB
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
