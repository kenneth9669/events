import React, { useState } from 'react';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Logo } from '../ui/Logo';
import {
  LayoutDashboard,
  Calendar,
  Trophy,
  Users,
  Clock,
  Shield,
  FileBarChart,
  Menu,
  X,
  LogOut,
} from 'lucide-react';

export interface AdminLayoutShellProps {
  children?: React.ReactNode;
  activePath?: string;
  onNavigate?: (path: string) => void;
  onLogout?: () => void;
}

export const AdminLayoutShell: React.FC<AdminLayoutShellProps> = ({
  children,
  activePath = '/admin/dashboard',
  onNavigate,
  onLogout,
}) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const sidebarLinks = [
    { path: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { path: '/admin/events', label: 'Events Management', icon: Calendar },
    { path: '/admin/tournaments', label: 'Tournaments', icon: Trophy },
    { path: '/admin/schedules', label: 'Match Schedules', icon: Clock },
    { path: '/admin/reports', label: 'Reports & Analytics', icon: FileBarChart },
    { path: '/admin/teams', label: 'Team Directory', icon: Users },
    { path: '/admin/security', label: 'Admin Security', icon: Shield },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--surface)] text-[var(--text-primary)]">
      {/* Brand & Workspace Label */}
      <div className="p-4 border-b border-[var(--border)]">
        <Logo size="sm" subtitle="Admin Workspace" />
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="micro-label text-[var(--text-muted)] px-2 py-1 mb-1">OPERATIONS</div>
        {sidebarLinks.map((link) => {
          const Icon = link.icon;
          const isActive = activePath === link.path;
          return (
            <button
              key={link.path}
              type="button"
              onClick={() => {
                onNavigate?.(link.path);
                setMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] text-xs font-medium border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] font-semibold shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent hover:bg-[var(--canvas)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{link.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer with Logout */}
      <div className="p-3 border-t border-[var(--border)] flex items-center justify-between">
        <ThemeToggle />
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title="Log Out"
            className="flex items-center gap-1 px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-red-500 rounded-[4px] border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] flex flex-col md:flex-row">
      {/* 230px Desktop Reserved Sidebar */}
      <aside className="hidden md:block w-[230px] shrink-0 border-r border-[var(--border)] h-screen sticky top-0 print:hidden">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-40 bg-[var(--surface)] border-b border-[var(--border)] px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between print:hidden">
        <Logo size="sm" subtitle="Admin Workspace" hideSubtitleOnMobile={true} />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="p-1.5 rounded-[4px] border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--canvas)]"
          >
            {mobileSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex print:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 w-[240px] h-full shadow-lg border-r border-[var(--border)]">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Workspace Area */}
      <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:px-5 lg:py-4 print:p-0 print:m-0">{children}</main>
    </div>
  );
};
