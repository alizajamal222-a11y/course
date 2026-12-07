export type UserRole = 'student' | 'teacher' | 'admin';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GoogleFormQuizConfig {
  formId: string;
  title: string;
  responderUri: string;
  maxScore: number;
  lastSyncedAt?: string;
  syncedCount?: number;
}

export interface CourseAssignment {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  pdfUrl?: string;
  pdfFileName?: string;
  dueDate: string;
  maxMarks: number;
  createdAt: string;
  createdBy: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  assignmentTitle: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentCode: string;
  submissionText: string;
  attachmentUrl?: string;
  attachmentFileName?: string;
  submittedAt: string;
  marksObtained: number | null;
  maxMarks: number;
  teacherFeedback?: string;
  gradedAt?: string;
  gradedBy?: string;
}

export interface CourseTeacherSummary {
  id?: string;
  name: string;
  email?: string;
  avatarUrl: string;
  qualification?: string;
  specialization?: string;
  officeHours?: string;
  bio?: string;
}

export interface Lesson {
  id: string;
  title: string;
  durationMinutes: number;
  type: 'lecture' | 'reading' | 'lab';
  summary: string;
  keyTakeaways: string[];
  contentBlocks: {
    heading: string;
    body: string;
    codeSnippet?: string;
  }[];
  videoChapters?: {
    time: string;
    label: string;
  }[];
}

export interface CourseModule {
  id: string;
  title: string;
  description: string;
  video?: CourseVideo | null;
  lessons: Lesson[];
}

export interface CourseResource {
  id: string;
  title: string;
  fileType: string;
  description: string;
  content?: string;
}

export interface CourseVideo {
  title: string;
  url: string;
  fileName?: string;
  mimeType?: string;
  isLocalUpload?: boolean;
  uploadedAt: string;
  uploadedBy: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: 'Marketing' | 'Engineering' | 'AI & Data' | 'Design' | 'Strategy' | 'Communication';
  level: 'Foundational' | 'Intermediate' | 'Advanced';
  instructor: string;
  instructorRole: string;
  teacherId?: string;
  teacherProfile?: CourseTeacherSummary;
  estimatedHours: number;
  feeAmount: number;
  batchName: string;
  totalWeeks: number;
  timelineLabel?: string;
  currentWeek: number;
  announcementsCount: number;
  isPreviousBatch?: boolean;
  imageUrl?: string;
  accentPattern: 'blueprint' | 'grid' | 'editorial';
  week1Video?: CourseVideo | null;
  modules: CourseModule[];
  resources?: CourseResource[];
  assignments?: CourseAssignment[];
  googleFormQuiz?: GoogleFormQuizConfig;
  quiz: {
    id: string;
    title: string;
    passingScore: number;
    questions: QuizQuestion[];
  };
}

export interface QuizAttempt {
  quizId: string;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  submittedAt: string;
  source?: 'portal' | 'google-form' | 'faculty';
}

