import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const SCOPES = [
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Keep OAuth access token strictly in JS memory (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGoogleUser: User | null = null;

export function initGoogleWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      cachedGoogleUser = user;
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedGoogleUser = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleForms(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Forms access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    cachedGoogleUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleFormsAccessToken(): string | null {
  return cachedAccessToken;
}

export function getGoogleFormsUser(): User | null {
  return cachedGoogleUser;
}

export async function signOutGoogleForms(): Promise<void> {
  cachedAccessToken = null;
  cachedGoogleUser = null;
  await auth.signOut();
}

export interface GoogleFormQuestionDraft {
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface CreatedGoogleFormResult {
  formId: string;
  title: string;
  responderUri: string;
  maxScore: number;
}

export async function createGoogleFormQuiz(input: {
  accessToken: string;
  title: string;
  description: string;
  questions: GoogleFormQuestionDraft[];
}): Promise<CreatedGoogleFormResult> {
  // 1. Create the blank Google Form
  const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      info: {
        title: input.title,
        documentTitle: input.title,
      },
    }),
  });

  const created = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !created?.formId) {
    throw new Error(created?.error?.message || 'Unable to create Google Form quiz.');
  }

  const formId = String(created.formId);
  const safeFormId = encodeURIComponent(formId.trim());

  // 2. Enable quiz mode + collect email + add Student Email/Name identifier and graded questions
  const requests: Record<string, unknown>[] = [
    {
      updateFormInfo: {
        info: {
          title: input.title,
          description: `${input.description}\n\nNote: Enter your Al-Kawthar PDC registered email address so your marks sync automatically.`,
        },
        updateMask: 'title,description',
      },
    },
    {
      updateSettings: {
        settings: {
          quizSettings: {
            isQuiz: true,
          },
          emailCollectionType: 'RESPONDER_INPUT',
        },
        updateMask: 'quizSettings.isQuiz,emailCollectionType',
      },
    },
  ];

  // Add Student Email text question at index 0 as a reliable identifier fallback
  requests.push({
    createItem: {
      item: {
        title: 'Registered Student Email (e.g. sara.khan@alkawthar.edu)',
        questionItem: {
          question: {
            required: true,
            textQuestion: { paragraph: false },
          },
        },
      },
      location: { index: 0 },
    },
  });

  let maxScore = 0;
  input.questions.forEach((q, idx) => {
    const cleanOptions = q.options.map((o) => o.trim()).filter(Boolean);
    const correctVal = cleanOptions[q.correctIndex] || cleanOptions[0];
    const pointVal = Math.max(1, Math.round(q.points || 10));
    maxScore += pointVal;

    requests.push({
      createItem: {
        item: {
          title: q.prompt.trim(),
          questionItem: {
            question: {
              required: true,
              grading: {
                pointValue: pointVal,
                correctAnswers: {
                  answers: [{ value: correctVal }],
                },
              },
              choiceQuestion: {
                type: 'RADIO',
                options: cleanOptions.map((val) => ({ value: val })),
              },
            },
          },
        },
        location: { index: idx + 1 },
      },
    });
  });

  const batchRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  });

  const batchData = await batchRes.json().catch(() => ({}));
  if (!batchRes.ok) {
    throw new Error(batchData?.error?.message || 'Created Google Form, but failed to add quiz questions.');
  }

  // Fetch final form info to ensure responderUri is present
  const getRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
    headers: { Authorization: `Bearer ${input.accessToken}` },
  });
  const formInfo = await getRes.json().catch(() => ({}));

  return {
    formId,
    title: input.title,
    responderUri:
      formInfo?.responderUri ||
      created?.responderUri ||
      `https://docs.google.com/forms/d/${safeFormId}/viewform`,
    maxScore,
  };
}

export interface ParsedGoogleFormResponse {
  responseId: string;
  respondentEmail: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  submittedAt: string;
}

export async function fetchGoogleFormQuizResponses(input: {
  accessToken: string;
  formId: string;
}): Promise<{
  formTitle: string;
  responderUri: string;
  maxScore: number;
  responses: ParsedGoogleFormResponse[];
}> {
  const safeFormId = encodeURIComponent(input.formId.trim());

  const [formRes, respRes] = await Promise.all([
    fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
      headers: { Authorization: `Bearer ${input.accessToken}` },
    }),
    fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}/responses`, {
      headers: { Authorization: `Bearer ${input.accessToken}` },
    }),
  ]);

  const formJson = await formRes.json().catch(() => ({}));
  if (!formRes.ok) {
    throw new Error(formJson?.error?.message || 'Unable to read Google Form metadata.');
  }

  const respJson = await respRes.json().catch(() => ({}));
  if (!respRes.ok) {
    throw new Error(respJson?.error?.message || 'Unable to read Google Form responses.');
  }

  // Calculate maxScore from form items
  let maxScore = 0;
  let emailQuestionId: string | null = null;
  const items = Array.isArray(formJson?.items) ? formJson.items : [];
  for (const item of items) {
    const q = item?.questionItem?.question;
    if (q?.grading?.pointValue) {
      maxScore += Number(q.grading.pointValue) || 0;
    }
    if (
      typeof item?.title === 'string' &&
      item.title.toLowerCase().includes('email') &&
      q?.questionId
    ) {
      emailQuestionId = String(q.questionId);
    }
  }
  if (maxScore <= 0) maxScore = 100;

  const rawResponses = Array.isArray(respJson?.responses) ? respJson.responses : [];
  const parsed: ParsedGoogleFormResponse[] = rawResponses.map((r: Record<string, unknown>) => {
    const answersMap = (r.answers || {}) as Record<
      string,
      { textAnswers?: { answers?: { value?: string }[] } }
    >;
    let emailFromAnswer = '';
    if (emailQuestionId && answersMap[emailQuestionId]?.textAnswers?.answers?.[0]?.value) {
      emailFromAnswer = answersMap[emailQuestionId].textAnswers!.answers![0].value!.trim();
    } else {
      // Fallback: check if any text answer looks like an email
      for (const ans of Object.values(answersMap)) {
        const val = ans?.textAnswers?.answers?.[0]?.value?.trim() || '';
        if (val.includes('@') && val.includes('.')) {
          emailFromAnswer = val;
          break;
        }
      }
    }

    const respondentEmail = (
      (typeof r.respondentEmail === 'string' ? r.respondentEmail : '') ||
      emailFromAnswer
    )
      .trim()
      .toLowerCase();

    const totalScore = typeof r.totalScore === 'number' ? r.totalScore : 0;
    const percentage = Math.max(0, Math.min(100, Math.round((totalScore / maxScore) * 100)));

    return {
      responseId: String(r.responseId || ''),
      respondentEmail,
      totalScore,
      maxScore,
      percentage,
      submittedAt:
        typeof r.lastSubmittedTime === 'string'
          ? r.lastSubmittedTime
          : new Date().toISOString(),
    };
  });

  return {
    formTitle: String(formJson?.info?.title || 'Google Form Quiz'),
    responderUri: String(
      formJson?.responderUri || `https://docs.google.com/forms/d/${safeFormId}/viewform`
    ),
    maxScore,
    responses: parsed,
  };
}
