import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Award,
  BookPlus,
  CheckCircle2,
  ClipboardCheck,
  ClipboardEdit,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  GraduationCap,
  Inbox,
  KeyRound,
  Link2,
  Newspaper,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { academyApi } from '../lib/api';
import { downloadCsv } from '../lib/exportCsv';
import type {
  AdminDashboardData,
  AdminPaidStudentSummary,
  Course,
  Lesson,
  PaymentRequest,
  SupportComplaint,
} from '../types/academy';
import { BatchMarksRoster } from './BatchMarksRoster';
import { PaginationBar } from './PaginationBar';

interface AdminDashboardProps {
  onCatalogOrNoticesChanged: () => Promise<void>;
  requestedSubTab?: { tab: AdminSubTab; nonce: number } | null;
}

type AdminSubTab =
  | 'students'
  | 'marks'
  | 'teachers'
  | 'courses'
  | 'certificates'
  | 'complaints'
  | 'notices';

export function AdminDashboard({ onCatalogOrNoticesChanged, requestedSubTab }: AdminDashboardProps) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>(requestedSubTab?.tab || 'students');
  const [searchTerm, setSearchTerm] = useState('');
  const [studentPaidFilter, setStudentPaidFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [studentsPage, setStudentsPage] = useState(1);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [quizPage, setQuizPage] = useState(1);
  const [certPage, setCertPage] = useState(1);
  const [certStudentFilter, setCertStudentFilter] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Selected paid student profile & receipt modals
  const [inspectedStudent, setInspectedStudent] = useState<AdminPaidStudentSummary | null>(null);
  const [inspectedReceipt, setInspectedReceipt] = useState<PaymentRequest | null>(null);
  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);

  // Issue Teacher ID + Assign teacher to course
  const [newTeacherCode, setNewTeacherCode] = useState('');
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherPassword, setNewTeacherPassword] = useState('');
  const [newTeacherQual, setNewTeacherQual] = useState('');
  const [newTeacherSpec, setNewTeacherSpec] = useState('');
  const [newTeacherPhone, setNewTeacherPhone] = useState('');
  const [newTeacherCourseId, setNewTeacherCourseId] = useState('');
  const [creatingTeacher, setCreatingTeacher] = useState(false);

  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignCourseId, setAssignCourseId] = useState('');
  const [assigningTeacher, setAssigningTeacher] = useState(false);

  // Upload Course form state
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSubtitle, setCourseSubtitle] = useState('');
  const [courseCategory, setCourseCategory] = useState<Course['category']>('Marketing');
  const [courseLevel, setCourseLevel] = useState<Course['level']>('Intermediate');
  const [courseInstructor, setCourseInstructor] = useState('');
  const [courseTeacherId, setCourseTeacherId] = useState('');
  const [courseFee, setCourseFee] = useState('5000');
  const [courseBatch, setCourseBatch] = useState('Spring Term');
  const [courseHours, setCourseHours] = useState('12');
  const [courseWeeks, setCourseWeeks] = useState('8');
  const [courseTimeline, setCourseTimeline] = useState('8 Weeks');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonBody, setLessonBody] = useState('');
  const [resourceTitle, setResourceTitle] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // Course Timeline Editor + Add Week + Per-Week Video + Lesson + Assignment PDF + Unified Quiz
  const [targetCourseId, setTargetCourseId] = useState('');
  const [targetModuleId, setTargetModuleId] = useState('');
  const [editTimelineWeeks, setEditTimelineWeeks] = useState('8');
  const [editTimelineLabel, setEditTimelineLabel] = useState('8 Weeks');
  const [editCourseFee, setEditCourseFee] = useState('5000');
  const [editCourseBatch, setEditCourseBatch] = useState('Spring Term');
  const [updatingTimeline, setUpdatingTimeline] = useState(false);

  const [newWeekTitle, setNewWeekTitle] = useState('');
  const [newWeekDesc, setNewWeekDesc] = useState('');
  const [addingWeek, setAddingWeek] = useState(false);

  const [weekVideoTitle, setWeekVideoTitle] = useState('Lecture Video');
  const [weekVideoUrl, setWeekVideoUrl] = useState('');
  const [weekVideoBusy, setWeekVideoBusy] = useState(false);
  const [weekVideoProgress, setWeekVideoProgress] = useState<number | null>(null);

  const [extraLessonModuleId, setExtraLessonModuleId] = useState('');
  const [extraLessonTitle, setExtraLessonTitle] = useState('');
  const [extraLessonType, setExtraLessonType] = useState<Lesson['type']>('lecture');
  const [extraLessonDuration, setExtraLessonDuration] = useState('20');
  const [extraLessonBody, setExtraLessonBody] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);

  // Assignment PDF Posting state
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('2026-12-28');
  const [asgMaxMarks, setAsgMaxMarks] = useState('100');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgPdfUrl, setAsgPdfUrl] = useState('');
  const [asgPdfFileName, setAsgPdfFileName] = useState('');
  const [uploadingAsgPdf, setUploadingAsgPdf] = useState(false);
  const [creatingAsg, setCreatingAsg] = useState(false);

  // Unified Single Course Quiz Editor
  const [quizTitleDraft, setQuizTitleDraft] = useState('');
  const [quizPassScoreDraft, setQuizPassScoreDraft] = useState('70');
  const [quizQuestionsDraft, setQuizQuestionsDraft] = useState<
    { prompt: string; options: string[]; correctIndex: number }[]
  >([{ prompt: '', options: ['', '', ''], correctIndex: 0 }]);
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Certificates Upload & Link state
  const [certStudentId, setCertStudentId] = useState('');
  const [certCourseId, setCertCourseId] = useState('');
  const [certTitle, setCertTitle] = useState('Official Course Completion Certificate');
  const [certLinkUrl, setCertLinkUrl] = useState('');
  const [certBusy, setCertBusy] = useState(false);

  // Complaint Box replies & role filter
  const [complaintRoleFilter, setComplaintRoleFilter] = useState<'all' | 'teacher' | 'student'>('all');
  const [complaintDrafts, setComplaintDrafts] = useState<
    Record<string, { status: SupportComplaint['status']; reply: string }>
  >({});
  const [savingComplaintId, setSavingComplaintId] = useState<string | null>(null);

  // Notice Board & Admin Password Update
  const [noticeType, setNoticeType] = useState<'news' | 'link'>('news');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDetail, setNoticeDetail] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    academyApi
      .getAdminDashboard()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        if (res.students[0]) {
          setCertStudentId(res.students[0].id);
        }
        if (res.courses[0]) {
          setTargetCourseId(res.courses[0].id);
          setCertCourseId(res.courses[0].id);
          setAssignCourseId(res.courses[0].id);
          const firstModId = res.courses[0].modules[0]?.id || '';
          setTargetModuleId(firstModId);
          setExtraLessonModuleId(firstModId);
          setEditTimelineWeeks(String(res.courses[0].totalWeeks || 8));
          setEditTimelineLabel(
            res.courses[0].timelineLabel || `${res.courses[0].totalWeeks || 8} Weeks`
          );
          setEditCourseFee(String(res.courses[0].feeAmount));
          setEditCourseBatch(res.courses[0].batchName);
        }
        if (res.teachers[0]) {
          setAssignTeacherId(res.teachers[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load Admin data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const targetCourse = useMemo(
    () => data?.courses.find((c) => c.id === targetCourseId) || data?.courses[0],
    [data?.courses, targetCourseId]
  );

  const targetModule = useMemo(
    () => targetCourse?.modules.find((m) => m.id === targetModuleId) || targetCourse?.modules[0],
    [targetCourse, targetModuleId]
  );

  useEffect(() => {
    if (!targetCourse) return;
    setEditTimelineWeeks(String(targetCourse.totalWeeks || 8));
    setEditTimelineLabel(targetCourse.timelineLabel || `${targetCourse.totalWeeks || 8} Weeks`);
    setEditCourseFee(String(targetCourse.feeAmount));
    setEditCourseBatch(targetCourse.batchName);
    const firstModId = targetCourse.modules[0]?.id || '';
    setTargetModuleId(firstModId);
    setExtraLessonModuleId(firstModId);
    setQuizTitleDraft(targetCourse.quiz.title);
    setQuizPassScoreDraft(String(targetCourse.quiz.passingScore || 70));
    setQuizQuestionsDraft(
      targetCourse.quiz.questions.length > 0
        ? targetCourse.quiz.questions.map((q) => ({
            prompt: q.prompt,
            options: q.options.length >= 2 ? [...q.options] : [...q.options, ''],
            correctIndex: q.correctIndex,
          }))
        : [{ prompt: '', options: ['', '', ''], correctIndex: 0 }]
    );
  }, [targetCourse?.id]);

  useEffect(() => {
    if (!targetModule) return;
    setWeekVideoTitle(targetModule.video?.title || `${targetModule.title} Lecture Video`);
  }, [targetModule?.id]);

  useEffect(() => {
    if (!requestedSubTab) return;
    setActiveSubTab(requestedSubTab.tab);
    if (requestedSubTab.tab === 'courses') {
      window.setTimeout(() => {
        document.getElementById('admin-add-course-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [requestedSubTab]);

  function openAddCourseForm() {
    setActiveSubTab('courses');
    window.setTimeout(() => {
      document.getElementById('admin-add-course-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  useEffect(() => {
    setStudentsPage(1);
  }, [searchTerm, studentPaidFilter]);

  useEffect(() => {
    setPaymentsPage(1);
  }, [paymentStatusFilter]);

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.students.filter((s) => {
      if (studentPaidFilter === 'paid' && s.paidCoursesCount === 0) return false;
      if (studentPaidFilter === 'unpaid' && s.paidCoursesCount > 0) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q)
      );
    });
  }, [data, searchTerm, studentPaidFilter]);

  const pagedStudents = useMemo(
    () => filteredStudents.slice((studentsPage - 1) * 20, studentsPage * 20),
    [filteredStudents, studentsPage]
  );

  const filteredPayments = useMemo(() => {
    if (!data) return [];
    if (paymentStatusFilter === 'all') return data.paymentRequests;
    return data.paymentRequests.filter((p) => p.status === paymentStatusFilter);
  }, [data, paymentStatusFilter]);

  const pagedPayments = useMemo(
    () => filteredPayments.slice((paymentsPage - 1) * 20, paymentsPage * 20),
    [filteredPayments, paymentsPage]
  );

  const certFilteredStudents = useMemo(() => {
    if (!data) return [];
    const q = certStudentFilter.trim().toLowerCase();
    if (!q) return data.students;
    return data.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [data, certStudentFilter]);

  async function handleReviewPayment(paymentId: string, status: 'approved' | 'rejected') {
    setReviewingPaymentId(paymentId);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.reviewPayment(paymentId, status);
      setData(res.dashboard);
      setFeedback(
        status === 'approved'
          ? `Payment verified for ${res.payment.studentName}. Enrolled in ${res.payment.courseCode} automatically.`
          : `Payment reference marked as rejected for ${res.payment.studentName}.`
      );
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process payment review.');
    } finally {
      setReviewingPaymentId(null);
    }
  }

  async function handleAdminBulkMarks(
    items: {
      studentId: string;
      courseId: string;
      exerciseScore: number | null;
      quizScore: number | null;
      assignmentScore: number | null;
      finalExamScore: number | null;
      instructorRemarks?: string;
    }[]
  ) {
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.adminBulkMarks(items);
      setData(res.dashboard);
      setFeedback(
        `Saved marks and automatically recalculated progress for ${res.updatedCount} student enrollment(s).`
      );
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload marks.');
      throw err;
    }
  }

  async function handleCreateTeacher(e: FormEvent) {
    e.preventDefault();
    setCreatingTeacher(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.createTeacherByAdmin({
        teacherCode: newTeacherCode.trim() || undefined,
        name: newTeacherName,
        email: newTeacherEmail,
        password: newTeacherPassword.trim() || undefined,
        qualification: newTeacherQual,
        specialization: newTeacherSpec,
        phone: newTeacherPhone,
        courseId: newTeacherCourseId || assignCourseId || undefined,
      });
      setData(res.dashboard);
      setNewTeacherCode('');
      setNewTeacherName('');
      setNewTeacherEmail('');
      setNewTeacherPassword('');
      setNewTeacherQual('');
      setNewTeacherSpec('');
      setNewTeacherPhone('');
      setFeedback(
        `Issued Teacher ID ${res.teacher.teacherCode || ''} for ${res.teacher.name} (${res.teacher.email}).${newTeacherPassword.trim() ? '' : ' Default password set to aliza222.'}`
      );
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create teacher account.');
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleAssignTeacher(e: FormEvent) {
    e.preventDefault();
    if (!assignTeacherId || !assignCourseId) return;
    setAssigningTeacher(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.assignTeacherToCourse({
        teacherId: assignTeacherId,
        courseId: assignCourseId,
      });
      setData(res.dashboard);
      setFeedback('Teacher assigned to course successfully.');
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign teacher.');
    } finally {
      setAssigningTeacher(false);
    }
  }

  async function handleUpdateCourseTimeline(e: FormEvent) {
    e.preventDefault();
    const courseId = targetCourse?.id;
    if (!courseId) return;
    setUpdatingTimeline(true);
    setError(null);
    setFeedback(null);
    try {
      const weeksNum = Math.max(1, Math.min(52, Number(editTimelineWeeks) || 8));
      const res = await academyApi.adminUpdateCourse(courseId, {
        totalWeeks: weeksNum,
        timelineLabel: editTimelineLabel.trim() || `${weeksNum} Weeks`,
        feeAmount: Math.max(0, Number(editCourseFee) || 0),
        batchName: editCourseBatch.trim() || undefined,
      });
      setData(res.dashboard);
      setFeedback(`Updated course timeline for ${res.course.code} to ${res.course.timelineLabel}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update course timeline.');
    } finally {
      setUpdatingTimeline(false);
    }
  }

  async function handleAddWeek(e: FormEvent) {
    e.preventDefault();
    if (!targetCourse || !newWeekTitle.trim()) return;
    setAddingWeek(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await academyApi.addCourseModule(targetCourse.id, {
        title: newWeekTitle.trim(),
        description: newWeekDesc.trim() || undefined,
      });
      const refreshed = await academyApi.getAdminDashboard();
      setData(refreshed);
      const addedMod = res.course.modules[res.course.modules.length - 1];
      if (addedMod) {
        setTargetModuleId(addedMod.id);
        setExtraLessonModuleId(addedMod.id);
      }
      setNewWeekTitle('');
      setNewWeekDesc('');
      setFeedback(`Added "${newWeekTitle.trim()}" to ${targetCourse.code}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add course week.');
    } finally {
      setAddingWeek(false);
    }
  }

  async function handleWeekVideoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const courseId = targetCourse?.id;
    const moduleId = targetModule?.id;
    if (!file || !courseId || !moduleId) return;
    setError(null);
    setFeedback(null);
    const hasVideoExt = /\.(mp4|webm|mov|m4v|mkv|ogg|ogv|avi)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !hasVideoExt) {
      setError('Select a valid video file (MP4, WebM, MOV, MKV, M4V, OGG, or AVI).');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError('Video file must be 500 MB or smaller.');
      return;
    }
    setWeekVideoBusy(true);
    setWeekVideoProgress(0);
    try {
      await academyApi.uploadModuleVideo(
        courseId,
        moduleId,
        file,
        weekVideoTitle || `${targetModule?.title || 'Week'} Lecture Video`,
        (percent) => setWeekVideoProgress(percent)
      );
      const refreshed = await academyApi.getAdminDashboard();
      setData(refreshed);
      setFeedback(`Lecture video uploaded for ${targetModule?.title || 'selected week'}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload lecture video.');
    } finally {
      setWeekVideoBusy(false);
      setWeekVideoProgress(null);
      e.target.value = '';
    }
  }

  async function handleWeekVideoLink(e: FormEvent) {
    e.preventDefault();
    const courseId = targetCourse?.id;
    const moduleId = targetModule?.id;
    if (!courseId || !moduleId || !weekVideoUrl.trim()) return;
    setWeekVideoBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await academyApi.linkModuleVideo(
        courseId,
        moduleId,
        weekVideoTitle || `${targetModule?.title || 'Week'} Lecture Video`,
        weekVideoUrl.trim()
      );
      const refreshed = await academyApi.getAdminDashboard();
      setData(refreshed);
      setWeekVideoUrl('');
      setFeedback(`Lecture video link saved for ${targetModule?.title || 'selected week'}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save video link.');
    } finally {
      setWeekVideoBusy(false);
    }
  }

  async function handleRemoveWeekVideo() {
    const courseId = targetCourse?.id;
    const moduleId = targetModule?.id;
    if (!courseId || !moduleId) return;
    setWeekVideoBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await academyApi.removeModuleVideo(courseId, moduleId);
      const refreshed = await academyApi.getAdminDashboard();
      setData(refreshed);
      setFeedback(`Lecture video removed from ${targetModule?.title || 'selected week'}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove lecture video.');
    } finally {
      setWeekVideoBusy(false);
    }
  }

  async function handleCertificateFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const studentId = certStudentId || data?.students[0]?.id;
    const courseId = certCourseId || data?.courses[0]?.id;
    if (!file || !studentId || !courseId) return;
    setError(null);
    setFeedback(null);
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Certificate file must be PDF, PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Certificate file must be 10 MB or smaller.');
      return;
    }
    setCertBusy(true);
    try {
      const res = await academyApi.uploadCertificateFile(
        studentId,
        courseId,
        certTitle || 'Official Course Certificate',
        file
      );
      setData(res.dashboard);
      setFeedback(
        `Certificate "${res.certificate.title}" uploaded for ${res.certificate.studentName} (${res.certificate.courseCode}).`
      );
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload certificate.');
    } finally {
      setCertBusy(false);
      e.target.value = '';
    }
  }

  async function handleCertificateLink(e: FormEvent) {
    e.preventDefault();
    const studentId = certStudentId || data?.students[0]?.id;
    const courseId = certCourseId || data?.courses[0]?.id;
    if (!studentId || !courseId || !certLinkUrl.trim()) return;
    setCertBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await academyApi.linkCertificateUrl(
        studentId,
        courseId,
        certTitle || 'Official Course Certificate',
        certLinkUrl.trim()
      );
      setData(res.dashboard);
      setCertLinkUrl('');
      setFeedback(`Certificate link saved for ${res.certificate.studentName}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save certificate link.');
    } finally {
      setCertBusy(false);
    }
  }

  async function handleDeleteCertificate(certId: string) {
    setError(null);
    setFeedback(null);
    try {
      const res = await academyApi.deleteCertificate(certId);
      setData(res.dashboard);
      setFeedback('Certificate removed.');
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete certificate.');
    }
  }

  async function handleUploadCourse(e: FormEvent) {
    e.preventDefault();
    setSavingCourse(true);
    setFeedback(null);
    setError(null);
    try {
      const weeksNum = Math.max(1, Math.min(52, Number(courseWeeks) || 8));
      const res = await academyApi.uploadNewCourse({
        code: courseCode,
        title: courseTitle,
        subtitle: courseSubtitle,
        category: courseCategory,
        level: courseLevel,
        instructor: courseInstructor || 'Aliza Jamal',
        teacherId: courseTeacherId || undefined,
        estimatedHours: Number(courseHours) || 12,
        feeAmount: Number(courseFee) || 5000,
        batchName: courseBatch || 'Spring Term',
        totalWeeks: weeksNum,
        timelineLabel: courseTimeline.trim() || `${weeksNum} Weeks`,
        lessonTitle: lessonTitle || `1.1 Introduction to ${courseTitle}`,
        lessonSummary: courseSubtitle,
        lessonBody: lessonBody || courseSubtitle,
        resourceTitle: resourceTitle || undefined,
      });
      setData(res.dashboard);
      setTargetCourseId(res.course.id);
      setCourseCode('');
      setCourseTitle('');
      setCourseSubtitle('');
      setCourseInstructor('');
      setLessonTitle('');
      setLessonBody('');
      setResourceTitle('');
      setFeedback(`Course "${res.course.code}: ${res.course.title}" published (${res.course.timelineLabel}).`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload course.');
    } finally {
      setSavingCourse(false);
    }
  }

  async function handleAddLesson(e: FormEvent) {
    e.preventDefault();
    const courseId = targetCourseId || data?.courses[0]?.id;
    if (!courseId) return;
    setSavingLesson(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.uploadLessonToCourse(courseId, {
        moduleId: extraLessonModuleId || targetModule?.id,
        title: extraLessonTitle,
        type: extraLessonType,
        durationMinutes: Number(extraLessonDuration) || 20,
        summary: extraLessonTitle,
        body: extraLessonBody || extraLessonTitle,
      });
      setData(res.dashboard);
      setExtraLessonTitle('');
      setExtraLessonBody('');
      setFeedback(`New lesson uploaded to ${res.course.code}: ${res.course.title}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload lesson.');
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleAdminUploadAssignmentPdf(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const courseId = targetCourse?.id;
    if (!file || !courseId) return;
    setError(null);
    setFeedback(null);
    const isPdf =
      file.name.toLowerCase().endsWith('.pdf') ||
      ['application/pdf', 'application/x-pdf', 'application/octet-stream'].includes(file.type);
    if (!isPdf) {
      setError('Please choose a valid PDF file (.pdf).');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Assignment PDF must be 15 MB or smaller.');
      e.target.value = '';
      return;
    }
    setUploadingAsgPdf(true);
    try {
      const uploaded = await academyApi.uploadAssignmentPdf(courseId, file);
      setAsgPdfUrl(uploaded.fileUrl);
      setAsgPdfFileName(uploaded.fileName);
      setFeedback(`Attached assignment PDF "${uploaded.fileName}". Click Publish Assignment to post.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload assignment PDF.');
    } finally {
      setUploadingAsgPdf(false);
      e.target.value = '';
    }
  }

  async function handleAdminCreateAssignment(e: FormEvent) {
    e.preventDefault();
    if (!targetCourse) return;
    if (!asgPdfUrl && asgInstructions.trim().length < 3) {
      setError('Please upload an Assignment PDF or enter written instructions.');
      return;
    }
    setCreatingAsg(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.createCourseAssignment(targetCourse.id, {
        title: asgTitle,
        dueDate: asgDueDate,
        maxMarks: Number(asgMaxMarks) || 100,
        instructions: asgInstructions.trim() || undefined,
        pdfUrl: asgPdfUrl || undefined,
        pdfFileName: asgPdfFileName || undefined,
      });
      if (res.adminDashboard) {
        setData(res.adminDashboard);
      } else {
        setData(await academyApi.getAdminDashboard());
      }
      setAsgTitle('');
      setAsgInstructions('');
      setAsgPdfUrl('');
      setAsgPdfFileName('');
      setFeedback(`Assignment "${res.assignment.title}" posted to ${targetCourse.code}.`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post assignment.');
    } finally {
      setCreatingAsg(false);
    }
  }

  async function handleSaveCourseQuiz(e: FormEvent) {
    e.preventDefault();
    const courseId = targetCourse?.id;
    if (!courseId) return;
    const valid = quizQuestionsDraft
      .map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: q.correctIndex,
      }))
      .filter((q) => q.prompt.length >= 3 && q.options.length >= 2)
      .map((q) => ({
        ...q,
        correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex)),
      }));

    if (valid.length === 0) {
      setError('Enter at least 1 complete quiz question with 2+ options.');
      return;
    }

    setSavingQuiz(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.saveCourseQuiz(courseId, {
        title: quizTitleDraft.trim() || `${targetCourse.code} Quiz`,
        passingScore: Number(quizPassScoreDraft) || 70,
        questions: valid,
      });
      if (res.adminDashboard) {
        setData(res.adminDashboard);
      } else {
        setData(await academyApi.getAdminDashboard());
      }
      setFeedback(`Saved active quiz for ${res.course.code} (${valid.length} question(s)).`);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save course quiz.');
    } finally {
      setSavingQuiz(false);
    }
  }

  async function handleReplyComplaint(complaint: SupportComplaint) {
    const draft = complaintDrafts[complaint.id] || {
      status: complaint.status,
      reply: complaint.adminReply || '',
    };
    setSavingComplaintId(complaint.id);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.updateComplaint(complaint.id, {
        status: draft.status,
        adminReply: draft.reply,
      });
      setData(res.dashboard);
      setFeedback(`Updated support complaint from ${complaint.studentName} to "${draft.status}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update complaint.');
    } finally {
      setSavingComplaintId(null);
    }
  }

  async function handleCreateNotice(e: FormEvent) {
    e.preventDefault();
    setSavingNotice(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.createNotice({
        type: noticeType,
        title: noticeTitle,
        detail: noticeDetail,
      });
      setData(res.dashboard);
      setNoticeTitle('');
      setNoticeDetail('');
      setFeedback('Notice posted to the student Home Announcements.');
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish notice.');
    } finally {
      setSavingNotice(false);
    }
  }

  async function handleDeleteNotice(id: string) {
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.deleteNotice(id);
      setData(res.dashboard);
      await onCatalogOrNoticesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete notice.');
    }
  }

  async function handleUpdateAdminPassword(e: FormEvent) {
    e.preventDefault();
    setUpdatingPassword(true);
    setFeedback(null);
    setError(null);
    try {
      await academyApi.changeAdminPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setFeedback('Administrator password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setUpdatingPassword(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-slate-200 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-800">
        {error || 'Unable to load Administrator Control Center.'}
      </div>
    );
  }

  const pendingPayments = data.paymentRequests.filter((p) => p.status === 'pending');
  const openComplaintsCount = data.complaints.filter((c) => c.status !== 'Resolved').length;

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Al-Kawthar University PDC · Owner Administration Control
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
            Admin Control Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
          <button
            type="button"
            onClick={openAddCourseForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Course</span>
          </button>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                {
                  id: 'students',
                  label: `Paid Students (${pendingPayments.length} Pending)`,
                  icon: CreditCard,
                },
                { id: 'marks', label: 'Marks & Progress', icon: ClipboardEdit },
                { id: 'teachers', label: `Teachers (${data.teachers.length})`, icon: GraduationCap },
                { id: 'courses', label: `Courses & Quizzes (${data.courses.length})`, icon: BookPlus },
                {
                  id: 'certificates',
                  label: `Certificates (${data.uploadedCertificates?.length || 0})`,
                  icon: Award,
                },
                {
                  id: 'complaints',
                  label: `Complaint Box (${openComplaintsCount})`,
                  icon: Inbox,
                },
                { id: 'notices', label: 'Notices & Security', icon: Newspaper },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md whitespace-nowrap ${
                    active ? 'bg-[#0A192F] text-white' : 'text-slate-700 hover:text-[#0A192F]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
            <span>Paid Enrolled Students</span>
            <Users className="h-4 w-4 text-[#0A192F]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
            {data.students.filter((s) => s.paidCoursesCount > 0).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
            <span>Pending Fee Approvals</span>
            <CreditCard className="h-4 w-4 text-[#0A192F]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
            {pendingPayments.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
            <span>Quiz Attempts &amp; Syncs</span>
            <ClipboardCheck className="h-4 w-4 text-[#0A192F]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
            {data.quizSubmissions.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
            <span>Open Complaints</span>
            <Inbox className="h-4 w-4 text-[#0A192F]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0A192F] tabular-nums">
            {openComplaintsCount}
          </p>
        </div>
      </section>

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

      {/* TAB 1: PAID STUDENTS DIRECTORY & PAYMENT VERIFICATION */}
      {activeSubTab === 'students' && (
        <div className="space-y-6">
          {/* Pending Payment Approvals */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Fee Payment Requests &amp; Enrollment Approvals ({filteredPayments.length})
                </h2>
                <p className="text-xs text-blue-200">
                  Only students whose fee payment is approved here get enrolled in paid courses
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paymentStatusFilter}
                  onChange={(e) =>
                    setPaymentStatusFilter(
                      e.target.value as 'all' | 'pending' | 'approved' | 'rejected'
                    )
                  }
                  className="rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A192F]"
                >
                  <option value="all">All ({data.paymentRequests.length})</option>
                  <option value="pending">Pending ({pendingPayments.length})</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <button
                  type="button"
                  disabled={filteredPayments.length === 0}
                  onClick={() =>
                    downloadCsv(
                      `fee_payments_${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Student ID', 'Student Name', 'Course', 'Method', 'Reference', 'Amount', 'Status', 'Submitted At'],
                      filteredPayments.map((p) => [
                        p.studentCode,
                        p.studentName,
                        p.courseCode,
                        p.method,
                        p.referenceNumber,
                        p.amount,
                        p.status,
                        p.submittedAt.slice(0, 10),
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-[#112647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193764] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-3">Course</th>
                    <th className="py-3 px-3">Method &amp; Ref</th>
                    <th className="py-3 px-3 text-right">Fee</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No payment requests match this filter.
                      </td>
                    </tr>
                  ) : (
                    pagedPayments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0A192F]">{pay.studentName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{pay.studentCode}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono text-[11px] text-slate-500 block">
                            {pay.courseCode}
                          </span>
                          <span className="font-medium text-[#0A192F]">{pay.courseTitle}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-[#0A192F] block">{pay.method}</span>
                          <span className="font-mono text-xs text-slate-500 block">
                            {pay.referenceNumber}
                          </span>
                          {pay.receiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setInspectedReceipt(pay)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A192F] underline"
                            >
                              <FileImage className="h-3 w-3" />
                              <span>View Receipt</span>
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#0A192F]">
                          PKR {pay.amount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-xs font-semibold capitalize ${
                              pay.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-900'
                                : pay.status === 'rejected'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {pay.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {pay.status === 'pending' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={reviewingPaymentId === pay.id}
                                onClick={() => void handleReviewPayment(pay.id, 'approved')}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve &amp; Enroll</span>
                              </button>
                              <button
                                type="button"
                                disabled={reviewingPaymentId === pay.id}
                                onClick={() => void handleReviewPayment(pay.id, 'rejected')}
                                className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {pay.reviewedBy || 'Verified'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filteredPayments.length}
              page={paymentsPage}
              pageSize={20}
              onPageChange={setPaymentsPage}
            />
          </section>

          {/* Clean Manageable Paid Students Directory (80+ ready) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Student Directory ({filteredStudents.length})
                </h2>
                <p className="text-xs text-blue-200">
                  Manage up to 20 students per page, filter by fee status, export CSV, or inspect any student profile
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, city, ID..."
                    className="rounded-md bg-white pl-8 pr-3 py-1.5 text-xs text-[#0A192F] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <select
                  value={studentPaidFilter}
                  onChange={(e) =>
                    setStudentPaidFilter(e.target.value as 'all' | 'paid' | 'unpaid')
                  }
                  className="rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A192F]"
                >
                  <option value="all">All Students ({data.students.length})</option>
                  <option value="paid">Paid Enrolled</option>
                  <option value="unpaid">Not Paid Yet</option>
                </select>
                <button
                  type="button"
                  disabled={filteredStudents.length === 0}
                  onClick={() =>
                    downloadCsv(
                      `students_directory_${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Student ID', 'Name', 'Email', 'City', 'Education', 'Paid Courses', 'Total Paid (PKR)', 'Avg Progress (%)', 'Avg Marks (%)'],
                      filteredStudents.map((s) => [
                        s.studentId,
                        s.name,
                        s.email,
                        s.city || '',
                        s.education || '',
                        s.paidCoursesCount,
                        s.totalPaidAmount,
                        s.averageProgress,
                        s.averageMarks ?? '',
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-[#112647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193764] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Student Profile</th>
                    <th className="py-3 px-3">City / Education</th>
                    <th className="py-3 px-3 text-right">Paid Courses</th>
                    <th className="py-3 px-3 text-right">Total Paid</th>
                    <th className="py-3 px-3 text-right">Avg Progress</th>
                    <th className="py-3 px-3 text-right">Avg Marks</th>
                    <th className="py-3 px-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No students match this filter.
                      </td>
                    </tr>
                  ) : (
                    pagedStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={s.avatarUrl}
                              alt={s.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-full object-cover border border-slate-300 shrink-0"
                            />
                            <div>
                              <p className="font-semibold text-[#0A192F]">{s.name}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {s.studentId} · {s.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <p>{s.city || 'Not specified'}</p>
                          <p className="text-slate-400">{s.education || '—'}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                          {s.paidCoursesCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-800 tabular-nums">
                          PKR {s.totalPaidAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#0A192F] tabular-nums">
                          {s.averageProgress}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                          {s.averageMarks !== null ? `${s.averageMarks}%` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setInspectedStudent(s)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#0A192F] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Profile</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filteredStudents.length}
              page={studentsPage}
              pageSize={20}
              onPageChange={setStudentsPage}
            />
          </section>
        </div>
      )}

      {/* TAB 2: UNIFIED TEACHER & STUDENT PROGRESS + BATCH MARKS */}
      {activeSubTab === 'marks' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  All Teachers Progress &amp; Course Delivery ({data.teachers.length})
                </h2>
                <p className="text-xs text-blue-200">
                  Track every instructor&apos;s published weeks, videos, graded assignments, and average student progress
                </p>
              </div>
              <button
                type="button"
                disabled={data.teachers.length === 0}
                onClick={() =>
                  downloadCsv(
                    `teacher_progress_${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      'Teacher ID',
                      'Name',
                      'Email',
                      'Assigned Courses',
                      'Students Enrolled',
                      'Weeks',
                      'Videos',
                      'Assignments Posted',
                      'Graded Submissions',
                      'Pending Grading',
                      'Avg Student Progress (%)',
                      'Avg Student Marks (%)',
                    ],
                    data.teachers.map((t) => [
                      t.teacherCode || '',
                      t.name,
                      t.email,
                      t.assignedCourseTitles.join(' | '),
                      t.enrolledStudentsCount,
                      t.weeksCount,
                      t.videosCount,
                      t.assignmentsCount,
                      t.gradedSubmissionsCount,
                      t.pendingSubmissionsCount,
                      t.averageStudentProgress,
                      t.averageStudentMarks ?? '',
                    ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-[#112647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193764] disabled:opacity-50 self-start sm:self-auto"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Teacher</th>
                    <th className="py-3 px-3">Assigned Courses</th>
                    <th className="py-3 px-3 text-right">Students</th>
                    <th className="py-3 px-3 text-right">Weeks / Videos</th>
                    <th className="py-3 px-3 text-right">Assignments</th>
                    <th className="py-3 px-3 text-right">Avg Progress</th>
                    <th className="py-3 px-4 text-right">Avg Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.teachers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No teacher accounts created yet.
                      </td>
                    </tr>
                  ) : (
                    data.teachers.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#0A192F]">{t.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {t.teacherCode || 'Faculty'} · {t.email}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700">
                          {t.assignedCourseTitles.length > 0
                            ? t.assignedCourseTitles.join(', ')
                            : 'None assigned'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                          {t.enrolledStudentsCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {t.weeksCount}w · {t.videosCount}v
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                          {t.assignmentsCount} posted · {t.gradedSubmissionsCount} checked
                          {t.pendingSubmissionsCount > 0 ? ` (${t.pendingSubmissionsCount} pending)` : ''}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                          {t.averageStudentProgress}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                          {t.averageStudentMarks !== null ? `${t.averageStudentMarks}%` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <BatchMarksRoster
            rows={data.enrollmentRows}
            courses={data.courses}
            title="All Students Marks & Auto-Progress Roster"
            subtitle="Manage 50–80+ students with inline grading (20 per page), course filtering, CSV export, and bulk save."
            onSaveBulk={handleAdminBulkMarks}
          />
        </div>
      )}

      {/* TAB 3: ISSUE TEACHER IDS & ASSIGN COURSES */}
      {activeSubTab === 'teachers' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTeacher}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-blue-200" />
              <div>
                <h2 className="font-display text-base font-semibold">
                  Issue Teacher ID &amp; Assign Course
                </h2>
                <p className="text-xs text-blue-200">
                  Teachers cannot self-register. Create teacher credentials here and scope them to their assigned course.
                </p>
              </div>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Teacher ID</label>
                <input
                  type="text"
                  value={newTeacherCode}
                  onChange={(e) => setNewTeacherCode(e.target.value)}
                  placeholder="Auto or e.g. TCH-2026-02"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  placeholder="Teacher name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={newTeacherEmail}
                  onChange={(e) => setNewTeacherEmail(e.target.value)}
                  placeholder="teacher@alkawthar.edu"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                  Password <span className="font-normal text-slate-400">(Default: aliza222)</span>
                </label>
                <input
                  type="password"
                  value={newTeacherPassword}
                  onChange={(e) => setNewTeacherPassword(e.target.value)}
                  placeholder="Leave blank for aliza222"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Qualification</label>
                <input
                  type="text"
                  value={newTeacherQual}
                  onChange={(e) => setNewTeacherQual(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Specialization</label>
                <input
                  type="text"
                  value={newTeacherSpec}
                  onChange={(e) => setNewTeacherSpec(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Assign Course</label>
                <select
                  value={newTeacherCourseId || assignCourseId}
                  onChange={(e) => setNewTeacherCourseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A192F]"
                >
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creatingTeacher}
                  className="w-full rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                >
                  {creatingTeacher ? 'Issuing ID...' : 'Issue Teacher ID'}
                </button>
              </div>
            </div>
          </form>

          <form
            onSubmit={handleAssignTeacher}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-4"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">Select Existing Teacher</label>
              <select
                value={assignTeacherId}
                onChange={(e) => setAssignTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
              >
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.teacherCode ? `${t.teacherCode} · ` : ''}{t.name} ({t.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#0A192F] mb-1">Assign to Course</label>
              <select
                value={assignCourseId}
                onChange={(e) => setAssignCourseId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
              >
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={assigningTeacher}
              className="rounded-lg bg-[#0A192F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap"
            >
              {assigningTeacher ? 'Assigning...' : 'Assign Course'}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {data.teachers.map((t) => (
              <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-start gap-4">
                  <img
                    src={t.avatarUrl}
                    alt={t.name}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full object-cover border-2 border-[#0A192F] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#0A192F]">{t.name}</h3>
                      {t.teacherCode && (
                        <span className="font-mono text-[11px] font-semibold bg-[#F2F6FC] text-[#0A192F] border border-slate-200 px-2 py-0.5 rounded">
                          {t.teacherCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[#193764]">
                      {t.teacherQualification || t.roleTitle}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 break-all">{t.email}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-[11px] text-slate-500 block">Students</span>
                    <span className="font-mono font-bold text-[#0A192F] tabular-nums">
                      {t.enrolledStudentsCount}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-[11px] text-slate-500 block">Weeks · Videos</span>
                    <span className="font-mono font-bold text-[#0A192F] tabular-nums">
                      {t.weeksCount}w · {t.videosCount}v
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-[11px] text-slate-500 block">Checked / Pending</span>
                    <span className="font-mono font-bold text-[#0A192F] tabular-nums">
                      {t.gradedSubmissionsCount} / {t.pendingSubmissionsCount}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-[11px] text-slate-500 block">Avg Progress</span>
                    <span className="font-mono font-bold text-[#0A192F] tabular-nums">
                      {t.averageStudentProgress}%
                    </span>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
                  <p>
                    <span className="font-semibold text-[#0A192F]">Specialization: </span>
                    {t.teacherSpecialization || '—'}
                  </p>
                  <p>
                    <span className="font-semibold text-[#0A192F]">Office Hours: </span>
                    {t.teacherOfficeHours || '—'}
                  </p>
                  <p>
                    <span className="font-semibold text-[#0A192F]">Phone: </span>
                    {t.teacherPhone || '—'}
                  </p>
                  <p>
                    <span className="font-semibold text-[#0A192F]">Assigned Courses: </span>
                    {t.assignedCourseTitles.length > 0 ? t.assignedCourseTitles.join(', ') : 'None assigned'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: COURSES, MATERIALS & QUIZZES (Working Upload + Quiz Manager + Submissions) */}
      {activeSubTab === 'courses' && (
        <div className="space-y-6">
          {/* Published Courses Summary Strip */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#0A192F]">
                  Published Courses ({data.courses.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Select any course to manage weeks, videos, assignments, and quiz, or add another course below.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddCourseForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Another Course</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.courses.map((c) => {
                const isSelected = targetCourse?.id === c.id;
                const enrolledCount = data.enrollmentRows.filter((row) => row.courseId === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setTargetCourseId(c.id)}
                    className={`text-left rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-[#0A192F] bg-slate-50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-slate-600">
                        {c.code}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0A192F] tabular-nums">
                        PKR {c.feeAmount.toLocaleString()}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold text-[#0A192F] mt-1 line-clamp-1">
                      {c.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      {c.timelineLabel || `${c.totalWeeks} Weeks`} · {enrolledCount} Paid Students · {c.modules.length} Weeks
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Add & Publish New Course */}
            <form
              id="admin-add-course-form"
              onSubmit={handleUploadCourse}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-6"
            >
              <div className="bg-[#0A192F] text-white px-5 py-4">
                <h2 className="font-display text-base font-semibold">
                  Add &amp; Publish New Course
                </h2>
                <p className="text-xs text-blue-200">
                  Sets tuition fee, course timeline, teacher assignment, initial lesson, and study handout
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course Code</label>
                    <input
                      type="text"
                      required
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      placeholder="PDC 210"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course Title</label>
                    <input
                      type="text"
                      required
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      placeholder="Cybersecurity Fundamentals"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">Description</label>
                  <input
                    type="text"
                    required
                    value={courseSubtitle}
                    onChange={(e) => setCourseSubtitle(e.target.value)}
                    placeholder="Network security, access control, and incident readiness."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Category</label>
                    <select
                      value={courseCategory}
                      onChange={(e) => setCourseCategory(e.target.value as Course['category'])}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0A192F]"
                    >
                      <option value="Marketing">Marketing</option>
                      <option value="Engineering">Engineering</option>
                      <option value="AI & Data">AI &amp; Data</option>
                      <option value="Communication">Communication</option>
                      <option value="Strategy">Strategy</option>
                      <option value="Design">Design</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Level</label>
                    <select
                      value={courseLevel}
                      onChange={(e) => setCourseLevel(e.target.value as Course['level'])}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0A192F]"
                    >
                      <option value="Foundational">Foundational</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Fee (PKR)</label>
                    <input
                      type="number"
                      min={0}
                      value={courseFee}
                      onChange={(e) => setCourseFee(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Hours</label>
                    <input
                      type="number"
                      min={1}
                      value={courseHours}
                      onChange={(e) => setCourseHours(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Duration (Weeks)</label>
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={courseWeeks}
                      onChange={(e) => setCourseWeeks(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course Timeline Label</label>
                    <input
                      type="text"
                      value={courseTimeline}
                      onChange={(e) => setCourseTimeline(e.target.value)}
                      placeholder="e.g. 8 Weeks or 3 Months"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Assign Teacher</label>
                    <select
                      value={courseTeacherId}
                      onChange={(e) => setCourseTeacherId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                    >
                      <option value="">Use Custom Instructor Name</option>
                      {data.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Instructor Name</label>
                    <input
                      type="text"
                      value={courseInstructor}
                      onChange={(e) => setCourseInstructor(e.target.value)}
                      placeholder="Aliza Jamal"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-bold text-[#0A192F]">Initial Lesson &amp; Handout</p>
                  <input
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="Lesson 1.1 Title"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={lessonBody}
                    onChange={(e) => setLessonBody(e.target.value)}
                    placeholder="Lesson lecture notes..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={resourceTitle}
                    onChange={(e) => setResourceTitle(e.target.value)}
                    placeholder="Optional Downloadable Study Guide Title"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingCourse}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#112647]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{savingCourse ? 'Publishing...' : 'Publish New Course'}</span>
                </button>
              </div>
            </form>

            {/* Right Column: Timeline + Add Weeks + Per-Week Video + Add Lesson + Quiz Question */}
            <div className="lg:col-span-5 space-y-6">
              {/* Course Timeline & Add Week Card */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-[#0A192F] text-white px-5 py-3.5">
                  <h2 className="font-display text-sm font-semibold">
                    Course Timeline &amp; Multi-Week Modules
                  </h2>
                </div>
                <div className="p-5 space-y-4">
                  <select
                    value={targetCourse?.id || ''}
                    onChange={(e) => setTargetCourseId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                  >
                    {data.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>

                  <form onSubmit={handleUpdateCourseTimeline} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Total Weeks
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={52}
                          value={editTimelineWeeks}
                          onChange={(e) => setEditTimelineWeeks(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Timeline Display
                        </label>
                        <input
                          type="text"
                          value={editTimelineLabel}
                          onChange={(e) => setEditTimelineLabel(e.target.value)}
                          placeholder="e.g. 8 Weeks / 3 Months"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Course Fee (PKR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editCourseFee}
                          onChange={(e) => setEditCourseFee(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Batch / Term
                        </label>
                        <input
                          type="text"
                          value={editCourseBatch}
                          onChange={(e) => setEditCourseBatch(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={updatingTimeline}
                      className="w-full rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                    >
                      {updatingTimeline ? 'Saving...' : 'Save Course Timeline & Fee'}
                    </button>
                  </form>

                  <form onSubmit={handleAddWeek} className="pt-3 border-t border-slate-200 space-y-2">
                    <p className="text-xs font-bold text-[#0A192F]">Add New Week / Module</p>
                    <input
                      type="text"
                      required
                      value={newWeekTitle}
                      onChange={(e) => setNewWeekTitle(e.target.value)}
                      placeholder={`e.g. Week ${(targetCourse?.modules.length || 0) + 1} · Topic`}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newWeekDesc}
                        onChange={(e) => setNewWeekDesc(e.target.value)}
                        placeholder="Optional week summary..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={addingWeek || !newWeekTitle.trim()}
                        className="rounded-lg border border-[#0A192F] px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                      >
                        {addingWeek ? 'Adding...' : 'Add Week'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Per-Week Lecture Video Upload / Link / Remove */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4 text-blue-200" />
                    <h2 className="font-display text-sm font-semibold">
                      Week Video Upload &amp; Remove
                    </h2>
                  </div>
                  {targetModule?.video && (
                    <button
                      type="button"
                      disabled={weekVideoBusy}
                      onClick={() => void handleRemoveWeekVideo()}
                      className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove Video</span>
                    </button>
                  )}
                </div>
                <div className="p-5 space-y-3">
                  <select
                    value={targetModule?.id || ''}
                    onChange={(e) => setTargetModuleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A192F]"
                  >
                    {(targetCourse?.modules || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  {targetModule?.video ? (
                    <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      Active Video ({targetModule.title}):{' '}
                      <span className="font-semibold">{targetModule.video.title}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No video uploaded for {targetModule?.title || 'this week'} yet.
                    </p>
                  )}
                  <input
                    type="text"
                    value={weekVideoTitle}
                    onChange={(e) => setWeekVideoTitle(e.target.value)}
                    placeholder="Lecture video title"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {weekVideoBusy
                        ? `Uploading${weekVideoProgress !== null ? ` ${weekVideoProgress}%` : ''}...`
                        : 'Upload Video File (Up to 500 MB)'}
                    </span>
                    <input
                      type="file"
                      accept="video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogg,.avi"
                      disabled={weekVideoBusy}
                      onChange={handleWeekVideoUpload}
                      className="sr-only"
                    />
                  </label>
                  <form onSubmit={handleWeekVideoLink} className="flex gap-2">
                    <input
                      type="url"
                      value={weekVideoUrl}
                      onChange={(e) => setWeekVideoUrl(e.target.value)}
                      placeholder="Or paste HTTPS video link..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={weekVideoBusy || !weekVideoUrl.trim()}
                      className="rounded-lg border border-[#0A192F] px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 disabled:opacity-50"
                    >
                      Save Link
                    </button>
                  </form>
                </div>
              </div>

              <form
                onSubmit={handleAddLesson}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="bg-[#0A192F] text-white px-5 py-3.5">
                  <h2 className="font-display text-sm font-semibold">
                    Upload Lesson to Course Week
                  </h2>
                </div>
                <div className="p-5 space-y-3">
                  <select
                    value={extraLessonModuleId || targetModule?.id || ''}
                    onChange={(e) => setExtraLessonModuleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A192F]"
                  >
                    {(targetCourse?.modules || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        Target: {m.title}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={extraLessonTitle}
                    onChange={(e) => setExtraLessonTitle(e.target.value)}
                    placeholder="Lesson title"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={extraLessonType}
                      onChange={(e) => setExtraLessonType(e.target.value as Lesson['type'])}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="lecture">Lecture</option>
                      <option value="reading">Reading</option>
                      <option value="lab">Lab</option>
                    </select>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={extraLessonDuration}
                      onChange={(e) => setExtraLessonDuration(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={extraLessonBody}
                    onChange={(e) => setExtraLessonBody(e.target.value)}
                    placeholder="Lesson summary & material..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingLesson}
                    className="w-full rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                  >
                    {savingLesson ? 'Uploading...' : 'Upload Lesson Material'}
                  </button>
                </div>
              </form>

              {/* Post Assignment (+ PDF Upload) */}
              <form
                onSubmit={handleAdminCreateAssignment}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="bg-[#0A192F] text-white px-5 py-3.5">
                  <h2 className="font-display text-sm font-semibold">
                    Post Assignment PDF ({targetCourse?.code || ''})
                  </h2>
                </div>
                <div className="p-5 space-y-3">
                  <input
                    type="text"
                    required
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder="Assignment Title (e.g. Week 02 Case Study)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="date"
                      value={asgDueDate}
                      onChange={(e) => setAsgDueDate(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={asgMaxMarks}
                      onChange={(e) => setAsgMaxMarks(e.target.value)}
                      placeholder="Max Marks"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#0A192F] bg-[#F2F6FC] px-3 py-2 text-xs font-semibold text-[#0A192F] hover:bg-blue-50 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingAsgPdf
                        ? 'Uploading PDF...'
                        : asgPdfUrl
                          ? 'Replace Assignment PDF'
                          : 'Upload Assignment PDF (.pdf)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      disabled={uploadingAsgPdf}
                      onChange={handleAdminUploadAssignmentPdf}
                      className="sr-only"
                    />
                  </label>
                  {asgPdfUrl && (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <a
                        href={asgPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-emerald-900 underline truncate"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{asgPdfFileName || 'assignment.pdf'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setAsgPdfUrl('');
                          setAsgPdfFileName('');
                        }}
                        className="text-slate-500 hover:text-red-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={asgInstructions}
                    onChange={(e) => setAsgInstructions(e.target.value)}
                    placeholder={
                      asgPdfUrl
                        ? 'Optional instructions (PDF attached)...'
                        : 'Assignment instructions (or attach PDF above)...'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={creatingAsg || uploadingAsgPdf}
                    className="w-full rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                  >
                    {creatingAsg ? 'Publishing...' : 'Publish Assignment'}
                  </button>
                </div>
              </form>

              {/* Single Course Quiz Editor (1 Clean Quiz per Course) */}
              <form
                onSubmit={handleSaveCourseQuiz}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="bg-[#0A192F] text-white px-5 py-3.5">
                  <h2 className="font-display text-sm font-semibold">
                    Single Course Quiz ({targetCourse?.code || ''})
                  </h2>
                </div>
                <div className="p-5 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={quizTitleDraft}
                      onChange={(e) => setQuizTitleDraft(e.target.value)}
                      placeholder="Quiz Title"
                      className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={quizPassScoreDraft}
                      onChange={(e) => setQuizPassScoreDraft(e.target.value)}
                      placeholder="Pass %"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  {quizQuestionsDraft.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#0A192F]">
                          Question {qIdx + 1}
                        </span>
                        {quizQuestionsDraft.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuizQuestionsDraft((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            className="text-slate-400 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={q.prompt}
                        onChange={(e) => {
                          const next = [...quizQuestionsDraft];
                          next[qIdx] = { ...q, prompt: e.target.value };
                          setQuizQuestionsDraft(next);
                        }}
                        placeholder="Question prompt..."
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`admin-q-${qIdx}`}
                              checked={q.correctIndex === oIdx}
                              onChange={() => {
                                const next = [...quizQuestionsDraft];
                                next[qIdx] = { ...q, correctIndex: oIdx };
                                setQuizQuestionsDraft(next);
                              }}
                              className="accent-[#0A192F]"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...quizQuestionsDraft];
                                const opts = [...q.options];
                                opts[oIdx] = e.target.value;
                                next[qIdx] = { ...q, options: opts };
                                setQuizQuestionsDraft(next);
                              }}
                              placeholder={`Option ${oIdx + 1}`}
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setQuizQuestionsDraft((prev) => [
                          ...prev,
                          { prompt: '', options: ['', '', ''], correctIndex: 0 },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Question</span>
                    </button>
                    <button
                      type="submit"
                      disabled={savingQuiz}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#112647]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{savingQuiz ? 'Saving...' : 'Save Course Quiz'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* All Course Quizzes & Paginated Student Quiz Attempts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-[#0A192F] text-white px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold">Course Quizzes Overview</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {data.courses.map((c) => (
                  <div key={c.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0A192F]">{c.code}</span>
                      <span className="font-mono text-slate-500">
                        {c.googleFormQuiz ? 'Google Form' : `${c.quiz.questions.length} Qs`}
                      </span>
                    </div>
                    <p className="font-semibold text-[#0A192F]">
                      {c.googleFormQuiz ? c.googleFormQuiz.title : c.quiz.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold">
                  Student Quiz Attempts ({data.quizSubmissions.length})
                </h2>
                <button
                  type="button"
                  disabled={data.quizSubmissions.length === 0}
                  onClick={() =>
                    downloadCsv(
                      `quiz_attempts_${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Student ID', 'Student Name', 'Course', 'Source', 'Percentage', 'Date'],
                      data.quizSubmissions.map((q) => [
                        q.studentCode,
                        q.studentName,
                        q.courseCode,
                        q.source || 'portal',
                        q.percentage,
                        q.submittedAt.slice(0, 10),
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-white/30 bg-[#112647] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#193764] disabled:opacity-50"
                >
                  <Download className="h-3 w-3" />
                  <span>CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-3">Course</th>
                      <th className="py-2.5 px-3">Source</th>
                      <th className="py-2.5 px-3 text-right">Score</th>
                      <th className="py-2.5 px-4 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.quizSubmissions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No quiz attempts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.quizSubmissions
                        .slice((quizPage - 1) * 20, quizPage * 20)
                        .map((q, idx) => (
                          <tr key={`${q.userId}-${q.submittedAt}-${idx}`}>
                            <td className="py-2.5 px-4 font-medium text-[#0A192F]">
                              {q.studentName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{q.courseCode}</td>
                            <td className="py-2.5 px-3 capitalize text-slate-600">
                              {q.source || 'portal'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0A192F] tabular-nums">
                              {q.percentage}%
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-500">
                              {q.submittedAt.slice(0, 10)}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                totalItems={data.quizSubmissions.length}
                page={quizPage}
                pageSize={20}
                onPageChange={setQuizPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: UPLOAD OFFICIAL STUDENT CERTIFICATES */}
      {activeSubTab === 'certificates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-200" />
              <div>
                <h2 className="font-display text-base font-semibold">
                  Upload Official Certificate
                </h2>
                <p className="text-xs text-blue-200">
                  Issue PDF or image certificates visible in the student&apos;s Progress &amp; Marks portal
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#0A192F]">Student</label>
                {data.students.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No registered students yet. Certificates can be issued once a student registers.
                  </p>
                ) : (
                  <>
                    <input
                      type="search"
                      value={certStudentFilter}
                      onChange={(e) => setCertStudentFilter(e.target.value)}
                      placeholder="Quick search student by name or ID..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-[#0A192F]"
                    />
                    <select
                      value={certStudentId}
                      onChange={(e) => setCertStudentId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                    >
                      {certFilteredStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.studentId})
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course</label>
                <select
                  value={certCourseId}
                  onChange={(e) => setCertCourseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                >
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                  Certificate Title
                </label>
                <input
                  type="text"
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  placeholder="Official Course Completion Certificate"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
              </div>

              <label
                className={`w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] ${
                  data.students.length === 0 ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                <Upload className="h-4 w-4" />
                <span>{certBusy ? 'Uploading Certificate...' : 'Upload Certificate (PDF / PNG / JPG)'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  disabled={certBusy || data.students.length === 0}
                  onChange={handleCertificateFileUpload}
                  className="sr-only"
                />
              </label>

              <form onSubmit={handleCertificateLink} className="pt-3 border-t border-slate-200 space-y-2">
                <label className="block text-xs font-semibold text-[#0A192F]">
                  Or Link Certificate URL (HTTPS)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={certLinkUrl}
                    onChange={(e) => setCertLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={certBusy || data.students.length === 0 || !certLinkUrl.trim()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#0A192F] px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Save Link</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4">
              <h2 className="font-display text-base font-semibold">
                Issued Certificates ({data.uploadedCertificates?.length || 0})
              </h2>
            </div>

            <div className="p-5 space-y-3">
              {(!data.uploadedCertificates || data.uploadedCertificates.length === 0) ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No certificates uploaded yet.
                </p>
              ) : (
                data.uploadedCertificates
                  .slice((certPage - 1) * 20, certPage * 20)
                  .map((cert) => (
                    <div
                      key={cert.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <span className="font-mono text-[11px] font-semibold text-[#193764]">
                          {cert.courseCode} · {cert.studentCode}
                        </span>
                        <h3 className="font-display text-sm font-bold text-[#0A192F]">
                          {cert.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {cert.studentName} ({cert.studentEmail}) · Issued by {cert.issuedBy} on{' '}
                          {cert.issuedAt.slice(0, 10)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={cert.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#0A192F] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-100"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>View</span>
                        </a>
                        <a
                          href={cert.fileUrl}
                          download={cert.fileName || `${cert.courseCode}_certificate`}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0A192F] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#112647]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCertificate(cert.id)}
                          aria-label="Delete certificate"
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
            <PaginationBar
              totalItems={data.uploadedCertificates?.length || 0}
              page={certPage}
              pageSize={20}
              onPageChange={setCertPage}
            />
          </div>
        </div>
      )}

      {/* TAB 6: UNIFIED TEACHER & STUDENT COMPLAINT BOX */}
      {activeSubTab === 'complaints' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold">
                Teacher &amp; Student Complaint Box
              </h2>
              <p className="text-xs text-blue-200">
                Review all teacher and student complaints, update status, and send official replies
              </p>
            </div>
            <div className="flex items-center gap-1 bg-white/10 p-1 rounded-lg self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: `All (${data.complaints.length})` },
                  {
                    id: 'teacher',
                    label: `Teachers (${data.complaints.filter((c) => c.senderRole === 'teacher').length})`,
                  },
                  {
                    id: 'student',
                    label: `Students (${data.complaints.filter((c) => c.senderRole !== 'teacher').length})`,
                  },
                ] as const
              ).map((filterOpt) => (
                <button
                  key={filterOpt.id}
                  type="button"
                  onClick={() => setComplaintRoleFilter(filterOpt.id)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                    complaintRoleFilter === filterOpt.id
                      ? 'bg-white text-[#0A192F]'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  {filterOpt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="p-5 space-y-4">
            {(() => {
              const visibleComplaints = data.complaints.filter((cmp) => {
                if (complaintRoleFilter === 'teacher') return cmp.senderRole === 'teacher';
                if (complaintRoleFilter === 'student') return cmp.senderRole !== 'teacher';
                return true;
              });
              if (visibleComplaints.length === 0) {
                return (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No teacher or student complaints received.
                  </p>
                );
              }
              return visibleComplaints.map((cmp) => {
                const isTeacherComplaint = cmp.senderRole === 'teacher';
                const draft = complaintDrafts[cmp.id] || {
                  status: cmp.status,
                  reply: cmp.adminReply || '',
                };
                return (
                  <div
                    key={cmp.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                              isTeacherComplaint
                                ? 'bg-[#0A192F] text-white'
                                : 'bg-blue-100 text-[#0A192F]'
                            }`}
                          >
                            {isTeacherComplaint ? 'Teacher' : 'Student'}
                          </span>
                          <p className="font-display text-sm font-bold text-[#0A192F]">
                            {cmp.studentName} ({cmp.studentCode}) — {cmp.subject}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {cmp.studentEmail} · {cmp.category}
                          {cmp.courseTitle ? ` · ${cmp.courseTitle}` : ''}
                        </p>
                      </div>
                      <span
                        className={`rounded px-2.5 py-0.5 text-xs font-semibold ${
                          cmp.status === 'Resolved'
                            ? 'bg-emerald-100 text-emerald-900'
                            : cmp.status === 'In Review'
                              ? 'bg-blue-100 text-[#0A192F]'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {cmp.status}
                      </span>
                    </div>

                    <p className="text-sm text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                      {cmp.message}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Status
                        </label>
                        <select
                          value={draft.status}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [cmp.id]: {
                                ...draft,
                                status: e.target.value as SupportComplaint['status'],
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0A192F]"
                        >
                          <option value="Open">Open</option>
                          <option value="In Review">In Review</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                          Admin Reply
                        </label>
                        <input
                          type="text"
                          value={draft.reply}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [cmp.id]: { ...draft, reply: e.target.value },
                            }))
                          }
                          placeholder={`Write reply visible to ${isTeacherComplaint ? 'teacher' : 'student'}...`}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0A192F]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={savingComplaintId === cmp.id}
                          onClick={() => void handleReplyComplaint(cmp)}
                          className="w-full rounded-lg bg-[#0A192F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                        >
                          {savingComplaintId === cmp.id ? 'Saving...' : 'Send Reply & Save'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* TAB 6: NOTICE BOARD & ADMIN SECURITY */}
      {activeSubTab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleCreateNotice}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="bg-[#0A192F] text-white px-5 py-4">
                <h2 className="font-display text-base font-semibold">Post Notice Board Update</h2>
              </div>
              <div className="p-5 space-y-3">
                <select
                  value={noticeType}
                  onChange={(e) => setNoticeType(e.target.value === 'link' ? 'link' : 'news')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                >
                  <option value="news">News &amp; Events</option>
                  <option value="link">Important Links</option>
                </select>
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Notice Title"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={noticeDetail}
                  onChange={(e) => setNoticeDetail(e.target.value)}
                  placeholder="Announcement details..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="w-full rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#112647]"
                >
                  {savingNotice ? 'Publishing...' : 'Publish Announcement'}
                </button>
              </div>
            </form>

            {/* Change Owner Admin Password */}
            <form
              onSubmit={handleUpdateAdminPassword}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-blue-200" />
                <h2 className="font-display text-sm font-semibold">Change Owner Admin Password</h2>
              </div>
              <div className="p-5 space-y-3">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="w-full rounded-lg border border-[#0A192F] bg-white px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                >
                  {updatingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4">
              <h2 className="font-display text-base font-semibold">Published Notices</h2>
            </div>
            <div className="p-5 space-y-3">
              {data.notices.map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-start justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono text-slate-500">{notice.publishedAt}</p>
                    <p className="text-sm font-semibold text-[#0A192F] mt-0.5">{notice.title}</p>
                    <p className="text-xs text-slate-600 mt-1">{notice.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteNotice(notice.id)}
                    aria-label="Delete notice"
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Paid Student Profile & Progress Drawer Modal */}
      {inspectedStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0A192F]/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-xl overflow-hidden shadow-2xl">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Student Profile &amp; Paid Course Summary
              </h3>
              <button
                type="button"
                onClick={() => setInspectedStudent(null)}
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center gap-4">
                <img
                  src={inspectedStudent.avatarUrl}
                  alt={inspectedStudent.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full object-cover border-2 border-[#0A192F]"
                />
                <div>
                  <h4 className="font-display text-lg font-bold text-[#0A192F]">
                    {inspectedStudent.name}
                  </h4>
                  <p className="text-xs font-mono text-slate-500">
                    {inspectedStudent.studentId} · {inspectedStudent.email}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{inspectedStudent.roleTitle}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
                <p>
                  <span className="font-semibold text-[#0A192F]">Education: </span>
                  {inspectedStudent.education || '—'}
                </p>
                <p>
                  <span className="font-semibold text-[#0A192F]">Phone: </span>
                  {inspectedStudent.phone || '—'}
                </p>
                <p>
                  <span className="font-semibold text-[#0A192F]">City: </span>
                  {inspectedStudent.city || '—'}
                </p>
                <p>
                  <span className="font-semibold text-[#0A192F]">Total Paid: </span>
                  PKR {inspectedStudent.totalPaidAmount.toLocaleString()}
                </p>
                <p>
                  <span className="font-semibold text-[#0A192F]">Avg Progress: </span>
                  {inspectedStudent.averageProgress}%
                </p>
                <p>
                  <span className="font-semibold text-[#0A192F]">Bio: </span>
                  {inspectedStudent.bio || '—'}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0A192F]">Enrolled Courses &amp; Marks</p>
                {data.enrollmentRows
                  .filter((r) => r.userId === inspectedStudent.id)
                  .map((r) => (
                    <div
                      key={r.courseId}
                      className="rounded-lg border border-slate-200 p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#0A192F]">
                          {r.courseCode} — {r.courseTitle}
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          Progress: {r.progressPercent}% · Weighted Marks:{' '}
                          {r.marks.weightedTotal !== null ? `${r.marks.weightedTotal}% (${r.marks.gradeLetter})` : 'Pending'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedStudent(null);
                          setActiveSubTab('marks');
                        }}
                        className="rounded bg-[#0A192F] px-3 py-1.5 text-white font-semibold"
                      >
                        Edit Marks
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Receipt Preview Modal */}
      {inspectedReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0A192F]/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold">
                  Payment Receipt · {inspectedReceipt.studentName}
                </h3>
                <p className="text-xs text-blue-200 font-mono">
                  {inspectedReceipt.method} · {inspectedReceipt.referenceNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedReceipt(null)}
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {inspectedReceipt.receiptDataUrl && (
                <img
                  src={inspectedReceipt.receiptDataUrl}
                  alt="Uploaded payment receipt"
                  className="w-full max-h-[60vh] object-contain rounded-lg border border-slate-200 bg-slate-50"
                />
              )}
              {inspectedReceipt.note && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  Note: {inspectedReceipt.note}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
