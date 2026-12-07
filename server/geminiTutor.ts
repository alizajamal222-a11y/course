import { GoogleGenAI } from '@google/genai';
import type { ChatMessage, CourseWithProgress, ProgressSummary, UserProfile } from '../src/types/academy.ts';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(params: {
  user: UserProfile;
  courses: CourseWithProgress[];
  summary: ProgressSummary;
  activeCourseId?: string;
  activeLessonId?: string;
}): string {
  const enrolledSummary = params.courses
    .filter((c) => c.enrolled)
    .map((c) => {
      const marksNote =
        c.marks && c.marks.weightedTotal !== null
          ? ` | Marks: ${c.marks.weightedTotal}% (${c.marks.gradeLetter})`
          : '';
      return `- ${c.code} ${c.title}: ${c.progressPercent}% complete (${c.completedLessonIds.length}/${c.totalLessons} lessons)${marksNote}`;
    })
    .join('\n');

  const activeCourse = params.activeCourseId
    ? params.courses.find((c) => c.id === params.activeCourseId)
    : undefined;
  const activeLesson =
    activeCourse && params.activeLessonId
      ? activeCourse.modules.flatMap((m) => m.lessons).find((l) => l.id === params.activeLessonId)
      : undefined;

  return [
    'You are Al-Kawthar AI, the official Study Tutor for Al-Kawthar University Professional Development Center (PDC).',
    `User: ${params.user.name} (${params.user.roleTitle}, Role: ${params.user.role}).`,
    `Overall Progress: ${params.summary.overallProgressPercent}% across ${params.summary.enrolledCount} enrolled courses. Weekly study logged: ${params.summary.weeklyMinutesLogged}/${params.summary.weeklyGoalMinutes} minutes.`,
    enrolledSummary ? `Courses & Marks:\n${enrolledSummary}` : 'Enrolled Courses: None yet.',
    activeCourse
      ? `Currently viewing course: ${activeCourse.code} - ${activeCourse.title} (${activeCourse.subtitle}).`
      : '',
    activeLesson
      ? `Currently viewing lesson: ${activeLesson.title}. Summary: ${activeLesson.summary}. Key takeaways: ${activeLesson.keyTakeaways.join(' | ')}`
      : '',
    'Guidelines:',
    '- Give clear, structured, encouraging explanations grounded in the learner’s courses, marks, and progress.',
    '- When asked for study plans or quiz prep, provide concise actionable steps or practice questions.',
    '- Keep formatting clean (short paragraphs, crisp bullet points, and code blocks when relevant).',
  ]
    .filter(Boolean)
    .join('\n');
}

function normalizeConversationContents(history: ChatMessage[], currentMessage: string) {
  const cleanedHistory = history
    .slice(-12)
    .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role as 'user' | 'model',
      text: m.text.trim(),
    }));

  while (cleanedHistory.length > 0 && cleanedHistory[0].role !== 'user') {
    cleanedHistory.shift();
  }

  const merged: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const turn of cleanedHistory) {
    const last = merged[merged.length - 1];
    if (last && last.role === turn.role) {
      last.parts[0].text += `\n${turn.text}`;
    } else {
      merged.push({ role: turn.role, parts: [{ text: turn.text }] });
    }
  }

  const last = merged[merged.length - 1];
  if (last && last.role === 'user') {
    last.parts[0].text += `\n${currentMessage}`;
  } else {
    merged.push({ role: 'user', parts: [{ text: currentMessage }] });
  }

  return merged;
}

function extractReadableGeminiError(err: unknown): { message: string; status: number; code: string; retryable: boolean } {
  const raw = err instanceof Error ? err.message : String(err || 'Unable to reach AI study tutor.');
  const statusFromErr =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;

  let parsedMessage = raw;
  let parsedCode = statusFromErr;
  let parsedStatusText = '';

  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart !== -1) {
      const obj = JSON.parse(raw.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (obj?.error?.message) parsedMessage = obj.error.message;
      if (typeof obj?.error?.code === 'number') parsedCode = obj.error.code;
      if (typeof obj?.error?.status === 'string') parsedStatusText = obj.error.status;
    }
  } catch {
    // Keep raw message when not JSON
  }

  const lower = `${parsedMessage} ${parsedStatusText}`.toLowerCase();
  const status = parsedCode || (lower.includes('unavailable') ? 503 : lower.includes('quota') ? 429 : 502);
  const retryable =
    status === 503 ||
    status === 429 ||
    status === 500 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('timeout') ||
    lower.includes('network');

  if (status === 400 && lower.includes('api_key')) {
    return {
      message: 'The Gemini API key appears invalid. Please verify it in Settings > Secrets.',
      status: 400,
      code: 'API_KEY_INVALID',
      retryable: false,
    };
  }
  if (status === 403 || lower.includes('permission_denied')) {
    return {
      message: 'AI tutor access was denied by the configured API key. Please check Settings > Secrets.',
      status: 403,
      code: 'PERMISSION_DENIED',
      retryable: false,
    };
  }
  if (status === 429 || lower.includes('resource_exhausted')) {
    return {
      message: 'AI tutor rate limit reached for now. Please wait a moment and try again.',
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      retryable: true,
    };
  }
  if (status === 503 || lower.includes('unavailable') || lower.includes('high demand')) {
    return {
      message: 'The AI study tutor is temporarily busy due to high demand. Please try sending your question again in a moment.',
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      retryable: true,
    };
  }

  return {
    message: parsedMessage || 'Unable to reach Al-Kawthar AI Study Tutor right now.',
    status,
    code: 'GEMINI_REQUEST_FAILED',
    retryable,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateTutorReply(params: {
  user: UserProfile;
  courses: CourseWithProgress[];
  summary: ProgressSummary;
  history: ChatMessage[];
  message: string;
  activeCourseId?: string;
  activeLessonId?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    ) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'MISSING_GEMINI_API_KEY';
    throw err;
  }

  const contents = normalizeConversationContents(params.history, params.message);
  const systemInstruction = buildSystemInstruction(params);

  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: PRIMARY_MODEL, delayMs: 600 },
    { model: FALLBACK_MODEL, delayMs: 300 },
    { model: FALLBACK_MODEL, delayMs: 900 },
  ];

  let lastParsed = {
    message: 'Unable to reach Al-Kawthar AI Study Tutor right now.',
    status: 503,
    code: 'GEMINI_REQUEST_FAILED',
    retryable: true,
  };

  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents,
        config: {
          systemInstruction,
        },
      });
      const text = response.text?.trim();
      if (text) {
        return text;
      }
      lastParsed = {
        message: 'Al-Kawthar AI returned an empty response. Please try again.',
        status: 502,
        code: 'EMPTY_RESPONSE',
        retryable: true,
      };
    } catch (err) {
      lastParsed = extractReadableGeminiError(err);
      if (!lastParsed.retryable) {
        break;
      }
    }
  }

  const finalErr = new Error(lastParsed.message) as Error & { status?: number; code?: string };
  finalErr.status = lastParsed.status;
  finalErr.code = lastParsed.code;
  throw finalErr;
}
