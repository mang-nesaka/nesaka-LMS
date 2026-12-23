"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Play } from 'lucide-react';

const EXAMBRO_PACKAGE = 'id.sch.nesaka.exambro';

export default function ExambroLaunchButton({ examId }: { examId: string }) {
  const router = useRouter();
  const [isLaunching, setIsLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const launch = async () => {
    setError(null);

    if (!/Android/i.test(navigator.userAgent)) {
      router.push('/dashboard/exams/exambro');
      return;
    }

    setIsLaunching(true);
    try {
      const response = await fetch('/api/exambro/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId }),
      });
      const result: { ticket?: string; error?: string } = await response.json();
      if (!response.ok || !result.ticket) {
        throw new Error(result.error || 'Gagal menyiapkan sesi Exam Browser.');
      }

      const fallbackUrl = new URL('/dashboard/exams/exambro', window.location.origin).toString();
      const intentUrl =
        `intent://launch?ticket=${encodeURIComponent(result.ticket)}` +
        `#Intent;scheme=nesaka-exambro;package=${EXAMBRO_PACKAGE};` +
        `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
      window.location.assign(intentUrl);
      window.setTimeout(() => setIsLaunching(false), 2000);
    } catch (launchError) {
      setError(launchError instanceof Error ? launchError.message : 'Gagal membuka Exam Browser.');
      setIsLaunching(false);
    }
  };

  return (
    <div className="w-full space-y-2">
      <button
        type="button"
        onClick={launch}
        disabled={isLaunching}
        className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold rounded-xl text-sm transition-colors shadow-sm"
      >
        <Play className="w-4 h-4 fill-current" />
        {isLaunching ? 'Menyiapkan Exam Browser…' : 'Mulai Ujian CBT'}
      </button>
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-red-600">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
