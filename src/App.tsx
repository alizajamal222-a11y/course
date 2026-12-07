import { useCallback, useEffect, useMemo, useState } from 'react';
import { AcademyShell, type ActiveTab } from './components/AcademyShell';
import { AdminDashboard } from './components/AdminDashboard';
import { CourseWorkspace } from './components/CourseWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { ProfileView } from './components/ProfileView';
import { ProgressView } from './components/ProgressView';
import { SignInPage } from './components/SignInPage';
import { SupportView } from './components/SupportView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TutorChatPanel } from './components/TutorChatPanel';
import { academyApi, setAuthToken } from './lib/api';
import type {
  ChatMessage,
  CourseWithProgress,
  NoticeItem,
  ProgressSummary,
  UserProfile,
} from './types/academy';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [courses, setCourses] = useState<CourseWithProgress[]>([]);
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [tutorCourseId, setTutorCourseId] = useState<string>('');
  const [tutorLessonId, setTutorLessonId] = useState<string | undefined>(undefined);
  const [floatingChatOpen, setFloatingChatOpen] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [requestedAdminTab, setRequestedAdminTab] = useState<{
    tab: 'students' | 'marks' | 'teachers' | 'courses' | 'certificates' | 'complaints' | 'notices';
    nonce: number;
  } | null>(null);

  const loadPortalData = useCallback(async () => {
    setLoadingPortal(true);
    setLoadError(null);
    try {
      const [coursesRes, summaryRes, chatRes, noticesRes] = await Promise.all([
        academyApi.getCourses(),
        academyApi.getProgressSummary(),
        academyApi.getChatHistory(),
        academyApi.getNotices(),
      ]);
      setCourses(Array.isArray(coursesRes?.courses) ? coursesRes.courses : []);
      setSummary(summaryRes?.summary || null);
      setChatMessages(Array.isArray(chatRes?.messages) ? chatRes.messages : []);
      setNotices(Array.isArray(noticesRes?.notices) ? noticesRes.notices : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load learning portal.');
    } finally {
      setLoadingPortal(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadPortalData();
    }
  }, [user, loadPortalData]);

  async function handleSignOut() {
    try {
      await academyApi.logout();
    } catch {
      // Ignore network errors on sign-out cleanup
    }
    setAuthToken(null);
    setUser(null);
    setActiveCourseId(null);
    setActiveTab('home');
    setFloatingChatOpen(false);
    setCourses([]);
    setSummary(null);
    setNotices([]);
    setChatMessages([]);
  }

  async function handleToggleLesson(
    courseId: string,
    lessonId: string,
    completed: boolean,
    studyMinutes?: number
  ) {
    const result = await academyApi.toggleLesson({
      courseId,
      lessonId,
      completed,
      studyMinutes,
    });
    setCourses(result.courses);
    setSummary(result.summary);
  }

  function handleOpenCourse(courseId: string) {
    setActiveCourseId(courseId);
    setTutorCourseId(courseId);
    setActiveTab('courses');
  }

  function handleNavigate(tab: ActiveTab) {
    if (user?.role === 'admin' && tab !== 'admin' && tab !== 'courses') {
      setActiveTab('admin');
      setActiveCourseId(null);
      return;
    }
    if (
      user?.role === 'teacher' &&
      tab !== 'teacher' &&
      tab !== 'courses' &&
      tab !== 'profile' &&
      tab !== 'support'
    ) {
      setActiveTab('teacher');
      setActiveCourseId(null);
      return;
    }
    setActiveTab(tab);
    if (tab !== 'courses') {
      setActiveCourseId(null);
    } else if (activeCourseId) {
      setActiveCourseId(null);
    }
  }

  function handleAskTutor(courseId: string, lessonId?: string) {
    setTutorCourseId(courseId);
    setTutorLessonId(lessonId);
    setFloatingChatOpen(true);
  }

  const activeCourse = useMemo(
    () => (activeCourseId ? courses.find((c) => c.id === activeCourseId) : undefined),
    [courses, activeCourseId]
  );

  if (!user) {
    return (
      <SignInPage
        onAuthenticated={(signedInUser) => {
          setUser(signedInUser);
          setActiveTab(
            signedInUser.role === 'admin'
              ? 'admin'
              : signedInUser.role === 'teacher'
                ? 'teacher'
                : 'home'
          );
        }}
      />
    );
  }

  return (
    <AcademyShell
      user={user}
      activeTab={activeTab}
      onNavigate={handleNavigate}
      onSignOut={() => void handleSignOut()}
      onToggleFloatingChat={() => setFloatingChatOpen((open) => !open)}
      floatingChatOpen={floatingChatOpen}
    >
      {loadingPortal && !summary ? (
        <div className="space-y-6" aria-busy="true">
          <div className="h-44 rounded-xl bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-xl bg-slate-200 animate-pulse" />
            ))}
          </div>
        </div>
      ) : loadError ? (
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <h2 className="font-display text-lg font-bold text-[#0A192F]">
            Could not load portal data
          </h2>
          <p className="text-sm text-red-700 mt-1 mb-5">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadPortalData()}
            className="rounded-lg bg-[#0A192F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#112647]"
          >
            Retry
          </button>
        </div>
      ) : user.role === 'admin' ? (
        activeTab === 'courses' ? (
          activeCourse ? (
            <CourseWorkspace
              course={activeCourse}
              userRole={user.role}
              onBack={() => setActiveCourseId(null)}
              onToggleLesson={handleToggleLesson}
              onQuizSubmitted={(nextCourses, nextSummary) => {
                setCourses(nextCourses);
                setSummary(nextSummary);
              }}
              onCoursesUpdated={setCourses}
              onAskTutor={handleAskTutor}
            />
          ) : (
            <HomeView
              user={user}
              courses={courses}
              notices={notices}
              mode="courses"
              onOpenCourse={handleOpenCourse}
              onCoursesUpdated={setCourses}
              onNavigateProgress={() => setActiveTab('admin')}
              onNavigateCoursesCatalog={() => {
                setActiveCourseId(null);
                setActiveTab('courses');
              }}
              onNavigateProfile={() => setActiveTab('admin')}
              onNavigateSupport={() => setActiveTab('admin')}
              onOpenTutor={() => undefined}
              onNavigateAdmin={() => setActiveTab('admin')}
              onAdminAddCourse={() => {
                setRequestedAdminTab((prev) => ({
                  tab: 'courses',
                  nonce: (prev?.nonce || 0) + 1,
                }));
                setActiveCourseId(null);
                setActiveTab('admin');
              }}
            />
          )
        ) : (
          <AdminDashboard
            onCatalogOrNoticesChanged={loadPortalData}
            requestedSubTab={requestedAdminTab}
          />
        )
      ) : user.role === 'teacher' ? (
        activeTab === 'courses' ? (
          activeCourse ? (
            <CourseWorkspace
              course={activeCourse}
              userRole={user.role}
              onBack={() => setActiveCourseId(null)}
              onToggleLesson={handleToggleLesson}
              onQuizSubmitted={(nextCourses, nextSummary) => {
                setCourses(nextCourses);
                setSummary(nextSummary);
              }}
              onCoursesUpdated={setCourses}
              onAskTutor={handleAskTutor}
            />
          ) : (
            <HomeView
              user={user}
              courses={courses}
              notices={notices}
              mode="courses"
              onOpenCourse={handleOpenCourse}
              onCoursesUpdated={setCourses}
              onNavigateProgress={() => setActiveTab('teacher')}
              onNavigateCoursesCatalog={() => {
                setActiveCourseId(null);
                setActiveTab('courses');
              }}
              onNavigateProfile={() => setActiveTab('profile')}
              onNavigateSupport={() => setActiveTab('support')}
              onOpenTutor={() => undefined}
              onNavigateTeacher={() => setActiveTab('teacher')}
            />
          )
        ) : activeTab === 'profile' ? (
          <ProfileView user={user} onUserUpdated={setUser} />
        ) : activeTab === 'support' ? (
          <SupportView courses={courses} userRole={user.role} />
        ) : (
          <TeacherDashboard
            user={user}
            onCoursesOrProfileChanged={loadPortalData}
            onOpenFullProfile={() => setActiveTab('profile')}
            onOpenSupport={() => setActiveTab('support')}
          />
        )
      ) : activeCourse && activeTab === 'courses' ? (
        <CourseWorkspace
          course={activeCourse}
          userRole={user.role}
          onBack={() => setActiveCourseId(null)}
          onToggleLesson={handleToggleLesson}
          onQuizSubmitted={(nextCourses, nextSummary) => {
            setCourses(nextCourses);
            setSummary(nextSummary);
          }}
          onCoursesUpdated={setCourses}
          onAskTutor={handleAskTutor}
        />
      ) : activeTab === 'progress' && summary ? (
        <ProgressView
          summary={summary}
          userName={user.name}
          customLogoUrl={user.customLogoDataUrl}
          onOpenCourse={handleOpenCourse}
          onBrowseCourses={() => {
            setActiveCourseId(null);
            setActiveTab('courses');
          }}
        />
      ) : activeTab === 'support' ? (
        <SupportView courses={courses} userRole={user.role} />
      ) : activeTab === 'tutor' ? (
        <ErrorBoundary
          fallbackTitle="Al-Kawthar AI Study Tutor encountered an issue"
          onReset={() => setActiveTab('home')}
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Al-Kawthar University PDC</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
                Al-Kawthar AI Study Tutor
              </h1>
            </div>
            <TutorChatPanel
              variant="page"
              messages={chatMessages}
              courses={courses}
              selectedCourseId={tutorCourseId}
              selectedLessonId={tutorLessonId}
              onSelectCourseId={setTutorCourseId}
              onMessagesUpdated={setChatMessages}
            />
          </div>
        </ErrorBoundary>
      ) : activeTab === 'profile' ? (
        <ProfileView user={user} onUserUpdated={setUser} />
      ) : summary ? (
        <HomeView
          user={user}
          courses={courses}
          notices={notices}
          mode={activeTab === 'courses' ? 'courses' : 'home'}
          onOpenCourse={handleOpenCourse}
          onCoursesUpdated={setCourses}
          onNavigateProgress={() => {
            setActiveCourseId(null);
            setActiveTab('progress');
          }}
          onNavigateCoursesCatalog={() => {
            setActiveCourseId(null);
            setActiveTab('courses');
          }}
          onNavigateProfile={() => {
            setActiveCourseId(null);
            setActiveTab('profile');
          }}
          onNavigateSupport={() => {
            setActiveCourseId(null);
            setActiveTab('support');
          }}
          onOpenTutor={() => setFloatingChatOpen(true)}
        />
      ) : null}

      {/* Floating Slide-Over AI Study Tutor Drawer (Students only) */}
      {user.role === 'student' && floatingChatOpen && activeTab !== 'tutor' && (
        <ErrorBoundary
          fallbackTitle="Al-Kawthar AI Study Tutor encountered an issue"
          onReset={() => setFloatingChatOpen(false)}
        >
          <TutorChatPanel
            variant="drawer"
            messages={chatMessages}
            courses={courses}
            selectedCourseId={tutorCourseId}
            selectedLessonId={tutorLessonId}
            onSelectCourseId={setTutorCourseId}
            onMessagesUpdated={setChatMessages}
            onClose={() => setFloatingChatOpen(false)}
          />
        </ErrorBoundary>
      )}
    </AcademyShell>
  );
}
