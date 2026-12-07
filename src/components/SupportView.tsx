import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, LifeBuoy, Send } from 'lucide-react';
import { academyApi } from '../lib/api';
import type { CourseWithProgress, SupportComplaint, UserRole } from '../types/academy';

interface SupportViewProps {
  courses: CourseWithProgress[];
  userRole: UserRole;
}

export function SupportView({ courses, userRole }: SupportViewProps) {
  const isTeacher = userRole === 'teacher';
  const [complaints, setComplaints] = useState<SupportComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<SupportComplaint['category']>(
    isTeacher ? 'Course & Timeline' : 'Payment & Fee'
  );
  const [courseId, setCourseId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    academyApi
      .getComplaints()
      .then((res) => {
        if (!cancelled) setComplaints(res.complaints);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load your support tickets.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.submitComplaint({
        category,
        courseId: courseId || undefined,
        subject,
        message,
      });
      setComplaints((prev) => [res.complaint, ...prev]);
      setSubject('');
      setMessage('');
      setCourseId('');
      setFeedback('Your complaint has been sent directly to the Administrator Complaint Box.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-7">
      <div className="pb-5 border-b border-slate-200">
        <p className="text-xs font-medium text-slate-500">
          Al-Kawthar University · Professional Development Center
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
          {isTeacher ? 'Faculty Support & Complaint Box' : 'Student Support & Complaint Box'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {isTeacher
            ? 'Report course schedule updates, timeline requests, quiz/assignment issues, or technical requests directly to Administration.'
            : 'Report fee verification questions, course access issues, marks inquiries, or technical requests directly to Administration.'}
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Submit New Complaint */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-blue-200" />
            <h2 className="font-display text-base font-semibold">Submit a Complaint</h2>
          </div>

          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                Issue Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportComplaint['category'])}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
              >
                <option value="Payment & Fee">Payment &amp; Fee</option>
                <option value="Course & Timeline">Course &amp; Timeline</option>
                <option value="Course Access">Course Access</option>
                <option value="Marks & Progress">Marks &amp; Progress</option>
                <option value="Technical Issue">Technical Issue</option>
                <option value="General">General Inquiry</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                Related Course (Optional)
              </label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
              >
                <option value="">General / All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={
                  isTeacher
                    ? 'e.g. Request timeline extension for SMM 101'
                    : 'e.g. Fee verification for Social Media Marketing'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                Complaint Details
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  isTeacher
                    ? 'Describe your faculty issue, course timeline note, or student case for Admin review...'
                    : 'Include payment reference numbers or details so Admin can resolve quickly...'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Sending...' : 'Send to Admin Complaint Box'}</span>
            </button>
          </div>
        </form>

        {/* Complaint Status History */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0A192F] text-white px-5 py-4">
            <h2 className="font-display text-base font-semibold">My Support Tickets &amp; Replies</h2>
          </div>

          <div className="p-5 space-y-4">
            {loading ? (
              <div className="h-28 rounded-lg bg-slate-100 animate-pulse" />
            ) : complaints.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No complaints or support requests submitted yet.
              </p>
            ) : (
              complaints.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#0A192F]">{item.category}</span>
                      {item.courseTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.courseTitle}</span>
                        </>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                        item.status === 'Resolved'
                          ? 'bg-emerald-100 text-emerald-900'
                          : item.status === 'In Review'
                            ? 'bg-blue-100 text-[#0A192F]'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {item.status}
                    </span>
                  </div>

                  <p className="font-display text-sm font-bold text-[#0A192F]">{item.subject}</p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.message}</p>

                  {item.adminReply && (
                    <div className="rounded-lg bg-white border border-[#0A192F]/20 p-3 text-xs text-[#0A192F]">
                      <p className="font-semibold mb-1">Administrator Response:</p>
                      <p className="text-slate-700">{item.adminReply}</p>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400 font-mono">
                    Submitted {item.createdAt.slice(0, 10)}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
