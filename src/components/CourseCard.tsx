import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  Hourglass,
  Lock,
} from 'lucide-react';
import type { CourseWithProgress, UserRole } from '../types/academy';

interface CourseCardProps {
  course: CourseWithProgress;
  userRole?: UserRole;
  onOpenCourse: (courseId: string) => void;
  onRequestPayment: (course: CourseWithProgress) => void;
}

export function CourseCard({ course, userRole, onOpenCourse, onRequestPayment }: CourseCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const hasAccess = course.enrolled || userRole === 'admin' || userRole === 'teacher';
  const isStaff = userRole === 'admin' || userRole === 'teacher';
  const isPending = !hasAccess && course.paymentStatus === 'pending';
  const isRejected = !hasAccess && course.paymentStatus === 'rejected';

  function handleAction() {
    if (hasAccess) {
      onOpenCourse(course.id);
      return;
    }
    if (!isPending) {
      onRequestPayment(course);
    }
  }

  return (
    <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-slate-300">
      {/* 16:9 Course Cover */}
      <div className="relative aspect-[16/9] bg-[#0A192F] overflow-hidden border-b border-slate-200">
        {course.imageUrl && !imgFailed ? (
          <img
            src={course.imageUrl}
            alt={course.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-[#0A192F] p-6 flex flex-col justify-between text-white relative">
            <svg
              viewBox="0 0 320 180"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full opacity-20"
            >
              <defs>
                <pattern id={`grid-${course.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#93C5FD" strokeWidth="0.7" />
                </pattern>
              </defs>
              <rect width="320" height="180" fill={`url(#grid-${course.id})`} />
              <circle cx="260" cy="44" r="52" stroke="#60A5FA" strokeWidth="1" fill="none" />
              <circle cx="260" cy="44" r="28" stroke="#FFFFFF" strokeWidth="0.75" fill="none" />
            </svg>
            <span className="relative z-10 font-mono text-xs text-blue-200 tracking-wide">
              {course.code}
            </span>
            <p className="relative z-10 font-display text-lg font-semibold leading-snug max-w-[85%]">
              {course.title}
            </p>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-6 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
            <span className="font-mono font-medium text-[#0A192F]">{course.code}</span>
            <span aria-hidden="true">·</span>
            <span>{course.category}</span>
            <span aria-hidden="true">·</span>
            <span>{course.level}</span>
          </div>
          {!hasAccess && (
            <span className="font-mono font-bold text-[#0A192F] shrink-0">
              PKR {course.feeAmount.toLocaleString()}
            </span>
          )}
        </div>

        <h3 className="font-display text-lg font-bold text-[#0A192F] leading-snug mb-2">
          {course.title}
        </h3>

        <p className="text-sm text-slate-600 leading-relaxed mb-5 flex-1">
          {course.subtitle}
        </p>

        {/* Instructor & Timeline row */}
        <div className="flex items-center justify-between text-xs text-slate-500 pb-4 border-b border-slate-100">
          <span className="truncate pr-2">{course.instructor}</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap shrink-0">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {course.timelineLabel || `${course.totalWeeks} Weeks`} · {course.estimatedHours} hrs
          </span>
        </div>

        {/* Paid Enrollment / Staff Access / Progress State */}
        {hasAccess ? (
          !isStaff && course.progressPercent > 0 ? (
            <div className="pt-4">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0A192F]">
                  {course.progressPercent === 100 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Completed</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="h-3.5 w-3.5 text-[#193764]" />
                      <span>
                        {course.completedLessonIds.length}/{course.totalLessons} lessons
                      </span>
                    </>
                  )}
                </span>
                <span className="font-mono font-semibold text-[#0A192F] tabular-nums">
                  {course.progressPercent}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mb-4">
                <div
                  className={`h-full rounded-full transition-all ${
                    course.progressPercent === 100 ? 'bg-emerald-700' : 'bg-[#0A192F]'
                  }`}
                  style={{ width: `${course.progressPercent}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="pt-4 mb-4 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {userRole === 'admin'
                  ? 'Admin Full Access'
                  : userRole === 'teacher'
                    ? 'Faculty Access'
                    : 'Enrolled'}
              </span>
              <span>{course.totalLessons} lessons</span>
            </div>
          )
        ) : isPending ? (
          <div className="pt-4 mb-4 flex items-center justify-between text-xs text-amber-800 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Hourglass className="h-3.5 w-3.5" />
              Payment Pending Admin Verification
            </span>
          </div>
        ) : isRejected ? (
          <div className="pt-4 mb-4 flex items-center justify-between text-xs text-red-700 font-medium">
            <span>Previous fee reference not verified — re-submit payment</span>
          </div>
        ) : (
          <div className="pt-4 mb-4 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Paid enrollment only
            </span>
            <span className="font-mono font-semibold text-[#0A192F]">
              PKR {course.feeAmount.toLocaleString()}
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={isPending}
          onClick={handleAction}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A192F] ${
            hasAccess
              ? 'bg-[#0A192F] text-white hover:bg-[#112647]'
              : isPending
                ? 'border border-amber-300 bg-amber-50 text-amber-900 cursor-not-allowed'
                : 'border border-[#0A192F] bg-white text-[#0A192F] hover:bg-slate-50'
          }`}
        >
          {hasAccess ? (
            <>
              <span>
                {!isStaff && course.progressPercent > 0 && course.progressPercent < 100
                  ? 'Resume Course'
                  : 'Open Course'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </>
          ) : isPending ? (
            <>
              <Hourglass className="h-4 w-4" />
              <span>Awaiting Admin Approval</span>
            </>
          ) : (
            <>
              <CreditCard className="h-4 w-4" />
              <span>Pay Fee &amp; Request Enrollment</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
}
