import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type NextFunction, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  hashPassword,
  isAdminEnvPasscodeConfigured,
  requireAuth,
  revokeSessionToken,
  signSessionToken,
  verifyAdminEnvPasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  addCourseModule,
  addNotice,
  addQuizQuestionToCourse,
  appendChatMessages,
  appendLessonToCourse,
  appendResourceToCourse,
  ASSIGNMENT_UPLOAD_DIR,
  assignTeacherToCourse,
  bulkUpsertCourseMarks,
  canonicalizeEmail,
  CERT_UPLOAD_DIR,
  clearChatHistoryForUser,
  createAdminCourse,
  createCourseAssignment,
  createTeacherAccount,
  createUser,
  deleteNotice,
  deleteUploadedCertificate,
  enrollUserInCourse,
  findTeacherByIdentifier,
  findUserByEmailAndRole,
  findUserById,
  getAdminDashboardData,
  getAllCatalogCourses,
  getChatHistoryForUser,
  getComplaintsForUser,
  getCoursesForUser,
  getLatestPaymentStatus,
  getNotesForCourse,
  getNotices,
  getOrCreateEnvAdminUser,
  getPaymentRequestsForUser,
  getProgressSummaryForUser,
  getTeacherDashboardData,
  gradeAssignmentSubmission,
  isTeacherAuthorizedForCourse,
  OWNER_ADMIN_EMAIL,
  recordQuizAttempt,
  removeModuleVideo,
  removeWeek1Video,
  replaceCourseQuizQuestions,
  reviewPaymentRequest,
  saveGoogleFormQuizConfig,
  saveStudyNote,
  saveUploadedCertificate,
  setModuleVideo,
  setWeek1Video,
  submitComplaint,
  submitCourseAssignment,
  submitPaymentRequest,
  syncGoogleFormResponsesToMarks,
  toggleLessonCompletion,
  toPublicUser,
  updateAdminPasswordHash,
  updateComplaint,
  updateCourseDetails,
  updateUserProfile,
  upsertStudentCourseMarks,
  VIDEO_UPLOAD_DIR,
} from './server/db.ts';
import { generateTutorReply } from './server/geminiTutor.ts';
import { validateRealEmailDomain } from './server/verifyEmail.ts';
import type { Course, Lesson, PaymentRequest, SupportComplaint } from './src/types/academy.ts';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.userId ? findUserById(req.userId) : undefined;
  if (!user || user.role !== 'admin' || canonicalizeEmail(user.email) !== OWNER_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Authorized administrator access is required.' });
    return;
  }
  next();
}

function requireTeacher(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.userId ? findUserById(req.userId) : undefined;
  if (!user || (user.role !== 'teacher' && user.role !== 'admin')) {
    res.status(403).json({ error: 'Teacher or administrator access is required.' });
    return;
  }
  next();
}

function parseOptionalScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function sanitizePdfFileName(rawName: string | undefined, fallback = 'assignment.pdf'): string {
  const clean = path
    .basename(rawName || fallback)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 90);
  if (!clean.toLowerCase().endsWith('.pdf')) {
    return `${clean || 'assignment'}.pdf`;
  }
  return clean;
}

function isValidPdfBuffer(buf: unknown): buf is Buffer {
  if (!Buffer.isBuffer(buf) || buf.length < 5) return false;
  const header = buf.subarray(0, 16).toString('latin1');
  return header.includes('%PDF-');
}

