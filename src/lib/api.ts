import type {
  AdminDashboardData,
  AdminStudentEnrollmentRow,
  AssignmentSubmission,
  ChatMessage,
  Course,
  CourseAssignment,
  CourseWithProgress,
  Lesson,
  NoticeItem,
  PaymentRequest,
  ProgressSummary,
  QuizAttempt,
  StudyNote,
  SupportComplaint,
  TeacherDashboardData,
  UploadedCertificate,
  UserProfile,
} from '../types/academy';

let sessionToken: string | null = null;

export function setAuthToken(token: string | null) {
  sessionToken = token;
}

export function getAuthToken(): string | null {
  return sessionToken;
}

const API_BASE = ((import.meta as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function resolveApiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const isBinaryBody = options.body instanceof Blob;
  if (!headers.has('Content-Type') && options.body && !isBinaryBody) {
    headers.set('Content-Type', 'application/json');
  }
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }

  const response = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (
      !API_BASE &&
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.github.io') &&
      (response.status === 404 || response.status === 405)
    ) {
      throw new Error(
        'GitHub Pages hosts the static frontend only. Configure VITE_API_BASE_URL in GitHub repository Variables to connect your live backend server.'
      );
    }
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export const academyApi = {
  register(input: {
    name: string;
    email: string;
    password: string;
    roleTitle?: string;
    education?: string;
    phone?: string;
    city?: string;
  }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  login(input: { email: string; password: string }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  loginTeacher(input: { identifier: string; password: string }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/teacher/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getAdminAuthStatus() {
    return request<{ configuredByEnv: boolean; claimed: boolean }>('/api/auth/admin/status');
  },
  loginAdmin(input: { passcode?: string; email?: string; password?: string }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  changeAdminPassword(input: { currentPassword: string; newPassword: string }) {
    return request<{ ok: boolean }>('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  updateProfile(input: {
    name?: string;
    roleTitle?: string;
    education?: string;
    phone?: string;
    city?: string;
    bio?: string;
    teacherBio?: string;
    teacherQualification?: string;
    teacherSpecialization?: string;
    teacherOfficeHours?: string;
    teacherPhone?: string;
    weeklyGoalMinutes?: number;
    avatarDataUrl?: string;
    customLogoDataUrl?: string | null;
  }) {
    return request<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  getNotices() {
    return request<{ notices: NoticeItem[] }>('/api/notices');
  },
  getCourses() {
    return request<{ courses: CourseWithProgress[] }>('/api/courses');
  },
  enrollCourse(courseId: string) {
    return request<{ courses: CourseWithProgress[]; summary: ProgressSummary }>(
      `/api/courses/${encodeURIComponent(courseId)}/enroll`,
      { method: 'POST' }
    );
  },
  submitPaymentRequest(input: {
    courseId: string;
    method: PaymentRequest['method'];
    referenceNumber: string;
    receiptDataUrl?: string;
    note?: string;
  }) {
    return request<{ payment: PaymentRequest; courses: CourseWithProgress[] }>(
      '/api/payments/request',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  uploadStudentAssignmentPdf(courseId: string, assignmentId: string, file: File) {
    return request<{ fileUrl: string; fileName: string }>(
      `/api/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/upload-pdf`,
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/pdf',
          'X-File-Name': encodeURIComponent(file.name || 'student-submission.pdf'),
        },
        body: file,
      }
    );
  },
  submitCourseAssignment(
    courseId: string,
    assignmentId: string,
    input: { submissionText: string; attachmentUrl?: string; attachmentFileName?: string }
  ) {
    return request<{ submission: AssignmentSubmission; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  getComplaints() {
    return request<{ complaints: SupportComplaint[] }>('/api/support/complaints');
  },
  submitComplaint(input: {
    courseId?: string;
    category: SupportComplaint['category'];
    subject: string;
    message: string;
  }) {
    return request<{ complaint: SupportComplaint }>('/api/support/complaints', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  toggleLesson(input: {
    courseId: string;
    lessonId: string;
    completed: boolean;
    studyMinutes?: number;
  }) {
    return request<{ courses: CourseWithProgress[]; summary: ProgressSummary }>(
      '/api/progress/lesson',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  submitQuiz(input: { courseId: string; answers: number[] }) {
    return request<{
      attempt: QuizAttempt;
      correctAnswers: number[];
      courses: CourseWithProgress[];
      summary: ProgressSummary;
    }>('/api/progress/quiz', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getProgressSummary() {
    return request<{ summary: ProgressSummary }>('/api/progress/summary');
  },
  getNotes(courseId: string) {
    return request<{ notes: StudyNote[] }>(`/api/notes/${encodeURIComponent(courseId)}`);
  },
  saveNote(input: { courseId: string; lessonId: string; content: string }) {
    return request<{ note: StudyNote }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getChatHistory() {
    return request<{ messages: ChatMessage[] }>('/api/chat');
  },
  clearChatHistory() {
    return request<{ ok: boolean }>('/api/chat', { method: 'DELETE' });
  },
  sendChatMessage(input: { message: string; courseId?: string; lessonId?: string }) {
    return request<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  // Teacher endpoints
  getTeacherDashboard() {
    return request<TeacherDashboardData>('/api/teacher/dashboard');
  },
  teacherUpdateCourse(
    courseId: string,
    input: {
      title?: string;
      subtitle?: string;
      batchName?: string;
      feeAmount?: number;
      estimatedHours?: number;
      totalWeeks?: number;
      timelineLabel?: string;
    }
  ) {
    return request<{ course: Course; dashboard?: TeacherDashboardData }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  teacherAddLesson(
    courseId: string,
    input: {
      moduleId?: string;
      title: string;
      type: Lesson['type'];
      durationMinutes: number;
      summary: string;
      body: string;
    }
  ) {
    return request<{ course: Course; dashboard?: TeacherDashboardData }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/lessons`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  teacherAddResource(
    courseId: string,
    input: { title: string; fileType: string; description: string; content: string }
  ) {
    return request<{ course: Course; dashboard?: TeacherDashboardData }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/resources`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  uploadAssignmentPdf(courseId: string, file: File) {
    return request<{ fileUrl: string; fileName: string }>(
      `/api/courses/${encodeURIComponent(courseId)}/assignments/upload-pdf`,
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/pdf',
          'X-File-Name': encodeURIComponent(file.name || 'assignment-brief.pdf'),
        },
        body: file,
      }
    );
  },
  createCourseAssignment(
    courseId: string,
    input: {
      title: string;
      instructions?: string;
      pdfUrl?: string;
      pdfFileName?: string;
      dueDate: string;
      maxMarks: number;
    }
  ) {
    return request<{
      assignment: CourseAssignment;
      dashboard?: TeacherDashboardData;
      adminDashboard?: AdminDashboardData;
    }>(`/api/courses/${encodeURIComponent(courseId)}/assignments`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  teacherCreateAssignment(
    courseId: string,
    input: {
      title: string;
      instructions?: string;
      pdfUrl?: string;
      pdfFileName?: string;
      dueDate: string;
      maxMarks: number;
    }
  ) {
    return request<{
      assignment: CourseAssignment;
      dashboard?: TeacherDashboardData;
      adminDashboard?: AdminDashboardData;
    }>(`/api/teacher/courses/${encodeURIComponent(courseId)}/assignments`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  teacherGradeAssignment(
    submissionId: string,
    input: { marksObtained: number; teacherFeedback?: string }
  ) {
    return request<{ submission: AssignmentSubmission; dashboard?: TeacherDashboardData }>(
      `/api/teacher/assignments/${encodeURIComponent(submissionId)}/grade`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  saveGoogleFormQuiz(
    courseId: string,
    input: { formId: string; title: string; responderUri: string; maxScore: number }
  ) {
    return request<{ course: Course; dashboard?: TeacherDashboardData }>(
      `/api/teacher/courses/${encodeURIComponent(courseId)}/google-form-quiz`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  saveCourseQuiz(
    courseId: string,
    input: {
      title?: string;
      passingScore?: number;
      questions: {
        prompt: string;
        options: string[];
        correctIndex: number;
        explanation?: string;
      }[];
    }
  ) {
    return request<{
      course: Course;
      dashboard?: TeacherDashboardData;
      adminDashboard?: AdminDashboardData;
    }>(`/api/courses/${encodeURIComponent(courseId)}/quiz`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  teacherBulkMarks(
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
    return request<{ updatedCount: number; dashboard: TeacherDashboardData }>(
      '/api/teacher/marks/bulk',
      {
        method: 'POST',
        body: JSON.stringify({ items }),
      }
    );
  },
  syncGoogleFormMarks(
    courseId: string,
    responses: {
      respondentEmail: string;
      totalScore: number;
      maxScore: number;
      percentage: number;
      submittedAt: string;
    }[]
  ) {
    return request<{
      syncedCount: number;
      unmatchedEmails: string[];
      course: Course;
      dashboard?: TeacherDashboardData;
    }>(`/api/teacher/courses/${encodeURIComponent(courseId)}/sync-google-form-marks`, {
      method: 'POST',
      body: JSON.stringify({ responses }),
    });
  },
  // Course Weeks / Modules & Per-Week Video Upload / Link / Remove (Admin or assigned Teacher)
  addCourseModule(courseId: string, input: { title: string; description?: string }) {
    return request<{ course: Course; courses: CourseWithProgress[]; dashboard?: TeacherDashboardData }>(
      `/api/courses/${encodeURIComponent(courseId)}/modules`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  async uploadModuleVideo(
    courseId: string,
    moduleId: string,
    file: File,
    title: string,
    onProgress?: (percent: number) => void
  ): Promise<{ course: Course; courses: CourseWithProgress[] }> {
    const CHUNK_SIZE = 4 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    const uploadId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const encodedFileName = encodeURIComponent(file.name || 'lecture-video.mp4');
    const encodedTitle = encodeURIComponent(title || 'Lecture Video');
    const mimeType = file.type || 'video/mp4';

    let finalResponse: { course?: Course; courses?: CourseWithProgress[] } | null = null;
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const chunkBlob = file.slice(start, end);

      finalResponse = await request<{
        ok: boolean;
        completed: boolean;
        course?: Course;
        courses?: CourseWithProgress[];
      }>(
        `/api/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/video/upload-chunk`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Upload-Id': uploadId,
            'X-Chunk-Index': String(chunkIndex),
            'X-Total-Chunks': String(totalChunks),
            'X-File-Name': encodedFileName,
            'X-Mime-Type': mimeType,
            'X-Video-Title': encodedTitle,
          },
          body: chunkBlob,
        }
      );

      onProgress?.(Math.min(100, Math.round(((chunkIndex + 1) / totalChunks) * 100)));
    }

    if (!finalResponse?.course || !finalResponse?.courses) {
      throw new Error('Video upload finished without confirmation. Please try again.');
    }
    return { course: finalResponse.course, courses: finalResponse.courses };
  },
  linkModuleVideo(courseId: string, moduleId: string, title: string, url: string) {
    return request<{ course: Course; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/video/link`,
      {
        method: 'POST',
        body: JSON.stringify({ title, url }),
      }
    );
  },
  removeModuleVideo(courseId: string, moduleId: string) {
    return request<{ course: Course; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/video`,
      { method: 'DELETE' }
    );
  },
  // Week 1 aliases
  uploadWeek1Video(courseId: string, file: File, title: string) {
    return request<{ course: Course; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/week1-video/upload`,
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'video/mp4',
          'X-Video-Title': encodeURIComponent(title || 'Week 1 Lecture Video'),
        },
        body: file,
      }
    );
  },
  linkWeek1Video(courseId: string, title: string, url: string) {
    return request<{ course: Course; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/week1-video/link`,
      {
        method: 'POST',
        body: JSON.stringify({ title, url }),
      }
    );
  },
  removeWeek1Video(courseId: string) {
    return request<{ course: Course; courses: CourseWithProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/week1-video`,
      { method: 'DELETE' }
    );
  },
  // Admin endpoints
  getAdminDashboard() {
    return request<AdminDashboardData>('/api/admin/dashboard');
  },
  reviewPayment(paymentId: string, status: 'approved' | 'rejected') {
    return request<{ payment: PaymentRequest; dashboard: AdminDashboardData }>(
      `/api/admin/payments/${encodeURIComponent(paymentId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    );
  },
  updateComplaint(
    complaintId: string,
    input: { status: SupportComplaint['status']; adminReply?: string }
  ) {
    return request<{ complaint: SupportComplaint; dashboard: AdminDashboardData }>(
      `/api/admin/complaints/${encodeURIComponent(complaintId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  createTeacherByAdmin(input: {
    teacherCode?: string;
    name: string;
    email: string;
    password?: string;
    qualification?: string;
    specialization?: string;
    officeHours?: string;
    phone?: string;
    courseId?: string;
    courseIds?: string[];
  }) {
    return request<{ teacher: UserProfile; dashboard: AdminDashboardData }>('/api/admin/teachers', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  assignTeacherToCourse(input: { teacherId: string; courseId: string }) {
    return request<{ dashboard: AdminDashboardData }>('/api/admin/teachers/assign', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  uploadStudentMarks(input: {
    studentId: string;
    courseId: string;
    exerciseScore: number | null;
    quizScore: number | null;
    assignmentScore: number | null;
    finalExamScore: number | null;
    instructorRemarks?: string;
  }) {
    return request<{ updatedRow: AdminStudentEnrollmentRow; dashboard: AdminDashboardData }>(
      '/api/admin/marks',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  adminBulkMarks(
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
    return request<{ updatedCount: number; dashboard: AdminDashboardData }>(
      '/api/admin/marks/bulk',
      {
        method: 'POST',
        body: JSON.stringify({ items }),
      }
    );
  },
  uploadNewCourse(input: {
    code: string;
    title: string;
    subtitle: string;
    category: Course['category'];
    level: Course['level'];
    instructor: string;
    teacherId?: string;
    estimatedHours: number;
    feeAmount: number;
    batchName: string;
    totalWeeks: number;
    timelineLabel?: string;
    lessonTitle: string;
    lessonSummary: string;
    lessonBody: string;
    resourceTitle?: string;
    resourceContent?: string;
    quizPrompt?: string;
    quizOptions?: string[];
    quizCorrectIndex?: number;
  }) {
    return request<{ course: Course; dashboard: AdminDashboardData }>('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  adminUpdateCourse(
    courseId: string,
    input: {
      title?: string;
      subtitle?: string;
      batchName?: string;
      feeAmount?: number;
      estimatedHours?: number;
      totalWeeks?: number;
      timelineLabel?: string;
    }
  ) {
    return request<{ course: Course; dashboard: AdminDashboardData }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },
  uploadLessonToCourse(
    courseId: string,
    input: {
      moduleId?: string;
      title: string;
      type: Lesson['type'];
      durationMinutes: number;
      summary: string;
      body: string;
    }
  ) {
    return request<{ course: Course; dashboard: AdminDashboardData }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}/lessons`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  uploadCertificateFile(studentId: string, courseId: string, title: string, file: File) {
    return request<{ certificate: UploadedCertificate; dashboard: AdminDashboardData }>(
      '/api/admin/certificates/upload',
      {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/pdf',
          'X-Student-Id': studentId,
          'X-Course-Id': courseId,
          'X-Certificate-Title': encodeURIComponent(title || 'Official Course Certificate'),
        },
        body: file,
      }
    );
  },
  linkCertificateUrl(studentId: string, courseId: string, title: string, fileUrl: string) {
    return request<{ certificate: UploadedCertificate; dashboard: AdminDashboardData }>(
      '/api/admin/certificates/link',
      {
        method: 'POST',
        body: JSON.stringify({ studentId, courseId, title, fileUrl }),
      }
    );
  },
  deleteCertificate(certId: string) {
    return request<{ dashboard: AdminDashboardData }>(
      `/api/admin/certificates/${encodeURIComponent(certId)}`,
      { method: 'DELETE' }
    );
  },
  uploadResourceToCourse(
    courseId: string,
    input: { title: string; fileType: string; description: string; content: string }
  ) {
    return request<{ course: Course; dashboard: AdminDashboardData }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}/resources`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  addQuizQuestionToCourse(
    courseId: string,
    input: { prompt: string; options: string[]; correctIndex: number; explanation?: string }
  ) {
    return request<{ course: Course; dashboard: AdminDashboardData }>(
      `/api/admin/courses/${encodeURIComponent(courseId)}/quiz-questions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },
  createNotice(input: { type: 'news' | 'link'; title: string; detail: string; url?: string }) {
    return request<{ notice: NoticeItem; dashboard: AdminDashboardData }>('/api/admin/notices', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteNotice(noticeId: string) {
    return request<{ dashboard: AdminDashboardData }>(
      `/api/admin/notices/${encodeURIComponent(noticeId)}`,
      { method: 'DELETE' }
    );
  },
};
