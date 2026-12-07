import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  CreditCard,
  Hourglass,
  LifeBuoy,
  Mail,
  Newspaper,
  Search,
  ShieldCheck,
  TrendingUp,
  Upload,
  User,
  X,
} from 'lucide-react';
import { academyApi } from '../lib/api';
import type { CourseWithProgress, NoticeItem, PaymentRequest, UserProfile } from '../types/academy';
import { CourseCard } from './CourseCard';

interface HomeViewProps {
  user: UserProfile;
  courses: CourseWithProgress[];
  notices: NoticeItem[];
  mode: 'home' | 'courses';
  onOpenCourse: (courseId: string) => void;
  onCoursesUpdated: (courses: CourseWithProgress[]) => void;
  onNavigateProgress: () => void;
  onNavigateCoursesCatalog: () => void;
  onNavigateProfile: () => void;
  onNavigateSupport: () => void;
  onOpenTutor: () => void;
  onNavigateTeacher?: () => void;
  onNavigateAdmin?: () => void;
  onAdminAddCourse?: () => void;
}

const PAYMENT_CHANNELS: {
  id: PaymentRequest['method'];
  label: string;
  accountTitle: string;
  accountDetail: string;
  hint: string;
}[] = [
  {
    id: 'JazzCash',
    label: 'JazzCash',
    accountTitle: 'Al-Kawthar University PDC',
    accountDetail: 'Mobile Wallet: 0300-4455667',
    hint: 'Send exact fee via JazzCash App or *786# and enter the TID below.',
  },
  {
    id: 'Easypaisa',
    label: 'Easypaisa',
    accountTitle: 'Al-Kawthar University PDC',
    accountDetail: 'Mobile Wallet: 0345-4455667',
    hint: 'Transfer exact fee via Easypaisa App and enter the Transaction ID below.',
  },
  {
    id: 'Bank Transfer',
    label: 'Bank Transfer',
    accountTitle: 'Al-Kawthar University PDC',
    accountDetail: 'Meezan Bank · IBAN PK36MEZN0002100105548291',
    hint: 'Transfer via Raast / IBFT and enter your bank reference number.',
  },
  {
    id: 'Campus Fee Desk',
    label: 'Campus Fee Desk',
    accountTitle: 'Accounts Office Counter 2',
    accountDetail: 'Fee Challan Receipt',
    hint: 'Pay at the University Accounts Desk and enter the stamped Challan number.',
  },
];