async function startServer() {
  const app = express();
  const extraAllowedOrigins = new Set(
    String(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  app.use((req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const isGithubPages = /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin);
    if (origin && (isGithubPages || extraAllowedOrigins.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Upload-Id, X-Chunk-Index, X-Total-Chunks, X-File-Name, X-Mime-Type, X-Video-Title'
      );
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    }
    return next();
  });
  fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(CERT_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(ASSIGNMENT_UPLOAD_DIR, { recursive: true });
  app.use('/uploads/videos', express.static(VIDEO_UPLOAD_DIR));
  app.use('/uploads/certificates', express.static(CERT_UPLOAD_DIR));
  app.use('/uploads/assignments', express.static(ASSIGNMENT_UPLOAD_DIR));
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Student Auth — simple registration; 1 email can hold 1 Student + 1 Teacher (never 2 Students)
  app.post('/api/auth/register', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? canonicalizeEmail(req.body.email) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const roleTitle = typeof req.body?.roleTitle === 'string' ? req.body.roleTitle.trim() : '';
    const education = typeof req.body?.education === 'string' ? req.body.education.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Please enter your full name (2-80 characters).' });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 120) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    if (findUserByEmailAndRole(email, 'student')) {
      return res.status(409).json({
        error: 'A student account with this email already exists. Each email can only register once as a student.',
      });
    }

    try {
      const passwordHash = hashPassword(password);
      const user = await createUser({ name, email, passwordHash, roleTitle, education, phone, city });
      const token = signSessionToken(user.id);
      return res.status(201).json({ token, user: toPublicUser(user) });
    } catch (err) {
      console.error('Register error:', err);
      return res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? canonicalizeEmail(req.body.email) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email) || !password) {
      return res.status(400).json({ error: 'Please enter both email and password.' });
    }

    const user = findUserByEmailAndRole(email, 'student');
    if (!user) {
      return res.status(401).json({ error: 'Invalid student email or password.' });
    }
    if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(user.id);
    return res.json({ token, user: toPublicUser(user) });
  });

  // Teacher Auth — Only Admin can issue Teacher IDs; public self-registration is blocked
  app.post('/api/auth/teacher/register', (_req, res) => {
    return res.status(403).json({
      error: 'Teachers cannot self-register. Only the Administrator can assign a Teacher ID and account.',
    });
  });

  app.post('/api/auth/teacher/login', (req, res) => {
    const identifier =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim()
        : typeof req.body?.email === 'string'
          ? req.body.email.trim()
          : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Enter your assigned Teacher ID or email and password.' });
    }

    const user = findTeacherByIdentifier(identifier);
    if (!user || user.role !== 'teacher' || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid Teacher ID, email, or password.' });
    }

    const token = signSessionToken(user.id);
    return res.json({ token, user: toPublicUser(user) });
  });

  // Exclusive Owner Admin Auth — only authorized administrator email can sign in
  app.get('/api/auth/admin/status', (_req, res) => {
    res.json({
      configuredByEnv: isAdminEnvPasscodeConfigured(),
      claimed: true,
    });
  });

  app.post('/api/auth/admin/claim', (_req, res) => {
    return res.status(403).json({
      error: 'Administrator access is locked to the authorized owner account.',
    });
  });

  app.post('/api/auth/admin/login', async (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const email = typeof req.body?.email === 'string' ? canonicalizeEmail(req.body.email) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (isAdminEnvPasscodeConfigured() && passcode) {
      if (!verifyAdminEnvPasscode(passcode)) {
        return res.status(401).json({ error: 'Invalid administrator passcode.' });
      }
      const admin = await getOrCreateEnvAdminUser();
      const token = signSessionToken(admin.id);
      return res.json({ token, user: toPublicUser(admin) });
    }

    if (!EMAIL_REGEX.test(email) || !password) {
      return res.status(400).json({ error: 'Enter your administrator email and password.' });
    }
    if (email !== OWNER_ADMIN_EMAIL) {
      return res.status(403).json({
        error: 'Access denied. Only the authorized administrator account can enter.',
      });
    }

    const admin = findUserByEmailAndRole(email, 'admin');
    if (!admin || admin.role !== 'admin' || !admin.passwordHash || !verifyPassword(password, admin.passwordHash)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const token = signSessionToken(admin.id);
    return res.json({ token, user: toPublicUser(admin) });
  });

  app.post('/api/admin/password', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const admin = findUserById(req.userId!);

    if (!admin || !verifyPassword(currentPassword, admin.passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    await updateAdminPasswordHash(admin.id, hashPassword(newPassword));
    return res.json({ ok: true });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authToken) {
      revokeSessionToken(req.authToken);
    }
    return res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.userId ? findUserById(req.userId) : undefined;
    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    return res.json({ user: toPublicUser(user) });
  });

  app.patch('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const currentUser = findUserById(userId);
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (currentUser.role === 'admin') {
      return res.status(403).json({
        error: 'Student profile is only available for student accounts.',
      });
    }

    const allowedGenders = ['Male', 'Female', 'Other'] as const;
    const gender = allowedGenders.includes(req.body?.gender)
      ? (req.body.gender as 'Male' | 'Female' | 'Other')
      : undefined;

    let avatarUrl: string | undefined;
    if (typeof req.body?.avatarDataUrl === 'string') {
      const candidate = req.body.avatarDataUrl.trim();
      if (!SAFE_IMAGE_DATA_URL_REGEX.test(candidate) || candidate.length > 1_200_000) {
        return res.status(400).json({
          error: 'Profile picture must be a PNG, JPEG, or WebP image under 900 KB.',
        });
      }
      avatarUrl = candidate;
    }

    let customLogoDataUrl: string | null | undefined;
    if (req.body?.customLogoDataUrl === null) {
      customLogoDataUrl = null;
    } else if (typeof req.body?.customLogoDataUrl === 'string') {
      const candidate = req.body.customLogoDataUrl.trim();
      if (!SAFE_IMAGE_DATA_URL_REGEX.test(candidate) || candidate.length > 1_200_000) {
        return res.status(400).json({
          error: 'Custom logo must be a PNG, JPEG, or WebP image under 900 KB.',
        });
      }
      customLogoDataUrl = candidate;
    }

    const isTeacher = currentUser.role === 'teacher';
    const updated = await updateUserProfile(userId, {
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      firstName: typeof req.body?.firstName === 'string' ? req.body.firstName : undefined,
      middleName: typeof req.body?.middleName === 'string' ? req.body.middleName : undefined,
      lastName: typeof req.body?.lastName === 'string' ? req.body.lastName : undefined,
      roleTitle: typeof req.body?.roleTitle === 'string' ? req.body.roleTitle : undefined,
      education: !isTeacher && typeof req.body?.education === 'string' ? req.body.education : undefined,
      phone: !isTeacher && typeof req.body?.phone === 'string' ? req.body.phone : undefined,
      bio: !isTeacher && typeof req.body?.bio === 'string' ? req.body.bio : undefined,
      gender: !isTeacher ? gender : undefined,
      dateOfBirth: !isTeacher && typeof req.body?.dateOfBirth === 'string' ? req.body.dateOfBirth : undefined,
      cnic: !isTeacher && typeof req.body?.cnic === 'string' ? req.body.cnic : undefined,
      country: !isTeacher && typeof req.body?.country === 'string' ? req.body.country : undefined,
      city: typeof req.body?.city === 'string' ? req.body.city : undefined,
      address: !isTeacher && typeof req.body?.address === 'string' ? req.body.address : undefined,
      teacherBio: isTeacher && typeof req.body?.teacherBio === 'string' ? req.body.teacherBio : undefined,
      teacherQualification:
        isTeacher && typeof req.body?.teacherQualification === 'string'
          ? req.body.teacherQualification
          : undefined,
      teacherSpecialization:
        isTeacher && typeof req.body?.teacherSpecialization === 'string'
          ? req.body.teacherSpecialization
          : undefined,
      teacherOfficeHours:
        isTeacher && typeof req.body?.teacherOfficeHours === 'string'
          ? req.body.teacherOfficeHours
          : undefined,
      teacherPhone: isTeacher && typeof req.body?.teacherPhone === 'string' ? req.body.teacherPhone : undefined,
      weeklyGoalMinutes:
        typeof req.body?.weeklyGoalMinutes === 'number' ? req.body.weeklyGoalMinutes : undefined,
      avatarUrl,
      customLogoDataUrl,
    });
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: toPublicUser(updated) });
  });

  // Notices
  app.get('/api/notices', requireAuth, (_req, res) => {
    return res.json({ notices: getNotices() });
  });

  // Courses & Paid Enrollment Gate
  app.get('/api/courses', requireAuth, (req: AuthenticatedRequest, res) => {
    const courses = getCoursesForUser(req.userId!);
    return res.json({ courses });
  });

  app.get('/api/courses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const courses = getCoursesForUser(req.userId!);
    const course = courses.find((c) => c.id === req.params.id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    return res.json({ course });
  });

  app.post('/api/courses/:id/enroll', requireAuth, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const exists = getAllCatalogCourses().some((c) => c.id === courseId);
    if (!exists) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    const user = findUserById(req.userId!);
    if (user?.role !== 'admin' && getLatestPaymentStatus(req.userId!, courseId) !== 'approved') {
      return res.status(402).json({
        error: 'Fee payment verification is required before enrolling in this course.',
      });
    }

    await enrollUserInCourse(req.userId!, courseId);
    const updatedCourses = getCoursesForUser(req.userId!);
    const summary = getProgressSummaryForUser(req.userId!);
    return res.status(201).json({ courses: updatedCourses, summary });
  });

  // Student Payments
  app.get('/api/payments/my', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ payments: getPaymentRequestsForUser(req.userId!) });
  });

  app.post('/api/payments/request', requireAuth, async (req: AuthenticatedRequest, res) => {
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const allowedMethods: PaymentRequest['method'][] = [
      'Bank Transfer',
      'JazzCash',
      'Easypaisa',
      'Campus Fee Desk',
    ];
    const method = allowedMethods.includes(req.body?.method)
      ? (req.body.method as PaymentRequest['method'])
      : 'JazzCash';
    const referenceNumber =
      typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : undefined;

    let receiptDataUrl: string | undefined;
    if (typeof req.body?.receiptDataUrl === 'string' && req.body.receiptDataUrl.trim()) {
      const candidate = req.body.receiptDataUrl.trim();
      if (!SAFE_IMAGE_DATA_URL_REGEX.test(candidate) || candidate.length > 1_500_000) {
        return res.status(400).json({
          error: 'Payment receipt must be a PNG, JPEG, or WebP image under 1 MB.',
        });
      }
      receiptDataUrl = candidate;
    }

    if (!courseId || referenceNumber.length < 3) {
      return res.status(400).json({
        error: 'Please enter a valid transaction ID or fee challan reference number.',
      });
    }

    try {
      const payment = await submitPaymentRequest({
        userId: req.userId!,
        courseId,
        method,
        referenceNumber,
        receiptDataUrl,
        note,
      });
      const courses = getCoursesForUser(req.userId!);
      return res.status(201).json({ payment, courses });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to submit payment request.',
      });
    }
  });

  // Student Assignment PDF Upload & Submission
  app.post(
    '/api/courses/:id/assignments/:assignmentId/upload-pdf',
    requireAuth,
    express.raw({
      type: ['application/pdf', 'application/octet-stream', 'application/x-pdf'],
      limit: '15mb',
    }),
    (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const assignmentId = String(req.params.assignmentId || '').trim();
      const user = findUserById(req.userId!);
      if (!user) return res.status(401).json({ error: 'Account not found.' });
      if (
        user.role !== 'admin' &&
        user.role !== 'teacher' &&
        getLatestPaymentStatus(user.id, courseId) !== 'approved'
      ) {
        return res.status(402).json({ error: 'Verified course enrollment is required.' });
      }
      if (!isValidPdfBuffer(req.body)) {
        return res.status(400).json({ error: 'Please select a valid PDF document (.pdf).' });
      }
      const rawNameHeader = req.headers['x-file-name'];
      const originalName = sanitizePdfFileName(
        typeof rawNameHeader === 'string' ? decodeURIComponent(rawNameHeader) : undefined,
        'student-submission.pdf'
      );
      const safeDiskName = `sub-${courseId}-${assignmentId}-${crypto.randomUUID().slice(0, 6)}-${originalName}`;
      const fullPath = path.join(ASSIGNMENT_UPLOAD_DIR, path.basename(safeDiskName));
      fs.mkdirSync(ASSIGNMENT_UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fullPath, req.body);

      return res.status(201).json({
        fileUrl: `/uploads/assignments/${path.basename(safeDiskName)}`,
        fileName: originalName,
      });
    }
  );

  app.post(
    '/api/courses/:id/assignments/:assignmentId/submit',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const assignmentId = String(req.params.assignmentId || '').trim();
      const submissionTextRaw =
        typeof req.body?.submissionText === 'string' ? req.body.submissionText.trim() : '';
      const rawUrl = typeof req.body?.attachmentUrl === 'string' ? req.body.attachmentUrl.trim() : '';
      const attachmentUrl =
        rawUrl && (rawUrl.startsWith('https://') || rawUrl.startsWith('/uploads/assignments/'))
          ? rawUrl
          : undefined;
      const attachmentFileName =
        typeof req.body?.attachmentFileName === 'string'
          ? req.body.attachmentFileName.trim().slice(0, 140)
          : undefined;

      if (submissionTextRaw.length < 2 && !attachmentUrl) {
        return res
          .status(400)
          .json({ error: 'Please write your assignment response or upload a PDF file before submitting.' });
      }

      const submissionText =
        submissionTextRaw || (attachmentFileName ? `Submitted PDF: ${attachmentFileName}` : 'Submitted PDF assignment');

      try {
        const submission = await submitCourseAssignment({
          userId: req.userId!,
          courseId,
          assignmentId,
          submissionText,
          attachmentUrl,
          attachmentFileName,
        });
        const courses = getCoursesForUser(req.userId!);
        return res.status(201).json({ submission, courses });
      } catch (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to submit assignment.',
        });
      }
    }
  );

  // Unified Student & Teacher Support / Complaints Box
  app.get('/api/support/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ complaints: getComplaintsForUser(req.userId!) });
  });

  app.post('/api/support/complaints', requireAuth, async (req: AuthenticatedRequest, res) => {
    const allowedCategories: SupportComplaint['category'][] = [
      'Payment & Fee',
      'Course Access',
      'Course & Timeline',
      'Marks & Progress',
      'Technical Issue',
      'General',
    ];
    const category = allowedCategories.includes(req.body?.category)
      ? (req.body.category as SupportComplaint['category'])
      : 'General';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : undefined;
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (subject.length < 3 || message.length < 5) {
      return res.status(400).json({
        error: 'Please enter a subject and clear complaint description.',
      });
    }

    try {
      const complaint = await submitComplaint({
        userId: req.userId!,
        courseId: courseId || undefined,
        category,
        subject,
        message,
      });
      return res.status(201).json({ complaint });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to submit complaint.',
      });
    }
  });

  // Progress & Quiz
  app.post('/api/progress/lesson', requireAuth, async (req: AuthenticatedRequest, res) => {
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : '';
    const completed = Boolean(req.body?.completed);
    const studyMinutes =
      typeof req.body?.studyMinutes === 'number' ? req.body.studyMinutes : undefined;

    const course = getAllCatalogCourses().find((c) => c.id === courseId);
    const lessonExists = course?.modules.some((m) => m.lessons.some((l) => l.id === lessonId));
    if (!course || !lessonExists) {
      return res.status(404).json({ error: 'Course or lesson not found.' });
    }

    try {
      await toggleLessonCompletion({
        userId: req.userId!,
        courseId,
        lessonId,
        completed,
        studyMinutes,
      });
      const courses = getCoursesForUser(req.userId!);
      const summary = getProgressSummaryForUser(req.userId!);
      return res.json({ courses, summary });
    } catch (err) {
      return res.status(402).json({
        error: err instanceof Error ? err.message : 'Paid enrollment required.',
      });
    }
  });

  app.post('/api/progress/quiz', requireAuth, async (req: AuthenticatedRequest, res) => {
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    const course = getAllCatalogCourses().find((c) => c.id === courseId);
    if (!course) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    if (answers.length !== course.quiz.questions.length) {
      return res.status(400).json({ error: 'Please answer every question before submitting.' });
    }

    const sanitizedAnswers = answers.map((a: unknown) =>
      typeof a === 'number' ? Math.trunc(a) : -1
    );
    try {
      const { attempt, correctAnswers } = await recordQuizAttempt({
        userId: req.userId!,
        courseId,
        answers: sanitizedAnswers,
      });

      const courses = getCoursesForUser(req.userId!);
      const summary = getProgressSummaryForUser(req.userId!);
      return res.json({ attempt, correctAnswers, courses, summary });
    } catch (err) {
      return res.status(402).json({
        error: err instanceof Error ? err.message : 'Paid enrollment required.',
      });
    }
  });

  app.get('/api/progress/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    const summary = getProgressSummaryForUser(req.userId!);
    return res.json({ summary });
  });

  // Study Notes
  app.get('/api/notes/:courseId', requireAuth, (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.courseId || '').trim();
    const notes = getNotesForCourse(req.userId!, courseId);
    return res.json({ notes });
  });

  app.post('/api/notes', requireAuth, async (req: AuthenticatedRequest, res) => {
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.slice(0, 5000) : '';

    if (!courseId || !lessonId) {
      return res.status(400).json({ error: 'Course and lesson identifiers are required.' });
    }
    const note = await saveStudyNote({
      userId: req.userId!,
      courseId,
      lessonId,
      content,
    });
    return res.json({ note });
  });

  // Teacher Portal Routes
  app.get('/api/teacher/dashboard', requireAuth, requireTeacher, (req: AuthenticatedRequest, res) => {
    const user = findUserById(req.userId!);
    if (!user || user.role !== 'teacher') {
      return res.status(403).json({ error: 'Teacher account required.' });
    }
    const data = getTeacherDashboardData(user.id);
    return res.json(data);
  });

  app.patch('/api/teacher/courses/:id', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only update courses assigned to you.' });
    }

    const updated = await updateCourseDetails({
      courseId,
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : undefined,
      batchName: typeof req.body?.batchName === 'string' ? req.body.batchName : undefined,
      feeAmount: typeof req.body?.feeAmount === 'number' ? req.body.feeAmount : undefined,
      estimatedHours:
        typeof req.body?.estimatedHours === 'number' ? req.body.estimatedHours : undefined,
      totalWeeks: typeof req.body?.totalWeeks === 'number' ? req.body.totalWeeks : undefined,
      timelineLabel: typeof req.body?.timelineLabel === 'string' ? req.body.timelineLabel : undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
    return res.json({ course: updated, dashboard });
  });

  app.post('/api/teacher/courses/:id/lessons', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only update courses assigned to you.' });
    }

    const moduleId = typeof req.body?.moduleId === 'string' ? req.body.moduleId.trim() : undefined;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const durationMinutes = Math.max(5, Math.min(180, Number(req.body?.durationMinutes) || 20));
    const allowedTypes: Lesson['type'][] = ['lecture', 'reading', 'lab'];
    const type = allowedTypes.includes(req.body?.type) ? (req.body.type as Lesson['type']) : 'lecture';

    if (title.length < 2) {
      return res.status(400).json({ error: 'Lesson title is required.' });
    }

    const updatedCourse = await appendLessonToCourse({
      courseId,
      moduleId,
      title,
      type,
      durationMinutes,
      summary: summary || title,
      body: body || summary || title,
    });
    if (!updatedCourse) return res.status(404).json({ error: 'Course not found.' });
    const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
    return res.status(201).json({ course: updatedCourse, dashboard });
  });

  app.post('/api/teacher/courses/:id/resources', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only update courses assigned to you.' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const fileType = typeof req.body?.fileType === 'string' ? req.body.fileType.trim() : 'Handout';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (title.length < 2 || (!content && !description)) {
      return res.status(400).json({ error: 'Resource title and study notes are required.' });
    }

    const updatedCourse = await appendResourceToCourse({
      courseId,
      title,
      fileType,
      description: description || title,
      content: content || description || title,
    });
    if (!updatedCourse) return res.status(404).json({ error: 'Course not found.' });
    const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
    return res.status(201).json({ course: updatedCourse, dashboard });
  });

  // Shared Assignment PDF Upload & Assignment Publishing (Teacher or Admin)
  app.post(
    '/api/courses/:id/assignments/upload-pdf',
    requireAuth,
    requireTeacher,
    express.raw({
      type: ['application/pdf', 'application/octet-stream', 'application/x-pdf'],
      limit: '15mb',
    }),
    (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only upload assignment PDFs for your assigned courses.' });
      }
      if (!isValidPdfBuffer(req.body)) {
        return res.status(400).json({ error: 'Please choose a valid PDF file (.pdf).' });
      }
      const rawNameHeader = req.headers['x-file-name'];
      const originalName = sanitizePdfFileName(
        typeof rawNameHeader === 'string' ? decodeURIComponent(rawNameHeader) : undefined,
        'assignment-brief.pdf'
      );
      const safeDiskName = `${courseId}-asg-${crypto.randomUUID().slice(0, 6)}-${originalName}`;
      const fullPath = path.join(ASSIGNMENT_UPLOAD_DIR, path.basename(safeDiskName));
      fs.mkdirSync(ASSIGNMENT_UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fullPath, req.body);

      return res.status(201).json({
        fileUrl: `/uploads/assignments/${path.basename(safeDiskName)}`,
        fileName: originalName,
      });
    }
  );

  async function handlePublishAssignment(req: AuthenticatedRequest, res: Response) {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only create assignments for your courses.' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawInstructions =
      typeof req.body?.instructions === 'string' ? req.body.instructions.trim() : '';
    const dueDate = typeof req.body?.dueDate === 'string' ? req.body.dueDate.trim() : '';
    const maxMarks = Number(req.body?.maxMarks) || 100;
    const rawPdfUrl = typeof req.body?.pdfUrl === 'string' ? req.body.pdfUrl.trim() : '';
    const pdfUrl =
      rawPdfUrl &&
      (rawPdfUrl.startsWith('/uploads/assignments/') || rawPdfUrl.startsWith('https://'))
        ? rawPdfUrl
        : undefined;
    const pdfFileName =
      typeof req.body?.pdfFileName === 'string' ? req.body.pdfFileName.trim().slice(0, 140) : undefined;

    if (title.length < 2) {
      return res.status(400).json({ error: 'Please enter an assignment title.' });
    }
    if (!pdfUrl && rawInstructions.length < 3) {
      return res
        .status(400)
        .json({ error: 'Please upload an Assignment PDF or enter written instructions.' });
    }

    const instructions =
      rawInstructions || (pdfFileName ? `Download the attached assignment PDF (${pdfFileName}).` : 'Review the attached assignment PDF.');

    const assignment = await createCourseAssignment({
      courseId,
      title,
      instructions,
      pdfUrl,
      pdfFileName,
      dueDate,
      maxMarks,
      createdBy: user.name,
    });

    return res.status(201).json({
      assignment,
      dashboard: user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined,
      adminDashboard: user.role === 'admin' ? getAdminDashboardData() : undefined,
    });
  }

  app.post('/api/courses/:id/assignments', requireAuth, requireTeacher, handlePublishAssignment);
  app.post('/api/teacher/courses/:id/assignments', requireAuth, requireTeacher, handlePublishAssignment);

  app.post('/api/teacher/assignments/:submissionId/grade', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const submissionId = String(req.params.submissionId || '').trim();
    const user = findUserById(req.userId!)!;
    const marksObtained = Number(req.body?.marksObtained);
    const teacherFeedback =
      typeof req.body?.teacherFeedback === 'string' ? req.body.teacherFeedback : undefined;

    if (!Number.isFinite(marksObtained) || marksObtained < 0) {
      return res.status(400).json({ error: 'Please enter valid numeric marks.' });
    }

    try {
      const submission = await gradeAssignmentSubmission({
        submissionId,
        marksObtained,
        teacherFeedback,
        graderName: user.name,
      });
      const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
      return res.json({ submission, dashboard });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to grade assignment.',
      });
    }
  });

  app.post('/api/teacher/courses/:id/google-form-quiz', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only link Google Form quizzes to your own courses.' });
    }

    const formId = typeof req.body?.formId === 'string' ? req.body.formId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const responderUri = typeof req.body?.responderUri === 'string' ? req.body.responderUri.trim() : '';
    const maxScore = Number(req.body?.maxScore) || 100;

    if (!formId || !responderUri.startsWith('https://')) {
      return res.status(400).json({ error: 'Valid Google Form ID and HTTPS responder link are required.' });
    }

    const course = await saveGoogleFormQuizConfig({
      courseId,
      formId,
      title: title || 'Course Google Form Quiz',
      responderUri,
      maxScore,
    });
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
    return res.json({ course, dashboard });
  });

  app.post('/api/teacher/courses/:id/sync-google-form-marks', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only sync marks for your assigned courses.' });
    }

    const responses = Array.isArray(req.body?.responses) ? req.body.responses : [];
    const sanitized = responses
      .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r: Record<string, unknown>) => ({
        respondentEmail: typeof r.respondentEmail === 'string' ? r.respondentEmail.trim() : '',
        totalScore: Number(r.totalScore) || 0,
        maxScore: Number(r.maxScore) || 100,
        percentage: Number(r.percentage) || 0,
        submittedAt: typeof r.submittedAt === 'string' ? r.submittedAt : new Date().toISOString(),
      }));

    try {
      const result = await syncGoogleFormResponsesToMarks({
        courseId,
        teacherName: user.name,
        responses: sanitized,
      });
      const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
      return res.json({ ...result, dashboard });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to sync Google Form marks.',
      });
    }
  });

  // Unified Single Quiz Save/Replace (1 active Quiz per course)
  app.put('/api/courses/:id/quiz', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only configure quizzes for your assigned courses.' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : undefined;
    const passingScore =
      typeof req.body?.passingScore === 'number' ? req.body.passingScore : undefined;
    const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    const questions = rawQuestions
      .filter((q: unknown): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
      .map((q: Record<string, unknown>) => {
        const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
        const options = Array.isArray(q.options)
          ? q.options.map((o: unknown) => String(o || '').trim()).filter(Boolean)
          : [];
        const correctIndex = Math.max(0, Math.min(Math.max(0, options.length - 1), Number(q.correctIndex) || 0));
        const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : undefined;
        return { prompt, options, correctIndex, explanation };
      })
      .filter((q: { prompt: string; options: string[] }) => q.prompt.length >= 3 && q.options.length >= 2);

    if (questions.length === 0) {
      return res.status(400).json({
        error: 'Please enter at least 1 quiz question with at least 2 answer options.',
      });
    }

    const updatedCourse = await replaceCourseQuizQuestions({
      courseId,
      title,
      passingScore,
      questions,
    });
    if (!updatedCourse) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    return res.json({
      course: updatedCourse,
      dashboard: user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined,
      adminDashboard: user.role === 'admin' ? getAdminDashboardData() : undefined,
    });
  });

  // Bulk Marks Update for 50-80+ Students (Teacher scoped to assigned courses)
  app.post('/api/teacher/marks/bulk', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const user = findUserById(req.userId!)!;
    if (user.role !== 'teacher') {
      return res.status(403).json({ error: 'Teacher account required.' });
    }
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 120) : [];
    const teacherCourses = getTeacherDashboardData(user.id).courses;
    const allowedCourseIds = new Set(teacherCourses.map((c) => c.id));

    const sanitized = items
      .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r: Record<string, unknown>) => ({
        studentId: typeof r.studentId === 'string' ? r.studentId.trim() : '',
        courseId: typeof r.courseId === 'string' ? r.courseId.trim() : '',
        exerciseScore: parseOptionalScore(r.exerciseScore),
        quizScore: parseOptionalScore(r.quizScore),
        assignmentScore: parseOptionalScore(r.assignmentScore),
        finalExamScore: parseOptionalScore(r.finalExamScore),
        instructorRemarks:
          typeof r.instructorRemarks === 'string' ? r.instructorRemarks.slice(0, 300) : undefined,
      }))
      .filter((r: { studentId: string; courseId: string }) => Boolean(r.studentId && r.courseId));

    const result = await bulkUpsertCourseMarks({
      items: sanitized,
      graderName: user.name,
      allowedCourseIds,
    });
    const dashboard = getTeacherDashboardData(user.id);
    return res.json({ ...result, dashboard });
  });

  // Course Week / Module Management & Per-Module Video Upload / Link / Remove
  app.post('/api/courses/:id/modules', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only add weeks to your assigned course.' });
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (title.length < 2) {
      return res.status(400).json({ error: 'Week or module title is required.' });
    }

    const updatedCourse = await addCourseModule({ courseId, title, description });
    if (!updatedCourse) return res.status(404).json({ error: 'Course not found.' });
    const dashboard = user.role === 'teacher' ? getTeacherDashboardData(user.id) : undefined;
    return res.status(201).json({
      course: updatedCourse,
      courses: getCoursesForUser(user.id),
      dashboard,
    });
  });

  function resolveVideoExtAndMime(rawContentType: string, rawFileName?: string): { ext: string; mime: string } {
    const cleanMime = rawContentType.split(';')[0].trim().toLowerCase();
    const mimeExtMap: Record<string, string> = {
      'video/mp4': '.mp4',
      'video/x-m4v': '.mp4',
      'video/webm': '.webm',
      'video/quicktime': '.mov',
      'video/ogg': '.ogg',
      'video/x-matroska': '.mkv',
      'video/x-msvideo': '.avi',
      'video/avi': '.avi',
    };
    const extMimeMap: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.m4v': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.ogg': 'video/ogg',
      '.ogv': 'video/ogg',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
    };
    const fileExt = rawFileName ? path.extname(rawFileName.toLowerCase()) : '';
    const ext = mimeExtMap[cleanMime] || (extMimeMap[fileExt] ? fileExt : '.mp4');
    const mime = cleanMime.startsWith('video/') ? cleanMime : extMimeMap[ext] || 'video/mp4';
    return { ext, mime };
  }

  const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

  app.post(
    '/api/courses/:id/modules/:moduleId/video/upload-chunk',
    requireAuth,
    requireTeacher,
    express.raw({
      type: '*/*',
      limit: '16mb',
    }),
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const moduleId = String(req.params.moduleId || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only upload videos for your assigned course.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Empty video upload chunk.' });
      }

      const rawUploadId = String(req.headers['x-upload-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const chunkIndex = Number(req.headers['x-chunk-index']);
      const totalChunks = Number(req.headers['x-total-chunks']);
      if (
        !rawUploadId ||
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        chunkIndex < 0 ||
        totalChunks < 1 ||
        totalChunks > 200 ||
        chunkIndex >= totalChunks
      ) {
        return res.status(400).json({ error: 'Invalid video upload chunk parameters.' });
      }

      const rawFileNameHeader = req.headers['x-file-name'];
      const originalFileName =
        typeof rawFileNameHeader === 'string' && rawFileNameHeader.trim()
          ? decodeURIComponent(rawFileNameHeader.trim())
          : undefined;
      const rawMimeHeader = String(req.headers['x-mime-type'] || req.headers['content-type'] || 'video/mp4');
      const { ext, mime } = resolveVideoExtAndMime(rawMimeHeader, originalFileName);

      fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
      const tempName = `.tmp-${rawUploadId}${ext}`;
      const tempPath = path.join(VIDEO_UPLOAD_DIR, tempName);

      if (chunkIndex === 0) {
        fs.writeFileSync(tempPath, req.body);
      } else {
        if (!fs.existsSync(tempPath)) {
          return res.status(400).json({ error: 'Upload session expired. Please re-select the video file.' });
        }
        const currentSize = fs.statSync(tempPath).size;
        if (currentSize + req.body.length > MAX_VIDEO_BYTES) {
          fs.unlinkSync(tempPath);
          return res.status(413).json({ error: 'Video file exceeds the 500 MB maximum limit.' });
        }
        fs.appendFileSync(tempPath, req.body);
      }

      if (chunkIndex < totalChunks - 1) {
        return res.json({ ok: true, completed: false, chunkIndex });
      }

      const finalFileName = `${courseId}-${moduleId}-${crypto.randomUUID().slice(0, 6)}${ext}`;
      const finalPath = path.join(VIDEO_UPLOAD_DIR, finalFileName);
      fs.renameSync(tempPath, finalPath);

      const rawTitleHeader = req.headers['x-video-title'];
      const title =
        typeof rawTitleHeader === 'string' && rawTitleHeader.trim()
          ? decodeURIComponent(rawTitleHeader.trim()).slice(0, 120)
          : 'Lecture Video';

      const updatedCourse = await setModuleVideo({
        courseId,
        moduleId,
        video: {
          title,
          url: `/uploads/videos/${finalFileName}`,
          fileName: finalFileName,
          mimeType: mime,
          isLocalUpload: true,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name,
        },
      });
      if (!updatedCourse) {
        if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
        return res.status(404).json({ error: 'Course or module not found.' });
      }
      return res.json({
        ok: true,
        completed: true,
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  app.post(
    '/api/courses/:id/modules/:moduleId/video/upload',
    requireAuth,
    requireTeacher,
    express.raw({
      type: '*/*',
      limit: '500mb',
    }),
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const moduleId = String(req.params.moduleId || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only upload videos for your assigned course.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Please choose an MP4, WebM, MOV, MKV, or OGG video file.' });
      }

      const rawFileNameHeader = req.headers['x-file-name'];
      const originalFileName =
        typeof rawFileNameHeader === 'string' && rawFileNameHeader.trim()
          ? decodeURIComponent(rawFileNameHeader.trim())
          : undefined;
      const { ext, mime } = resolveVideoExtAndMime(
        String(req.headers['content-type'] || 'video/mp4'),
        originalFileName
      );
      const fileName = `${courseId}-${moduleId}-${crypto.randomUUID().slice(0, 6)}${ext}`;
      const fullPath = path.join(VIDEO_UPLOAD_DIR, fileName);

      fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fullPath, req.body);

      const rawTitleHeader = req.headers['x-video-title'];
      const title =
        typeof rawTitleHeader === 'string' && rawTitleHeader.trim()
          ? decodeURIComponent(rawTitleHeader.trim()).slice(0, 120)
          : 'Lecture Video';

      const updatedCourse = await setModuleVideo({
        courseId,
        moduleId,
        video: {
          title,
          url: `/uploads/videos/${fileName}`,
          fileName,
          mimeType: mime,
          isLocalUpload: true,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name,
        },
      });
      if (!updatedCourse) return res.status(404).json({ error: 'Course or module not found.' });
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  app.post(
    '/api/courses/:id/modules/:moduleId/video/link',
    requireAuth,
    requireTeacher,
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const moduleId = String(req.params.moduleId || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only update videos for your assigned course.' });
      }
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 120)
          : 'Lecture Video';
      if (!url.startsWith('https://')) {
        return res.status(400).json({ error: 'Please enter a valid HTTPS video URL.' });
      }

      const updatedCourse = await setModuleVideo({
        courseId,
        moduleId,
        video: {
          title,
          url,
          isLocalUpload: false,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name,
        },
      });
      if (!updatedCourse) return res.status(404).json({ error: 'Course or module not found.' });
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  app.delete(
    '/api/courses/:id/modules/:moduleId/video',
    requireAuth,
    requireTeacher,
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const moduleId = String(req.params.moduleId || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only remove videos from your assigned course.' });
      }
      const updatedCourse = await removeModuleVideo(courseId, moduleId);
      if (!updatedCourse) return res.status(404).json({ error: 'Course or module not found.' });
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  // Backwards-compatible Week 1 aliases delegating to module[0]
  app.post(
    '/api/courses/:id/week1-video/upload',
    requireAuth,
    requireTeacher,
    express.raw({
      type: '*/*',
      limit: '500mb',
    }),
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only upload videos for your assigned course.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Please choose an MP4, WebM, MOV, MKV, or OGG video file.' });
      }

      const rawFileNameHeader = req.headers['x-file-name'];
      const originalFileName =
        typeof rawFileNameHeader === 'string' && rawFileNameHeader.trim()
          ? decodeURIComponent(rawFileNameHeader.trim())
          : undefined;
      const { ext, mime } = resolveVideoExtAndMime(
        String(req.headers['content-type'] || 'video/mp4'),
        originalFileName
      );
      const fileName = `${courseId}-week1-${crypto.randomUUID().slice(0, 8)}${ext}`;
      const fullPath = path.join(VIDEO_UPLOAD_DIR, fileName);

      fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fullPath, req.body);

      const rawTitleHeader = req.headers['x-video-title'];
      const title =
        typeof rawTitleHeader === 'string' && rawTitleHeader.trim()
          ? decodeURIComponent(rawTitleHeader.trim()).slice(0, 120)
          : 'Week 1 Lecture Video';

      const updatedCourse = await setWeek1Video({
        courseId,
        video: {
          title,
          url: `/uploads/videos/${fileName}`,
          fileName,
          mimeType: mime,
          isLocalUpload: true,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name,
        },
      });
      if (!updatedCourse) {
        return res.status(404).json({ error: 'Course not found.' });
      }
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  app.post(
    '/api/courses/:id/week1-video/link',
    requireAuth,
    requireTeacher,
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only update videos for your assigned course.' });
      }
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 120)
          : 'Week 1 Lecture Video';
      if (!url.startsWith('https://')) {
        return res.status(400).json({ error: 'Please enter a valid HTTPS video URL.' });
      }

      const updatedCourse = await setWeek1Video({
        courseId,
        video: {
          title,
          url,
          isLocalUpload: false,
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name,
        },
      });
      if (!updatedCourse) return res.status(404).json({ error: 'Course not found.' });
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  app.delete(
    '/api/courses/:id/week1-video',
    requireAuth,
    requireTeacher,
    async (req: AuthenticatedRequest, res) => {
      const courseId = String(req.params.id || '').trim();
      const user = findUserById(req.userId!)!;
      if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
        return res.status(403).json({ error: 'You can only remove videos from your assigned course.' });
      }
      const updatedCourse = await removeWeek1Video(courseId);
      if (!updatedCourse) return res.status(404).json({ error: 'Course not found.' });
      return res.json({
        course: updatedCourse,
        courses: getCoursesForUser(user.id),
      });
    }
  );

  // Admin Control Center Routes
  app.get('/api/admin/dashboard', requireAuth, requireAdmin, (_req, res) => {
    const data = getAdminDashboardData();
    return res.json(data);
  });

  app.post('/api/admin/payments/:id/review', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const adminUser = findUserById(req.userId!);
    const paymentId = String(req.params.id || '').trim();
    const status = req.body?.status === 'rejected' ? 'rejected' : 'approved';

    const updated = await reviewPaymentRequest({
      paymentId,
      status,
      adminName: adminUser?.name || 'Aliza Jamal',
    });
    if (!updated) {
      return res.status(404).json({ error: 'Payment record not found.' });
    }
    const dashboard = getAdminDashboardData();
    return res.json({ payment: updated, dashboard });
  });

  app.patch('/api/admin/complaints/:id', requireAuth, requireAdmin, async (req, res) => {
    const complaintId = String(req.params.id || '').trim();
    const allowedStatuses: SupportComplaint['status'][] = ['Open', 'In Review', 'Resolved'];
    const status = allowedStatuses.includes(req.body?.status)
      ? (req.body.status as SupportComplaint['status'])
      : 'In Review';
    const adminReply = typeof req.body?.adminReply === 'string' ? req.body.adminReply : undefined;

    const updated = await updateComplaint({ complaintId, status, adminReply });
    if (!updated) {
      return res.status(404).json({ error: 'Complaint ticket not found.' });
    }
    const dashboard = getAdminDashboardData();
    return res.json({ complaint: updated, dashboard });
  });

  app.post('/api/admin/teachers', requireAuth, requireAdmin, async (req, res) => {
    const teacherCode = typeof req.body?.teacherCode === 'string' ? req.body.teacherCode.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? canonicalizeEmail(req.body.email) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const qualification = typeof req.body?.qualification === 'string' ? req.body.qualification.trim() : '';
    const specialization = typeof req.body?.specialization === 'string' ? req.body.specialization.trim() : '';
    const officeHours = typeof req.body?.officeHours === 'string' ? req.body.officeHours.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const courseIds = Array.isArray(req.body?.courseIds)
      ? req.body.courseIds.filter((c: unknown): c is string => typeof c === 'string' && Boolean(c.trim()))
      : undefined;

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Please enter the teacher full name.' });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid teacher email address.' });
    }
    const domainCheck = await validateRealEmailDomain(email);
    if (!domainCheck.ok) {
      return res.status(400).json({ error: domainCheck.error });
    }
    if (findUserByEmailAndRole(email, 'teacher')) {
      return res.status(409).json({
        error: 'A teacher account with this email already exists.',
      });
    }
    if (teacherCode && findTeacherByIdentifier(teacherCode)) {
      return res.status(409).json({ error: 'This Teacher ID is already assigned to another faculty member.' });
    }
    const finalPassword = password.trim() ? password : 'aliza222';
    if (finalPassword.length < 6) {
      return res.status(400).json({ error: 'Teacher password must be at least 6 characters.' });
    }

    const teacher = await createTeacherAccount({
      teacherCode: teacherCode || undefined,
      name,
      email,
      passwordHash: hashPassword(finalPassword),
      qualification,
      specialization,
      officeHours,
      phone,
      courseId: courseId || undefined,
      courseIds,
    });
    const dashboard = getAdminDashboardData();
    return res.status(201).json({ teacher: toPublicUser(teacher), dashboard });
  });

  app.post('/api/admin/teachers/assign', requireAuth, requireAdmin, async (req, res) => {
    const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId.trim() : '';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    if (!teacherId || !courseId) {
      return res.status(400).json({ error: 'Teacher and course selection are required.' });
    }
    const ok = await assignTeacherToCourse(teacherId, courseId);
    if (!ok) {
      return res.status(404).json({ error: 'Teacher or course not found.' });
    }
    const dashboard = getAdminDashboardData();
    return res.json({ dashboard });
  });

  app.post('/api/admin/marks', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const adminUser = findUserById(req.userId!);
    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const instructorRemarks =
      typeof req.body?.instructorRemarks === 'string' ? req.body.instructorRemarks.slice(0, 300) : '';

    if (!studentId || !courseId) {
      return res.status(400).json({ error: 'Student and course selection are required.' });
    }

    try {
      const updatedRow = await upsertStudentCourseMarks({
        studentId,
        courseId,
        exerciseScore: parseOptionalScore(req.body?.exerciseScore),
        quizScore: parseOptionalScore(req.body?.quizScore),
        assignmentScore: parseOptionalScore(req.body?.assignmentScore),
        finalExamScore: parseOptionalScore(req.body?.finalExamScore),
        instructorRemarks,
        adminName: adminUser?.name || 'Aliza Jamal',
      });
      const dashboard = getAdminDashboardData();
      return res.json({ updatedRow, dashboard });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload student marks.',
      });
    }
  });

  app.post('/api/admin/marks/bulk', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const adminUser = findUserById(req.userId!);
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 120) : [];
    const sanitized = items
      .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r: Record<string, unknown>) => ({
        studentId: typeof r.studentId === 'string' ? r.studentId.trim() : '',
        courseId: typeof r.courseId === 'string' ? r.courseId.trim() : '',
        exerciseScore: parseOptionalScore(r.exerciseScore),
        quizScore: parseOptionalScore(r.quizScore),
        assignmentScore: parseOptionalScore(r.assignmentScore),
        finalExamScore: parseOptionalScore(r.finalExamScore),
        instructorRemarks:
          typeof r.instructorRemarks === 'string' ? r.instructorRemarks.slice(0, 300) : undefined,
      }))
      .filter((r: { studentId: string; courseId: string }) => Boolean(r.studentId && r.courseId));

    const result = await bulkUpsertCourseMarks({
      items: sanitized,
      graderName: adminUser?.name || 'Aliza Jamal',
    });
    const dashboard = getAdminDashboardData();
    return res.json({ ...result, dashboard });
  });

  app.post('/api/admin/courses', requireAuth, requireAdmin, async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : '';
    const instructor = typeof req.body?.instructor === 'string' ? req.body.instructor.trim() : '';
    const teacherId = typeof req.body?.teacherId === 'string' ? req.body.teacherId.trim() : undefined;
    const batchName = typeof req.body?.batchName === 'string' ? req.body.batchName.trim() : 'Spring Term';
    const lessonTitle = typeof req.body?.lessonTitle === 'string' ? req.body.lessonTitle.trim() : '';
    const lessonSummary = typeof req.body?.lessonSummary === 'string' ? req.body.lessonSummary.trim() : '';
    const lessonBody = typeof req.body?.lessonBody === 'string' ? req.body.lessonBody.trim() : '';
    const resourceTitle = typeof req.body?.resourceTitle === 'string' ? req.body.resourceTitle.trim() : '';
    const resourceContent = typeof req.body?.resourceContent === 'string' ? req.body.resourceContent.trim() : '';

    const allowedCategories: Course['category'][] = [
      'Marketing',
      'Engineering',
      'AI & Data',
      'Design',
      'Strategy',
      'Communication',
    ];
    const category = allowedCategories.includes(req.body?.category)
      ? (req.body.category as Course['category'])
      : 'Marketing';

    const allowedLevels: Course['level'][] = ['Foundational', 'Intermediate', 'Advanced'];
    const level = allowedLevels.includes(req.body?.level)
      ? (req.body.level as Course['level'])
      : 'Intermediate';

    if (code.length < 2 || title.length < 2) {
      return res.status(400).json({
        error: 'Please enter a valid course code and course title.',
      });
    }

    const cleanSubtitle = subtitle.length >= 2 ? subtitle : `${title} — Al-Kawthar University PDC program.`;
    const estimatedHours = Math.max(1, Math.min(500, Number(req.body?.estimatedHours) || 12));
    const totalWeeks = Math.max(1, Math.min(52, Number(req.body?.totalWeeks) || 8));
    const timelineLabel =
      typeof req.body?.timelineLabel === 'string' && req.body.timelineLabel.trim()
        ? req.body.timelineLabel.trim()
        : `${totalWeeks} Weeks`;
    const feeAmount = Math.max(0, Math.min(500000, Number(req.body?.feeAmount) || 5000));

    const quizPrompt =
      typeof req.body?.quizPrompt === 'string' && req.body.quizPrompt.trim()
        ? req.body.quizPrompt.trim()
        : `What is a core objective of ${title}?`;
    const quizOptions = Array.isArray(req.body?.quizOptions) && req.body.quizOptions.length >= 2
      ? req.body.quizOptions.map((o: unknown) => String(o || '').trim()).filter(Boolean)
      : [
          `Apply the core principles of ${title}`,
          'Skip foundational planning',
          'Ignore verification checks',
        ];
    const quizCorrectIndex = Math.max(
      0,
      Math.min(quizOptions.length - 1, Number(req.body?.quizCorrectIndex) || 0)
    );

    const assignedTeacher = teacherId ? findUserById(teacherId) : undefined;
    const course = await createAdminCourse({
      code,
      title,
      subtitle: cleanSubtitle,
      category,
      level,
      instructor: assignedTeacher?.name || instructor || 'Aliza Jamal',
      teacherId: assignedTeacher?.id,
      estimatedHours,
      feeAmount,
      batchName: batchName || 'Spring Term',
      totalWeeks,
      timelineLabel,
      lessonTitle: lessonTitle || `1.1 Introduction to ${title}`,
      lessonSummary: lessonSummary || cleanSubtitle,
      lessonBody: lessonBody || cleanSubtitle,
      resourceTitle,
      resourceContent,
      quizPrompt,
      quizOptions,
      quizCorrectIndex,
    });

    const dashboard = getAdminDashboardData();
    return res.status(201).json({ course, dashboard });
  });

  app.patch('/api/admin/courses/:id', requireAuth, requireAdmin, async (req, res) => {
    const courseId = String(req.params.id || '').trim();
    const updated = await updateCourseDetails({
      courseId,
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : undefined,
      batchName: typeof req.body?.batchName === 'string' ? req.body.batchName : undefined,
      feeAmount: typeof req.body?.feeAmount === 'number' ? req.body.feeAmount : undefined,
      estimatedHours:
        typeof req.body?.estimatedHours === 'number' ? req.body.estimatedHours : undefined,
      totalWeeks: typeof req.body?.totalWeeks === 'number' ? req.body.totalWeeks : undefined,
      timelineLabel: typeof req.body?.timelineLabel === 'string' ? req.body.timelineLabel : undefined,
    });
    if (!updated) return res.status(404).json({ error: 'Course not found.' });
    const dashboard = getAdminDashboardData();
    return res.json({ course: updated, dashboard });
  });

  // Admin Official Certificate Upload / Link / Delete
  app.post(
    '/api/admin/certificates/upload',
    requireAuth,
    requireAdmin,
    express.raw({
      type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
      limit: '10mb',
    }),
    async (req: AuthenticatedRequest, res) => {
      const adminUser = findUserById(req.userId!);
      const studentId = String(req.headers['x-student-id'] || '').trim();
      const courseId = String(req.headers['x-course-id'] || '').trim();
      const rawTitle = req.headers['x-certificate-title'];
      const title =
        typeof rawTitle === 'string' && rawTitle.trim()
          ? decodeURIComponent(rawTitle.trim()).slice(0, 140)
          : 'Official Course Certificate';

      if (!studentId || !courseId) {
        return res.status(400).json({ error: 'Please select both a student and a course.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Please select a PDF, PNG, JPG, or WebP certificate file.' });
      }

      const contentType = String(req.headers['content-type'] || 'application/pdf').split(';')[0].trim();
      const extMap: Record<string, string> = {
        'application/pdf': '.pdf',
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/webp': '.webp',
      };
      const ext = extMap[contentType] || '.pdf';
      const fileName = `cert-${studentId.slice(-6)}-${courseId}-${crypto.randomUUID().slice(0, 6)}${ext}`;
      const fullPath = path.join(CERT_UPLOAD_DIR, fileName);

      fs.mkdirSync(CERT_UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fullPath, req.body);

      try {
        const certificate = await saveUploadedCertificate({
          userId: studentId,
          courseId,
          title,
          fileUrl: `/uploads/certificates/${fileName}`,
          fileName,
          mimeType: contentType,
          isLocalUpload: true,
          issuedBy: adminUser?.name || 'Aliza Jamal',
        });
        const dashboard = getAdminDashboardData();
        return res.status(201).json({ certificate, dashboard });
      } catch (err) {
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to save certificate.',
        });
      }
    }
  );

  app.post('/api/admin/certificates/link', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const adminUser = findUserById(req.userId!);
    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : 'Official Course Certificate';
    const fileUrl = typeof req.body?.fileUrl === 'string' ? req.body.fileUrl.trim() : '';

    if (!studentId || !courseId || !fileUrl.startsWith('https://')) {
      return res.status(400).json({ error: 'Student, course, and a valid HTTPS certificate URL are required.' });
    }

    try {
      const certificate = await saveUploadedCertificate({
        userId: studentId,
        courseId,
        title,
        fileUrl,
        isLocalUpload: false,
        issuedBy: adminUser?.name || 'Aliza Jamal',
      });
      const dashboard = getAdminDashboardData();
      return res.status(201).json({ certificate, dashboard });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save certificate link.',
      });
    }
  });

  app.delete('/api/admin/certificates/:id', requireAuth, requireAdmin, async (req, res) => {
    const certId = String(req.params.id || '').trim();
    const ok = await deleteUploadedCertificate(certId);
    if (!ok) return res.status(404).json({ error: 'Certificate not found.' });
    const dashboard = getAdminDashboardData();
    return res.json({ dashboard });
  });

  app.post('/api/admin/courses/:id/lessons', requireAuth, requireAdmin, async (req, res) => {
    const courseId = String(req.params.id || '').trim();
    const moduleId = typeof req.body?.moduleId === 'string' ? req.body.moduleId.trim() : undefined;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const durationMinutes = Math.max(5, Math.min(180, Number(req.body?.durationMinutes) || 20));
    const allowedTypes: Lesson['type'][] = ['lecture', 'reading', 'lab'];
    const type = allowedTypes.includes(req.body?.type) ? (req.body.type as Lesson['type']) : 'lecture';

    if (title.length < 2) {
      return res.status(400).json({ error: 'Lesson title is required.' });
    }

    const updatedCourse = await appendLessonToCourse({
      courseId,
      moduleId,
      title,
      type,
      durationMinutes,
      summary: summary || title,
      body: body || summary || title,
    });
    if (!updatedCourse) {
      return res.status(404).json({ error: 'Course not found.' });
    }

    const dashboard = getAdminDashboardData();
    return res.status(201).json({ course: updatedCourse, dashboard });
  });

  app.post('/api/admin/courses/:id/resources', requireAuth, requireAdmin, async (req, res) => {
    const courseId = String(req.params.id || '').trim();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const fileType = typeof req.body?.fileType === 'string' ? req.body.fileType.trim() : 'Handout';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (title.length < 2 || (!content && !description)) {
      return res.status(400).json({ error: 'Resource title and notes/content are required.' });
    }

    const updatedCourse = await appendResourceToCourse({
      courseId,
      title,
      fileType,
      description: description || title,
      content: content || description || title,
    });
    if (!updatedCourse) {
      return res.status(404).json({ error: 'Course not found.' });
    }

    const dashboard = getAdminDashboardData();
    return res.status(201).json({ course: updatedCourse, dashboard });
  });

  app.post('/api/admin/courses/:id/quiz-questions', requireAuth, requireTeacher, async (req: AuthenticatedRequest, res) => {
    const courseId = String(req.params.id || '').trim();
    const user = findUserById(req.userId!)!;
    if (user.role !== 'admin' && !isTeacherAuthorizedForCourse(user.id, courseId)) {
      return res.status(403).json({ error: 'You can only modify quizzes for your assigned course.' });
    }
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const options = Array.isArray(req.body?.options)
      ? req.body.options.map((o: unknown) => String(o || '').trim()).filter(Boolean)
      : [];
    const correctIndex = Math.max(0, Math.min(options.length - 1, Number(req.body?.correctIndex) || 0));
    const explanation = typeof req.body?.explanation === 'string' ? req.body.explanation.trim() : '';

    if (prompt.length < 4 || options.length < 2) {
      return res.status(400).json({ error: 'Please provide a question prompt and at least 2 answer options.' });
    }

    const updatedCourse = await addQuizQuestionToCourse({
      courseId,
      prompt,
      options,
      correctIndex,
      explanation,
    });
    if (!updatedCourse) {
      return res.status(404).json({ error: 'Course not found.' });
    }

    const dashboard = getAdminDashboardData();
    return res.status(201).json({ course: updatedCourse, dashboard });
  });

  app.post('/api/admin/notices', requireAuth, requireAdmin, async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const detail = typeof req.body?.detail === 'string' ? req.body.detail.trim() : '';
    const type = req.body?.type === 'link' ? 'link' : 'news';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const safeUrl =
      rawUrl && (rawUrl.startsWith('https://') || rawUrl.startsWith('#')) ? rawUrl : undefined;

    if (title.length < 3 || detail.length < 5) {
      return res.status(400).json({ error: 'Notice title and detail are required.' });
    }

    const notice = await addNotice({ type, title, detail, url: safeUrl });
    const dashboard = getAdminDashboardData();
    return res.status(201).json({ notice, dashboard });
  });

  app.delete('/api/admin/notices/:id', requireAuth, requireAdmin, async (req, res) => {
    const deleted = await deleteNotice(String(req.params.id || '').trim());
    if (!deleted) {
      return res.status(404).json({ error: 'Notice not found.' });
    }
    const dashboard = getAdminDashboardData();
    return res.json({ dashboard });
  });

  // AI Study Tutor Routes
  app.get('/api/chat', requireAuth, (req: AuthenticatedRequest, res) => {
    const messages = getChatHistoryForUser(req.userId!);
    return res.json({ messages });
  });

  app.delete('/api/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    await clearChatHistoryForUser(req.userId!);
    return res.json({ ok: true });
  });

  app.post('/api/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const activeCourseId =
      typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : undefined;
    const activeLessonId =
      typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : undefined;

    if (!message || message.length > 2500) {
      return res.status(400).json({ error: 'Please enter a message up to 2500 characters.' });
    }

    const user = findUserById(req.userId!);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const courses = getCoursesForUser(user.id);
    const summary = getProgressSummaryForUser(user.id);
    const history = getChatHistoryForUser(user.id);

    try {
      const replyText = await generateTutorReply({
        user: toPublicUser(user),
        courses,
        summary,
        history,
        message,
        activeCourseId,
        activeLessonId,
      });

      const saved = await appendChatMessages(user.id, [
        { role: 'user', text: message, courseId: activeCourseId },
        { role: 'model', text: replyText, courseId: activeCourseId },
      ]);

      return res.json({
        userMessage: saved[0],
        assistantMessage: saved[1],
      });
    } catch (err) {
      const typedErr = err as Error & { status?: number; code?: string };
      console.error('Gemini tutor error:', typedErr);
      const status = typeof typedErr.status === 'number' ? typedErr.status : 502;
      return res.status(status).json({
        error: typedErr.message || 'Unable to reach the AI study tutor right now.',
        code: typedErr.code || 'GEMINI_REQUEST_FAILED',
      });
    }
  });

  app.use((err: Error & { status?: number; statusCode?: number; type?: string }, _req: express.Request, res: Response, next: NextFunction) => {
    if (!err) return next();
    if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
      return res.status(413).json({ error: 'Uploaded file exceeds the maximum allowed request size.' });
    }
    const status = typeof err.status === 'number' ? err.status : typeof err.statusCode === 'number' ? err.statusCode : 400;
    return res.status(status).json({ error: err.message || 'Invalid request payload.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Kawthar PDC Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
