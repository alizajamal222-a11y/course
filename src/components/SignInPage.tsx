import { useState, type FormEvent } from 'react';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { academyApi, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types/academy';
import { BrandMark } from './BrandMark';

interface SignInPageProps {
  onAuthenticated: (user: UserProfile) => void;
}

export function SignInPage({ onAuthenticated }: SignInPageProps) {
  const [roleTab, setRoleTab] = useState<'student' | 'teacher' | 'admin'>('student');
  const [subMode, setSubMode] = useState<'signin' | 'signup'>('signin');

  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [education, setEducation] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (roleTab === 'student' && subMode === 'signup' && password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      let result: { token: string; user: UserProfile };
      if (roleTab === 'admin') {
        result = await academyApi.loginAdmin({ email: identifier, password });
      } else if (roleTab === 'teacher') {
        result = await academyApi.loginTeacher({ identifier, password });
      } else {
        result =
          subMode === 'signin'
            ? await academyApi.login({ email: identifier, password })
            : await academyApi.register({
                name,
                email: identifier,
                password,
                phone: phone.trim() || undefined,
                city: city.trim() || undefined,
                education: education.trim() || undefined,
              });
      }
      setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Navy Institutional Column — Strictly 1 Logo */}
      <section className="relative lg:col-span-6 bg-[#0A192F] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-16 overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <img
            src="./src/assets/images/hero_signin_campus_1796459080098.jpg"
            alt="Al-Kawthar University Study Hall"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A192F] via-[#0A192F]/85 to-[#0A192F]/75" />
        </div>

        <div className="relative z-10 flex items-center gap-4">
          <BrandMark size="lg" />
          <div>
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white block">
              Al-Kawthar University
            </span>
            <span className="text-xs font-medium text-blue-200 tracking-wide">
              Professional Development Center
            </span>
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-bold leading-[1.15] tracking-tight text-white mb-5"
            style={{ textWrap: 'balance' }}
          >
            Knowledge, Skill, and Certification.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Sign in to enroll in professional courses, access course weeks and video lectures, submit assignments, and download official certificates.
          </p>
        </div>

        <div className="relative z-10 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-blue-200">
          <span>Student Portal</span>
          <span aria-hidden="true">·</span>
          <span>Faculty</span>
          <span aria-hidden="true">·</span>
          <span>Administration</span>
        </div>
      </section>

      {/* Right Crisp White Sign-In Form Column */}
      <section className="lg:col-span-6 bg-white flex items-center justify-center p-6 sm:p-12 lg:p-16">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight">
              {roleTab === 'admin'
                ? 'Administrator Sign In'
                : roleTab === 'teacher'
                  ? 'Teacher Sign In'
                  : subMode === 'signin'
                    ? 'Student Sign In'
                    : 'Student Registration'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              {roleTab === 'admin'
                ? 'Restricted to the authorized Al-Kawthar PDC administrator.'
              : roleTab === 'teacher'
                ? 'Sign in using the Teacher ID or email issued by the Administrator.'
                : subMode === 'signin'
                  ? 'Access your courses, fee status, profile, and progress.'
                  : 'Create your student account in seconds to enroll in courses.'}
            </p>
          </div>

          {typeof window !== 'undefined' &&
            window.location.hostname.endsWith('.github.io') &&
            !import.meta.env.VITE_API_BASE_URL && (
              <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed">
                GitHub Pages hosts the static website preview only. To enable sign-in, registration, uploads, and AI study assistance here, set{' '}
                <span className="font-mono font-semibold">VITE_API_BASE_URL</span> in your GitHub repository Variables to your live server URL.
              </div>
            )}

          {/* Primary Role Tabs */}
          <div
            role="tablist"
            aria-label="Portal role selection"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-4"
          >
            {(
              [
                { id: 'student', label: 'Student' },
                { id: 'teacher', label: 'Teacher' },
                { id: 'admin', label: 'Admin' },
              ] as const
            ).map((tab) => {
              const active = roleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setRoleTab(tab.id);
                    if (tab.id !== 'student') setSubMode('signin');
                    setError(null);
                  }}
                  className={`py-2 px-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0A192F] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#0A192F]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Only Students can self-register */}
          {roleTab === 'student' && (
            <div className="flex items-center gap-4 mb-5 border-b border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setSubMode('signin');
                  setError(null);
                }}
                className={`pb-2.5 border-b-2 transition-colors ${
                  subMode === 'signin'
                    ? 'border-[#0A192F] text-[#0A192F]'
                    : 'border-transparent text-slate-500 hover:text-[#0A192F]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubMode('signup');
                  setError(null);
                }}
                className={`pb-2.5 border-b-2 transition-colors ${
                  subMode === 'signup'
                    ? 'border-[#0A192F] text-[#0A192F]'
                    : 'border-transparent text-slate-500 hover:text-[#0A192F]'
                }`}
              >
                Student Registration
              </button>
            </div>
          )}

          {roleTab === 'teacher' && (
            <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
              <ShieldAlert className="h-4 w-4 text-[#0A192F] shrink-0" />
              <span>Teacher IDs and faculty accounts are issued exclusively by the Administrator.</span>
            </div>
          )}

          {roleTab === 'admin' && (
            <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
              <ShieldAlert className="h-4 w-4 text-[#0A192F] shrink-0" />
              <span>Authorized administrator credentials required.</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {roleTab === 'student' && subMode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-identifier" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                {roleTab === 'admin'
                  ? 'Administrator Email'
                  : roleTab === 'teacher'
                    ? 'Teacher ID or Email'
                    : 'Student Email'}
              </label>
              <input
                id="auth-identifier"
                type={roleTab === 'teacher' ? 'text' : 'email'}
                required
                autoComplete={roleTab === 'teacher' ? 'username' : 'email'}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  roleTab === 'admin'
                    ? 'Enter administrator email'
                    : roleTab === 'teacher'
                      ? 'e.g. TCH-2026-01 or faculty email'
                      : 'Enter your email'
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            {roleTab === 'student' && subMode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-phone" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                    Phone <span className="text-xs font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03XX-XXXXXXX"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
                  />
                </div>
                <div>
                  <label htmlFor="auth-city" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                    City <span className="text-xs font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="auth-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Karachi"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="auth-education" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                    Education / Qualification <span className="text-xs font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="auth-education"
                    type="text"
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    placeholder="e.g. BS / Intermediate"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={subMode === 'signin' || roleTab !== 'student' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (min 6 characters)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>

            {roleTab === 'student' && subMode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-sm font-medium text-[#0A192F] mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0A192F] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#112647] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? subMode === 'signup' && roleTab === 'student'
                    ? 'Creating Student Account...'
                    : 'Signing in...'
                  : roleTab === 'admin'
                    ? 'Sign In to Admin Control'
                    : roleTab === 'teacher'
                      ? 'Sign In as Teacher'
                      : subMode === 'signin'
                        ? 'Sign In as Student'
                        : 'Register Student Account'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
