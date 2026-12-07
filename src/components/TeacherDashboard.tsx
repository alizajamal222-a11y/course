import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileText,
  GraduationCap,
  LifeBuoy,
  Link2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  UserCircle2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { academyApi } from '../lib/api';
import { downloadCsv } from '../lib/exportCsv';
import {
  createGoogleFormQuiz,
  fetchGoogleFormQuizResponses,
  getGoogleFormsAccessToken,
  getGoogleFormsUser,
  initGoogleWorkspaceAuth,
  signInWithGoogleForms,
  type GoogleFormQuestionDraft,
} from '../lib/googleForms';
import type {
  AssignmentSubmission,
  Course,
  Lesson,
  TeacherDashboardData,
  UserProfile,
} from '../types/academy';
import { BatchMarksRoster } from './BatchMarksRoster';
import { PaginationBar } from './PaginationBar';

interface TeacherDashboardProps {
  user: UserProfile;
  onCoursesOrProfileChanged: () => Promise<void>;
  onOpenFullProfile: () => void;
  onOpenSupport?: () => void;
}

type TeacherTab = 'courses' | 'students' | 'assignments' | 'quiz' | 'profile';

interface PortalQuizDraftQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const SUBMISSIONS_PAGE_SIZE = 20;
const QUIZ_SCORES_PAGE_SIZE = 20;