export function HomeView({
  user,
  courses,
  notices,
  mode,
  onOpenCourse,
  onCoursesUpdated,
  onNavigateProgress,
  onNavigateCoursesCatalog,
  onNavigateProfile,
  onNavigateSupport,
  onOpenTutor,
  onNavigateTeacher,
  onNavigateAdmin,
  onAdminAddCourse,
}: HomeViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Fee Payment Submission Modal state
  const [payingCourse, setPayingCourse] = useState<CourseWithProgress | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentRequest['method']>('JazzCash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(courses.map((c) => c.category)));
    return ['All', ...unique];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesCategory = selectedCategory === 'All' || course.category === selectedCategory;
      const matchesSearch =
        !q ||
        course.title.toLowerCase().includes(q) ||
        course.code.toLowerCase().includes(q) ||
        course.subtitle.toLowerCase().includes(q) ||
        course.instructor.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [courses, selectedCategory, searchQuery]);

  const activeChannel =
    PAYMENT_CHANNELS.find((c) => c.id === paymentMethod) || PAYMENT_CHANNELS[0];

  function handleReceiptUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPaymentError('Receipt screenshot must be PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 950_000) {
      setPaymentError('Receipt screenshot must be smaller than 950 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
        setReceiptFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handlePaymentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!payingCourse) return;
    setSubmittingPayment(true);
    setPaymentError(null);
    try {
      const res = await academyApi.submitPaymentRequest({
        courseId: payingCourse.id,
        method: paymentMethod,
        referenceNumber,
        receiptDataUrl,
        note: paymentNote || undefined,
      });
      onCoursesUpdated(res.courses);
      setPaymentSuccess(
        `Payment proof (${referenceNumber}) submitted for ${payingCourse.title}. Course access unlocks once approved by the Administrator.`
      );
      setPayingCourse(null);
      setReferenceNumber('');
      setPaymentNote('');
      setReceiptDataUrl(undefined);
      setReceiptFileName('');
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to submit fee reference.');
    } finally {
      setSubmittingPayment(false);
    }
  }

  const paymentModal = payingCourse ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      className="fixed inset-0 z-50 bg-[#0A192F]/60 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-blue-200 font-mono">{payingCourse.code}</p>
            <h2 id="payment-modal-title" className="font-display text-base font-bold">
              Course Fee Payment
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPayingCourse(null);
              setPaymentError(null);
            }}
            aria-label="Close payment modal"
            className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handlePaymentSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#0A192F]">{payingCourse.title}</p>
              <p className="text-xs text-slate-500">Student course fee</p>
            </div>
            <span className="font-mono text-base font-bold text-[#0A192F] shrink-0">
              PKR {payingCourse.feeAmount.toLocaleString()}
            </span>
          </div>

          {paymentError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {paymentError}
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-[#0A192F] mb-2">Select Payment Method</p>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_CHANNELS.map((ch) => {
                const active = paymentMethod === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setPaymentMethod(ch.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0A192F] bg-[#0A192F] text-white'
                        : 'border-slate-300 bg-white text-[#0A192F] hover:bg-slate-50'
                    }`}
                  >
                    {ch.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 bg-[#F2F6FC] p-3.5 text-xs space-y-1">
            <p className="font-semibold text-[#0A192F]">{activeChannel.accountTitle}</p>
            <p className="font-mono font-bold text-[#193764]">{activeChannel.accountDetail}</p>
            <p className="text-slate-600 pt-0.5">{activeChannel.hint}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A192F] mb-1">
              Transaction ID / Reference Number
            </label>
            <input
              type="text"
              required
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Enter TID or Challan Number"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0A192F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A192F] mb-1">
              Payment Receipt Screenshot (Optional)
            </label>
            <label className="flex items-center justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
              <span className="inline-flex items-center gap-2 truncate">
                <Upload className="h-3.5 w-3.5 text-[#0A192F] shrink-0" />
                <span className="truncate">
                  {receiptFileName || 'Upload PNG or JPG receipt screenshot'}
                </span>
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleReceiptUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A192F] mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="Sender name or transfer date"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayingCourse(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPayment}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>{submittingPayment ? 'Submitting...' : 'Submit Payment Proof'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (mode === 'courses') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Al-Kawthar University · Professional Development Center
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
              Courses
            </h1>
          </div>

          {(courses.length > 1 || categories.length > 2 || (user.role === 'admin' && onAdminAddCourse)) && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {(courses.length > 1 || categories.length > 2) && (
                <>
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search courses..."
                      aria-label="Search courses"
                      className="w-full sm:w-60 rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none"
                    />
                  </div>

                  {categories.length > 2 && (
                    <div
                      role="group"
                      aria-label="Filter by category"
                      className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto"
                    >
                      {categories.map((category) => {
                        const active = selectedCategory === category;
                        return (
                          <button
                            key={category}
                            type="button"
                            onClick={() => setSelectedCategory(category)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-[#0A192F] text-white'
                                : 'text-slate-700 hover:text-[#0A192F]'
                            }`}
                          >
                            {category}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {user.role === 'admin' && onAdminAddCourse && (
                <button
                  type="button"
                  onClick={onAdminAddCourse}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0"
                >
                  <span>+ Add Another Course</span>
                </button>
              )}
            </div>
          )}
        </div>

        {paymentSuccess && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>{paymentSuccess}</span>
          </div>
        )}

        {filteredCourses.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="font-display text-base font-semibold text-[#0A192F]">
              {user.role === 'teacher'
                ? 'No courses assigned to your faculty account yet'
                : 'No courses available'}
            </p>
            {user.role === 'teacher' && (
              <p className="text-xs text-slate-500 mt-1">
                Ask the Administrator to assign a course to your Teacher ID.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                userRole={user.role}
                onOpenCourse={onOpenCourse}
                onRequestPayment={(c) => {
                  setPaymentError(null);
                  setPayingCourse(c);
                }}
              />
            ))}
          </div>
        )}

        {paymentModal}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight">
            Home
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Al-Kawthar University · Professional Development Center
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'teacher' && onNavigateTeacher && (
            <button
              type="button"
              onClick={onNavigateTeacher}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
            >
              <span>Teacher Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          {user.role === 'admin' && onNavigateAdmin && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Control</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {paymentSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>{paymentSuccess}</span>
        </div>
      )}

      {/* Profile Summary Card */}
      <section
        aria-label="Account summary"
        className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="flex items-center gap-4">
          <img
            src={user.avatarUrl}
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-full object-cover border-2 border-[#0A192F] shrink-0 bg-slate-100"
          />
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-display text-lg font-bold text-[#0A192F]">
                {user.name}
              </h2>
              {(user.studentId || user.teacherCode) && (
                <span className="font-mono text-xs text-slate-500">
                  {user.teacherCode || user.studentId}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                {user.email}
              </span>
              {user.education && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{user.education}</span>
                </>
              )}
              {user.city && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{user.city}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateProfile}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
          >
            <User className="h-3.5 w-3.5" />
            <span>Profile &amp; Info</span>
          </button>
          <button
            type="button"
            onClick={onNavigateProgress}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Progress</span>
          </button>
        </div>
      </section>

      {/* Main 2-Column Minimalist Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Column: Courses */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0A192F]">
              {user.role === 'admin' ? 'All Courses' : 'Course Enrollment'}
            </h2>
            <button
              type="button"
              onClick={onNavigateCoursesCatalog}
              className="text-xs font-semibold text-[#0A192F] hover:underline whitespace-nowrap"
            >
              View Catalog
            </button>
          </div>

          <div className="space-y-3">
            {courses.map((course) => {
              const hasAccess = course.enrolled || user.role === 'admin' || user.role === 'teacher';
              const isStaff = user.role === 'admin' || user.role === 'teacher';
              const isPending = !hasAccess && course.paymentStatus === 'pending';
              const hasProgress = !isStaff && course.progressPercent > 0;
              return (
                <div
                  key={course.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="h-12 w-12 rounded-lg bg-[#0A192F] text-white flex items-center justify-center shrink-0 overflow-hidden">
                      {course.imageUrl ? (
                        <img
                          src={course.imageUrl}
                          alt={course.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <BookOpen className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-[#0A192F]">
                          {course.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{course.instructor}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0A192F] mt-0.5">
                        {course.title}
                      </h3>

                      {hasAccess ? (
                        hasProgress ? (
                          <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                            <div className="h-1.5 w-28 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0A192F]"
                                style={{ width: `${course.progressPercent}%` }}
                              />
                            </div>
                            <span className="font-mono font-semibold text-[#0A192F] tabular-nums">
                              {course.progressPercent}%
                            </span>
                          </div>
                        ) : (
                          <p className="text-xs text-emerald-800 font-medium mt-1">
                            {user.role === 'admin'
                              ? 'Admin Full Access'
                              : user.role === 'teacher'
                                ? 'Faculty Access'
                                : 'Enrolled'}{' '}
                            · {course.timelineLabel || `${course.totalWeeks} Weeks`}
                          </p>
                        )
                      ) : isPending ? (
                        <p className="text-xs text-amber-800 font-medium mt-1">
                          Payment pending administrator verification
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 mt-1">
                          Fee: <span className="font-mono font-semibold text-[#0A192F]">PKR {course.feeAmount.toLocaleString()}</span> · Paid enrollment required
                        </p>
                      )}
                    </div>
                  </div>

                  {hasAccess ? (
                    <button
                      type="button"
                      onClick={() => onOpenCourse(course.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0"
                    >
                      <span>Open Course</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : isPending ? (
                    <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
                      <Hourglass className="h-3.5 w-3.5" />
                      <span>Pending Approval</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentError(null);
                        setPayingCourse(course);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#0A192F] bg-white px-4 py-2.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>Pay &amp; Enroll</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Notice Board & Minimal Tools */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-blue-200" />
              <h2 className="font-display text-sm font-bold text-white">
                Announcements
              </h2>
            </div>
            <div className="p-4 space-y-3">
              {notices.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No announcements posted.</p>
              ) : (
                notices.map((notice) => (
                  <div
                    key={notice.id}
                    className="rounded-lg bg-slate-50 border border-slate-200 p-3.5"
                  >
                    <p className="text-xs font-semibold text-[#0A192F]">
                      {notice.title}
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {notice.detail}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onNavigateProgress}
              className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-3 px-2 text-xs font-medium text-[#0A192F] hover:bg-slate-50 transition-colors"
            >
              <TrendingUp className="h-4 w-4 text-[#0A192F]" />
              <span>Progress</span>
            </button>

            <button
              type="button"
              onClick={onNavigateSupport}
              className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-3 px-2 text-xs font-medium text-[#0A192F] hover:bg-slate-50 transition-colors"
            >
              <LifeBuoy className="h-4 w-4 text-[#0A192F]" />
              <span>Support</span>
            </button>

            <button
              type="button"
              onClick={onOpenTutor}
              className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-3 px-2 text-xs font-medium text-[#0A192F] hover:bg-slate-50 transition-colors"
            >
              <Bot className="h-4 w-4 text-[#0A192F]" />
              <span>Al-Kawthar AI</span>
            </button>
          </section>
        </aside>
      </div>

      {paymentModal}
    </div>
  );
}
