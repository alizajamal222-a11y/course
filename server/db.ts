import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminDashboardData,
  AdminPaidStudentSummary,
  AdminQuizSubmissionRow,
  AdminStudentEnrollmentRow,
  AdminTeacherSummary,
  AssignmentSubmission,
  ChatMessage,
  Course,
  CourseAssignment,
  CourseModule,
  CourseResource,
  CourseTeacherSummary,
  CourseVideo,
  CourseWithProgress,
  DailyActivity,
  GoogleFormQuizConfig,
  Lesson,
  MarksRecord,
  NoticeItem,
  PaymentRequest,
  PaymentStatus,
  ProgressSummary,
  QuizAttempt,
  QuizQuestion,
  StudyNote,
  SupportComplaint,
  TeacherDashboardData,
  UploadedCertificate,
  UserProfile,
  UserRole,
} from '../src/types/academy.ts';
import { COURSES_CATALOG } from './coursesData.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  isGuestScholar?: boolean;
}

export interface StoredEnrollment {
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedLessonIds: string[];
  quizAttempts: QuizAttempt[];
  marks?: MarksRecord;
  studyMinutesByDay: Record<string, number>;
  lastAccessedLessonId?: string;
}

interface StoredNote extends StudyNote {
  userId: string;
}

interface StoredChatMessage extends ChatMessage {
  userId: string;
}

interface CourseOverride {
  title?: string;
  subtitle?: string;
  batchName?: string;
  feeAmount?: number;
  estimatedHours?: number;
  totalWeeks?: number;
  timelineLabel?: string;
  teacherId?: string;
  instructor?: string;
}

interface AcademyDatabase {
  users: StoredUser[];
  enrollments: StoredEnrollment[];
  paymentRequests: PaymentRequest[];
  complaints: SupportComplaint[];
  uploadedCertificates: UploadedCertificate[];
  notes: StoredNote[];
  chatMessages: StoredChatMessage[];
  customCourses: Course[];
  courseOverrides: Record<string, CourseOverride>;
  week1VideosByCourse: Record<string, CourseVideo | null>;
  extraModulesByCourse: Record<string, CourseModule[]>;
  moduleVideosByCourse: Record<string, Record<string, CourseVideo | null>>;
  extraLessonsByCourse: Record<string, { moduleId: string; lesson: Lesson }[]>;
  extraResourcesByCourse: Record<string, CourseResource[]>;
  extraQuizQuestionsByCourse: Record<string, QuizQuestion[]>;
  replacedQuizByCourse?: Record<string, { title?: string; passingScore?: number; questions: QuizQuestion[] }>;
  googleFormsByCourse: Record<string, GoogleFormQuizConfig>;
  assignmentsByCourse: Record<string, CourseAssignment[]>;
  assignmentSubmissions: AssignmentSubmission[];
  notices: NoticeItem[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const VIDEO_UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'videos');
export const CERT_UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'certificates');
export const ASSIGNMENT_UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'assignments');
const DB_PATH = path.join(DATA_DIR, 'academy-db-v7.json');
const OWNER_ADMIN_ID = 'admin-aliza-owner';
export const OWNER_ADMIN_EMAIL = 'alizajamal222@gmail.com';
const ENV_ADMIN_ID = 'admin-env-pdc';

// Pre-computed salted scrypt hash for the authorized administrator account (no plaintext password stored)
const INITIAL_OWNER_ADMIN_HASH =
  '13b1fe74a07a905ee1a7a807f110c23c:701639720f1e722badcda304f845717753b919f660fd80c73c6e37ca71baa57ce4b83da4443058dee0268e3936bfc501cc7ac9fd05344774f0e8dcb59ae18e18';

export function canonicalizeEmail(rawEmail: string): string {
  const normalized = rawEmail.trim().toLowerCase();
  if (normalized === 'alizajamal222@gmail.con') {
    return OWNER_ADMIN_EMAIL;
  }
  return normalized;
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function computeMarksSummary(marks: {
  exerciseScore: number | null;
  quizScore: number | null;
  assignmentScore: number | null;
  finalExamScore: number | null;
}): { weightedTotal: number | null; gradeLetter: string | null; enteredCount: number } {
  const weights: { score: number | null; weight: number }[] = [
    { score: marks.exerciseScore, weight: 0.2 },
    { score: marks.quizScore, weight: 0.25 },
    { score: marks.assignmentScore, weight: 0.25 },
    { score: marks.finalExamScore, weight: 0.3 },
  ];

  let totalWeight = 0;
  let weightedSum = 0;
  let enteredCount = 0;

  for (const item of weights) {
    if (typeof item.score === 'number' && Number.isFinite(item.score)) {
      weightedSum += item.score * item.weight;
      totalWeight += item.weight;
      enteredCount += 1;
    }
  }

  if (totalWeight === 0) {
    return { weightedTotal: null, gradeLetter: null, enteredCount: 0 };
  }

  const weightedTotal = Math.round(weightedSum / totalWeight);
  let gradeLetter = 'F';
  if (weightedTotal >= 90) gradeLetter = 'A+';
  else if (weightedTotal >= 85) gradeLetter = 'A';
  else if (weightedTotal >= 80) gradeLetter = 'A-';
  else if (weightedTotal >= 75) gradeLetter = 'B+';
  else if (weightedTotal >= 70) gradeLetter = 'B';
  else if (weightedTotal >= 65) gradeLetter = 'C+';
  else if (weightedTotal >= 60) gradeLetter = 'C';
  else if (weightedTotal >= 50) gradeLetter = 'D';

  return { weightedTotal, gradeLetter, enteredCount };
}

function createInitialDatabase(): AcademyDatabase {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: OWNER_ADMIN_ID,
        name: 'Aliza Jamal',
        firstName: 'Aliza',
        lastName: 'Jamal',
        email: OWNER_ADMIN_EMAIL,
        passwordHash: INITIAL_OWNER_ADMIN_HASH,
        role: 'admin',
        roleTitle: 'Al-Kawthar University PDC · Administrator',
        avatarUrl: '/assets/aistudio/Al-Kawthar_University_Emblem_Refinement_b9067194.png',
        weeklyGoalMinutes: 180,
        createdAt: now,
      },
    ],
    enrollments: [],
    paymentRequests: [],
    complaints: [],
    uploadedCertificates: [],
    notes: [],
    chatMessages: [],
    customCourses: [],
    courseOverrides: {},
    week1VideosByCourse: {},
    extraModulesByCourse: {},
    moduleVideosByCourse: {},
    extraLessonsByCourse: {},
    extraResourcesByCourse: {},
    extraQuizQuestionsByCourse: {},
    googleFormsByCourse: {},
    assignmentsByCourse: {},
    assignmentSubmissions: [],
    notices: [
      {
        id: 'notice-1',
        type: 'news',
        title: 'Social Media Marketing Enrollment Open',
        detail:
          'Students can register an account, pay course fees via JazzCash, Easypaisa, or Bank Transfer, and submit their reference number for verification.',
        publishedAt: isoDateDaysAgo(0),
      },
    ],
  };
}

let memoryDb: AcademyDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureDbLoaded(): AcademyDatabase {
  if (memoryDb) return memoryDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(CERT_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(ASSIGNMENT_UPLOAD_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AcademyDatabase;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.enrollments)) {
        parsed.paymentRequests = Array.isArray(parsed.paymentRequests) ? parsed.paymentRequests : [];
        parsed.complaints = Array.isArray(parsed.complaints) ? parsed.complaints : [];
        parsed.uploadedCertificates = Array.isArray(parsed.uploadedCertificates)
          ? parsed.uploadedCertificates
          : [];
        parsed.customCourses = Array.isArray(parsed.customCourses) ? parsed.customCourses : [];
        parsed.courseOverrides = parsed.courseOverrides || {};
        parsed.week1VideosByCourse = parsed.week1VideosByCourse || {};
        parsed.extraModulesByCourse = parsed.extraModulesByCourse || {};
        parsed.moduleVideosByCourse = parsed.moduleVideosByCourse || {};
        parsed.extraLessonsByCourse = parsed.extraLessonsByCourse || {};
        parsed.extraResourcesByCourse = parsed.extraResourcesByCourse || {};
        parsed.extraQuizQuestionsByCourse = parsed.extraQuizQuestionsByCourse || {};
        parsed.replacedQuizByCourse = parsed.replacedQuizByCourse || {};
        parsed.googleFormsByCourse = parsed.googleFormsByCourse || {};
        parsed.assignmentsByCourse = parsed.assignmentsByCourse || {};
        parsed.assignmentSubmissions = Array.isArray(parsed.assignmentSubmissions)
          ? parsed.assignmentSubmissions
          : [];
        parsed.notices = Array.isArray(parsed.notices) ? parsed.notices : [];
        memoryDb = parsed;
        return memoryDb;
      }
    } catch {
      // Fall back to fresh seeded DB
    }
  }
  memoryDb = createInitialDatabase();
  persistSync(memoryDb);
  return memoryDb;
}