export function TeacherDashboard({
  user,
  onCoursesOrProfileChanged,
  onOpenFullProfile,
  onOpenSupport,
}: TeacherDashboardProps) {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TeacherTab>('courses');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Google Auth state (token kept strictly in memory via googleForms.ts)
  const [googleConnected, setGoogleConnected] = useState(Boolean(getGoogleFormsAccessToken()));
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    getGoogleFormsUser()?.email || null
  );
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  // Course update form
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editBatch, setEditBatch] = useState('');
  const [editHours, setEditHours] = useState('12');
  const [editWeeks, setEditWeeks] = useState('8');
  const [editTimeline, setEditTimeline] = useState('8 Weeks');
  const [savingCourseInfo, setSavingCourseInfo] = useState(false);

  // Per-Week / Module Video & Week Creation state
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [weekVideoTitle, setWeekVideoTitle] = useState('Lecture Video');
  const [weekVideoUrl, setWeekVideoUrl] = useState('');
  const [weekVideoBusy, setWeekVideoBusy] = useState(false);
  const [weekVideoProgress, setWeekVideoProgress] = useState<number | null>(null);
  const [newWeekTitle, setNewWeekTitle] = useState('');
  const [newWeekDesc, setNewWeekDesc] = useState('');
  const [addingWeek, setAddingWeek] = useState(false);

  // Add lesson & resource forms
  const [lessonModuleId, setLessonModuleId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<Lesson['type']>('lecture');
  const [lessonDuration, setLessonDuration] = useState('20');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonBody, setLessonBody] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);

  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState('Handout');
  const [resContent, setResContent] = useState('');
  const [savingRes, setSavingRes] = useState(false);

  // Create Assignment (+ PDF upload) + Paginated Grading Checker
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('2026-12-28');
  const [asgMaxMarks, setAsgMaxMarks] = useState('100');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgPdfUrl, setAsgPdfUrl] = useState('');
  const [asgPdfFileName, setAsgPdfFileName] = useState('');
  const [uploadingAsgPdf, setUploadingAsgPdf] = useState(false);
  const [creatingAsg, setCreatingAsg] = useState(false);

  const [submissionFilter, setSubmissionFilter] = useState<'all' | 'pending' | 'checked'>('all');
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionsPage, setSubmissionsPage] = useState(1);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [gradingSubId, setGradingSubId] = useState<string | null>(null);

  // Unified Single Quiz Mode ('portal' | 'google-form')
  const [quizMode, setQuizMode] = useState<'portal' | 'google-form'>('portal');
  const [portalQuizTitle, setPortalQuizTitle] = useState('');
  const [portalPassingScore, setPortalPassingScore] = useState('70');
  const [portalQuestions, setPortalQuestions] = useState<PortalQuizDraftQuestion[]>([
    { prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' },
  ]);
  const [savingPortalQuiz, setSavingPortalQuiz] = useState(false);

  // Google Form sub-mode ('create' | 'link') inside single Google Form panel
  const [googleFormAction, setGoogleFormAction] = useState<'create' | 'link'>('create');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<GoogleFormQuestionDraft[]>([
    { prompt: '', options: ['', '', '', ''], correctIndex: 0, points: 10 },
  ]);
  const [creatingGoogleForm, setCreatingGoogleForm] = useState(false);
  const [syncingResponses, setSyncingResponses] = useState(false);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);

  const [manualFormId, setManualFormId] = useState('');
  const [manualResponderUri, setManualResponderUri] = useState('');
  const [manualFormTitle, setManualFormTitle] = useState('');

  // Quiz Scores pagination & search
  const [quizSearch, setQuizSearch] = useState('');
  const [quizScoresPage, setQuizScoresPage] = useState(1);

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (gUser, token) => {
        setGoogleConnected(Boolean(token));
        setGoogleEmail(gUser.email || null);
      },
      () => {
        setGoogleConnected(Boolean(getGoogleFormsAccessToken()));
        setGoogleEmail(getGoogleFormsUser()?.email || null);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    academyApi
      .getTeacherDashboard()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        if (res.courses[0]) {
          setSelectedCourseId(res.courses[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Teacher Workspace.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCourse: Course | undefined =
    data?.courses.find((c) => c.id === selectedCourseId) || data?.courses[0];

  const activeModule =
    selectedCourse?.modules.find((m) => m.id === selectedModuleId) || selectedCourse?.modules[0];

  useEffect(() => {
    if (!selectedCourse) return;
    setEditTitle(selectedCourse.title);
    setEditSubtitle(selectedCourse.subtitle);
    setEditBatch(selectedCourse.batchName);
    setEditHours(String(selectedCourse.estimatedHours));
    setEditWeeks(String(selectedCourse.totalWeeks || 8));
    setEditTimeline(selectedCourse.timelineLabel || `${selectedCourse.totalWeeks || 8} Weeks`);
    const firstModId = selectedCourse.modules[0]?.id || '';
    setSelectedModuleId(firstModId);
    setLessonModuleId(firstModId);
    setFormTitle(`${selectedCourse.code} · Quiz Assessment`);
    setFormDescription(`Official course quiz for ${selectedCourse.title} (${selectedCourse.code}).`);
    setQuizMode(selectedCourse.googleFormQuiz ? 'google-form' : 'portal');
    setPortalQuizTitle(selectedCourse.quiz.title);
    setPortalPassingScore(String(selectedCourse.quiz.passingScore || 70));
    setPortalQuestions(
      selectedCourse.quiz.questions.length > 0
        ? selectedCourse.quiz.questions.map((q) => ({
            prompt: q.prompt,
            options: q.options.length >= 2 ? [...q.options] : [...q.options, ''],
            correctIndex: q.correctIndex,
            explanation: q.explanation || '',
          }))
        : [{ prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' }]
    );
  }, [selectedCourse?.id]);

  useEffect(() => {
    if (!activeModule) return;
    setWeekVideoTitle(activeModule.video?.title || `${activeModule.title} Lecture Video`);
  }, [activeModule?.id]);

  useEffect(() => {
    setSubmissionsPage(1);
  }, [submissionFilter, submissionSearch, selectedCourse?.id]);

  useEffect(() => {
    setQuizScoresPage(1);
  }, [quizSearch, selectedCourse?.id]);

  const filteredSubmissions = useMemo(() => {
    if (!data) return [];
    const q = submissionSearch.trim().toLowerCase();
    return data.assignmentSubmissions.filter((s) => {
      if (selectedCourse && s.courseId !== selectedCourse.id) return false;
      if (submissionFilter === 'pending' && s.marksObtained !== null) return false;
      if (submissionFilter === 'checked' && s.marksObtained === null) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.assignmentTitle.toLowerCase().includes(q)
      );
    });
  }, [data, selectedCourse?.id, submissionFilter, submissionSearch]);

  const pagedSubmissions = useMemo(
    () =>
      filteredSubmissions.slice(
        (submissionsPage - 1) * SUBMISSIONS_PAGE_SIZE,
        submissionsPage * SUBMISSIONS_PAGE_SIZE
      ),
    [filteredSubmissions, submissionsPage]
  );

  const filteredQuizScores = useMemo(() => {
    if (!data) return [];
    const q = quizSearch.trim().toLowerCase();
    return data.quizSubmissions.filter((r) => {
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.studentCode.toLowerCase().includes(q) ||
        r.courseCode.toLowerCase().includes(q)
      );
    });
  }, [data, quizSearch]);

  const pagedQuizScores = useMemo(
    () =>
      filteredQuizScores.slice(
        (quizScoresPage - 1) * QUIZ_SCORES_PAGE_SIZE,
        quizScoresPage * QUIZ_SCORES_PAGE_SIZE
      ),
    [filteredQuizScores, quizScoresPage]
  );

  async function handleGoogleConnect() {
    setConnectingGoogle(true);
    setError(null);
    try {
      const { user: gUser } = await signInWithGoogleForms();
      setGoogleConnected(true);
      setGoogleEmail(gUser.email || 'Connected');
      setFeedback(`Connected Google Forms as ${gUser.email || 'Instructor'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setConnectingGoogle(false);
    }
  }

  async function handleSaveCourseInfo(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    setSavingCourseInfo(true);
    setFeedback(null);
    setError(null);
    try {
      const weeksNum = Math.max(1, Math.min(52, Number(editWeeks) || 8));
      const res = await academyApi.teacherUpdateCourse(selectedCourse.id, {
        title: editTitle,
        subtitle: editSubtitle,
        batchName: editBatch,
        estimatedHours: Number(editHours) || 12,
        totalWeeks: weeksNum,
        timelineLabel: editTimeline.trim() || `${weeksNum} Weeks`,
      });
      if (res.dashboard) setData(res.dashboard);
      setFeedback(`Course details and timeline updated for ${res.course.code}: ${res.course.title}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update course.');
    } finally {
      setSavingCourseInfo(false);
    }
  }

  async function handleAddWeek(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !newWeekTitle.trim()) return;
    setAddingWeek(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await academyApi.addCourseModule(selectedCourse.id, {
        title: newWeekTitle.trim(),
        description: newWeekDesc.trim() || undefined,
      });
      if (res.dashboard) setData(res.dashboard);
      const addedMod = res.course.modules[res.course.modules.length - 1];
      if (addedMod) {
        setSelectedModuleId(addedMod.id);
        setLessonModuleId(addedMod.id);
      }
      setNewWeekTitle('');
      setNewWeekDesc('');
      setFeedback(`Added "${newWeekTitle.trim()}" to ${selectedCourse.code}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add course week.');
    } finally {
      setAddingWeek(false);
    }
  }

  async function handleWeekVideoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedCourse || !activeModule) return;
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
        selectedCourse.id,
        activeModule.id,
        file,
        weekVideoTitle || `${activeModule.title} Lecture Video`,
        (percent) => setWeekVideoProgress(percent)
      );
      const refreshed = await academyApi.getTeacherDashboard();
      setData(refreshed);
      setFeedback(`Video uploaded for ${activeModule.title} in ${selectedCourse.code}.`);
      await onCoursesOrProfileChanged();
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
    if (!selectedCourse || !activeModule || !weekVideoUrl.trim()) return;
    setWeekVideoBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await academyApi.linkModuleVideo(
        selectedCourse.id,
        activeModule.id,
        weekVideoTitle || `${activeModule.title} Lecture Video`,
        weekVideoUrl.trim()
      );
      const refreshed = await academyApi.getTeacherDashboard();
      setData(refreshed);
      setWeekVideoUrl('');
      setFeedback(`Video link saved for ${activeModule.title} in ${selectedCourse.code}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save video link.');
    } finally {
      setWeekVideoBusy(false);
    }
  }

  async function handleRemoveWeekVideo() {
    if (!selectedCourse || !activeModule) return;
    setWeekVideoBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await academyApi.removeModuleVideo(selectedCourse.id, activeModule.id);
      const refreshed = await academyApi.getTeacherDashboard();
      setData(refreshed);
      setFeedback(`Video removed from ${activeModule.title} (${selectedCourse.code}).`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove lecture video.');
    } finally {
      setWeekVideoBusy(false);
    }
  }

  async function handleAddLesson(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    setSavingLesson(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.teacherAddLesson(selectedCourse.id, {
        moduleId: lessonModuleId || activeModule?.id,
        title: lessonTitle,
        type: lessonType,
        durationMinutes: Number(lessonDuration) || 20,
        summary: lessonSummary || lessonTitle,
        body: lessonBody || lessonSummary || lessonTitle,
      });
      if (res.dashboard) setData(res.dashboard);
      setLessonTitle('');
      setLessonSummary('');
      setLessonBody('');
      setFeedback(`Lesson uploaded to ${res.course.code}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add lesson.');
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleAddResource(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    setSavingRes(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.teacherAddResource(selectedCourse.id, {
        title: resTitle,
        fileType: resType,
        description: resTitle,
        content: resContent,
      });
      if (res.dashboard) setData(res.dashboard);
      setResTitle('');
      setResContent('');
      setFeedback(`Downloadable study material added to ${res.course.code}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add resource.');
    } finally {
      setSavingRes(false);
    }
  }

  async function handleUploadAssignmentPdf(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedCourse) return;
    setError(null);
    setFeedback(null);
    const isPdf =
      file.name.toLowerCase().endsWith('.pdf') ||
      ['application/pdf', 'application/x-pdf', 'application/octet-stream'].includes(file.type);
    if (!isPdf) {
      setError('Please choose a valid PDF document (.pdf).');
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
      const res = await academyApi.uploadAssignmentPdf(selectedCourse.id, file);
      setAsgPdfUrl(res.fileUrl);
      setAsgPdfFileName(res.fileName);
      setFeedback(`Attached PDF "${res.fileName}". Click Publish Assignment to post.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload assignment PDF.');
    } finally {
      setUploadingAsgPdf(false);
      e.target.value = '';
    }
  }

  async function handleCreateAssignment(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    if (!asgPdfUrl && asgInstructions.trim().length < 3) {
      setError('Please upload an Assignment PDF or enter written instructions.');
      return;
    }
    setCreatingAsg(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.teacherCreateAssignment(selectedCourse.id, {
        title: asgTitle,
        dueDate: asgDueDate,
        maxMarks: Number(asgMaxMarks) || 100,
        instructions: asgInstructions.trim() || undefined,
        pdfUrl: asgPdfUrl || undefined,
        pdfFileName: asgPdfFileName || undefined,
      });
      if (res.dashboard) setData(res.dashboard);
      setAsgTitle('');
      setAsgInstructions('');
      setAsgPdfUrl('');
      setAsgPdfFileName('');
      setFeedback(`Assignment "${res.assignment.title}" published for students.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create assignment.');
    } finally {
      setCreatingAsg(false);
    }
  }

  async function handleGradeSubmission(sub: AssignmentSubmission) {
    const draft = gradeInputs[sub.id];
    const marksNum = Number(draft?.marks ?? sub.marksObtained ?? '');
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      setError('Enter valid numeric marks for the assignment.');
      return;
    }
    setGradingSubId(sub.id);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.teacherGradeAssignment(sub.id, {
        marksObtained: marksNum,
        teacherFeedback: draft?.feedback ?? sub.teacherFeedback ?? '',
      });
      if (res.dashboard) setData(res.dashboard);
      setFeedback(
        `Saved ${marksNum}/${sub.maxMarks} for ${sub.studentName}. Student assignment marks and progress updated automatically.`
      );
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save assignment marks.');
    } finally {
      setGradingSubId(null);
    }
  }

  async function handleSavePortalQuiz(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    const valid = portalQuestions
      .map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: q.correctIndex,
        explanation: q.explanation.trim() || undefined,
      }))
      .filter((q) => q.prompt.length >= 3 && q.options.length >= 2)
      .map((q) => ({
        ...q,
        correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex)),
      }));

    if (valid.length === 0) {
      setError('Enter at least 1 complete question with 2+ options.');
      return;
    }

    setSavingPortalQuiz(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await academyApi.saveCourseQuiz(selectedCourse.id, {
        title: portalQuizTitle.trim() || `${selectedCourse.code} Quiz`,
        passingScore: Number(portalPassingScore) || 70,
        questions: valid,
      });
      if (res.dashboard) setData(res.dashboard);
      setFeedback(`Saved active course quiz for ${selectedCourse.code} (${valid.length} question(s)).`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save course quiz.');
    } finally {
      setSavingPortalQuiz(false);
    }
  }

  async function handleCreateGoogleFormQuiz(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    const token = getGoogleFormsAccessToken();
    if (!token) {
      setError('Please sign in with Google first to create a Google Form quiz.');
      return;
    }
    const validQuestions = draftQuestions.filter(
      (q) => q.prompt.trim().length > 2 && q.options.filter((o) => o.trim()).length >= 2
    );
    if (validQuestions.length === 0) {
      setError('Add at least one complete quiz question with 2+ options.');
      return;
    }

    setCreatingGoogleForm(true);
    setFeedback(null);
    setError(null);
    try {
      const created = await createGoogleFormQuiz({
        accessToken: token,
        title: formTitle || `${selectedCourse.code} Quiz`,
        description: formDescription || selectedCourse.subtitle,
        questions: validQuestions,
      });

      const saved = await academyApi.saveGoogleFormQuiz(selectedCourse.id, {
        formId: created.formId,
        title: created.title,
        responderUri: created.responderUri,
        maxScore: created.maxScore,
      });
      if (saved.dashboard) setData(saved.dashboard);
      setFeedback(
        `Google Form Quiz "${created.title}" created and set as the active quiz for ${selectedCourse.code}.`
      );
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Google Form quiz.');
    } finally {
      setCreatingGoogleForm(false);
    }
  }

  async function handleManualLinkGoogleForm(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    setError(null);
    setFeedback(null);
    try {
      const cleanId = manualFormId.trim();
      const responder =
        manualResponderUri.trim() ||
        `https://docs.google.com/forms/d/${encodeURIComponent(cleanId)}/viewform`;
      const res = await academyApi.saveGoogleFormQuiz(selectedCourse.id, {
        formId: cleanId,
        title: manualFormTitle.trim() || `${selectedCourse.code} Google Form Quiz`,
        responderUri: responder,
        maxScore: 100,
      });
      if (res.dashboard) setData(res.dashboard);
      setManualFormId('');
      setManualResponderUri('');
      setManualFormTitle('');
      setFeedback(`Linked Google Form (${cleanId}) as the active quiz for ${selectedCourse.code}.`);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link Google Form.');
    }
  }

  async function executeGoogleFormMarksSync() {
    if (!selectedCourse?.googleFormQuiz) return;
    const token = getGoogleFormsAccessToken();
    if (!token) {
      setError('Please sign in with Google first to read student quiz responses.');
      setConfirmSyncOpen(false);
      return;
    }
    setSyncingResponses(true);
    setFeedback(null);
    setError(null);
    try {
      const fetched = await fetchGoogleFormQuizResponses({
        accessToken: token,
        formId: selectedCourse.googleFormQuiz.formId,
      });
      if (fetched.responses.length === 0) {
        setFeedback('No student responses found on this Google Form yet.');
        setConfirmSyncOpen(false);
        setSyncingResponses(false);
        return;
      }

      const res = await academyApi.syncGoogleFormMarks(selectedCourse.id, fetched.responses);
      if (res.dashboard) setData(res.dashboard);
      const unmatchedMsg =
        res.unmatchedEmails.length > 0
          ? ` Unmatched emails: ${res.unmatchedEmails.join(', ')}.`
          : '';
      setFeedback(
        `Synced ${res.syncedCount} student quiz score(s) from Google Forms into automatic marks and progress!${unmatchedMsg}`
      );
      setConfirmSyncOpen(false);
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync Google Form responses.');
      setConfirmSyncOpen(false);
    } finally {
      setSyncingResponses(false);
    }
  }

  async function handleTeacherBulkMarks(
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
    setError(null);
    setFeedback(null);
    try {
      const res = await academyApi.teacherBulkMarks(items);
      setData(res.dashboard);
      setFeedback(
        `Updated marks and auto-progress for ${res.updatedCount} student enrollment(s).`
      );
      await onCoursesOrProfileChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student marks.');
      throw err;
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
        {error || 'Unable to load Teacher Portal.'}
      </div>
    );
  }

  const pendingAssignmentsCount = data.assignmentSubmissions.filter(
    (s) => s.marksObtained === null
  ).length;

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Al-Kawthar University PDC · Faculty &amp; Teacher Workspace
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
            Teacher Course &amp; Assessment Portal
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                { id: 'courses', label: 'Courses & Weeks', icon: BookOpen },
                {
                  id: 'students',
                  label: `Students & Marks (${data.enrollmentRows.length})`,
                  icon: Users,
                },
                {
                  id: 'assignments',
                  label: `Assignments (${pendingAssignmentsCount} Pending)`,
                  icon: FileCheck2,
                },
                { id: 'quiz', label: 'Quiz', icon: ClipboardCheck },
                { id: 'profile', label: 'Teacher Profile', icon: UserCircle2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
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
          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0A192F] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 whitespace-nowrap"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              <span>Complaint Box</span>
            </button>
          )}
        </div>
      </div>

      {/* Course Selector Bar */}
      {data.courses.length > 0 && activeTab !== 'profile' && activeTab !== 'students' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0A192F]">Active Teaching Course</p>
            <p className="text-xs text-slate-500">
              Select which of your assigned courses to update or assess
            </p>
          </div>
          <select
            value={selectedCourse?.id || ''}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0A192F]"
          >
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>
      )}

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

      {/* TAB 1: UPDATE COURSES, LESSONS & RESOURCES */}
      {activeTab === 'courses' && selectedCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveCourseInfo}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="bg-[#0A192F] text-white px-5 py-4">
              <h2 className="font-display text-base font-semibold">
                Update Course Overview ({selectedCourse.code})
              </h2>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                  Course Overview / Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={editSubtitle}
                  onChange={(e) => setEditSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">Batch / Term</label>
                  <input
                    type="text"
                    value={editBatch}
                    onChange={(e) => setEditBatch(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">Estimated Hours</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={editHours}
                    onChange={(e) => setEditHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">Duration (Weeks)</label>
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={editWeeks}
                    onChange={(e) => setEditWeeks(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">Course Timeline</label>
                  <input
                    type="text"
                    value={editTimeline}
                    onChange={(e) => setEditTimeline(e.target.value)}
                    placeholder="e.g. 8 Weeks or 3 Months"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingCourseInfo}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingCourseInfo ? 'Saving...' : 'Update Course & Timeline'}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Video className="h-4 w-4 text-blue-200" />
                  <h2 className="font-display text-sm font-semibold">
                    Course Weeks &amp; Lecture Video ({selectedCourse.code})
                  </h2>
                </div>
                {activeModule?.video && (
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
              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Select Week / Module
                  </label>
                  <select
                    value={activeModule?.id || ''}
                    onChange={(e) => setSelectedModuleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A192F]"
                  >
                    {selectedCourse.modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                {activeModule?.video ? (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    Active Video ({activeModule.title}):{' '}
                    <span className="font-semibold">{activeModule.video.title}</span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    No video uploaded for {activeModule?.title || 'this week'} yet.
                  </p>
                )}

                <input
                  type="text"
                  value={weekVideoTitle}
                  onChange={(e) => setWeekVideoTitle(e.target.value)}
                  placeholder="Lecture video title"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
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
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-[#0A192F]"
                  />
                  <button
                    type="submit"
                    disabled={weekVideoBusy || !weekVideoUrl.trim()}
                    className="rounded-lg border border-[#0A192F] px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 disabled:opacity-50"
                  >
                    Save Link
                  </button>
                </form>

                <form onSubmit={handleAddWeek} className="pt-3 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-bold text-[#0A192F]">Add New Week / Module</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={newWeekTitle}
                      onChange={(e) => setNewWeekTitle(e.target.value)}
                      placeholder={`e.g. Week ${selectedCourse.modules.length + 1} · Topic`}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-[#0A192F]"
                    />
                    <button
                      type="submit"
                      disabled={addingWeek || !newWeekTitle.trim()}
                      className="rounded-lg bg-[#0A192F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60 whitespace-nowrap"
                    >
                      {addingWeek ? 'Adding...' : 'Add Week'}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <form
              onSubmit={handleAddLesson}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="bg-[#0A192F] text-white px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold">Add Lesson / Lecture</h2>
              </div>
              <div className="p-5 space-y-3">
                <select
                  value={lessonModuleId || activeModule?.id || ''}
                  onChange={(e) => setLessonModuleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A192F]"
                >
                  {selectedCourse.modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      Target: {m.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="Lesson title (e.g. Content Calendar Planning)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={lessonType}
                    onChange={(e) => setLessonType(e.target.value as Lesson['type'])}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A192F]"
                  >
                    <option value="lecture">Lecture</option>
                    <option value="reading">Reading</option>
                    <option value="lab">Lab</option>
                  </select>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={lessonDuration}
                    onChange={(e) => setLessonDuration(e.target.value)}
                    placeholder="Minutes"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-[#0A192F]"
                  />
                </div>
                <input
                  type="text"
                  value={lessonSummary}
                  onChange={(e) => setLessonSummary(e.target.value)}
                  placeholder="Key takeaway summary..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
                <textarea
                  rows={2}
                  value={lessonBody}
                  onChange={(e) => setLessonBody(e.target.value)}
                  placeholder="Full reading notes..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
                <button
                  type="submit"
                  disabled={savingLesson}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{savingLesson ? 'Adding...' : 'Publish Lesson'}</span>
                </button>
              </div>
            </form>

            <form
              onSubmit={handleAddResource}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="bg-[#0A192F] text-white px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold">Upload Study Handout / Material</h2>
              </div>
              <div className="p-5 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={resTitle}
                    onChange={(e) => setResTitle(e.target.value)}
                    placeholder="Handout title"
                    className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                  <input
                    type="text"
                    value={resType}
                    onChange={(e) => setResType(e.target.value)}
                    placeholder="Guide"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={resContent}
                  onChange={(e) => setResContent(e.target.value)}
                  placeholder="Downloadable handout notes or checklist..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
                <button
                  type="submit"
                  disabled={savingRes}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>{savingRes ? 'Uploading...' : 'Add to Downloads'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: SCALABLE 50-80 STUDENT BATCH MARKS ROSTER */}
      {activeTab === 'students' && (
        <BatchMarksRoster
          rows={data.enrollmentRows}
          courses={data.courses}
          title="Assigned Students & Batch Marks Roster"
          subtitle="Search, filter by course, grade up to 20 students per page, export CSV, and save all changes together."
          onSaveBulk={handleTeacherBulkMarks}
        />
      )}

      {/* TAB 3: ASSIGNMENTS (PDF UPLOAD + PAGINATED SUBMISSIONS) */}
      {activeTab === 'assignments' && selectedCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Post Assignment (+ PDF) + Published List */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleCreateAssignment}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="bg-[#0A192F] text-white px-5 py-4">
                <h2 className="font-display text-base font-semibold">Post Assignment</h2>
                <p className="text-xs text-blue-200">For {selectedCourse.code}</p>
              </div>
              <div className="p-5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Assignment Title
                  </label>
                  <input
                    type="text"
                    required
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder="e.g. Week 03 Case Study"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Due Date</label>
                    <input
                      type="date"
                      value={asgDueDate}
                      onChange={(e) => setAsgDueDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">Max Marks</label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={asgMaxMarks}
                      onChange={(e) => setAsgMaxMarks(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-[#0A192F]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Assignment Brief PDF
                  </label>
                  <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#0A192F] bg-[#F2F6FC] px-3 py-2.5 text-xs font-semibold text-[#0A192F] hover:bg-blue-50 cursor-pointer">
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
                      onChange={handleUploadAssignmentPdf}
                      className="sr-only"
                    />
                  </label>
                  {asgPdfUrl && (
                    <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 flex items-center justify-between gap-2 text-xs">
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
                        aria-label="Remove attached PDF"
                        className="text-slate-500 hover:text-red-700 shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Written Instructions{' '}
                    <span className="font-normal text-slate-400">
                      {asgPdfUrl ? '(Optional when PDF attached)' : '(Required if no PDF)'}
                    </span>
                  </label>
                  <textarea
                    rows={3}
                    value={asgInstructions}
                    onChange={(e) => setAsgInstructions(e.target.value)}
                    placeholder="Describe deliverable requirements..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingAsg || uploadingAsgPdf}
                  className="w-full rounded-lg bg-[#0A192F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                >
                  {creatingAsg ? 'Publishing...' : 'Publish Assignment'}
                </button>
              </div>
            </form>

            {/* Published Assignments List */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-[#0A192F] text-white px-5 py-3">
                <h3 className="font-display text-sm font-semibold">
                  Published Assignments ({selectedCourse.assignments?.length || 0})
                </h3>
              </div>
              <div className="p-4 space-y-2.5">
                {(!selectedCourse.assignments || selectedCourse.assignments.length === 0) ? (
                  <p className="text-xs text-slate-500">No assignments posted yet.</p>
                ) : (
                  selectedCourse.assignments.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[#0A192F]">{a.title}</p>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {a.maxMarks} marks
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">Due: {a.dueDate}</p>
                      {a.pdfUrl && (
                        <a
                          href={a.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#0A192F] underline"
                        >
                          <FileText className="h-3 w-3" />
                          <span>View PDF ({a.pdfFileName || 'Brief'})</span>
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Paginated Student Submissions Checker */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Student Submissions Checker ({filteredSubmissions.length})
                </h2>
                <p className="text-xs text-blue-200">
                  Grading automatically updates the student&apos;s marks and progress
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={submissionSearch}
                    onChange={(e) => setSubmissionSearch(e.target.value)}
                    placeholder="Search student..."
                    className="rounded-md bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#0A192F] w-40"
                  />
                </div>
                <select
                  value={submissionFilter}
                  onChange={(e) =>
                    setSubmissionFilter(e.target.value as 'all' | 'pending' | 'checked')
                  }
                  className="rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A192F]"
                >
                  <option value="all">All</option>
                  <option value="pending">Needs Checking</option>
                  <option value="checked">Checked</option>
                </select>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {pagedSubmissions.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No student assignment submissions match this filter.
                </p>
              ) : (
                pagedSubmissions.map((sub) => {
                  const draft = gradeInputs[sub.id] || {
                    marks: sub.marksObtained !== null ? String(sub.marksObtained) : '',
                    feedback: sub.teacherFeedback || '',
                  };
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs text-slate-500">{sub.courseCode}</span>
                          <h3 className="font-display text-sm font-bold text-[#0A192F]">
                            {sub.studentName} ({sub.studentCode}) — {sub.assignmentTitle}
                          </h3>
                        </div>
                        <span
                          className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                            sub.marksObtained !== null
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {sub.marksObtained !== null
                            ? `Checked: ${sub.marksObtained}/${sub.maxMarks}`
                            : 'Needs Checking'}
                        </span>
                      </div>

                      <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs sm:text-sm text-slate-700 space-y-2">
                        <p>{sub.submissionText}</p>
                        {sub.attachmentUrl && (
                          <a
                            href={sub.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#0A192F] bg-[#F2F6FC] px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-blue-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>
                              Open Student File ({sub.attachmentFileName || 'Submission PDF'})
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                            Marks (0–{sub.maxMarks})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={sub.maxMarks}
                            value={draft.marks}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...draft, marks: e.target.value },
                              }))
                            }
                            placeholder="e.g. 90"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-[#0A192F]"
                          />
                        </div>
                        <div className="sm:col-span-6">
                          <label className="block text-[11px] font-semibold text-[#0A192F] mb-1">
                            Teacher Feedback
                          </label>
                          <input
                            type="text"
                            value={draft.feedback}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...draft, feedback: e.target.value },
                              }))
                            }
                            placeholder="Well structured submission..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0A192F]"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="button"
                            disabled={gradingSubId === sub.id}
                            onClick={() => void handleGradeSubmission(sub)}
                            className="w-full rounded-lg bg-[#0A192F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                          >
                            {gradingSubId === sub.id ? 'Saving...' : 'Save Grade'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <PaginationBar
              totalItems={filteredSubmissions.length}
              page={submissionsPage}
              pageSize={SUBMISSIONS_PAGE_SIZE}
              onPageChange={setSubmissionsPage}
            />
          </div>
        </div>
      )}

      {/* TAB 4: UNIFIED SINGLE QUIZ PER COURSE (PORTAL QUIZ OR GOOGLE FORM) */}
      {activeTab === 'quiz' && selectedCourse && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Course Quiz ({selectedCourse.code})
                </h2>
                <p className="text-xs text-blue-200">
                  Choose one active quiz format for students: either the built-in Portal Quiz or a Google Form Quiz.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 bg-white/10 p-1 rounded-lg self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setQuizMode('portal')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                    quizMode === 'portal'
                      ? 'bg-white text-[#0A192F]'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  Portal Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setQuizMode('google-form')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                    quizMode === 'google-form'
                      ? 'bg-white text-[#0A192F]'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  Google Form Quiz
                </button>
              </div>
            </div>

            {quizMode === 'portal' ? (
              <form onSubmit={handleSavePortalQuiz} className="p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                      Quiz Title
                    </label>
                    <input
                      type="text"
                      required
                      value={portalQuizTitle}
                      onChange={(e) => setPortalQuizTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                      Passing Score (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={portalPassingScore}
                      onChange={(e) => setPortalPassingScore(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#0A192F]"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  {portalQuestions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0A192F]">
                          Question {qIdx + 1}
                        </span>
                        {portalQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPortalQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            className="p-1 text-slate-400 hover:text-red-700"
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
                          const next = [...portalQuestions];
                          next[qIdx] = { ...q, prompt: e.target.value };
                          setPortalQuestions(next);
                        }}
                        placeholder="Enter question prompt..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`portal-correct-${qIdx}`}
                              checked={q.correctIndex === oIdx}
                              onChange={() => {
                                const next = [...portalQuestions];
                                next[qIdx] = { ...q, correctIndex: oIdx };
                                setPortalQuestions(next);
                              }}
                              title="Mark as correct option"
                              className="accent-[#0A192F]"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...portalQuestions];
                                const opts = [...q.options];
                                opts[oIdx] = e.target.value;
                                next[qIdx] = { ...q, options: opts };
                                setPortalQuestions(next);
                              }}
                              placeholder={`Option ${oIdx + 1}${oIdx < 2 ? ' *' : ''}`}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0A192F]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPortalQuestions((prev) => [
                        ...prev,
                        { prompt: '', options: ['', '', ''], correctIndex: 0, explanation: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Question</span>
                  </button>

                  <button
                    type="submit"
                    disabled={savingPortalQuiz}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingPortalQuiz ? 'Saving Quiz...' : 'Save Active Course Quiz'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5 space-y-5">
                {/* Google Connection Row */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#0A192F]">
                      {googleConnected
                        ? `Google Forms Connected (${googleEmail})`
                        : 'Connect Google Account to create forms & sync student scores'}
                    </p>
                  </div>
                  {!googleConnected ? (
                    <button
                      type="button"
                      disabled={connectingGoogle}
                      onClick={handleGoogleConnect}
                      className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0"
                    >
                      <span>{connectingGoogle ? 'Connecting...' : 'Sign in with Google'}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Connected</span>
                    </span>
                  )}
                </div>

                {/* Active Linked Google Form */}
                {selectedCourse.googleFormQuiz && (
                  <div className="bg-[#F2F6FC] border-2 border-[#0A192F] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#193764]">
                        Active Google Form Quiz
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0A192F]">
                        {selectedCourse.googleFormQuiz.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 font-mono">
                        Form ID: {selectedCourse.googleFormQuiz.formId}
                        {selectedCourse.googleFormQuiz.lastSyncedAt
                          ? ` · Last Synced: ${selectedCourse.googleFormQuiz.lastSyncedAt.slice(0, 10)}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={selectedCourse.googleFormQuiz.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0A192F] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                      >
                        <span>Open Form</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setConfirmSyncOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Sync Marks from Google Form</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Switch between Creating new Google Form or Linking an existing one */}
                <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                  <button
                    type="button"
                    onClick={() => setGoogleFormAction('create')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                      googleFormAction === 'create'
                        ? 'bg-[#0A192F] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Create New Google Form
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoogleFormAction('link')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                      googleFormAction === 'link'
                        ? 'bg-[#0A192F] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Link Existing Form URL / ID
                  </button>
                </div>

                {googleFormAction === 'create' ? (
                  <form onSubmit={handleCreateGoogleFormQuiz} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                          Google Form Title
                        </label>
                        <input
                          type="text"
                          required
                          value={formTitle}
                          onChange={(e) => setFormTitle(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                          Instructions
                        </label>
                        <input
                          type="text"
                          value={formDescription}
                          onChange={(e) => setFormDescription(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {draftQuestions.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0A192F]">
                              Question {qIdx + 1}
                            </span>
                            <div className="flex items-center gap-2">
                              <label className="text-[11px] text-slate-600">
                                Points:
                                <input
                                  type="number"
                                  min={1}
                                  max={100}
                                  value={q.points}
                                  onChange={(e) => {
                                    const next = [...draftQuestions];
                                    next[qIdx] = { ...q, points: Number(e.target.value) || 10 };
                                    setDraftQuestions(next);
                                  }}
                                  className="ml-1.5 w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                                />
                              </label>
                              {draftQuestions.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            required
                            value={q.prompt}
                            onChange={(e) => {
                              const next = [...draftQuestions];
                              next[qIdx] = { ...q, prompt: e.target.value };
                              setDraftQuestions(next);
                            }}
                            placeholder="Enter quiz question..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`gf-correct-${qIdx}`}
                                  checked={q.correctIndex === oIdx}
                                  onChange={() => {
                                    const next = [...draftQuestions];
                                    next[qIdx] = { ...q, correctIndex: oIdx };
                                    setDraftQuestions(next);
                                  }}
                                  title="Mark as correct answer"
                                  className="accent-[#0A192F]"
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const next = [...draftQuestions];
                                    const opts = [...q.options];
                                    opts[oIdx] = e.target.value;
                                    next[qIdx] = { ...q, options: opts };
                                    setDraftQuestions(next);
                                  }}
                                  placeholder={`Option ${oIdx + 1}`}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0A192F]"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftQuestions((prev) => [
                            ...prev,
                            { prompt: '', options: ['', '', '', ''], correctIndex: 0, points: 10 },
                          ])
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Question</span>
                      </button>

                      <button
                        type="submit"
                        disabled={creatingGoogleForm}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                      >
                        <span>
                          {creatingGoogleForm
                            ? 'Creating Google Form...'
                            : 'Create & Set Active Google Form'}
                        </span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleManualLinkGoogleForm} className="space-y-3 max-w-lg">
                    <input
                      type="text"
                      required
                      value={manualFormId}
                      onChange={(e) => setManualFormId(e.target.value)}
                      placeholder="Google Form ID (from URL)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-[#0A192F]"
                    />
                    <input
                      type="text"
                      value={manualFormTitle}
                      onChange={(e) => setManualFormTitle(e.target.value)}
                      placeholder="Quiz Title"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                    />
                    <input
                      type="url"
                      value={manualResponderUri}
                      onChange={(e) => setManualResponderUri(e.target.value)}
                      placeholder="https://docs.google.com/forms/d/.../viewform"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Set Active Google Form</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {confirmSyncOpen && selectedCourse.googleFormQuiz && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-[#0A192F]/60 flex items-center justify-center p-4"
            >
              <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
                <h3 className="font-display text-base font-bold text-[#0A192F]">
                  Confirm Automatic Marks Sync
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Import responses from &ldquo;{selectedCourse.googleFormQuiz.title}&rdquo; and automatically update quiz marks and course progress for matching students in {selectedCourse.code}?
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSyncOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0A192F]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={syncingResponses}
                    onClick={() => void executeGoogleFormMarksSync()}
                    className="rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
                  >
                    {syncingResponses ? 'Syncing Responses...' : 'Confirm & Sync Marks'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Paginated Student Quiz Scores Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display text-sm font-semibold">
                Student Quiz Scores ({filteredQuizScores.length})
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={quizSearch}
                    onChange={(e) => setQuizSearch(e.target.value)}
                    placeholder="Filter student..."
                    className="rounded-md bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#0A192F] w-44"
                  />
                </div>
                <button
                  type="button"
                  disabled={filteredQuizScores.length === 0}
                  onClick={() =>
                    downloadCsv(
                      `quiz_scores_${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Student ID', 'Student Name', 'Course', 'Source', 'Percentage', 'Date'],
                      filteredQuizScores.map((r) => [
                        r.studentCode,
                        r.studentName,
                        r.courseCode,
                        r.source || 'portal',
                        r.percentage,
                        r.submittedAt.slice(0, 10),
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
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-3">Course</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3 text-right">Score</th>
                    <th className="py-2.5 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedQuizScores.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No quiz attempts synced or submitted yet.
                      </td>
                    </tr>
                  ) : (
                    pagedQuizScores.map((row, idx) => (
                      <tr key={`${row.userId}-${row.submittedAt}-${idx}`}>
                        <td className="py-2.5 px-4 font-medium text-[#0A192F]">
                          {row.studentName} ({row.studentCode})
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{row.courseCode}</td>
                        <td className="py-2.5 px-3 capitalize text-slate-600">
                          {row.source || 'portal'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0A192F] tabular-nums">
                          {row.percentage}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-500">
                          {row.submittedAt.slice(0, 10)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filteredQuizScores.length}
              page={quizScoresPage}
              pageSize={QUIZ_SCORES_PAGE_SIZE}
              onPageChange={setQuizScoresPage}
            />
          </div>
        </div>
      )}

      {/* TAB 5: TEACHER PUBLIC PROFILE PREVIEW */}
      {activeTab === 'profile' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5">
          <div className="flex items-start gap-4">
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full object-cover border-2 border-[#0A192F] shrink-0"
            />
            <div>
              <h2 className="font-display text-xl font-bold text-[#0A192F]">{user.name}</h2>
              <p className="text-sm text-[#193764] font-medium">
                {user.teacherQualification || user.education || 'Faculty Instructor'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{user.email}</p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs sm:text-sm">
            <p>
              <span className="font-semibold text-[#0A192F]">Specialization: </span>
              {user.teacherSpecialization || 'Not set'}
            </p>
            <p>
              <span className="font-semibold text-[#0A192F]">Office Hours: </span>
              {user.teacherOfficeHours || 'Not set'}
            </p>
            <p>
              <span className="font-semibold text-[#0A192F]">Contact Phone (Admin Visible): </span>
              {user.teacherPhone || 'Not set'}
            </p>
            <p className="pt-1 text-slate-700">
              {user.teacherBio || 'Add a biography in your profile so students learn about your background.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenFullProfile}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#112647]"
          >
            <GraduationCap className="h-4 w-4" />
            <span>Edit Teacher Photo &amp; Faculty Profile</span>
          </button>
        </div>
      )}
    </div>
  );
}
