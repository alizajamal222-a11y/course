import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Bot,
  GraduationCap,
  Home,
  LifeBuoy,
  LogOut,
  Menu,
  ShieldCheck,
  TrendingUp,
  User,
} from 'lucide-react';
import type { UserProfile } from '../types/academy';
import { BrandMark } from './BrandMark';

export type ActiveTab =
  | 'home'
  | 'courses'
  | 'progress'
  | 'support'
  | 'tutor'
  | 'profile'
  | 'teacher'
  | 'admin';

interface AcademyShellProps {
  user: UserProfile;
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  onSignOut: () => void;
  onToggleFloatingChat: () => void;
  floatingChatOpen: boolean;
  children: ReactNode;
}

export function AcademyShell({
  user,
  activeTab,
  onNavigate,
  onSignOut,
  onToggleFloatingChat,
  floatingChatOpen,
  children,
}: AcademyShellProps) {
  const [sidebarExpanded, setSidebarExpanded] = useState(true);

  const navItems: { id: ActiveTab; label: string; icon: typeof Home }[] =
    user.role === 'admin'
      ? [
          { id: 'admin', label: 'Admin Control', icon: ShieldCheck },
          { id: 'courses', label: 'Courses', icon: BookOpen },
        ]
      : user.role === 'teacher'
        ? [
            { id: 'teacher', label: 'Teacher Workspace', icon: GraduationCap },
            { id: 'courses', label: 'Courses', icon: BookOpen },
            { id: 'profile', label: 'Faculty Profile', icon: User },
            { id: 'support', label: 'Complaint Box', icon: LifeBuoy },
          ]
        : [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'courses', label: 'Courses', icon: BookOpen },
            { id: 'progress', label: 'Progress & Marks', icon: TrendingUp },
            { id: 'support', label: 'Support & Complaints', icon: LifeBuoy },
            { id: 'profile', label: 'Student Profile', icon: User },
            { id: 'tutor', label: 'Study Assistant', icon: Bot },
          ];

  const defaultTab: ActiveTab =
    user.role === 'admin' ? 'admin' : user.role === 'teacher' ? 'teacher' : 'home';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0A192F]">
      {/* Clean Navy Top Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#0A192F] text-white border-b border-[#193764]">
        <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarExpanded((prev) => !prev)}
              aria-label="Toggle navigation sidebar"
              className="hidden md:inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-200 hover:bg-white/10 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate(defaultTab)}
              className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
            >
              <BrandMark customLogoUrl={user.customLogoDataUrl} size="sm" />
              <span className="font-display text-base font-bold tracking-tight text-white">
                Al-Kawthar University
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.role === 'admin' ? (
              <div className="hidden sm:flex items-center gap-2.5 px-2.5 py-1.5">
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover border border-white/30 bg-white"
                />
                <span className="text-xs font-semibold text-white whitespace-nowrap">
                  {user.name} · Administrator
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="hidden sm:flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 hover:bg-white/10 transition-colors"
              >
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover border border-white/30 bg-white"
                />
                <span className="text-xs font-semibold text-white whitespace-nowrap">
                  {user.name}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-[#112647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193764] transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Left Navy Sidebar */}
        <aside
          aria-label="Sidebar navigation"
          className={`hidden md:flex flex-col bg-[#061020] text-slate-300 border-r border-[#193764] shrink-0 transition-all duration-150 ${
            sidebarExpanded ? 'w-56' : 'w-16'
          }`}
        >
          <nav className="py-5 px-2.5 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#193764] text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  } ${sidebarExpanded ? 'justify-start' : 'justify-center'}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {sidebarExpanded && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <nav
            aria-label="Mobile navigation"
            className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0A192F] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-8 py-8">
            {children}
          </main>

          <footer className="border-t border-slate-200 bg-white mt-auto">
            <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>Al-Kawthar University · Professional Development Center</span>
              <span>Knowledge · Skill · Certification</span>
            </div>
          </footer>
        </div>
      </div>

      {/* Clean Floating Study Assistant Button (Students only) */}
      {user.role === 'student' && activeTab !== 'tutor' && !floatingChatOpen && (
        <button
          type="button"
          onClick={onToggleFloatingChat}
          aria-label="Open Study Assistant"
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2.5 rounded-xl bg-[#0A192F] border border-white/20 px-4 py-3 text-xs font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-[#112647]"
        >
          <Bot className="h-4 w-4 text-blue-200" />
          <span className="whitespace-nowrap">Study Assistant</span>
        </button>
      )}
    </div>
  );
}