function persistSync(db: AcademyDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

function queuePersist(db: AcademyDatabase): Promise<void> {
  writeQueue = writeQueue.then(() => {
    persistSync(db);
  });
  return writeQueue;
}

function resolveTeacherForCourse(db: AcademyDatabase, course: Course, override?: CourseOverride): StoredUser | undefined {
  if (override?.teacherId) {
    const byOverride = db.users.find((u) => u.id === override.teacherId && u.role === 'teacher');
    if (byOverride) return byOverride;
  }
  if (course.teacherId) {
    const byCourseId = db.users.find((u) => u.id === course.teacherId && u.role === 'teacher');
    if (byCourseId) return byCourseId;
  }
  const assignedTeacher = db.users.find(
    (u) => u.role === 'teacher' && Array.isArray(u.assignedCourseIds) && u.assignedCourseIds.includes(course.id)
  );
  if (assignedTeacher) return assignedTeacher;
  return db.users.find(
    (u) => u.role === 'teacher' && u.name.toLowerCase() === course.instructor.toLowerCase()
  );
}

export function getAllCatalogCourses(): Course[] {
  const db = ensureDbLoaded();
  const baseCourses = [...COURSES_CATALOG, ...db.customCourses];
  return baseCourses.map((course) => {
    const override = db.courseOverrides[course.id];
    const extraModules = db.extraModulesByCourse[course.id] || [];
    const extraLessons = db.extraLessonsByCourse[course.id] || [];
    const extraResources = db.extraResourcesByCourse[course.id] || [];
    const extraQuestions = db.extraQuizQuestionsByCourse[course.id] || [];
    const assignments = db.assignmentsByCourse[course.id] || course.assignments || [];
    const googleFormQuiz = db.googleFormsByCourse[course.id] || course.googleFormQuiz;
    const moduleVideoMap = db.moduleVideosByCourse[course.id] || {};

    const week1Video =
      course.id in db.week1VideosByCourse
        ? db.week1VideosByCourse[course.id]
        : (course.week1Video ?? null);

    const baseAndExtraModules = [...course.modules, ...extraModules];
    const clonedModules: CourseModule[] = baseAndExtraModules.map((m, idx) => {
      let modVideo: CourseVideo | null = m.video ?? null;
      if (m.id in moduleVideoMap) {
        modVideo = moduleVideoMap[m.id];
      } else if (idx === 0) {
        modVideo = week1Video;
      }
      return {
        ...m,
        video: modVideo,
        lessons: [...m.lessons],
      };
    });

    for (const item of extraLessons) {
      const targetMod = clonedModules.find((m) => m.id === item.moduleId) || clonedModules[0];
      if (targetMod && !targetMod.lessons.some((l) => l.id === item.lesson.id)) {
        targetMod.lessons.push(item.lesson);
      }
    }

    const baseResources = course.resources ? [...course.resources] : [];
    for (const resItem of extraResources) {
      if (!baseResources.some((r) => r.id === resItem.id)) {
        baseResources.push(resItem);
      }
    }

    const replacedQuiz = db.replacedQuizByCourse?.[course.id];
    const mergedQuestions = replacedQuiz
      ? [...replacedQuiz.questions]
      : [...course.quiz.questions];
    if (!replacedQuiz) {
      for (const qItem of extraQuestions) {
        if (!mergedQuestions.some((q) => q.id === qItem.id)) {
          mergedQuestions.push(qItem);
        }
      }
    }

    const teacherUser = resolveTeacherForCourse(db, course, override);
    const teacherProfile: CourseTeacherSummary = teacherUser
      ? {
          id: teacherUser.id,
          name: teacherUser.name,
          email: teacherUser.email,
          avatarUrl: teacherUser.avatarUrl,
          qualification: teacherUser.teacherQualification || teacherUser.education,
          specialization: teacherUser.teacherSpecialization || teacherUser.roleTitle,
          officeHours: teacherUser.teacherOfficeHours,
          bio: teacherUser.teacherBio,
        }
      : {
          name: override?.instructor || course.instructor,
          avatarUrl: '/assets/aistudio/Al-Kawthar_University_Emblem_Refinement_b9067194.png',
          specialization: course.instructorRole,
        };

    const resolvedTotalWeeks = override?.totalWeeks ?? course.totalWeeks;
    const resolvedTimelineLabel =
      override?.timelineLabel ?? course.timelineLabel ?? `${resolvedTotalWeeks} Weeks`;

    return {
      ...course,
      title: override?.title ?? course.title,
      subtitle: override?.subtitle ?? course.subtitle,
      batchName: override?.batchName ?? course.batchName,
      feeAmount: override?.feeAmount ?? course.feeAmount,
      estimatedHours: override?.estimatedHours ?? course.estimatedHours,
      totalWeeks: resolvedTotalWeeks,
      timelineLabel: resolvedTimelineLabel,
      instructor: teacherUser?.name || override?.instructor || course.instructor,
      teacherId: teacherUser?.id || course.teacherId,
      teacherProfile,
      week1Video: clonedModules[0]?.video ?? week1Video,
      modules: clonedModules,
      resources: baseResources,
      assignments,
      googleFormQuiz,
      quiz: {
        ...course.quiz,
        title: replacedQuiz?.title || course.quiz.title,
        passingScore: replacedQuiz?.passingScore ?? course.quiz.passingScore,
        questions: mergedQuestions,
      },
    };
  });
}

export function toPublicUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    name: user.name,
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    email: user.email,
    role: user.role || 'student',
    studentId: user.studentId,
    teacherCode: user.teacherCode,
    roleTitle: user.roleTitle,
    education: user.education,
    phone: user.phone,
    bio: user.bio,
    gender: user.gender,
    dateOfBirth: user.dateOfBirth,
    cnic: user.cnic,
    country: user.country,
    city: user.city,
    address: user.address,
    teacherBio: user.teacherBio,
    teacherQualification: user.teacherQualification,
    teacherSpecialization: user.teacherSpecialization,
    teacherOfficeHours: user.teacherOfficeHours,
    teacherPhone: user.teacherPhone,
    assignedCourseIds: user.assignedCourseIds,
    avatarUrl: user.avatarUrl,
    customLogoDataUrl: user.customLogoDataUrl,
    weeklyGoalMinutes: user.weeklyGoalMinutes,
    createdAt: user.createdAt,
  };
}

export function findUserById(userId: string): StoredUser | undefined {
  const db = ensureDbLoaded();
  return db.users.find((u) => u.id === userId);
}

export function findUserByEmailAndRole(email: string, role: UserRole): StoredUser | undefined {
  const db = ensureDbLoaded();
  const normalized = canonicalizeEmail(email);
  return db.users.find((u) => (u.role || 'student') === role && canonicalizeEmail(u.email) === normalized);
}

export function findTeacherByIdentifier(identifier: string): StoredUser | undefined {
  const db = ensureDbLoaded();
  const raw = identifier.trim();
  const normalizedEmail = canonicalizeEmail(raw);
  const lowerId = raw.toLowerCase();
  return db.users.find(
    (u) =>
      u.role === 'teacher' &&
      (canonicalizeEmail(u.email) === normalizedEmail ||
        (u.teacherCode && u.teacherCode.toLowerCase() === lowerId))
  );
}

export async function getOrCreateEnvAdminUser(): Promise<StoredUser> {
  const db = ensureDbLoaded();
  let admin = db.users.find((u) => u.id === OWNER_ADMIN_ID || u.id === ENV_ADMIN_ID);
  if (!admin) {
    admin = createInitialDatabase().users[0];
    db.users.push(admin);
    await queuePersist(db);
  }
  return admin;
}

