'use client';

import { ArrowLeft, Construction, Clock, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function Page() {
  const router = useRouter();

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-140px)]">
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-sm p-10">

        {/* Icon */}
        <div className="w-20 h-20 rounded-full bg-amber-100 flex items-center justify-center mx-auto">
          <Construction className="w-10 h-10 text-amber-600" />
        </div>

        {/* Heading */}
        <div className="text-center mt-6">
          <h1 className="text-3xl font-bold text-slate-900">
            Module Under Development
          </h1>

          <p className="mt-3 text-slate-600 leading-7">
            This feature is currently being developed and will be available
            in an upcoming EduLink update.
          </p>
        </div>

        {/* Status Card */}
        <div className="mt-8 rounded-2xl bg-slate-50 border border-slate-200 p-6">

          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-indigo-600" />
            <span className="font-semibold text-slate-800">
              Development Status
            </span>
          </div>

          <div className="mt-5 space-y-3">

            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              <span className="text-slate-700">
                UI Planning Completed
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Construction className="w-5 h-5 text-amber-500" />
              <span className="text-slate-700">
                Feature Implementation In Progress
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-slate-400" />
              <span className="text-slate-500">
                Testing & Release Pending
              </span>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="mt-10 flex justify-center">
          <button
            onClick={() => router.push('/dashboard')}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-6 py-3 font-medium transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </button>
        </div>

      </div>
    </div>
  );
}