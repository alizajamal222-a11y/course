import { Award, BookOpen, CheckCircle2, Download, ExternalLink, FileCheck2, Printer } from 'lucide-react';
import type { ProgressSummary } from '../types/academy';
import { BrandMark } from './BrandMark';

interface ProgressViewProps {
  summary: ProgressSummary;
  userName: string;
  customLogoUrl?: string;
  onOpenCourse: (courseId: string) => void;
  onBrowseCourses: () => void;
}

export function ProgressView({
  summary,
  userName,
  customLogoUrl,
  onOpenCourse,
  onBrowseCourses,
}: ProgressViewProps) {
  const uploadedCerts = summary.uploadedCertificates || [];
  const totalCertsCount = summary.certificates.length + uploadedCerts.length;
  const hasAnyProgress =
    summary.totalLessonsCompleted > 0 ||
    summary.averageMarksScore !== null ||
    summary.totalStudyMinutes > 0 ||
    totalCertsCount > 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">Al-Kawthar University · Academic Record</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
            Progress &amp; Marks
          </h1>
        </div>
        <button
          type="button"
          onClick={onBrowseCourses}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 self-start sm:self-auto"
        >
          Browse Courses
        </button>
      </div>

      {/* Show clean status message when student hasn't started yet */}
      {!hasAnyProgress ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8">
          <h2 className="font-display text-lg font-bold text-[#0A192F]">
            No progress recorded yet
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            Your progress and marks will appear here automatically as you complete course lessons or when faculty upload your assessment marks from the administration portal.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Overall Progress</p>
            <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
              {summary.overallProgressPercent}%
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {summary.completedCoursesCount} of {summary.enrolledCount} courses completed
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Average Marks</p>
            <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
              {summary.averageMarksScore !== null ? `${summary.averageMarksScore}%` : 'Pending'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Updated automatically from faculty marks
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Certificates</p>
            <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
              {totalCertsCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Official &amp; completion certificates
            </p>
          </div>
        </section>
      )}

      {/* Course Marks & Progress Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0A192F] text-white px-6 py-4">
          <h2 className="font-display text-base font-semibold text-white">
            Enrolled Courses &amp; Marks Breakdown
          </h2>
          <p className="text-xs text-blue-200 mt-0.5">
            Faculty-uploaded marks automatically update course progress and grades
          </p>
        </div>

        {summary.courseBreakdown.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-base font-semibold text-[#0A192F]">
              No courses enrolled yet
            </p>
            <button
              type="button"
              onClick={onBrowseCourses}
              className="mt-4 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white"
            >
              Explore Courses
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Course</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Progress</th>
                  <th className="py-3 px-3 text-right">Exercise</th>
                  <th className="py-3 px-3 text-right">Quiz</th>
                  <th className="py-3 px-3 text-right">Assignment</th>
                  <th className="py-3 px-3 text-right">Final</th>
                  <th className="py-3 px-3 text-right">Grade</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.courseBreakdown.map((row) => (
                  <tr key={row.courseId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6">
                      <span className="font-mono text-[11px] text-slate-500 block">
                        {row.code}
                      </span>
                      <span className="font-semibold text-[#0A192F]">{row.title}</span>
                      {row.marks?.instructorRemarks && (
                        <span className="block text-xs text-slate-500 mt-0.5">
                          Remark: {row.marks.instructorRemarks}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0A192F]">
                        {row.status === 'Completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5 text-[#193764]" />
                        )}
                        <span>{row.status}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[#0A192F]">
                      {row.progressPercent > 0 ? `${row.progressPercent}%` : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.marks?.exerciseScore !== null && row.marks?.exerciseScore !== undefined
                        ? `${row.marks.exerciseScore}%`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.quizScorePercent !== null ? `${row.quizScorePercent}%` : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.marks?.assignmentScore !== null && row.marks?.assignmentScore !== undefined
                        ? `${row.marks.assignmentScore}%`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.marks?.finalExamScore !== null && row.marks?.finalExamScore !== undefined
                        ? `${row.marks.finalExamScore}%`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums text-[#0A192F]">
                      {row.marks?.weightedTotal !== null && row.marks?.weightedTotal !== undefined
                        ? `${row.marks.weightedTotal}% (${row.marks.gradeLetter})`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenCourse(row.courseId)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 whitespace-nowrap"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Official Admin-Uploaded & Earned Certificates */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A192F]">
            Certificates
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Official certificates uploaded by Administration and automatic completion credentials
          </p>
        </div>

        {totalCertsCount === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">
              No certificates issued yet. Your official certificate will appear here once uploaded by Administration or upon course completion.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {uploadedCerts.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {uploadedCerts.map((cert) => {
                  const isImage =
                    cert.mimeType?.startsWith('image/') ||
                    /\.(png|jpe?g|webp)(\?|$)/i.test(cert.fileUrl);
                  return (
                    <div
                      key={cert.id}
                      className="bg-white border-2 border-[#0A192F] rounded-xl p-6 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <BrandMark customLogoUrl={customLogoUrl} size="md" />
                          <div>
                            <p className="text-xs font-semibold text-slate-500">
                              Official Certificate · {cert.courseCode}
                            </p>
                            <h3 className="font-display text-base font-bold text-[#0A192F]">
                              {cert.title}
                            </h3>
                          </div>
                        </div>
                        <FileCheck2 className="h-5 w-5 text-[#0A192F] shrink-0" />
                      </div>

                      <p className="text-xs text-slate-600">
                        Course: <span className="font-semibold text-[#0A192F]">{cert.courseTitle}</span>
                      </p>

                      {isImage && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                          <img
                            src={cert.fileUrl}
                            alt={cert.title}
                            className="w-full max-h-56 object-contain bg-white"
                          />
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                        <span>
                          Issued by {cert.issuedBy} · {cert.issuedAt.slice(0, 10)}
                        </span>
                        <div className="flex items-center gap-2">
                          <a
                            href={cert.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0A192F] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>View</span>
                          </a>
                          <a
                            href={cert.fileUrl}
                            download={cert.fileName || `${cert.courseCode}_certificate`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#112647]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {summary.certificates.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {summary.certificates.map((cert) => (
                  <div
                    key={cert.credentialId}
                    className="bg-white border-2 border-[#0A192F] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <BrandMark customLogoUrl={customLogoUrl} size="md" />
                        <div>
                          <p className="text-xs font-semibold text-slate-500">
                            Al-Kawthar University PDC
                          </p>
                          <p className="font-mono text-xs text-[#0A192F] tabular-nums">
                            {cert.credentialId}
                          </p>
                        </div>
                      </div>
                      <Award className="h-6 w-6 text-[#0A192F] shrink-0" />
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">Awarded to</p>
                      <p className="font-display text-xl font-bold text-[#0A192F] mt-0.5">
                        {userName}
                      </p>
                      <p className="text-sm text-slate-600 mt-2">
                        For completing{' '}
                        <span className="font-semibold text-[#0A192F]">
                          {cert.courseCode}: {cert.courseTitle}
                        </span>{' '}
                        with a final score of{' '}
                        <span className="font-mono font-semibold text-[#0A192F] tabular-nums">
                          {cert.quizScorePercent}%{cert.gradeLetter ? ` (${cert.gradeLetter})` : ''}
                        </span>.
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-500">
                      <span>
                        Instructor: {cert.instructor} · Issued {cert.issuedAt.slice(0, 10)}
                      </span>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
