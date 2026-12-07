import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Link2,
  MessageSquare,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { academyApi } from '../lib/api';
import type {
  CourseWithProgress,
  Lesson,
  ProgressSummary,
  QuizAttempt,
  UserRole,
} from '../types/academy';

interface CourseWorkspaceProps {
  course: CourseWithProgress;
  userRole: UserRole;
  onBack: () => void;
  onToggleLesson: (courseId: string, lessonId: string, completed: boolean, minutes?: number) => Promise<void>;
  onQuizSubmitted: (courses: CourseWithProgress[], summary: ProgressSummary) => void;
  onCoursesUpdated: (courses: CourseWithProgress[]) => void;
  onAskTutor: (courseId: string, lessonId?: string) => void;
}

type CourseTab = 'modules' | 'assignments' | 'quizzes' | 'downloads';

function getEmbeddableVideoUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.replace('/', '');
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean).pop();
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
    if (parsed.hostname.includes('drive.google.com') && parsed.pathname.includes('/file/d/')) {
      const id = parsed.pathname.split('/file/d/')[1]?.split('/')[0];
      if (id) return `https://drive.google.com/file/d/${id}/preview`;
    }
  } catch {
    return null;
  }
  return null;
}

export function CourseWorkspace({
  course,
  userRole,
  onBack,
  onToggleLesson,
  onQuizSubmitted,
  onCoursesUpdated,
  onAskTutor,
}: CourseWorkspaceProps) {
  const canManageCourse = userRole === 'admin' || userRole === 'teacher';
  const allLessons = useMemo(
    () => course.modules.flatMap((m) => m.lessons),
    [course.modules]
  );

  const [activeTab, setActiveTab] = useState<CourseTab>('modules');
  const [selectedModuleId, setSelectedModuleId] = useState<string>(course.modules[0]?.id || '');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    if (course.modules[0]) init[course.modules[0].id] = true;
    return init;
  });

  const [activeLessonId, setActiveLessonId] = useState<string>(
    course.lastAccessedLessonId || allLessons[0]?.id || ''
  );
  const [togglingLesson, setTogglingLesson] = useState(false);

  const selectedModule = useMemo(
    () => course.modules.find((m) => m.id === selectedModuleId) || course.modules[0],
    [course.modules, selectedModuleId]
  );

  // Per-week video controls (for Admin & Teacher)
  const [videoTitle, setVideoTitle] = useState(
    selectedModule?.video?.title || `${selectedModule?.title || 'Week 1'} Lecture Video`
  );
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoStatus, setVideoStatus] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Add Week / Module form (for Admin & Teacher)
  const [newWeekTitle, setNewWeekTitle] = useState('');
  const [newWeekDesc, setNewWeekDesc] = useState('');
  const [addingWeek, setAddingWeek] = useState(false);

  // Study notes
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Assignments state
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});
  const [assignmentFiles, setAssignmentFiles] = useState<
    Record<string, { url: string; fileName: string }>
  >({});
  const [uploadingAsgPdfId, setUploadingAsgPdfId] = useState<string | null>(null);
  const [submittingAssignmentId, setSubmittingAssignmentId] = useState<string | null>(null);
  const [assignmentFeedback, setAssignmentFeedback] = useState<string | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);

  // Quiz state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<{
    attempt: QuizAttempt;
    correctAnswers: number[];
  } | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);

  const activeLesson: Lesson | undefined = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) || allLessons[0],
    [allLessons, activeLessonId]
  );

  useEffect(() => {
    if (!selectedModule) return;
    setVideoTitle(selectedModule.video?.title || `${selectedModule.title} Lecture Video`);
  }, [selectedModule?.id]);

  useEffect(() => {
    let cancelled = false;
    academyApi
      .getNotes(course.id)
      .then(({ notes }) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const n of notes) {
          map[n.lessonId] = n.content;
        }
        setNotesMap(map);
      })
      .catch(() => {
        // Notes start empty
      });
    return () => {
      cancelled = true;
    };
  }, [course.id]);

  const isLessonCompleted = activeLesson
    ? course.completedLessonIds.includes(activeLesson.id)
    : false;

  async function handleVideoFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedModule) return;
    setVideoError(null);
    setVideoStatus(null);
    const hasVideoExt = /\.(mp4|webm|mov|m4v|mkv|ogg|ogv|avi)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !hasVideoExt) {
      setVideoError('Please select a valid video file (MP4, WebM, MOV, MKV, M4V, OGG, or AVI).');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setVideoError('Video file must be 500 MB or smaller.');
      return;
    }
    setVideoBusy(true);
    setVideoProgress(0);
    try {
      const res = await academyApi.uploadModuleVideo(
        course.id,
        selectedModule.id,
        file,
        videoTitle || `${selectedModule.title} Lecture Video`,
        (percent) => setVideoProgress(percent)
      );
      onCoursesUpdated(res.courses);
      setVideoStatus(`Video uploaded for ${selectedModule.title}.`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to upload lecture video.');
    } finally {
      setVideoBusy(false);
      setVideoProgress(null);
      e.target.value = '';
    }
  }

  async function handleSaveVideoLink(e: FormEvent) {
    e.preventDefault();
    if (!videoUrlInput.trim() || !selectedModule) return;
    setVideoBusy(true);
    setVideoError(null);
    setVideoStatus(null);
    try {
      const res = await academyApi.linkModuleVideo(
        course.id,
        selectedModule.id,
        videoTitle || `${selectedModule.title} Lecture Video`,
        videoUrlInput.trim()
      );
      onCoursesUpdated(res.courses);
      setVideoUrlInput('');
      setVideoStatus(`Video link saved for ${selectedModule.title}.`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to save video link.');
    } finally {
      setVideoBusy(false);
    }
  }

  async function handleRemoveVideo() {
    if (!selectedModule) return;
    setVideoBusy(true);
    setVideoError(null);
    setVideoStatus(null);
    try {
      const res = await academyApi.removeModuleVideo(course.id, selectedModule.id);
      onCoursesUpdated(res.courses);
      setVideoStatus(`Video removed from ${selectedModule.title}.`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to remove lecture video.');
    } finally {
      setVideoBusy(false);
    }
  }

  async function handleAddWeek(e: FormEvent) {
    e.preventDefault();
    if (!newWeekTitle.trim()) return;
    setAddingWeek(true);
    setVideoError(null);
    setVideoStatus(null);
    try {
      const res = await academyApi.addCourseModule(course.id, {
        title: newWeekTitle.trim(),
        description: newWeekDesc.trim() || undefined,
      });
      onCoursesUpdated(res.courses);
      const createdMod = res.course.modules[res.course.modules.length - 1];
      if (createdMod) {
        setSelectedModuleId(createdMod.id);
        setExpandedModules((prev) => ({ ...prev, [createdMod.id]: true }));
      }
      setNewWeekTitle('');
      setNewWeekDesc('');
      setVideoStatus(`Added "${newWeekTitle.trim()}" to course timeline.`);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to add course week.');
    } finally {
      setAddingWeek(false);
    }
  }

  async function handleToggleComplete() {
    if (!activeLesson) return;
    setTogglingLesson(true);
    try {
      await onToggleLesson(
        course.id,
        activeLesson.id,
        !isLessonCompleted,
        activeLesson.durationMinutes
      );
    } finally {
      setTogglingLesson(false);
    }
  }

  async function handleSaveNote() {
    if (!activeLesson) return;
    setNoteStatus('saving');
    try {
      await academyApi.saveNote({
        courseId: course.id,
        lessonId: activeLesson.id,
        content: notesMap[activeLesson.id] || '',
      });
      setNoteStatus('saved');
      window.setTimeout(() => setNoteStatus('idle'), 2000);
    } catch {
      setNoteStatus('idle');
    }
  }

  async function handleStudentAsgPdfUpload(
    e: ChangeEvent<HTMLInputElement>,
    assignmentId: string
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAssignmentError(null);
    setAssignmentFeedback(null);
    const isPdf =
      file.name.toLowerCase().endsWith('.pdf') ||
      ['application/pdf', 'application/x-pdf', 'application/octet-stream'].includes(file.type);
    if (!isPdf) {
      setAssignmentError('Please select a valid PDF document (.pdf).');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setAssignmentError('Assignment PDF must be 15 MB or smaller.');
      e.target.value = '';
      return;
    }
    setUploadingAsgPdfId(assignmentId);
    try {
      const uploaded = await academyApi.uploadStudentAssignmentPdf(course.id, assignmentId, file);
      setAssignmentFiles((prev) => ({
        ...prev,
        [assignmentId]: { url: uploaded.fileUrl, fileName: uploaded.fileName },
      }));
      setAssignmentFeedback(`Attached "${uploaded.fileName}". Click Submit Assignment to send.`);
    } catch (err) {
      setAssignmentError(err instanceof Error ? err.message : 'Unable to upload PDF file.');
    } finally {
      setUploadingAsgPdfId(null);
      e.target.value = '';
    }
  }

  async function handleSubmitAssignment(e: FormEvent, assignmentId: string) {
    e.preventDefault();
    const existingSub = course.myAssignmentSubmissions?.find(
      (s) => s.assignmentId === assignmentId
    );
    const submissionText = (assignmentDrafts[assignmentId] ?? '').trim();
    const pendingFile = assignmentFiles[assignmentId];
    const attachmentUrl = pendingFile?.url || existingSub?.attachmentUrl || undefined;
    const attachmentFileName = pendingFile?.fileName || existingSub?.attachmentFileName || undefined;

    if (submissionText.length < 2 && !attachmentUrl) {
      setAssignmentError('Please write your response or upload a PDF file before submitting.');
      return;
    }

    setSubmittingAssignmentId(assignmentId);
    setAssignmentFeedback(null);
    setAssignmentError(null);
    try {
      const res = await academyApi.submitCourseAssignment(course.id, assignmentId, {
        submissionText:
          submissionText ||
          existingSub?.submissionText ||
          (attachmentFileName ? `Submitted PDF: ${attachmentFileName}` : 'Submitted PDF'),
        attachmentUrl,
        attachmentFileName,
      });
      onCoursesUpdated(res.courses);
      setAssignmentFeedback('Assignment submitted to your course teacher.');
    } catch (err) {
      setAssignmentError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    } finally {
      setSubmittingAssignmentId(null);
    }
  }

  async function handleSubmitQuiz() {
    setQuizError(null);
    const answers = course.quiz.questions.map((_, idx) => selectedAnswers[idx] ?? -1);
    if (answers.some((a) => a === -1)) {
      setQuizError('Please select an answer for every question before submitting.');
      return;
    }
    setSubmittingQuiz(true);
    try {
      const result = await academyApi.submitQuiz({ courseId: course.id, answers });
      setQuizResult({
        attempt: result.attempt,
        correctAnswers: result.correctAnswers,
      });
      onQuizSubmitted(result.courses, result.summary);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to submit quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  }

  function handleDownloadResource(title: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const teacher = course.teacherProfile;
  const activeVideo = selectedModule?.video || (selectedModule?.id === course.modules[0]?.id ? course.week1Video : undefined);
  const embedUrl =
    activeVideo && !activeVideo.isLocalUpload ? getEmbeddableVideoUrl(activeVideo.url) : null;
  const isDirectVideoFile =
    activeVideo &&
    (activeVideo.isLocalUpload ||
      /\.(mp4|webm|mov|ogg)(\?|$)/i.test(activeVideo.url));

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A192F] mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Courses</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight">
            {course.title}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {course.code} · {course.batchName} · Timeline: {course.timelineLabel || `${course.totalWeeks} Weeks`}
          </p>
        </div>

        {userRole === 'student' && (
          <button
            type="button"
            onClick={() => onAskTutor(course.id, activeTab === 'modules' ? activeLesson?.id : undefined)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <MessageSquare className="h-4 w-4 text-blue-300" />
            <span>Study Assistant</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Sidebar: Course Overview + Teacher Info + Notes */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
            <div className="h-20 w-20 rounded-full mx-auto border-2 border-[#0A192F] bg-[#0A192F] overflow-hidden flex items-center justify-center">
              {course.imageUrl ? (
                <img
                  src={course.imageUrl}
                  alt={course.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <BookOpen className="h-8 w-8 text-white" />
              )}
            </div>
            <div>
              <span className="font-mono text-xs font-semibold text-slate-500">{course.code}</span>
              <h2 className="font-display text-lg font-bold text-[#0A192F] mt-0.5">
                {course.title}
              </h2>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-left space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0A192F]">Course Overview</span>
                <span className="font-mono font-semibold text-[#193764]">
                  {course.timelineLabel || `${course.totalWeeks} Weeks`}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{course.subtitle}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-[#0A192F] text-white px-5 py-3 flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-blue-200" />
              <h3 className="font-display text-sm font-semibold">Course Instructor</h3>
            </div>
            <div className="p-5 text-center space-y-3">
              <img
                src={
                  teacher?.avatarUrl ||
                  './src/assets/images/avatar_student_default_1796459082278.jpg'
                }
                alt={teacher?.name || course.instructor}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-full object-cover border-2 border-[#0A192F] mx-auto bg-slate-100"
              />
              <div>
                <p className="font-display text-base font-bold text-[#0A192F]">
                  {teacher?.name || course.instructor}
                </p>
                <p className="text-xs font-medium text-[#193764] mt-0.5">
                  {teacher?.qualification || course.instructorRole}
                </p>
              </div>

              {(teacher?.specialization || teacher?.officeHours || teacher?.bio) && (
                <div className="text-left rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                  {teacher.specialization && (
                    <p className="text-slate-700">
                      <span className="font-semibold text-[#0A192F]">Focus: </span>
                      {teacher.specialization}
                    </p>
                  )}
                  {teacher.officeHours && (
                    <p className="text-slate-700 inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#193764] shrink-0" />
                      <span>{teacher.officeHours}</span>
                    </p>
                  )}
                  {teacher.bio && (
                    <p className="text-slate-600 leading-relaxed pt-1 border-t border-slate-200">
                      {teacher.bio}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {userRole === 'student' && activeLesson && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0A192F]" />
                  <h3 className="font-display text-sm font-bold text-[#0A192F]">
                    Study Notes
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {noteStatus === 'saved' ? 'Saved' : 'Synced'}
                </span>
              </div>

              <textarea
                rows={4}
                value={notesMap[activeLesson.id] || ''}
                onChange={(e) =>
                  setNotesMap((prev) => ({
                    ...prev,
                    [activeLesson.id]: e.target.value,
                  }))
                }
                placeholder="Write your notes here..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs sm:text-sm text-[#0A192F] focus:bg-white focus:border-[#0A192F] focus:outline-none"
              />
              <button
                type="button"
                disabled={noteStatus === 'saving'}
                onClick={handleSaveNote}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#112647]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{noteStatus === 'saving' ? 'Saving...' : 'Save Notes'}</span>
              </button>
            </div>
          )}
        </aside>

        {/* Right Course Tabs & Content Area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="border-b border-slate-200 px-4 pt-3 flex items-center gap-1 overflow-x-auto bg-slate-50/70">
            {(
              [
                { id: 'modules', label: 'Course Timeline & Weeks' },
                { id: 'assignments', label: `Assignments (${course.assignments?.length || 0})` },
                { id: 'quizzes', label: 'Quizzes' },
                { id: 'downloads', label: `Downloads (${course.resources?.length || 0})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0A192F] border-[#0A192F]'
                      : 'text-slate-600 border-transparent hover:text-[#0A192F]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6">
            {/* TAB 1: MULTI-WEEK TIMELINE + PER-WEEK VIDEO + LESSONS */}
            {activeTab === 'modules' && (
              <div className="space-y-6">
                {/* Week Selector Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {course.modules.map((mod) => {
                      const active = selectedModule?.id === mod.id;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => {
                            setSelectedModuleId(mod.id);
                            setExpandedModules((prev) => ({ ...prev, [mod.id]: true }));
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#0A192F] text-white'
                              : 'border border-slate-200 bg-slate-50 text-[#0A192F] hover:bg-slate-100'
                          }`}
                        >
                          {mod.title}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-500">
                    {course.timelineLabel || `${course.totalWeeks} Weeks`}
                  </span>
                </div>

                {/* Selected Week Video Lecture Section */}
                {selectedModule && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Video className="h-4 w-4 text-blue-200" />
                        <h2 className="font-display text-sm sm:text-base font-semibold">
                          {selectedModule.title} · Lecture Video
                        </h2>
                      </div>
                      {canManageCourse && activeVideo && (
                        <button
                          type="button"
                          disabled={videoBusy}
                          onClick={handleRemoveVideo}
                          className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove Video</span>
                        </button>
                      )}
                    </div>

                    <div className="p-5 space-y-4 bg-white">
                      {videoStatus && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                          {videoStatus}
                        </div>
                      )}
                      {videoError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                          {videoError}
                        </div>
                      )}

                      {activeVideo ? (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-display text-base font-bold text-[#0A192F]">
                              {activeVideo.title}
                            </h3>
                            <span className="text-xs text-slate-500">
                              Uploaded by {activeVideo.uploadedBy}
                            </span>
                          </div>

                          {isDirectVideoFile ? (
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              src={activeVideo.url}
                              className="w-full aspect-video rounded-lg bg-black border border-slate-200"
                            />
                          ) : embedUrl ? (
                            <iframe
                              src={embedUrl}
                              title={activeVideo.title}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              className="w-full aspect-video rounded-lg border border-slate-200 bg-black"
                            />
                          ) : (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
                              <span className="text-xs text-slate-700 truncate">{activeVideo.url}</span>
                              <a
                                href={activeVideo.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                              >
                                <span>Open Video</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                          <p className="text-sm font-medium text-[#0A192F]">
                            No video uploaded for {selectedModule.title} yet.
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {canManageCourse
                              ? 'Upload an MP4/WebM video file or paste an HTTPS video URL below.'
                              : 'Your instructor will upload this week’s lecture video soon.'}
                          </p>
                        </div>
                      )}

                      {canManageCourse && (
                        <div className="pt-4 border-t border-slate-200 space-y-3">
                          <p className="text-xs font-bold text-[#0A192F]">
                            {activeVideo
                              ? `Replace Video for ${selectedModule.title}`
                              : `Upload Video for ${selectedModule.title}`}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <input
                              type="text"
                              value={videoTitle}
                              onChange={(e) => setVideoTitle(e.target.value)}
                              placeholder={`Video title for ${selectedModule.title}`}
                              className="sm:col-span-6 rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                            />
                            <label className="sm:col-span-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] cursor-pointer">
                              <Upload className="h-3.5 w-3.5" />
                              <span>
                                {videoBusy
                                  ? `Uploading${videoProgress !== null ? ` ${videoProgress}%` : ''}...`
                                  : 'Upload Video File (Up to 500 MB)'}
                              </span>
                              <input
                                type="file"
                                accept="video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogg,.avi"
                                disabled={videoBusy}
                                onChange={handleVideoFileUpload}
                                className="sr-only"
                              />
                            </label>
                          </div>

                          <form onSubmit={handleSaveVideoLink} className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={videoUrlInput}
                              onChange={(e) => setVideoUrlInput(e.target.value)}
                              placeholder="Or paste HTTPS video link (YouTube, Drive, MP4 URL)..."
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A192F]"
                            />
                            <button
                              type="submit"
                              disabled={videoBusy || !videoUrlInput.trim()}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0A192F] bg-white px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 disabled:opacity-50"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              <span>Save Video Link</span>
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {canManageCourse && (
                  <form
                    onSubmit={handleAddWeek}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
                  >
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                        Add Week / Module
                      </label>
                      <input
                        type="text"
                        required
                        value={newWeekTitle}
                        onChange={(e) => setNewWeekTitle(e.target.value)}
                        placeholder={`e.g. Week ${course.modules.length + 1} · Topic Name`}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A192F]"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                        Description (Optional)
                      </label>
                      <input
                        type="text"
                        value={newWeekDesc}
                        onChange={(e) => setNewWeekDesc(e.target.value)}
                        placeholder="Topics covered this week"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A192F]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingWeek || !newWeekTitle.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{addingWeek ? 'Adding...' : 'Add Week'}</span>
                    </button>
                  </form>
                )}

                {/* Week / Module Bars */}
                <div className="space-y-2.5">
                  {course.modules.map((mod) => {
                    const isOpen = Boolean(expandedModules[mod.id]);
                    const allDone =
                      mod.lessons.length > 0 &&
                      mod.lessons.every((l) => course.completedLessonIds.includes(l.id));
                    return (
                      <div key={mod.id} className="rounded-lg overflow-hidden border border-slate-200">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedModuleId(mod.id);
                            setExpandedModules((prev) => ({ ...prev, [mod.id]: !isOpen }));
                          }}
                          className={`w-full px-4 py-3 flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-white transition-colors ${
                            allDone
                              ? 'bg-emerald-700 hover:bg-emerald-800'
                              : 'bg-[#0A192F] hover:bg-[#112647]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 shrink-0" />
                            ) : (
                              <Plus className="h-4 w-4 shrink-0" />
                            )}
                            <span>{mod.title}</span>
                          </span>
                          <span className="font-mono text-[11px] opacity-90">
                            {
                              mod.lessons.filter((l) => course.completedLessonIds.includes(l.id))
                                .length
                            }
                            /{mod.lessons.length}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="bg-white divide-y divide-slate-100">
                            {mod.lessons.map((lesson) => {
                              const done = course.completedLessonIds.includes(lesson.id);
                              const selected = activeLesson?.id === lesson.id;
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => setActiveLessonId(lesson.id)}
                                  className={`w-full px-4 py-3 flex items-center justify-between text-left text-xs sm:text-sm transition-colors ${
                                    selected ? 'bg-[#F2F6FC] font-semibold text-[#0A192F]' : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2.5 min-w-0">
                                    {done ? (
                                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                                    ) : (
                                      <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                                    )}
                                    <span className="truncate">{lesson.title}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-2 text-xs text-slate-500 shrink-0 ml-2">
                                    <span className="capitalize">{lesson.type}</span>
                                    <span>·</span>
                                    <span>{lesson.durationMinutes}m</span>
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Selected Lesson Reading Notes */}
                {activeLesson && (
                  <div className="border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 bg-white">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <p className="text-xs text-slate-500 capitalize">
                          {activeLesson.type} · {activeLesson.durationMinutes} min
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#0A192F]">
                          {activeLesson.title}
                        </h3>
                      </div>

                      {userRole === 'student' && (
                        <button
                          type="button"
                          disabled={togglingLesson}
                          onClick={handleToggleComplete}
                          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            isLessonCompleted
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-[#0A192F] text-white hover:bg-[#112647]'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {togglingLesson
                              ? 'Saving...'
                              : isLessonCompleted
                                ? 'Completed'
                                : 'Mark Complete'}
                          </span>
                        </button>
                      )}
                    </div>

                    {activeLesson.keyTakeaways.length > 0 && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
                        <p className="text-xs font-bold text-[#0A192F] mb-2">
                          Key Topics
                        </p>
                        <ul className="space-y-1.5">
                          {activeLesson.keyTakeaways.map((pt) => (
                            <li key={pt} className="text-xs sm:text-sm text-slate-700 flex gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#0A192F] shrink-0" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeLesson.contentBlocks.map((block) => (
                      <div key={block.heading} className="space-y-2">
                        <h4 className="font-display text-base font-bold text-[#0A192F]">
                          {block.heading}
                        </h4>
                        <p className="text-sm text-slate-700 leading-relaxed">{block.body}</p>
                        {block.codeSnippet && (
                          <pre className="rounded-lg bg-[#0A192F] text-slate-100 p-4 text-xs font-mono overflow-x-auto">
                            <code>{block.codeSnippet}</code>
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ASSIGNMENTS */}
            {activeTab === 'assignments' && (
              <div className="space-y-5">
                {assignmentFeedback && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                    {assignmentFeedback}
                  </div>
                )}
                {assignmentError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {assignmentError}
                  </div>
                )}

                {(!course.assignments || course.assignments.length === 0) ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No assignments posted yet.
                  </p>
                ) : (
                  course.assignments.map((asg) => {
                    const existingSub = course.myAssignmentSubmissions?.find(
                      (s) => s.assignmentId === asg.id
                    );
                    const attachedPdf = assignmentFiles[asg.id];
                    const activeSubUrl = attachedPdf?.url || existingSub?.attachmentUrl;
                    const activeSubName =
                      attachedPdf?.fileName || existingSub?.attachmentFileName || 'Submitted PDF';
                    return (
                      <div
                        key={asg.id}
                        className="rounded-xl border border-slate-200 p-5 space-y-4 bg-slate-50/50"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-bold text-[#0A192F]">
                              {asg.title}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {asg.createdBy} · Due {asg.dueDate} · Max {asg.maxMarks} marks
                            </p>
                          </div>
                          {existingSub && (
                            <span
                              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                                existingSub.marksObtained !== null
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-blue-100 text-[#0A192F]'
                              }`}
                            >
                              {existingSub.marksObtained !== null
                                ? `Checked: ${existingSub.marksObtained}/${asg.maxMarks}`
                                : 'Submitted · Pending Review'}
                            </span>
                          )}
                        </div>

                        {asg.pdfUrl && (
                          <div className="rounded-lg border border-blue-200 bg-[#F2F6FC] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="h-4 w-4 text-[#0A192F] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0A192F] truncate">
                                  {asg.pdfFileName || `${asg.title}.pdf`}
                                </p>
                                <p className="text-[11px] text-slate-600">
                                  Assignment Brief PDF
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <a
                                href={asg.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#0A192F] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-slate-50"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>View PDF</span>
                              </a>
                              <a
                                href={asg.pdfUrl}
                                download={asg.pdfFileName || `${asg.title}.pdf`}
                                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A192F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#112647]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download</span>
                              </a>
                            </div>
                          </div>
                        )}

                        {asg.instructions && (
                          <p className="text-sm text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-lg p-3.5">
                            {asg.instructions}
                          </p>
                        )}

                        {existingSub?.teacherFeedback && (
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                            <span className="font-semibold">Teacher Feedback: </span>
                            {existingSub.teacherFeedback}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => void handleSubmitAssignment(e, asg.id)}
                          className="space-y-3 pt-2 border-t border-slate-200"
                        >
                          <textarea
                            rows={3}
                            value={
                              assignmentDrafts[asg.id] ?? existingSub?.submissionText ?? ''
                            }
                            onChange={(e) =>
                              setAssignmentDrafts((prev) => ({
                                ...prev,
                                [asg.id]: e.target.value,
                              }))
                            }
                            placeholder="Write your assignment answer or notes here (optional if attaching PDF)..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A192F]"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-100 cursor-pointer">
                                <Upload className="h-3.5 w-3.5" />
                                <span>
                                  {uploadingAsgPdfId === asg.id
                                    ? 'Uploading PDF...'
                                    : activeSubUrl
                                      ? 'Replace PDF'
                                      : 'Upload Assignment PDF'}
                                </span>
                                <input
                                  type="file"
                                  accept=".pdf,application/pdf"
                                  disabled={uploadingAsgPdfId === asg.id}
                                  onChange={(e) => void handleStudentAsgPdfUpload(e, asg.id)}
                                  className="sr-only"
                                />
                              </label>
                              {activeSubUrl && (
                                <a
                                  href={activeSubUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-semibold text-[#0A192F] hover:bg-blue-100"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span className="max-w-[180px] truncate">{activeSubName}</span>
                                </a>
                              )}
                            </div>

                            <button
                              type="submit"
                              disabled={
                                submittingAssignmentId === asg.id || uploadingAsgPdfId === asg.id
                              }
                              className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {submittingAssignmentId === asg.id
                                  ? 'Submitting...'
                                  : existingSub
                                    ? 'Update Submission'
                                    : 'Submit Assignment'}
                              </span>
                            </button>
                          </div>
                        </form>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 3: QUIZZES (1 Active Quiz per Course) */}
            {activeTab === 'quizzes' && (
              <div className="space-y-6">
                {course.googleFormQuiz ? (
                  <div className="rounded-xl border-2 border-[#0A192F] bg-[#F2F6FC] p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#193764]">
                          Course Quiz · Google Form
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#0A192F] mt-0.5">
                          {course.googleFormQuiz.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">
                          Complete this quiz using your registered portal email so marks sync automatically.
                        </p>
                      </div>
                      <a
                        href={course.googleFormQuiz.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#112647] whitespace-nowrap shrink-0 self-start sm:self-auto"
                      >
                        <span>Open Quiz Form</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {course.latestQuizAttempt && (
                      <div className="pt-3 border-t border-blue-200 flex items-center justify-between text-xs">
                        <span className="text-slate-600">Latest Synced Score</span>
                        <span className="font-mono font-bold text-[#0A192F]">
                          {course.latestQuizAttempt.percentage}%
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">
                      Passing score {course.quiz.passingScore}%
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#0A192F]">
                      {course.quiz.title}
                    </h3>
                  </div>
                  {course.latestQuizAttempt && (
                    <span className="font-mono text-sm font-bold text-[#0A192F]">
                      Score: {course.latestQuizAttempt.percentage}%
                    </span>
                  )}
                </div>

                {quizError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {quizError}
                  </div>
                )}

                {quizResult && (
                  <div
                    className={`rounded-xl border p-4 ${
                      quizResult.attempt.passed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-amber-200 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <p className="font-display text-sm font-bold">
                      {quizResult.attempt.passed
                        ? `Passed with ${quizResult.attempt.percentage}% (${quizResult.attempt.score}/${quizResult.attempt.total})`
                        : `Scored ${quizResult.attempt.percentage}% (${quizResult.attempt.score}/${quizResult.attempt.total})`}
                    </p>
                  </div>
                )}

                <div className="space-y-4">
                  {course.quiz.questions.map((question, qIdx) => {
                    const chosen = selectedAnswers[qIdx];
                    const correctIdx = quizResult?.correctAnswers[qIdx];
                    return (
                      <div key={question.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                        <p className="font-display text-sm font-semibold text-[#0A192F]">
                          {qIdx + 1}. {question.prompt}
                        </p>
                        <div className="space-y-2">
                          {question.options.map((option, oIdx) => {
                            const isSelected = chosen === oIdx;
                            const isCorrectOption = quizResult && correctIdx === oIdx;
                            const isWrongSelected =
                              quizResult && isSelected && correctIdx !== oIdx;
                            return (
                              <button
                                key={`${question.id}-${oIdx}`}
                                type="button"
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                }
                                className={`w-full text-left rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm transition-colors flex items-center gap-3 ${
                                  isCorrectOption
                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium'
                                    : isWrongSelected
                                      ? 'border-red-400 bg-red-50 text-red-900'
                                      : isSelected
                                        ? 'border-[#0A192F] bg-[#F2F6FC] text-[#0A192F] font-medium'
                                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span
                                  className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? 'border-[#0A192F] bg-[#0A192F]'
                                      : 'border-slate-300'
                                  }`}
                                >
                                  {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                                </span>
                                <span>{option}</span>
                              </button>
                            );
                          })}
                        </div>
                        {quizResult && question.explanation && (
                          <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                            {question.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submittingQuiz}
                    onClick={handleSubmitQuiz}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    <span>{submittingQuiz ? 'Grading...' : 'Submit Quiz'}</span>
                  </button>
                </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 4: DOWNLOADS */}
            {activeTab === 'downloads' && (
              <div className="space-y-4">
                {(!course.resources || course.resources.length === 0) ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No handouts uploaded yet.
                  </p>
                ) : (
                  course.resources.map((res) => (
                    <div
                      key={res.id}
                      className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50"
                    >
                      <div className="space-y-1">
                        <span className="font-mono text-[11px] font-semibold text-[#193764]">
                          {res.fileType}
                        </span>
                        <h3 className="font-display text-sm font-bold text-[#0A192F]">
                          {res.title}
                        </h3>
                        <p className="text-xs text-slate-600">{res.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadResource(res.title, res.content || res.description)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112647] shrink-0 self-start sm:self-auto"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
