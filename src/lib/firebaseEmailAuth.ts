import { initializeApp, getApps } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

function mapFirebaseAuthError(err: unknown, fallback: string): string {
  const code = typeof (err as { code?: unknown })?.code === 'string'
    ? (err as { code: string }).code
    : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Verification popup was closed before completing sign-in.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'An earlier verification session exists for this email. Use "Verify Gmail with Google" or enter the password you used when sending the verification link.';
    case 'auth/too-many-requests':
      return 'Too many verification attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error while verifying email. Please check your internet connection.';
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

export async function verifyGmailWithGooglePopup(): Promise<{
  email: string;
  name: string;
  idToken: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;
    if (!user.email) {
      throw new Error('Google account did not share an email address.');
    }
    const idToken = await user.getIdToken(true);
    return {
      email: user.email.toLowerCase(),
      name: user.displayName || '',
      idToken,
    };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err, 'Unable to verify Gmail with Google.'));
  }
}

export async function sendVerificationLinkToEmail(
  rawEmail: string,
  password: string
): Promise<
  | { status: 'sent'; email: string }
  | { status: 'already_verified'; email: string; idToken: string }
> {
  const email = rawEmail.trim().toLowerCase();
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await sendEmailVerification(cred.user);
    return { status: 'sent', email: cred.user.email || email };
  } catch (err) {
    const code = typeof (err as { code?: unknown })?.code === 'string'
      ? (err as { code: string }).code
      : '';
    if (code === 'auth/email-already-in-use') {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        await reload(cred.user);
        if (cred.user.emailVerified) {
          const idToken = await cred.user.getIdToken(true);
          return {
            status: 'already_verified',
            email: cred.user.email || email,
            idToken,
          };
        }
        await sendEmailVerification(cred.user);
        return { status: 'sent', email: cred.user.email || email };
      } catch (innerErr) {
        throw new Error(
          mapFirebaseAuthError(innerErr, 'Could not resend verification link for this email.')
        );
      }
    }
    throw new Error(mapFirebaseAuthError(err, 'Could not send email verification link.'));
  }
}

export async function confirmEmailLinkVerified(): Promise<{
  verified: boolean;
  email: string;
  idToken?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No pending verification session found. Please click "Send Verification Link" first.');
  }
  await reload(user);
  if (!user.emailVerified) {
    return { verified: false, email: user.email || '' };
  }
  const idToken = await user.getIdToken(true);
  return {
    verified: true,
    email: (user.email || '').toLowerCase(),
    idToken,
  };
}

export async function signOutFirebaseEmailAuth(): Promise<void> {
  await signOut(auth).catch(() => undefined);
}