export async function updateAdminPasswordHash(userId: string, newPasswordHash: string): Promise<boolean> {
  const db = ensureDbLoaded();
  const admin = db.users.find((u) => u.id === userId && u.role === 'admin');
  if (!admin) return false;
  admin.passwordHash = newPasswordHash;
  await queuePersist(db);
  return true;
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  roleTitle?: string;
  education?: string;
  phone?: string;
  city?: string;
}): Promise<StoredUser> {
  const db = ensureDbLoaded();
  const studentCount = db.users.filter((u) => u.role === 'student').length + 1;
  const studentCode = `AKU-PDC-2026-${String(studentCount).padStart(3, '0')}`;
  const cleanName = input.name.trim();
  const parts = cleanName.split(/\s+/);
  const firstName = parts[0] || cleanName;
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';

  const newUser: StoredUser = {
    id: `user-${crypto.randomUUID()}`,
    name: cleanName,
    firstName,
    lastName,
    email: canonicalizeEmail(input.email),
    passwordHash: input.passwordHash,
    role: 'student',
    studentId: studentCode,
    roleTitle: input.roleTitle?.trim() || 'Student',
    education: input.education?.trim().slice(0, 100) || '',
    phone: input.phone?.trim().slice(0, 40) || '',
    bio: '',
    country: '',
    city: input.city?.trim().slice(0, 60) || '',
    avatarUrl: '/src/assets/images/avatar_student_default_1796459082278.jpg',
    weeklyGoalMinutes: 150,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  await queuePersist(db);
  return newUser;
}

export async function createTeacherAccount(input: {
  teacherCode?: string;
  name: string;
  email: string;
  passwordHash: string;
  qualification?: string;
  specialization?: string;
  officeHours?: string;
  phone?: string;
  bio?: string;
  courseId?: string;
  courseIds?: string[];
}): Promise<StoredUser> {
  const db = ensureDbLoaded();
  const cleanName = input.name.trim();
  const parts = cleanName.split(/\s+/);
  const teacherCount = db.users.filter((u) => u.role === 'teacher').length + 1;
  const teacherCode =
    input.teacherCode?.trim().toUpperCase() ||
    `TCH-2026-${String(teacherCount).padStart(2, '0')}`;
  const catalogIds = new Set(getAllCatalogCourses().map((c) => c.id));
  const assignedSet = new Set<string>();
  if (input.courseId && catalogIds.has(input.courseId)) {
    assignedSet.add(input.courseId);
  }
  if (Array.isArray(input.courseIds)) {
    for (const cid of input.courseIds) {
      if (typeof cid === 'string' && catalogIds.has(cid.trim())) {
        assignedSet.add(cid.trim());
      }
    }
  }
  const assignedCourseIds = Array.from(assignedSet);

  const teacher: StoredUser = {
    id: `teacher-${crypto.randomUUID().slice(0, 8)}`,
    teacherCode,
    name: cleanName,
    firstName: parts[0] || cleanName,
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : '',
    email: canonicalizeEmail(input.email),
    passwordHash: input.passwordHash,
    role: 'teacher',
    roleTitle: input.specialization?.trim() || 'Faculty Instructor',
    education: input.qualification?.trim() || '',
    teacherQualification: input.qualification?.trim() || '',
    teacherSpecialization: input.specialization?.trim() || '',
    teacherOfficeHours: input.officeHours?.trim() || '',
    teacherPhone: input.phone?.trim() || '',
    teacherBio: input.bio?.trim() || '',
    assignedCourseIds,
    avatarUrl: '/src/assets/images/avatar_student_default_1796459082278.jpg',
    weeklyGoalMinutes: 180,
    createdAt: new Date().toISOString(),
  };

  for (const cid of assignedCourseIds) {
    db.courseOverrides[cid] = {
      ...(db.courseOverrides[cid] || {}),
      teacherId: teacher.id,
      instructor: teacher.name,
    };
  }

  db.users.push(teacher);
  await queuePersist(db);
  return teacher;
}

export async function assignTeacherToCourse(teacherId: string, courseId: string): Promise<boolean> {
  const db = ensureDbLoaded();
  const teacher = db.users.find((u) => u.id === teacherId && u.role === 'teacher');
  const course = getAllCatalogCourses().find((c) => c.id === courseId);
  if (!teacher || !course) return false;

  const set = new Set(teacher.assignedCourseIds || []);
  set.add(courseId);
  teacher.assignedCourseIds = Array.from(set);
  db.courseOverrides[courseId] = {
    ...(db.courseOverrides[courseId] || {}),
    teacherId: teacher.id,
    instructor: teacher.name,
  };
  await queuePersist(db);
  return true;
}

export async function updateUserProfile(
  userId: string,
  updates: {
    name?: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    roleTitle?: string;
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
    weeklyGoalMinutes?: number;
    avatarUrl?: string;
    customLogoDataUrl?: string | null;
  }
): Promise<StoredUser | null> {
  const db = ensureDbLoaded();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  if (typeof updates.firstName === 'string') {
    user.firstName = updates.firstName.trim().slice(0, 40);
  }
  if (typeof updates.middleName === 'string') {
    user.middleName = updates.middleName.trim().slice(0, 40);
  }
  if (typeof updates.lastName === 'string') {
    user.lastName = updates.lastName.trim().slice(0, 40);
  }

  if (typeof updates.name === 'string' && updates.name.trim().length > 0) {
    user.name = updates.name.trim().slice(0, 80);
  } else if (typeof updates.firstName === 'string' || typeof updates.lastName === 'string') {
    const composed = [user.firstName, user.middleName, user.lastName]
      .filter((s) => typeof s === 'string' && s.trim().length > 0)
      .join(' ')
      .trim();
    if (composed) {
      user.name = composed.slice(0, 80);
    }
  }

  if (typeof updates.roleTitle === 'string') {
    user.roleTitle = updates.roleTitle.trim().slice(0, 80) || user.roleTitle;
  }
  if (typeof updates.education === 'string') {
    user.education = updates.education.trim().slice(0, 100);
  }
  if (typeof updates.phone === 'string') {
    user.phone = updates.phone.trim().slice(0, 40);
  }
  if (typeof updates.bio === 'string') {
    user.bio = updates.bio.trim().slice(0, 500);
  }
  if (updates.gender && ['Male', 'Female', 'Other'].includes(updates.gender)) {
    user.gender = updates.gender;
  }
  if (typeof updates.dateOfBirth === 'string') {
    user.dateOfBirth = updates.dateOfBirth.trim().slice(0, 20);
  }
  if (typeof updates.cnic === 'string') {
    user.cnic = updates.cnic.trim().slice(0, 30);
  }
  if (typeof updates.country === 'string') {
    user.country = updates.country.trim().slice(0, 60);
  }
  if (typeof updates.city === 'string') {
    user.city = updates.city.trim().slice(0, 60);
  }
  if (typeof updates.address === 'string') {
    user.address = updates.address.trim().slice(0, 250);
  }
  if (typeof updates.teacherBio === 'string') {
    user.teacherBio = updates.teacherBio.trim().slice(0, 500);
  }
  if (typeof updates.teacherQualification === 'string') {
    user.teacherQualification = updates.teacherQualification.trim().slice(0, 120);
    user.education = user.teacherQualification;
  }
  if (typeof updates.teacherSpecialization === 'string') {
    user.teacherSpecialization = updates.teacherSpecialization.trim().slice(0, 120);
  }
  if (typeof updates.teacherOfficeHours === 'string') {
    user.teacherOfficeHours = updates.teacherOfficeHours.trim().slice(0, 100);
  }
  if (typeof updates.teacherPhone === 'string') {
    user.teacherPhone = updates.teacherPhone.trim().slice(0, 40);
  }
  if (typeof updates.weeklyGoalMinutes === 'number' && Number.isFinite(updates.weeklyGoalMinutes)) {
    user.weeklyGoalMinutes = Math.max(30, Math.min(1200, Math.round(updates.weeklyGoalMinutes)));
  }
  if (typeof updates.avatarUrl === 'string' && updates.avatarUrl.trim().length > 0) {
    user.avatarUrl = updates.avatarUrl.trim();
  }
  if (updates.customLogoDataUrl === null) {
    delete user.customLogoDataUrl;
  } else if (typeof updates.customLogoDataUrl === 'string') {
    user.customLogoDataUrl = updates.customLogoDataUrl;
  }

  for (const pay of db.paymentRequests) {
    if (pay.userId === user.id) pay.studentName = user.name;
  }
  for (const cmp of db.complaints) {
    if (cmp.userId === user.id) cmp.studentName = user.name;
  }
  for (const sub of db.assignmentSubmissions) {
    if (sub.userId === user.id) sub.studentName = user.name;
  }

  await queuePersist(db);
  return user;
}

function computeCourseProgressPercent(course: Course, enrollment?: StoredEnrollment): number {
  const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const totalLessons = allLessonIds.length;
  if (!enrollment || totalLessons === 0) return 0;

  const completedCount = enrollment.completedLessonIds.filter((id) => allLessonIds.includes(id)).length;
  const lessonPct = Math.round((completedCount / totalLessons) * 100);

  if (enrollment.marks) {
    const { enteredCount } = computeMarksSummary({
      exerciseScore: enrollment.marks.exerciseScore,
      quizScore: enrollment.marks.quizScore,
      assignmentScore: enrollment.marks.assignmentScore,
      finalExamScore: enrollment.marks.finalExamScore,
    });
    const marksPct =
      enrollment.marks.finalExamScore !== null
        ? 100
        : Math.round((enteredCount / 4) * 100);
    return Math.max(lessonPct, marksPct);
  }

  return lessonPct;
}

export function getLatestPaymentStatus(userId: string, courseId: string): PaymentStatus {
  const db = ensureDbLoaded();
  const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
  const requests = db.paymentRequests
    .filter((p) => p.userId === userId && p.courseId === courseId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  if (requests.some((r) => r.status === 'approved') || enrollment) {
    return 'approved';
  }
  return requests[0]?.status ?? 'none';
}

export function getPaymentRequestsForUser(userId: string): PaymentRequest[] {
  const db = ensureDbLoaded();
  return db.paymentRequests
    .filter((p) => p.userId === userId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export async function submitPaymentRequest(input: {
  userId: string;
  courseId: string;
  method: PaymentRequest['method'];
  referenceNumber: string;
  receiptDataUrl?: string;
  note?: string;
}): Promise<PaymentRequest> {
  const db = ensureDbLoaded();
  const user = findUserById(input.userId);
  if (!user) throw new Error('Student account not found.');
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) throw new Error('Course not found.');

  const currentStatus = getLatestPaymentStatus(user.id, course.id);
  if (currentStatus === 'approved') {
    throw new Error('Payment is already approved for this course.');
  }
  if (currentStatus === 'pending') {
    throw new Error('Your fee payment verification is already pending administrator review.');
  }

  const reqItem: PaymentRequest = {
    id: `pay-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    studentName: user.name,
    studentEmail: user.email,
    studentCode: user.studentId || 'AKU-PDC',
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    amount: course.feeAmount,
    method: input.method,
    referenceNumber: input.referenceNumber.trim().slice(0, 60),
    receiptDataUrl: input.receiptDataUrl,
    note: input.note?.trim().slice(0, 240) || undefined,
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };

  db.paymentRequests.unshift(reqItem);
  await queuePersist(db);
  return reqItem;
}

export async function reviewPaymentRequest(input: {
  paymentId: string;
  status: 'approved' | 'rejected';
  adminName: string;
}): Promise<PaymentRequest | null> {
  const db = ensureDbLoaded();
  const payment = db.paymentRequests.find((p) => p.id === input.paymentId);
  if (!payment) return null;

  payment.status = input.status;
  payment.reviewedAt = new Date().toISOString();
  payment.reviewedBy = input.adminName;

  if (input.status === 'approved') {
    await enrollUserInCourse(payment.userId, payment.courseId);
  } else {
    await queuePersist(db);
  }
  return payment;
}

export function getCoursesForUser(userId: string): CourseWithProgress[] {
  const db = ensureDbLoaded();
  const user = findUserById(userId);
  const isAdmin = user?.role === 'admin';
  const isTeacher = user?.role === 'teacher';
  const catalog = getAllCatalogCourses();

  const visibleCourses = isTeacher
    ? catalog.filter((course) => isTeacherAuthorizedForCourse(userId, course.id))
    : catalog;

  return visibleCourses.map((course) => {
    const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const totalLessons = allLessonIds.length;
    const enrollment = db.enrollments.find((e) => e.userId === userId && e.courseId === course.id);
    const hasAccess = isAdmin || isTeacher;
    const paymentStatus: PaymentStatus = hasAccess
      ? 'approved'
      : getLatestPaymentStatus(userId, course.id);
    const completed = enrollment
      ? enrollment.completedLessonIds.filter((id) => allLessonIds.includes(id))
      : [];
    const progressPercent = computeCourseProgressPercent(course, enrollment);
    const latestQuizAttempt = enrollment?.quizAttempts.length
      ? enrollment.quizAttempts[enrollment.quizAttempts.length - 1]
      : undefined;
    const myAssignmentSubmissions = db.assignmentSubmissions.filter(
      (s) => s.userId === userId && s.courseId === course.id
    );

    return {
      ...course,
      enrolled: Boolean(enrollment) || hasAccess,
      paymentStatus,
      completedLessonIds: completed,
      totalLessons,
      progressPercent,
      lastAccessedLessonId: enrollment?.lastAccessedLessonId || allLessonIds[0],
      latestQuizAttempt,
      marks: enrollment?.marks,
      myAssignmentSubmissions,
    };
  });
}

export async function enrollUserInCourse(userId: string, courseId: string): Promise<StoredEnrollment> {
  const db = ensureDbLoaded();
  const existing = db.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
  if (existing) return existing;

  const course = getAllCatalogCourses().find((c) => c.id === courseId);
  const firstLessonId = course?.modules[0]?.lessons[0]?.id;
  const created: StoredEnrollment = {
    userId,
    courseId,
    enrolledAt: new Date().toISOString(),
    completedLessonIds: [],
    quizAttempts: [],
    studyMinutesByDay: {},
    lastAccessedLessonId: firstLessonId,
  };
  db.enrollments.push(created);
  await queuePersist(db);
  return created;
}

export async function toggleLessonCompletion(input: {
  userId: string;
  courseId: string;
  lessonId: string;
  completed: boolean;
  studyMinutes?: number;
}): Promise<StoredEnrollment> {
  const db = ensureDbLoaded();
  const user = findUserById(input.userId);
  let enrollment = db.enrollments.find(
    (e) => e.userId === input.userId && e.courseId === input.courseId
  );
  if (!enrollment) {
    if (
      user?.role !== 'admin' &&
      user?.role !== 'teacher' &&
      getLatestPaymentStatus(input.userId, input.courseId) !== 'approved'
    ) {
      throw new Error('Course enrollment requires an approved fee payment.');
    }
    enrollment = await enrollUserInCourse(input.userId, input.courseId);
  }

  const set = new Set(enrollment.completedLessonIds);
  if (input.completed) {
    set.add(input.lessonId);
    const todayKey = isoDateDaysAgo(0);
    const minutesToAdd = Math.max(5, Math.min(120, Math.round(input.studyMinutes ?? 15)));
    enrollment.studyMinutesByDay[todayKey] = (enrollment.studyMinutesByDay[todayKey] || 0) + minutesToAdd;
  } else {
    set.delete(input.lessonId);
  }
  enrollment.completedLessonIds = Array.from(set);
  enrollment.lastAccessedLessonId = input.lessonId;

  await queuePersist(db);
  return enrollment;
}

export async function recordQuizAttempt(input: {
  userId: string;
  courseId: string;
  answers: number[];
}): Promise<{ attempt: QuizAttempt; correctAnswers: number[] }> {
  const db = ensureDbLoaded();
  const user = findUserById(input.userId);
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) {
    throw new Error('Course not found');
  }

  let enrollment = db.enrollments.find(
    (e) => e.userId === input.userId && e.courseId === input.courseId
  );
  if (!enrollment) {
    if (
      user?.role !== 'admin' &&
      user?.role !== 'teacher' &&
      getLatestPaymentStatus(input.userId, input.courseId) !== 'approved'
    ) {
      throw new Error('Course enrollment requires an approved fee payment.');
    }
    enrollment = await enrollUserInCourse(input.userId, input.courseId);
  }

  const questions = course.quiz.questions;
  let correctCount = 0;
  const correctAnswers = questions.map((q) => q.correctIndex);
  questions.forEach((q, idx) => {
    if (input.answers[idx] === q.correctIndex) {
      correctCount += 1;
    }
  });

  const percentage = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
  const attempt: QuizAttempt = {
    quizId: course.quiz.id,
    score: correctCount,
    total: questions.length,
    percentage,
    passed: percentage >= course.quiz.passingScore,
    submittedAt: new Date().toISOString(),
    source: 'portal',
  };

  enrollment.quizAttempts.push(attempt);
  const existingMarks = enrollment.marks || {
    exerciseScore: null,
    quizScore: null,
    assignmentScore: null,
    finalExamScore: null,
    weightedTotal: null,
    gradeLetter: null,
  };
  const updatedMarksInput = {
    exerciseScore: existingMarks.exerciseScore,
    quizScore: percentage,
    assignmentScore: existingMarks.assignmentScore,
    finalExamScore: existingMarks.finalExamScore,
  };
  const summaryCalc = computeMarksSummary(updatedMarksInput);
  enrollment.marks = {
    ...existingMarks,
    ...updatedMarksInput,
    weightedTotal: summaryCalc.weightedTotal,
    gradeLetter: summaryCalc.gradeLetter,
    updatedAt: new Date().toISOString(),
    updatedBy: existingMarks.updatedBy || 'Automated Quiz Grading',
  };

  const todayKey = isoDateDaysAgo(0);
  enrollment.studyMinutesByDay[todayKey] = (enrollment.studyMinutesByDay[todayKey] || 0) + 12;

  await queuePersist(db);
  return { attempt, correctAnswers };
}

export function getProgressSummaryForUser(userId: string): ProgressSummary {
  const db = ensureDbLoaded();
  const user = findUserById(userId);
  const courses = getCoursesForUser(userId);
  const enrolledCourses = courses.filter((c) => c.enrolled);
  const userEnrollments = db.enrollments.filter((e) => e.userId === userId);

  const totalLessonsCompleted = enrolledCourses.reduce(
    (sum, c) => sum + c.completedLessonIds.length,
    0
  );
  const totalLessonsAcrossEnrolled = enrolledCourses.reduce((sum, c) => sum + c.totalLessons, 0);
  const overallProgressPercent =
    enrolledCourses.length > 0
      ? Math.round(
          enrolledCourses.reduce((sum, c) => sum + c.progressPercent, 0) / enrolledCourses.length
        )
      : 0;

  const completedCoursesCount = enrolledCourses.filter((c) => c.progressPercent === 100).length;

  const quizScores = enrolledCourses
    .map((c) => c.marks?.quizScore ?? c.latestQuizAttempt?.percentage)
    .filter((v): v is number => typeof v === 'number');
  const averageQuizScore =
    quizScores.length > 0
      ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
      : null;

  const markTotals = enrolledCourses
    .map((c) => c.marks?.weightedTotal)
    .filter((v): v is number => typeof v === 'number');
  const averageMarksScore =
    markTotals.length > 0
      ? Math.round(markTotals.reduce((a, b) => a + b, 0) / markTotals.length)
      : null;

  const minutesByDate: Record<string, number> = {};
  let totalStudyMinutes = 0;
  for (const enrollment of userEnrollments) {
    for (const [dateStr, mins] of Object.entries(enrollment.studyMinutesByDay)) {
      minutesByDate[dateStr] = (minutesByDate[dateStr] || 0) + mins;
      totalStudyMinutes += mins;
    }
  }

  const weekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const dailyActivity: DailyActivity[] = [];
  let weeklyMinutesLogged = 0;
  for (let i = 6; i >= 0; i -= 1) {
    const dateKey = isoDateDaysAgo(i);
    const dateObj = new Date(dateKey + 'T12:00:00');
    const minutes = minutesByDate[dateKey] || 0;
    weeklyMinutesLogged += minutes;
    dailyActivity.push({
      date: dateKey,
      label: weekdayFormatter.format(dateObj),
      minutes,
    });
  }

  let streakDays = 0;
  for (let i = 0; i < 30; i += 1) {
    const key = isoDateDaysAgo(i);
    if ((minutesByDate[key] || 0) > 0) {
      streakDays += 1;
    } else if (i > 0) {
      break;
    }
  }

  const courseBreakdown = enrolledCourses.map((c) => ({
    courseId: c.id,
    code: c.code,
    title: c.title,
    category: c.category,
    batchName: c.batchName,
    completedLessons: c.completedLessonIds.length,
    totalLessons: c.totalLessons,
    progressPercent: c.progressPercent,
    quizScorePercent: c.marks?.quizScore ?? c.latestQuizAttempt?.percentage ?? null,
    marks: c.marks ?? null,
    status: (
      c.progressPercent === 100
        ? 'Completed'
        : c.progressPercent > 0
          ? 'In Progress'
          : 'Not Started'
    ) as 'Completed' | 'In Progress' | 'Not Started',
  }));

  const certificates = enrolledCourses
    .filter(
      (c) =>
        c.progressPercent === 100 &&
        ((c.latestQuizAttempt?.passed ?? false) ||
          (typeof c.marks?.weightedTotal === 'number' && c.marks.weightedTotal >= 50))
    )
    .map((c) => ({
      courseId: c.id,
      courseCode: c.code,
      courseTitle: c.title,
      instructor: c.instructor,
      issuedAt: c.marks?.updatedAt || c.latestQuizAttempt?.submittedAt || new Date().toISOString(),
      quizScorePercent: c.marks?.weightedTotal ?? c.latestQuizAttempt?.percentage ?? 100,
      gradeLetter: c.marks?.gradeLetter ?? undefined,
      credentialId: `AKU-PDC-${c.code.replace(/[^A-Z0-9]/gi, '')}-${userId.slice(-4).toUpperCase()}`,
    }));

  const uploadedCertificates = db.uploadedCertificates
    .filter((cert) => cert.userId === userId)
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  return {
    enrolledCount: enrolledCourses.length,
    completedCoursesCount,
    totalLessonsCompleted,
    totalLessonsAcrossEnrolled,
    overallProgressPercent,
    averageQuizScore,
    averageMarksScore,
    totalStudyMinutes,
    streakDays,
    weeklyGoalMinutes: user?.weeklyGoalMinutes ?? 180,
    weeklyMinutesLogged,
    dailyActivity,
    courseBreakdown,
    certificates,
    uploadedCertificates,
  };
}

export function getNotesForCourse(userId: string, courseId: string): StudyNote[] {
  const db = ensureDbLoaded();
  return db.notes
    .filter((n) => n.userId === userId && n.courseId === courseId)
    .map(({ userId: _uid, ...rest }) => rest);
}

export async function saveStudyNote(input: {
  userId: string;
  courseId: string;
  lessonId: string;
  content: string;
}): Promise<StudyNote> {
  const db = ensureDbLoaded();
  const existing = db.notes.find(
    (n) => n.userId === input.userId && n.courseId === input.courseId && n.lessonId === input.lessonId
  );
  const updatedAt = new Date().toISOString();

  if (existing) {
    existing.content = input.content;
    existing.updatedAt = updatedAt;
    await queuePersist(db);
    const { userId: _uid, ...rest } = existing;
    return rest;
  }

  const created: StoredNote = {
    id: `note-${crypto.randomUUID()}`,
    userId: input.userId,
    courseId: input.courseId,
    lessonId: input.lessonId,
    content: input.content,
    updatedAt,
  };
  db.notes.push(created);
  await queuePersist(db);
  const { userId: _uid, ...rest } = created;
  return rest;
}

export function getChatHistoryForUser(userId: string): ChatMessage[] {
  const db = ensureDbLoaded();
  return db.chatMessages
    .filter((m) => m.userId === userId)
    .slice(-40)
    .map(({ userId: _uid, ...rest }) => rest);
}

export async function appendChatMessages(
  userId: string,
  messages: Omit<ChatMessage, 'id' | 'createdAt'>[]
): Promise<ChatMessage[]> {
  const db = ensureDbLoaded();
  const created: ChatMessage[] = messages.map((m) => {
    const item: StoredChatMessage = {
      id: `msg-${crypto.randomUUID()}`,
      userId,
      role: m.role,
      text: m.text,
      courseId: m.courseId,
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(item);
    const { userId: _uid, ...pub } = item;
    return pub;
  });

  const userMsgs = db.chatMessages.filter((m) => m.userId === userId);
  if (userMsgs.length > 60) {
    const keepIds = new Set(userMsgs.slice(-60).map((m) => m.id));
    db.chatMessages = db.chatMessages.filter((m) => m.userId !== userId || keepIds.has(m.id));
  }

  await queuePersist(db);
  return created;
}

export async function clearChatHistoryForUser(userId: string): Promise<void> {
  const db = ensureDbLoaded();
  db.chatMessages = db.chatMessages.filter((m) => m.userId !== userId);
  await queuePersist(db);
}

export function getNotices(): NoticeItem[] {
  const db = ensureDbLoaded();
  return [...db.notices].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function addNotice(input: {
  type: 'news' | 'link';
  title: string;
  detail: string;
  url?: string;
}): Promise<NoticeItem> {
  const db = ensureDbLoaded();
  const created: NoticeItem = {
    id: `notice-${crypto.randomUUID()}`,
    type: input.type,
    title: input.title,
    detail: input.detail,
    url: input.url,
    publishedAt: new Date().toISOString().slice(0, 10),
  };
  db.notices.unshift(created);
  await queuePersist(db);
  return created;
}

export async function deleteNotice(noticeId: string): Promise<boolean> {
  const db = ensureDbLoaded();
  const before = db.notices.length;
  db.notices = db.notices.filter((n) => n.id !== noticeId);
  if (db.notices.length === before) return false;
  await queuePersist(db);
  return true;
}

// Student Support & Complaints Box
export function getComplaintsForUser(userId: string): SupportComplaint[] {
  const db = ensureDbLoaded();
  return db.complaints
    .filter((c) => c.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitComplaint(input: {
  userId: string;
  courseId?: string;
  category: SupportComplaint['category'];
  subject: string;
  message: string;
}): Promise<SupportComplaint> {
  const db = ensureDbLoaded();
  const user = findUserById(input.userId);
  if (!user) throw new Error('Account not found.');
  const course = input.courseId
    ? getAllCatalogCourses().find((c) => c.id === input.courseId)
    : undefined;
  const now = new Date().toISOString();

  const item: SupportComplaint = {
    id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    senderRole: user.role || 'student',
    studentName: user.name,
    studentEmail: user.email,
    studentCode: user.teacherCode || user.studentId || 'AKU-PDC',
    courseId: course?.id,
    courseTitle: course ? `${course.code} — ${course.title}` : undefined,
    category: input.category,
    subject: input.subject.trim().slice(0, 140),
    message: input.message.trim().slice(0, 2000),
    status: 'Open',
    createdAt: now,
    updatedAt: now,
  };
  db.complaints.unshift(item);
  await queuePersist(db);
  return item;
}

export async function updateComplaint(input: {
  complaintId: string;
  status: SupportComplaint['status'];
  adminReply?: string;
}): Promise<SupportComplaint | null> {
  const db = ensureDbLoaded();
  const complaint = db.complaints.find((c) => c.id === input.complaintId);
  if (!complaint) return null;

  complaint.status = input.status;
  if (typeof input.adminReply === 'string') {
    complaint.adminReply = input.adminReply.trim().slice(0, 2000) || undefined;
  }
  complaint.updatedAt = new Date().toISOString();
  await queuePersist(db);
  return complaint;
}

// Course Management (Teacher & Admin)
export function isTeacherAuthorizedForCourse(teacherId: string, courseId: string): boolean {
  const teacher = findUserById(teacherId);
  if (!teacher || teacher.role !== 'teacher') return false;
  const course = getAllCatalogCourses().find((c) => c.id === courseId);
  if (!course) return false;
  if (course.teacherId === teacherId) return true;
  if (Array.isArray(teacher.assignedCourseIds) && teacher.assignedCourseIds.includes(courseId)) return true;
  return course.instructor.toLowerCase() === teacher.name.toLowerCase();
}

export async function updateCourseDetails(input: {
  courseId: string;
  title?: string;
  subtitle?: string;
  batchName?: string;
  feeAmount?: number;
  estimatedHours?: number;
  totalWeeks?: number;
  timelineLabel?: string;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) return null;

  const existing = db.courseOverrides[course.id] || {};
  const nextWeeks =
    typeof input.totalWeeks === 'number' && Number.isFinite(input.totalWeeks)
      ? Math.max(1, Math.min(52, Math.round(input.totalWeeks)))
      : undefined;

  db.courseOverrides[course.id] = {
    ...existing,
    ...(input.title?.trim() ? { title: input.title.trim().slice(0, 120) } : {}),
    ...(input.subtitle?.trim() ? { subtitle: input.subtitle.trim().slice(0, 300) } : {}),
    ...(input.batchName?.trim() ? { batchName: input.batchName.trim().slice(0, 60) } : {}),
    ...(typeof input.feeAmount === 'number' && Number.isFinite(input.feeAmount)
      ? { feeAmount: Math.max(0, Math.round(input.feeAmount)) }
      : {}),
    ...(typeof input.estimatedHours === 'number' && Number.isFinite(input.estimatedHours)
      ? { estimatedHours: Math.max(1, Math.min(500, Math.round(input.estimatedHours))) }
      : {}),
    ...(nextWeeks !== undefined ? { totalWeeks: nextWeeks } : {}),
    ...(input.timelineLabel?.trim()
      ? { timelineLabel: input.timelineLabel.trim().slice(0, 60) }
      : nextWeeks !== undefined && !existing.timelineLabel
        ? { timelineLabel: `${nextWeeks} Weeks` }
        : {}),
  };

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function replaceCourseQuizQuestions(input: {
  courseId: string;
  title?: string;
  passingScore?: number;
  questions: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
  }[];
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) return null;

  if (!db.replacedQuizByCourse) {
    db.replacedQuizByCourse = {};
  }

  db.replacedQuizByCourse[course.id] = {
    title: input.title?.trim().slice(0, 120) || course.quiz.title,
    passingScore:
      typeof input.passingScore === 'number' && Number.isFinite(input.passingScore)
        ? Math.max(10, Math.min(100, Math.round(input.passingScore)))
        : course.quiz.passingScore,
    questions: input.questions.map((q, idx) => ({
      id: `${course.id}-q-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`,
      prompt: q.prompt.trim(),
      options: q.options.map((o) => o.trim()).filter(Boolean),
      correctIndex: Math.max(0, Math.min(q.options.length - 1, Math.trunc(q.correctIndex) || 0)),
      explanation: q.explanation?.trim() || 'Verified by course faculty.',
    })),
  };

  // Switch active single quiz to portal quiz by clearing linked Google Form config
  delete db.googleFormsByCourse[course.id];
  delete db.extraQuizQuestionsByCourse[course.id];

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function createAdminCourse(input: {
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
  quizPrompt: string;
  quizOptions: string[];
  quizCorrectIndex: number;
}): Promise<Course> {
  const db = ensureDbLoaded();
  const slug = input.code
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const courseId = `${slug || 'course'}-${crypto.randomUUID().slice(0, 5)}`;

  const resources: CourseResource[] = [];
  if (input.resourceTitle?.trim() || input.resourceContent?.trim()) {
    resources.push({
      id: `${courseId}-r1`,
      title: input.resourceTitle?.trim() || `${input.code} Study Guide`,
      fileType: 'Handout',
      description: `Course study resource uploaded for ${input.title}.`,
      content: input.resourceContent?.trim() || input.lessonBody,
    });
  }

  const timelineLabel = input.timelineLabel?.trim() || `${input.totalWeeks} Weeks`;

  const course: Course = {
    id: courseId,
    code: input.code,
    title: input.title,
    subtitle: input.subtitle,
    category: input.category,
    level: input.level,
    instructor: input.instructor,
    instructorRole: 'Al-Kawthar University PDC Faculty',
    teacherId: input.teacherId,
    estimatedHours: input.estimatedHours,
    feeAmount: input.feeAmount,
    batchName: input.batchName,
    totalWeeks: input.totalWeeks,
    timelineLabel,
    currentWeek: 1,
    announcementsCount: 1,
    accentPattern: 'blueprint',
    resources,
    modules: [
      {
        id: `${courseId}-m1`,
        title: 'Week 1',
        description: input.subtitle,
        video: null,
        lessons: [
          {
            id: `${courseId}-l1`,
            title: input.lessonTitle,
            durationMinutes: 25,
            type: 'lecture',
            summary: input.lessonSummary,
            keyTakeaways: [input.lessonSummary],
            contentBlocks: [
              {
                heading: input.lessonTitle,
                body: input.lessonBody,
              },
            ],
          },
        ],
      },
    ],
    quiz: {
      id: `${courseId}-quiz`,
      title: `${input.code} Assessment`,
      passingScore: 70,
      questions: [
        {
          id: `${courseId}-q1`,
          prompt: input.quizPrompt,
          options: input.quizOptions,
          correctIndex: input.quizCorrectIndex,
          explanation: 'Verified by course faculty.',
        },
      ],
    },
  };

  if (input.teacherId) {
    const teacher = findUserById(input.teacherId);
    if (teacher && teacher.role === 'teacher') {
      teacher.assignedCourseIds = Array.from(new Set([...(teacher.assignedCourseIds || []), courseId]));
    }
  }

  db.customCourses.push(course);
  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === courseId) || course;
}

export async function addCourseModule(input: {
  courseId: string;
  title: string;
  description?: string;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) return null;

  const nextWeekNum = course.modules.length + 1;
  const cleanTitle = input.title.trim().slice(0, 120) || `Week ${nextWeekNum}`;
  const modId = `${course.id}-w${nextWeekNum}-${crypto.randomUUID().slice(0, 4)}`;
  const newMod: CourseModule = {
    id: modId,
    title: cleanTitle,
    description: input.description?.trim().slice(0, 300) || `${cleanTitle} overview and lectures.`,
    video: null,
    lessons: [
      {
        id: `${modId}-l1`,
        title: `${cleanTitle} · Overview`,
        durationMinutes: 20,
        type: 'lecture',
        summary: input.description?.trim() || `${cleanTitle} study notes and video session.`,
        keyTakeaways: [input.description?.trim() || `${cleanTitle} topics and exercises.`],
        contentBlocks: [
          {
            heading: cleanTitle,
            body: input.description?.trim() || `Review the ${cleanTitle} video and materials posted by your instructor.`,
          },
        ],
      },
    ],
  };

  if (!db.extraModulesByCourse[course.id]) {
    db.extraModulesByCourse[course.id] = [];
  }
  db.extraModulesByCourse[course.id].push(newMod);
  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function appendLessonToCourse(input: {
  courseId: string;
  moduleId?: string;
  title: string;
  type: Lesson['type'];
  durationMinutes: number;
  summary: string;
  body: string;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const catalog = getAllCatalogCourses();
  const course = catalog.find((c) => c.id === input.courseId);
  if (!course) return null;

  const lesson: Lesson = {
    id: `${course.id}-l-${crypto.randomUUID().slice(0, 6)}`,
    title: input.title,
    durationMinutes: input.durationMinutes,
    type: input.type,
    summary: input.summary,
    keyTakeaways: [input.summary],
    contentBlocks: [
      {
        heading: input.title,
        body: input.body,
      },
    ],
  };

  if (!db.extraLessonsByCourse[course.id]) {
    db.extraLessonsByCourse[course.id] = [];
  }
  const matchedModule = input.moduleId
    ? course.modules.find((m) => m.id === input.moduleId)
    : undefined;
  const targetModuleId = matchedModule?.id || course.modules[0]?.id || `${course.id}-m1`;
  db.extraLessonsByCourse[course.id].push({ moduleId: targetModuleId, lesson });

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function appendResourceToCourse(input: {
  courseId: string;
  title: string;
  fileType: string;
  description: string;
  content: string;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const catalog = getAllCatalogCourses();
  const course = catalog.find((c) => c.id === input.courseId);
  if (!course) return null;

  const resource: CourseResource = {
    id: `${course.id}-res-${crypto.randomUUID().slice(0, 6)}`,
    title: input.title.trim(),
    fileType: input.fileType.trim() || 'Handout',
    description: input.description.trim(),
    content: input.content.trim(),
  };

  if (!db.extraResourcesByCourse[course.id]) {
    db.extraResourcesByCourse[course.id] = [];
  }
  db.extraResourcesByCourse[course.id].push(resource);
  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function addQuizQuestionToCourse(input: {
  courseId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const catalog = getAllCatalogCourses();
  const course = catalog.find((c) => c.id === input.courseId);
  if (!course) return null;

  const question: QuizQuestion = {
    id: `${course.id}-q-${crypto.randomUUID().slice(0, 6)}`,
    prompt: input.prompt.trim(),
    options: input.options,
    correctIndex: input.correctIndex,
    explanation: input.explanation?.trim() || 'Verified by Al-Kawthar University PDC faculty.',
  };

  if (!db.extraQuizQuestionsByCourse[course.id]) {
    db.extraQuizQuestionsByCourse[course.id] = [];
  }
  db.extraQuizQuestionsByCourse[course.id].push(question);

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function setModuleVideo(input: {
  courseId: string;
  moduleId: string;
  video: CourseVideo;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) return null;

  const targetMod = course.modules.find((m) => m.id === input.moduleId) || course.modules[0];
  if (!targetMod) return null;

  if (!db.moduleVideosByCourse[course.id]) {
    db.moduleVideosByCourse[course.id] = {};
  }

  const previous = db.moduleVideosByCourse[course.id][targetMod.id];
  if (previous?.isLocalUpload && previous.fileName) {
    const oldFile = path.join(VIDEO_UPLOAD_DIR, path.basename(previous.fileName));
    if (fs.existsSync(oldFile)) {
      fs.unlinkSync(oldFile);
    }
  }

  db.moduleVideosByCourse[course.id][targetMod.id] = input.video;
  if (course.modules[0]?.id === targetMod.id) {
    db.week1VideosByCourse[course.id] = input.video;
  }

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function removeModuleVideo(courseId: string, moduleId: string): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === courseId);
  if (!course) return null;

  const targetMod = course.modules.find((m) => m.id === moduleId) || course.modules[0];
  if (!targetMod) return null;

  if (!db.moduleVideosByCourse[course.id]) {
    db.moduleVideosByCourse[course.id] = {};
  }

  const previous =
    db.moduleVideosByCourse[course.id][targetMod.id] ??
    (course.modules[0]?.id === targetMod.id ? db.week1VideosByCourse[course.id] : null) ??
    targetMod.video;
  if (previous?.isLocalUpload && previous.fileName) {
    const oldFile = path.join(VIDEO_UPLOAD_DIR, path.basename(previous.fileName));
    if (fs.existsSync(oldFile)) {
      fs.unlinkSync(oldFile);
    }
  }

  db.moduleVideosByCourse[course.id][targetMod.id] = null;
  if (course.modules[0]?.id === targetMod.id) {
    db.week1VideosByCourse[course.id] = null;
  }

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === courseId) || null;
}

export async function setWeek1Video(input: {
  courseId: string;
  video: CourseVideo;
}): Promise<Course | null> {
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  const firstModId = course?.modules[0]?.id || `${input.courseId}-w1`;
  return setModuleVideo({ courseId: input.courseId, moduleId: firstModId, video: input.video });
}

export async function removeWeek1Video(courseId: string): Promise<Course | null> {
  const course = getAllCatalogCourses().find((c) => c.id === courseId);
  const firstModId = course?.modules[0]?.id || `${courseId}-w1`;
  return removeModuleVideo(courseId, firstModId);
}

// Official Admin-Uploaded Student Certificates
export async function saveUploadedCertificate(input: {
  userId: string;
  courseId: string;
  title: string;
  fileUrl: string;
  fileName?: string;
  mimeType?: string;
  isLocalUpload: boolean;
  issuedBy: string;
}): Promise<UploadedCertificate> {
  const db = ensureDbLoaded();
  const student = db.users.find((u) => u.id === input.userId && u.role === 'student');
  if (!student) throw new Error('Student account not found.');
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) throw new Error('Course not found.');

  const cert: UploadedCertificate = {
    id: `cert-${crypto.randomUUID().slice(0, 8)}`,
    userId: student.id,
    studentName: student.name,
    studentEmail: student.email,
    studentCode: student.studentId || 'AKU-PDC',
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    title: input.title.trim().slice(0, 140) || `Certificate — ${course.title}`,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileUrl: input.fileUrl,
    isLocalUpload: input.isLocalUpload,
    issuedAt: new Date().toISOString(),
    issuedBy: input.issuedBy,
  };

  db.uploadedCertificates.unshift(cert);
  await queuePersist(db);
  return cert;
}

export async function deleteUploadedCertificate(certId: string): Promise<boolean> {
  const db = ensureDbLoaded();
  const target = db.uploadedCertificates.find((c) => c.id === certId);
  if (!target) return false;
  if (target.isLocalUpload && target.fileName) {
    const filePath = path.join(CERT_UPLOAD_DIR, path.basename(target.fileName));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  db.uploadedCertificates = db.uploadedCertificates.filter((c) => c.id !== certId);
  await queuePersist(db);
  return true;
}

// Google Form Quiz Integration & Automatic Marks Sync
export async function saveGoogleFormQuizConfig(input: {
  courseId: string;
  formId: string;
  title: string;
  responderUri: string;
  maxScore: number;
}): Promise<Course | null> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) return null;

  db.googleFormsByCourse[course.id] = {
    formId: input.formId.trim(),
    title: input.title.trim(),
    responderUri: input.responderUri.trim(),
    maxScore: Math.max(1, Math.round(input.maxScore || 100)),
  };

  await queuePersist(db);
  return getAllCatalogCourses().find((c) => c.id === input.courseId) || null;
}

export async function syncGoogleFormResponsesToMarks(input: {
  courseId: string;
  teacherName: string;
  responses: {
    respondentEmail: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    submittedAt: string;
  }[];
}): Promise<{ syncedCount: number; unmatchedEmails: string[]; course: Course }> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) throw new Error('Course not found.');

  let syncedCount = 0;
  const unmatchedEmails: string[] = [];

  for (const resp of input.responses) {
    const cleanEmail = canonicalizeEmail(resp.respondentEmail || '');
    if (!cleanEmail) continue;

    const student = db.users.find((u) => u.role === 'student' && canonicalizeEmail(u.email) === cleanEmail);
    if (!student) {
      unmatchedEmails.push(cleanEmail);
      continue;
    }

    const enrollment = db.enrollments.find((e) => e.userId === student.id && e.courseId === course.id);
    if (!enrollment) {
      unmatchedEmails.push(`${cleanEmail} (not paid/enrolled)`);
      continue;
    }

    const pct = Math.max(0, Math.min(100, Math.round(resp.percentage)));
    const existingMarks = enrollment.marks || {
      exerciseScore: null,
      quizScore: null,
      assignmentScore: null,
      finalExamScore: null,
      weightedTotal: null,
      gradeLetter: null,
    };
    const updatedMarksInput = {
      exerciseScore: existingMarks.exerciseScore,
      quizScore: pct,
      assignmentScore: existingMarks.assignmentScore,
      finalExamScore: existingMarks.finalExamScore,
    };
    const summaryCalc = computeMarksSummary(updatedMarksInput);
    enrollment.marks = {
      ...existingMarks,
      ...updatedMarksInput,
      weightedTotal: summaryCalc.weightedTotal,
      gradeLetter: summaryCalc.gradeLetter,
      instructorRemarks:
        existingMarks.instructorRemarks || `Google Form quiz synced by ${input.teacherName}`,
      updatedAt: new Date().toISOString(),
      updatedBy: `${input.teacherName} (Google Forms Sync)`,
    };

    enrollment.quizAttempts.push({
      quizId: course.googleFormQuiz?.formId || course.quiz.id,
      score: Math.round(resp.totalScore),
      total: Math.max(1, Math.round(resp.maxScore)),
      percentage: pct,
      passed: pct >= course.quiz.passingScore,
      submittedAt: resp.submittedAt || new Date().toISOString(),
      source: 'google-form',
    });

    const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    if (allLessonIds.length > 0) {
      const merged = new Set(enrollment.completedLessonIds);
      merged.add(allLessonIds[0]);
      enrollment.completedLessonIds = Array.from(merged);
    }

    syncedCount += 1;
  }

  if (db.googleFormsByCourse[course.id]) {
    db.googleFormsByCourse[course.id].lastSyncedAt = new Date().toISOString();
    db.googleFormsByCourse[course.id].syncedCount = syncedCount;
  }

  await queuePersist(db);
  return {
    syncedCount,
    unmatchedEmails,
    course: getAllCatalogCourses().find((c) => c.id === input.courseId) || course,
  };
}

// Assignments & Student Submissions
export async function createCourseAssignment(input: {
  courseId: string;
  title: string;
  instructions: string;
  pdfUrl?: string;
  pdfFileName?: string;
  dueDate: string;
  maxMarks: number;
  createdBy: string;
}): Promise<CourseAssignment> {
  const db = ensureDbLoaded();
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) throw new Error('Course not found.');

  const assignment: CourseAssignment = {
    id: `${course.id}-asg-${crypto.randomUUID().slice(0, 6)}`,
    courseId: course.id,
    title: input.title.trim().slice(0, 120),
    instructions: input.instructions.trim().slice(0, 2000),
    pdfUrl: input.pdfUrl?.trim() || undefined,
    pdfFileName: input.pdfFileName?.trim().slice(0, 140) || undefined,
    dueDate: input.dueDate.trim() || isoDateDaysAgo(-7),
    maxMarks: Math.max(10, Math.min(100, Math.round(input.maxMarks || 100))),
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
  };

  if (!db.assignmentsByCourse[course.id]) {
    db.assignmentsByCourse[course.id] = [];
  }
  db.assignmentsByCourse[course.id].push(assignment);
  await queuePersist(db);
  return assignment;
}

export async function submitCourseAssignment(input: {
  userId: string;
  courseId: string;
  assignmentId: string;
  submissionText: string;
  attachmentUrl?: string;
  attachmentFileName?: string;
}): Promise<AssignmentSubmission> {
  const db = ensureDbLoaded();
  const student = findUserById(input.userId);
  if (!student) throw new Error('Student account not found.');
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) throw new Error('Course not found.');

  const enrollment = db.enrollments.find((e) => e.userId === student.id && e.courseId === course.id);
  if (!enrollment && student.role !== 'admin' && student.role !== 'teacher') {
    throw new Error('Only enrolled students with verified fee payment can submit assignments.');
  }

  const assignment = (course.assignments || []).find((a) => a.id === input.assignmentId);
  if (!assignment) throw new Error('Assignment not found.');

  const existing = db.assignmentSubmissions.find(
    (s) => s.userId === student.id && s.assignmentId === assignment.id
  );
  const now = new Date().toISOString();

  if (existing) {
    existing.submissionText = input.submissionText.trim().slice(0, 4000);
    existing.attachmentUrl = input.attachmentUrl?.trim().slice(0, 500) || undefined;
    existing.attachmentFileName = input.attachmentFileName?.trim().slice(0, 140) || undefined;
    existing.submittedAt = now;
    await queuePersist(db);
    return existing;
  }

  const created: AssignmentSubmission = {
    id: `asub-${crypto.randomUUID().slice(0, 8)}`,
    assignmentId: assignment.id,
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    assignmentTitle: assignment.title,
    userId: student.id,
    studentName: student.name,
    studentEmail: student.email,
    studentCode: student.studentId || 'AKU-PDC',
    submissionText: input.submissionText.trim().slice(0, 4000),
    attachmentUrl: input.attachmentUrl?.trim().slice(0, 500) || undefined,
    attachmentFileName: input.attachmentFileName?.trim().slice(0, 140) || undefined,
    submittedAt: now,
    marksObtained: null,
    maxMarks: assignment.maxMarks,
  };

  db.assignmentSubmissions.unshift(created);
  await queuePersist(db);
  return created;
}

export async function gradeAssignmentSubmission(input: {
  submissionId: string;
  marksObtained: number;
  teacherFeedback?: string;
  graderName: string;
}): Promise<AssignmentSubmission> {
  const db = ensureDbLoaded();
  const sub = db.assignmentSubmissions.find((s) => s.id === input.submissionId);
  if (!sub) throw new Error('Assignment submission not found.');

  const cleanMarks = Math.max(0, Math.min(sub.maxMarks, Math.round(input.marksObtained)));
  const percentage = Math.round((cleanMarks / Math.max(1, sub.maxMarks)) * 100);
  const now = new Date().toISOString();

  sub.marksObtained = cleanMarks;
  sub.teacherFeedback = input.teacherFeedback?.trim().slice(0, 500) || undefined;
  sub.gradedAt = now;
  sub.gradedBy = input.graderName;

  // Auto-update student's assignmentScore, weightedTotal, gradeLetter & progressPercent
  const enrollment = db.enrollments.find((e) => e.userId === sub.userId && e.courseId === sub.courseId);
  const course = getAllCatalogCourses().find((c) => c.id === sub.courseId);
  if (enrollment && course) {
    const existingMarks = enrollment.marks || {
      exerciseScore: null,
      quizScore: null,
      assignmentScore: null,
      finalExamScore: null,
      weightedTotal: null,
      gradeLetter: null,
    };
    const updatedMarksInput = {
      exerciseScore: existingMarks.exerciseScore,
      quizScore: existingMarks.quizScore,
      assignmentScore: percentage,
      finalExamScore: existingMarks.finalExamScore,
    };
    const summaryCalc = computeMarksSummary(updatedMarksInput);
    enrollment.marks = {
      ...existingMarks,
      ...updatedMarksInput,
      weightedTotal: summaryCalc.weightedTotal,
      gradeLetter: summaryCalc.gradeLetter,
      instructorRemarks: input.teacherFeedback?.trim() || existingMarks.instructorRemarks,
      updatedAt: now,
      updatedBy: input.graderName,
    };

    const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    if (allLessonIds.length > 0) {
      const merged = new Set(enrollment.completedLessonIds);
      merged.add(allLessonIds[0]);
      enrollment.completedLessonIds = Array.from(merged);
    }
  }

  await queuePersist(db);
  return sub;
}

// Upload / update student marks & automatically advance student progress + certificate eligibility
export async function upsertStudentCourseMarks(input: {
  studentId: string;
  courseId: string;
  exerciseScore: number | null;
  quizScore: number | null;
  assignmentScore: number | null;
  finalExamScore: number | null;
  instructorRemarks?: string;
  adminName: string;
}): Promise<AdminStudentEnrollmentRow> {
  const db = ensureDbLoaded();
  const student = db.users.find((u) => u.id === input.studentId && u.role === 'student');
  if (!student) {
    throw new Error('Student account not found.');
  }
  const course = getAllCatalogCourses().find((c) => c.id === input.courseId);
  if (!course) {
    throw new Error('Course not found.');
  }

  let enrollment = db.enrollments.find(
    (e) => e.userId === student.id && e.courseId === course.id
  );
  if (!enrollment) {
    if (getLatestPaymentStatus(student.id, course.id) !== 'approved') {
      throw new Error('Student must have an approved fee payment before marks can be recorded for this course.');
    }
    enrollment = await enrollUserInCourse(student.id, course.id);
  }

  const { weightedTotal, gradeLetter, enteredCount } = computeMarksSummary({
    exerciseScore: input.exerciseScore,
    quizScore: input.quizScore,
    assignmentScore: input.assignmentScore,
    finalExamScore: input.finalExamScore,
  });

  const nowIso = new Date().toISOString();
  enrollment.marks = {
    exerciseScore: input.exerciseScore,
    quizScore: input.quizScore,
    assignmentScore: input.assignmentScore,
    finalExamScore: input.finalExamScore,
    weightedTotal,
    gradeLetter,
    instructorRemarks: input.instructorRemarks?.trim() || undefined,
    updatedAt: nowIso,
    updatedBy: input.adminName,
  };

  const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  if (allLessonIds.length > 0 && enteredCount > 0) {
    const targetCompletedCount =
      input.finalExamScore !== null || enteredCount >= 4
        ? allLessonIds.length
        : Math.max(
            enrollment.completedLessonIds.length,
            Math.ceil((enteredCount / 4) * allLessonIds.length)
          );
    const mergedSet = new Set(enrollment.completedLessonIds);
    for (let i = 0; i < Math.min(targetCompletedCount, allLessonIds.length); i += 1) {
      mergedSet.add(allLessonIds[i]);
    }
    enrollment.completedLessonIds = Array.from(mergedSet);
  }

  if (typeof input.quizScore === 'number') {
    enrollment.quizAttempts.push({
      quizId: course.quiz.id,
      score: Math.round((input.quizScore / 100) * course.quiz.questions.length),
      total: course.quiz.questions.length,
      percentage: input.quizScore,
      passed: input.quizScore >= course.quiz.passingScore,
      submittedAt: nowIso,
      source: 'faculty',
    });
  }

  if (enteredCount > 0) {
    const todayKey = isoDateDaysAgo(0);
    enrollment.studyMinutesByDay[todayKey] = Math.max(enrollment.studyMinutesByDay[todayKey] || 0, 20);
  }

  await queuePersist(db);

  const progressPercent = computeCourseProgressPercent(course, enrollment);
  return {
    userId: student.id,
    studentName: student.name,
    studentEmail: student.email,
    studentCode: student.studentId || 'AKU-PDC',
    courseId: course.id,
    courseCode: course.code,
    courseTitle: course.title,
    completedLessons: enrollment.completedLessonIds.length,
    totalLessons: allLessonIds.length,
    progressPercent,
    marks: enrollment.marks,
  };
}

export async function bulkUpsertCourseMarks(input: {
  items: {
    studentId: string;
    courseId: string;
    exerciseScore: number | null;
    quizScore: number | null;
    assignmentScore: number | null;
    finalExamScore: number | null;
    instructorRemarks?: string;
  }[];
  graderName: string;
  allowedCourseIds?: Set<string>;
}): Promise<{ updatedCount: number }> {
  const db = ensureDbLoaded();
  const catalog = getAllCatalogCourses();
  const nowIso = new Date().toISOString();
  const todayKey = isoDateDaysAgo(0);
  let updatedCount = 0;

  for (const item of input.items) {
    if (input.allowedCourseIds && !input.allowedCourseIds.has(item.courseId)) {
      continue;
    }
    const student = db.users.find((u) => u.id === item.studentId && u.role === 'student');
    const course = catalog.find((c) => c.id === item.courseId);
    if (!student || !course) continue;

    let enrollment = db.enrollments.find(
      (e) => e.userId === student.id && e.courseId === course.id
    );
    if (!enrollment) {
      if (getLatestPaymentStatus(student.id, course.id) !== 'approved') {
        continue;
      }
      const firstLessonId = course.modules[0]?.lessons[0]?.id;
      enrollment = {
        userId: student.id,
        courseId: course.id,
        enrolledAt: nowIso,
        completedLessonIds: [],
        quizAttempts: [],
        studyMinutesByDay: {},
        lastAccessedLessonId: firstLessonId,
      };
      db.enrollments.push(enrollment);
    }

    const { weightedTotal, gradeLetter, enteredCount } = computeMarksSummary({
      exerciseScore: item.exerciseScore,
      quizScore: item.quizScore,
      assignmentScore: item.assignmentScore,
      finalExamScore: item.finalExamScore,
    });

    enrollment.marks = {
      exerciseScore: item.exerciseScore,
      quizScore: item.quizScore,
      assignmentScore: item.assignmentScore,
      finalExamScore: item.finalExamScore,
      weightedTotal,
      gradeLetter,
      instructorRemarks:
        typeof item.instructorRemarks === 'string'
          ? item.instructorRemarks.trim() || undefined
          : enrollment.marks?.instructorRemarks,
      updatedAt: nowIso,
      updatedBy: input.graderName,
    };

    const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    if (allLessonIds.length > 0 && enteredCount > 0) {
      const targetCompletedCount =
        item.finalExamScore !== null || enteredCount >= 4
          ? allLessonIds.length
          : Math.max(
              enrollment.completedLessonIds.length,
              Math.ceil((enteredCount / 4) * allLessonIds.length)
            );
      const mergedSet = new Set(enrollment.completedLessonIds);
      for (let i = 0; i < Math.min(targetCompletedCount, allLessonIds.length); i += 1) {
        mergedSet.add(allLessonIds[i]);
      }
      enrollment.completedLessonIds = Array.from(mergedSet);
    }

    if (enteredCount > 0) {
      enrollment.studyMinutesByDay[todayKey] = Math.max(enrollment.studyMinutesByDay[todayKey] || 0, 20);
    }

    updatedCount += 1;
  }

  if (updatedCount > 0) {
    await queuePersist(db);
  }
  return { updatedCount };
}

export function getTeacherDashboardData(teacherId: string): TeacherDashboardData {
  const db = ensureDbLoaded();
  const teacher = findUserById(teacherId);
  if (!teacher || teacher.role !== 'teacher') {
    throw new Error('Teacher profile not found.');
  }

  const allCourses = getAllCatalogCourses();
  const teacherCourses = allCourses.filter(
    (c) =>
      c.teacherId === teacher.id ||
      (teacher.assignedCourseIds || []).includes(c.id) ||
      c.instructor.toLowerCase() === teacher.name.toLowerCase()
  );
  const teacherCourseIds = new Set(teacherCourses.map((c) => c.id));

  const studentUsers = db.users.filter((u) => u.role === 'student');
  const enrollmentRows: AdminStudentEnrollmentRow[] = [];
  const quizSubmissions: AdminQuizSubmissionRow[] = [];

  for (const student of studentUsers) {
    const studentCourses = getCoursesForUser(student.id).filter(
      (c) => c.enrolled && teacherCourseIds.has(c.id)
    );
    for (const c of studentCourses) {
      enrollmentRows.push({
        userId: student.id,
        studentName: student.name,
        studentEmail: student.email,
        studentCode: student.studentId || 'AKU-PDC',
        courseId: c.id,
        courseCode: c.code,
        courseTitle: c.title,
        completedLessons: c.completedLessonIds.length,
        totalLessons: c.totalLessons,
        progressPercent: c.progressPercent,
        marks: c.marks || {
          exerciseScore: null,
          quizScore: null,
          assignmentScore: null,
          finalExamScore: null,
          weightedTotal: null,
          gradeLetter: null,
        },
      });

      const enrollment = db.enrollments.find((e) => e.userId === student.id && e.courseId === c.id);
      if (enrollment) {
        for (const attempt of enrollment.quizAttempts) {
          quizSubmissions.push({
            userId: student.id,
            studentName: student.name,
            studentCode: student.studentId || 'AKU-PDC',
            courseId: c.id,
            courseCode: c.code,
            courseTitle: c.title,
            quizTitle: c.googleFormQuiz?.title || c.quiz.title,
            score: attempt.score,
            total: attempt.total,
            percentage: attempt.percentage,
            passed: attempt.passed,
            submittedAt: attempt.submittedAt,
            source: attempt.source || 'portal',
          });
        }
      }
    }
  }

  const assignmentSubmissions = db.assignmentSubmissions
    .filter((s) => teacherCourseIds.has(s.courseId))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  quizSubmissions.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return {
    teacher: toPublicUser(teacher),
    courses: teacherCourses,
    enrollmentRows,
    assignmentSubmissions,
    quizSubmissions,
  };
}

export function getAdminDashboardData(): AdminDashboardData {
  const db = ensureDbLoaded();
  const catalog = getAllCatalogCourses();
  const studentUsers = db.users.filter((u) => u.role === 'student');
  const teacherUsers = db.users.filter((u) => u.role === 'teacher');

  const enrollmentRows: AdminStudentEnrollmentRow[] = [];
  const quizSubmissions: AdminQuizSubmissionRow[] = [];

  const students: AdminPaidStudentSummary[] = studentUsers.map((student) => {
    const studentCourses = getCoursesForUser(student.id).filter((c) => c.enrolled);
    const approvedPayments = db.paymentRequests.filter(
      (p) => p.userId === student.id && p.status === 'approved'
    );
    const totalPaidAmount = approvedPayments.reduce((sum, p) => sum + p.amount, 0);

    for (const c of studentCourses) {
      enrollmentRows.push({
        userId: student.id,
        studentName: student.name,
        studentEmail: student.email,
        studentCode: student.studentId || 'AKU-PDC',
        courseId: c.id,
        courseCode: c.code,
        courseTitle: c.title,
        completedLessons: c.completedLessonIds.length,
        totalLessons: c.totalLessons,
        progressPercent: c.progressPercent,
        marks: c.marks || {
          exerciseScore: null,
          quizScore: null,
          assignmentScore: null,
          finalExamScore: null,
          weightedTotal: null,
          gradeLetter: null,
        },
      });

      const enrollment = db.enrollments.find((e) => e.userId === student.id && e.courseId === c.id);
      if (enrollment) {
        for (const attempt of enrollment.quizAttempts) {
          quizSubmissions.push({
            userId: student.id,
            studentName: student.name,
            studentCode: student.studentId || 'AKU-PDC',
            courseId: c.id,
            courseCode: c.code,
            courseTitle: c.title,
            quizTitle: c.googleFormQuiz?.title || c.quiz.title,
            score: attempt.score,
            total: attempt.total,
            percentage: attempt.percentage,
            passed: attempt.passed,
            submittedAt: attempt.submittedAt,
            source: attempt.source || 'portal',
          });
        }
      }
    }

    const avgProgress =
      studentCourses.length > 0
        ? Math.round(
            studentCourses.reduce((sum, c) => sum + c.progressPercent, 0) / studentCourses.length
          )
        : 0;
    const markScores = studentCourses
      .map((c) => c.marks?.weightedTotal)
      .filter((v): v is number => typeof v === 'number');
    const avgMarks =
      markScores.length > 0
        ? Math.round(markScores.reduce((a, b) => a + b, 0) / markScores.length)
        : null;

    return {
      id: student.id,
      name: student.name,
      email: student.email,
      studentId: student.studentId || 'AKU-PDC',
      roleTitle: student.roleTitle,
      education: student.education,
      phone: student.phone,
      bio: student.bio,
      city: student.city,
      country: student.country,
      cnic: student.cnic,
      gender: student.gender,
      avatarUrl: student.avatarUrl,
      enrolledCount: studentCourses.length,
      paidCoursesCount: Math.max(approvedPayments.length, studentCourses.length),
      totalPaidAmount,
      averageProgress: avgProgress,
      averageMarks: avgMarks,
    };
  });

  const teachers: AdminTeacherSummary[] = teacherUsers.map((teacher) => {
    const teacherCourses = catalog.filter(
      (c) =>
        c.teacherId === teacher.id ||
        (teacher.assignedCourseIds || []).includes(c.id) ||
        c.instructor.toLowerCase() === teacher.name.toLowerCase()
    );
    const teacherCourseIds = new Set(teacherCourses.map((c) => c.id));
    const teacherRows = enrollmentRows.filter((r) => teacherCourseIds.has(r.courseId));
    const enrolledStudentsCount = new Set(teacherRows.map((r) => r.userId)).size;
    const weeksCount = teacherCourses.reduce((sum, c) => sum + c.modules.length, 0);
    const videosCount = teacherCourses.reduce((sum, c) => {
      const modVideos = c.modules.filter((m) => Boolean(m.video?.url)).length;
      if (modVideos > 0) return sum + modVideos;
      return sum + (c.week1Video?.url ? 1 : 0);
    }, 0);
    const assignmentsCount = teacherCourses.reduce(
      (sum, c) => sum + (c.assignments?.length || 0),
      0
    );
    const teacherSubs = db.assignmentSubmissions.filter((s) => teacherCourseIds.has(s.courseId));
    const gradedSubmissionsCount = teacherSubs.filter((s) => s.marksObtained !== null).length;
    const pendingSubmissionsCount = teacherSubs.filter((s) => s.marksObtained === null).length;
    const averageStudentProgress =
      teacherRows.length > 0
        ? Math.round(
            teacherRows.reduce((sum, r) => sum + r.progressPercent, 0) / teacherRows.length
          )
        : 0;
    const teacherMarkScores = teacherRows
      .map((r) => r.marks.weightedTotal)
      .filter((v): v is number => typeof v === 'number');
    const averageStudentMarks =
      teacherMarkScores.length > 0
        ? Math.round(teacherMarkScores.reduce((a, b) => a + b, 0) / teacherMarkScores.length)
        : null;

    return {
      id: teacher.id,
      teacherCode: teacher.teacherCode,
      name: teacher.name,
      email: teacher.email,
      roleTitle: teacher.roleTitle,
      avatarUrl: teacher.avatarUrl,
      teacherQualification: teacher.teacherQualification || teacher.education,
      teacherSpecialization: teacher.teacherSpecialization,
      teacherOfficeHours: teacher.teacherOfficeHours,
      teacherPhone: teacher.teacherPhone,
      teacherBio: teacher.teacherBio,
      city: teacher.city,
      cnic: teacher.cnic,
      assignedCourseIds: teacherCourses.map((c) => c.id),
      assignedCourseTitles: teacherCourses.map((c) => `${c.code}: ${c.title}`),
      enrolledStudentsCount,
      weeksCount,
      videosCount,
      assignmentsCount,
      gradedSubmissionsCount,
      pendingSubmissionsCount,
      averageStudentProgress,
      averageStudentMarks,
    };
  });

  quizSubmissions.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return {
    students,
    teachers,
    enrollmentRows,
    paymentRequests: [...db.paymentRequests].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
    quizSubmissions,
    assignmentSubmissions: [...db.assignmentSubmissions].sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt)
    ),
    complaints: [...db.complaints].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    uploadedCertificates: [...db.uploadedCertificates].sort((a, b) =>
      b.issuedAt.localeCompare(a.issuedAt)
    ),
    courses: catalog,
    notices: getNotices(),
  };
}
