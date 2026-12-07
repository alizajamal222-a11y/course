import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, Camera, Mail, Save, Upload, UserCheck } from 'lucide-react';
import { academyApi } from '../lib/api';
import type { UserProfile } from '../types/academy';

interface ProfileViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

export function ProfileView({ user, onUserUpdated }: ProfileViewProps) {
  // Student & general editable info (blank by default when unset)
  const [fullName, setFullName] = useState(user.name || '');
  const [education, setEducation] = useState(user.education || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [city, setCity] = useState(user.city || '');
  const [bio, setBio] = useState(user.bio || '');

  // Teacher profile fields (visible to students & admin)
  const [teacherQualification, setTeacherQualification] = useState(user.teacherQualification || '');
  const [teacherSpecialization, setTeacherSpecialization] = useState(user.teacherSpecialization || '');
  const [teacherOfficeHours, setTeacherOfficeHours] = useState(user.teacherOfficeHours || '');
  const [teacherPhone, setTeacherPhone] = useState(user.teacherPhone || '');
  const [teacherBio, setTeacherBio] = useState(user.teacherBio || '');

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.name || '');
    setEducation(user.education || '');
    setPhone(user.phone || '');
    setCity(user.city || '');
    setBio(user.bio || '');
    setTeacherQualification(user.teacherQualification || '');
    setTeacherSpecialization(user.teacherSpecialization || '');
    setTeacherOfficeHours(user.teacherOfficeHours || '');
    setTeacherPhone(user.teacherPhone || '');
    setTeacherBio(user.teacherBio || '');
  }, [user]);

  async function handleSaveStudentProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const { user: updated } = await academyApi.updateProfile({
        name: fullName,
        education,
        phone,
        city,
        bio,
      });
      onUserUpdated(updated);
      setStatusMessage('Profile details saved.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTeacherProfile(e: FormEvent) {
    e.preventDefault();
    if (user.role !== 'teacher') return;
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const { user: updated } = await academyApi.updateProfile({
        teacherQualification,
        teacherSpecialization,
        teacherOfficeHours,
        teacherPhone,
        teacherBio,
      });
      onUserUpdated(updated);
      setStatusMessage('Faculty profile updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMessage('Please upload a PNG, JPEG, or WebP photo.');
      return;
    }
    if (file.size > 850_000) {
      setErrorMessage('Profile picture must be smaller than 850 KB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setSaving(true);
      try {
        const { user: updated } = await academyApi.updateProfile({
          avatarDataUrl: dataUrl,
        });
        onUserUpdated(updated);
        setStatusMessage('Profile picture updated.');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to upload profile picture.');
      } finally {
        setSaving(false);
      }
    };
    reader.readAsDataURL(file);
  }

  if (user.role === 'admin') {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <p className="text-xs font-medium text-slate-500">
          Al-Kawthar University · Professional Development Center
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] tracking-tight mt-1">
          {user.role === 'teacher' ? 'Faculty Profile & Info' : 'Student Profile & Info'}
        </h1>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Identity & Photo Upload Card */}
        <aside className="lg:col-span-4">
          <section className="bg-white border border-slate-200 rounded-xl p-6 text-center">
            <div className="relative inline-block mx-auto">
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-28 w-28 rounded-full object-cover border-4 border-[#0A192F] bg-slate-100 mx-auto"
              />
              <label
                title="Upload Profile Picture"
                className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-[#0A192F] text-white border-2 border-white flex items-center justify-center cursor-pointer hover:bg-[#193764] shadow-sm"
              >
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <h2 className="font-display text-lg font-bold text-[#0A192F] mt-4">
              {user.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {user.role === 'teacher' ? 'Faculty Instructor' : 'Student'}
            </p>

            <label className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#0A192F] bg-white px-4 py-2 text-xs font-semibold text-[#0A192F] hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>{saving ? 'Uploading...' : 'Upload Profile Picture'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarUpload}
                className="sr-only"
              />
            </label>
            <p className="text-[11px] text-slate-400 mt-2">
              PNG, JPG, or WebP up to 850 KB
            </p>

            <div className="mt-6 pt-5 border-t border-slate-200 text-left space-y-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A192F]">
                  <Mail className="h-3.5 w-3.5 text-[#193764]" />
                  <span>Email</span>
                </p>
                <p className="text-xs text-slate-600 mt-0.5 pl-5 break-all">{user.email}</p>
              </div>

              {(user.studentId || user.teacherCode) && (
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A192F]">
                    <UserCheck className="h-3.5 w-3.5 text-[#193764]" />
                    <span>{user.role === 'teacher' ? 'Teacher ID' : 'Student ID'}</span>
                  </p>
                  <p className="font-mono text-xs text-slate-700 mt-0.5 pl-5">
                    {user.role === 'teacher' ? user.teacherCode : user.studentId}
                  </p>
                </div>
              )}

              {(user.teacherQualification || user.education) && (
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A192F]">
                    <BookOpen className="h-3.5 w-3.5 text-[#193764]" />
                    <span>{user.role === 'teacher' ? 'Qualification' : 'Education'}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 pl-5">
                    {user.teacherQualification || user.education}
                  </p>
                </div>
              )}
            </div>
          </section>
        </aside>

        {/* Right Column: Editable Student Info (Blank by default) OR Teacher Faculty Profile */}
        {user.role === 'teacher' ? (
          <form
            onSubmit={handleSaveTeacherProfile}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="bg-[#0A192F] text-white px-6 py-3.5">
              <h2 className="font-display text-base font-semibold">
                Faculty Profile (Visible to Students &amp; Admin)
              </h2>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Academic Qualification
                  </label>
                  <input
                    type="text"
                    value={teacherQualification}
                    onChange={(e) => setTeacherQualification(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Subject Specialization
                  </label>
                  <input
                    type="text"
                    value={teacherSpecialization}
                    onChange={(e) => setTeacherSpecialization(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Student Office Hours
                  </label>
                  <input
                    type="text"
                    value={teacherOfficeHours}
                    onChange={(e) => setTeacherOfficeHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Contact Phone (Visible to Admin)
                  </label>
                  <input
                    type="text"
                    value={teacherPhone}
                    onChange={(e) => setTeacherPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0A192F] mb-1">
                  Faculty Biography
                </label>
                <textarea
                  rows={3}
                  value={teacherBio}
                  onChange={(e) => setTeacherBio(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F]"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save Faculty Profile'}</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleSaveStudentProfile}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="bg-[#0A192F] text-white px-6 py-3.5">
              <h2 className="font-display text-base font-semibold">
                Student Information
              </h2>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile-name" className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-education" className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Education / Degree
                  </label>
                  <input
                    id="profile-education"
                    type="text"
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="block text-xs font-semibold text-[#0A192F] mb-1">
                    Phone Number
                  </label>
                  <input
                    id="profile-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-city" className="block text-xs font-semibold text-[#0A192F] mb-1">
                    City
                  </label>
                  <input
                    id="profile-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-bio" className="block text-xs font-semibold text-[#0A192F] mb-1">
                  About / Learning Goals
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A192F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#112647] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save Info'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