export interface MarksRecord {
  exerciseScore: number | null;
  quizScore: number | null;
  assignmentScore: number | null;
  finalExamScore: number | null;
  weightedTotal: number | null;
  gradeLetter: string | null;
  instructorRemarks?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type PaymentStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentCode: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  amount: number;
  method: 'Bank Transfer' | 'JazzCash' | 'Easypaisa' | 'Campus Fee Desk';
  referenceNumber: string;
  receiptDataUrl?: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface CourseWithProgress extends Course {
  enrolled: boolean;
  paymentStatus: PaymentStatus;
  completedLessonIds: string[];
  totalLessons: number;
  progressPercent: number;
  lastAccessedLessonId?: string;
  latestQuizAttempt?: QuizAttempt;
  marks?: MarksRecord;
  myAssignmentSubmissions?: AssignmentSubmission[];
}

export interface UserProfile {
  id: string;
  name: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email: string;
  role: UserRole;
  studentId?: string;
  teacherCode?: string;
  roleTitle: string;
  education?: string;
  phone?: string;
  bio?: string;
  gender?: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;
  cnic?: string;
  country?: string;
  city?: string;
  address?: string;
  teacherBio?: string;
  teacherQualification?: string;
  teacherSpecialization?: string;
  teacherOfficeHours?: string;
  teacherPhone?: string;
  assignedCourseIds?: string[];
  avatarUrl: string;
  customLogoDataUrl?: string;
  weeklyGoalMinutes: number;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  courseId: string;
  lessonId: string;
  content: string;
  updatedAt: string;
}

export interface DailyActivity {
  date: string;
  label: string;
  minutes: number;
}

export interface Certificate {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  instructor: string;
  issuedAt: string;
  quizScorePercent: number;
  gradeLetter?: string;
  credentialId: string;
}

export interface UploadedCertificate {
  id: string;
  userId: string;
  studentName: string;
  studentEmail: string;
  studentCode: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  fileName?: string;
  mimeType?: string;
  fileUrl: string;
  isLocalUpload: boolean;
  issuedAt: string;
  issuedBy: string;
}

export interface ProgressSummary {
  enrolledCount: number;
  completedCoursesCount: number;
  totalLessonsCompleted: number;
  totalLessonsAcrossEnrolled: number;
  overallProgressPercent: number;
  averageQuizScore: number | null;
  averageMarksScore: number | null;
  totalStudyMinutes: number;
  streakDays: number;
  weeklyGoalMinutes: number;
  weeklyMinutesLogged: number;
  dailyActivity: DailyActivity[];
  courseBreakdown: {
    courseId: string;
    code: string;
    title: string;
    category: string;
    batchName: string;
    completedLessons: number;
    totalLessons: number;
    progressPercent: number;
    quizScorePercent: number | null;
    marks: MarksRecord | null;
    status: 'Completed' | 'In Progress' | 'Not Started';
  }[];
  certificates: Certificate[];
  uploadedCertificates: UploadedCertificate[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  courseId?: string;
  createdAt: string;
}

export interface NoticeItem {
  id: string;
  type: 'news' | 'link';
  title: string;
  detail: string;
  url?: string;
  publishedAt: string;
}

export interface SupportComplaint {
  id: string;
  userId: string;
  senderRole?: UserRole;
  studentName: string;
  studentEmail: string;
  studentCode: string;
  courseId?: string;
  courseTitle?: string;
  category:
    | 'Payment & Fee'
    | 'Course Access'
    | 'Course & Timeline'
    | 'Marks & Progress'
    | 'Technical Issue'
    | 'General';
  subject: string;
  message: string;
  status: 'Open' | 'In Review' | 'Resolved';
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStudentEnrollmentRow {
  userId: string;
  studentName: string;
  studentEmail: string;
  studentCode: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  marks: MarksRecord;
}

export interface AdminQuizSubmissionRow {
  userId: string;
  studentName: string;
  studentCode: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  quizTitle: string;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  submittedAt: string;
  source?: 'portal' | 'google-form' | 'faculty';
}

export interface AdminPaidStudentSummary {
  id: string;
  name: string;
  email: string;
  studentId: string;
  roleTitle: string;
  education?: string;
  phone?: string;
  bio?: string;
  city?: string;
  country?: string;
  cnic?: string;
  gender?: string;
  avatarUrl: string;
  enrolledCount: number;
  paidCoursesCount: number;
  totalPaidAmount: number;
  averageProgress: number;
  averageMarks: number | null;
}

export interface AdminTeacherSummary {
  id: string;
  teacherCode?: string;
  name: string;
  email: string;
  roleTitle: string;
  avatarUrl: string;
  teacherQualification?: string;
  teacherSpecialization?: string;
  teacherOfficeHours?: string;
  teacherPhone?: string;
  teacherBio?: string;
  city?: string;
  cnic?: string;
  assignedCourseIds: string[];
  assignedCourseTitles: string[];
  enrolledStudentsCount: number;
  weeksCount: number;
  videosCount: number;
  assignmentsCount: number;
  gradedSubmissionsCount: number;
  pendingSubmissionsCount: number;
  averageStudentProgress: number;
  averageStudentMarks: number | null;
}

export interface AdminDashboardData {
  students: AdminPaidStudentSummary[];
  teachers: AdminTeacherSummary[];
  enrollmentRows: AdminStudentEnrollmentRow[];
  paymentRequests: PaymentRequest[];
  quizSubmissions: AdminQuizSubmissionRow[];
  assignmentSubmissions: AssignmentSubmission[];
  complaints: SupportComplaint[];
  uploadedCertificates: UploadedCertificate[];
  courses: Course[];
  notices: NoticeItem[];
}

export interface TeacherDashboardData {
  teacher: UserProfile;
  courses: Course[];
  enrollmentRows: AdminStudentEnrollmentRow[];
  assignmentSubmissions: AssignmentSubmission[];
  quizSubmissions: AdminQuizSubmissionRow[];
}
