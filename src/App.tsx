import { useState, useEffect } from 'react';
import { PublicHeader, type PublicTab } from './components/layout/PublicHeader';
import { PublicFooter } from './components/layout/PublicFooter';
import { PublicHome } from './components/public/PublicHome';
import { PublicEventsDirectory } from './components/public/PublicEventsDirectory';
import { PublicTournamentsDirectory } from './components/public/PublicTournamentsDirectory';
import { UnifiedPublicCalendar } from './components/public/UnifiedPublicCalendar';
import { PublicTournamentDetailModal } from './components/public/PublicTournamentDetailModal';
import { PublicEventDetailModal } from './components/public/PublicEventDetailModal';
import { AdminLayoutShell } from './components/layout/AdminLayoutShell';
import { AdminDashboardOverview } from './components/admin/AdminDashboardOverview';
import { EventsManager } from './components/admin/EventsManager';
import { TournamentsManager } from './components/admin/TournamentsManager';
import { MatchScheduleManager } from './components/admin/MatchScheduleManager';
import { ReportsManager } from './components/admin/ReportsManager';
import { TeamsManager } from './components/admin/TeamsManager';
import { AdminSecurityManager } from './components/admin/AdminSecurityManager';
import { AdminLoginGateway } from './components/admin/AdminLoginGateway';
import { validateCurrentAdminSession, signOutAdmin, type AdminAuthSession } from './lib/auth';
import { LoadingState } from './components/ui/LoadingState';
import { fetchPublishedEvents, type EventRow } from './lib/events-service';

export default function App() {
  const [activeTab, setActiveTab] = useState<PublicTab>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const pathname = window.location.pathname;
      if (hash === '#events' || hash === '#public/events' || pathname === '/events') {
        return 'events';
      }
      if (hash === '#tournaments' || hash === '#public/tournaments' || pathname === '/tournaments') {
        return 'tournaments';
      }
      if (hash === '#calendar' || hash === '#public/calendar' || pathname === '/calendar') {
        return 'calendar';
      }
    }
    return 'home';
  });
  const [eventsSearchQuery, setEventsSearchQuery] = useState<string>('');
  const [tournamentsCategory] = useState<'all' | 'sports' | 'esports'>('all');
  const [tournamentsSearchQuery, setTournamentsSearchQuery] = useState<string>('');

  // Global public modals
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null);

  const [adminSession, setAdminSession] = useState<AdminAuthSession | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [adminActivePath, setAdminActivePath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const pathname = window.location.pathname;
      if (hash === '#admin/events' || pathname === '/admin/events') {
        return '/admin/events';
      }
      if (hash === '#admin/tournaments' || pathname === '/admin/tournaments') {
        return '/admin/tournaments';
      }
      if (hash === '#admin/schedules' || pathname === '/admin/schedules') {
        return '/admin/schedules';
      }
      if (hash === '#admin/reports' || pathname === '/admin/reports') {
        return '/admin/reports';
      }
      if (hash === '#admin/teams' || pathname === '/admin/teams') {
        return '/admin/teams';
      }
      if (hash === '#admin/security' || pathname === '/admin/security') {
        return '/admin/security';
      }
    }
    return '/admin/dashboard';
  });

  const [portalMode, setPortalMode] = useState<'public' | 'admin'>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      const search = window.location.search;
      const pathname = window.location.pathname;
      if (
        hash.startsWith('#admin') ||
        pathname.startsWith('/admin') ||
        search.includes('mode=admin') ||
        search.includes('view=admin')
      ) {
        return 'admin';
      }
    }
    return 'public';
  });

  // Verify session on mount or when switching to admin mode
  useEffect(() => {
    let isMounted = true;
    const verifySession = async () => {
      setIsCheckingAuth(true);
      try {
        const check = await validateCurrentAdminSession();
        if (isMounted) {
          if (check.isValid && check.session) {
            setAdminSession(check.session);
          } else {
            setAdminSession(null);
          }
        }
      } catch {
        if (isMounted) setAdminSession(null);
      } finally {
        if (isMounted) setIsCheckingAuth(false);
      }
    };

    verifySession();
    return () => {
      isMounted = false;
    };
  }, [portalMode]);

  useEffect(() => {
    const handleLocationChange = () => {
      const hash = window.location.hash;
      const pathname = window.location.pathname;

      if (hash.startsWith('#admin') || pathname.startsWith('/admin')) {
        setPortalMode('admin');
        if (hash === '#admin/events' || pathname === '/admin/events') {
          setAdminActivePath('/admin/events');
        } else if (hash === '#admin/tournaments' || pathname === '/admin/tournaments') {
          setAdminActivePath('/admin/tournaments');
        } else if (hash === '#admin/schedules' || pathname === '/admin/schedules') {
          setAdminActivePath('/admin/schedules');
        } else if (hash === '#admin/reports' || pathname === '/admin/reports') {
          setAdminActivePath('/admin/reports');
        } else if (hash === '#admin/teams' || pathname === '/admin/teams') {
          setAdminActivePath('/admin/teams');
        } else if (hash === '#admin/security' || pathname === '/admin/security') {
          setAdminActivePath('/admin/security');
        } else {
          setAdminActivePath('/admin/dashboard');
        }
      } else {
        setPortalMode('public');
        if (hash === '#events' || hash === '#public/events' || pathname === '/events') {
          setActiveTab('events');
        } else if (hash === '#tournaments' || hash === '#public/tournaments' || pathname === '/tournaments') {
          setActiveTab('tournaments');
        } else if (hash === '#calendar' || hash === '#public/calendar' || pathname === '/calendar') {
          setActiveTab('calendar');
        } else if (hash === '#home' || hash === '' || hash === '#public' || pathname === '/') {
          setActiveTab('home');
        }
      }
    };

    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, []);

  const handleNavigateToAdmin = (path = '/admin/dashboard') => {
    setPortalMode('admin');
    setAdminActivePath(path);
    if (path === '/admin/events') {
      window.location.hash = 'admin/events';
    } else if (path === '/admin/tournaments') {
      window.location.hash = 'admin/tournaments';
    } else if (path === '/admin/schedules') {
      window.location.hash = 'admin/schedules';
    } else if (path === '/admin/reports') {
      window.location.hash = 'admin/reports';
    } else if (path === '/admin/teams') {
      window.location.hash = 'admin/teams';
    } else if (path === '/admin/security') {
      window.location.hash = 'admin/security';
    } else {
      window.location.hash = 'admin';
    }
  };

  const handleNavigateToPublic = () => {
    setPortalMode('public');
    window.location.hash = '';
    setActiveTab('home');
  };

  const handleAdminLogout = async () => {
    await signOutAdmin();
    setAdminSession(null);
    handleNavigateToPublic();
  };

  const handlePublicTabChange = (tab: PublicTab, searchParam?: string) => {
    setActiveTab(tab);
    if (tab === 'events') {
      window.location.hash = 'events';
      if (searchParam) setEventsSearchQuery(searchParam);
    } else if (tab === 'tournaments') {
      window.location.hash = 'tournaments';
      if (searchParam) setTournamentsSearchQuery(searchParam);
    } else if (tab === 'calendar') {
      window.location.hash = 'calendar';
    } else {
      window.location.hash = 'home';
    }
  };

  const handleOpenEventModal = async (eventId: string) => {
    const res = await fetchPublishedEvents();
    const matched = (res.data || []).find((e) => e.id === eventId);
    if (matched) {
      setSelectedEvent(matched);
    }
  };

  if (portalMode === 'admin') {
    if (isCheckingAuth) {
      return (
        <div className="min-h-screen min-h-dvh bg-[var(--canvas)] flex items-center justify-center p-6">
          <LoadingState message="Verifying municipal administrator credentials..." />
        </div>
      );
    }

    if (!adminSession) {
      return (
        <AdminLoginGateway
          onLoginSuccess={(session) => setAdminSession(session)}
          onCancel={handleNavigateToPublic}
        />
      );
    }

    return (
      <AdminLayoutShell
        activePath={adminActivePath}
        onNavigate={handleNavigateToAdmin}
        onLogout={handleAdminLogout}
      >
        {adminActivePath === '/admin/events' ? (
          <EventsManager />
        ) : adminActivePath === '/admin/tournaments' ? (
          <TournamentsManager />
        ) : adminActivePath === '/admin/schedules' ? (
          <MatchScheduleManager />
        ) : adminActivePath === '/admin/reports' ? (
          <ReportsManager />
        ) : adminActivePath === '/admin/teams' ? (
          <TeamsManager />
        ) : adminActivePath === '/admin/security' ? (
          <AdminSecurityManager />
        ) : (
          <AdminDashboardOverview onNavigate={handleNavigateToAdmin} />
        )}
      </AdminLayoutShell>
    );
  }

  return (
    <div className="min-h-screen min-h-dvh bg-[var(--canvas)] text-[var(--text-primary)] flex flex-col transition-colors">
      {/* Public Swiss Grid Navigation Bar */}
      <PublicHeader activeTab={activeTab} onTabChange={handlePublicTabChange} />

      {/* Main Content Area */}
      <main className="flex-1 py-4 sm:py-6">
        {activeTab === 'home' ? (
          <PublicHome onNavigateTab={handlePublicTabChange} />
        ) : activeTab === 'events' ? (
          <PublicEventsDirectory
            initialSearchQuery={eventsSearchQuery}
            onNavigateToCalendar={() => handlePublicTabChange('calendar')}
          />
        ) : activeTab === 'tournaments' ? (
          <PublicTournamentsDirectory
            initialCategory={tournamentsCategory}
            initialSearchQuery={tournamentsSearchQuery}
          />
        ) : (
          <UnifiedPublicCalendar
            onOpenTournamentDetails={(id) => setSelectedTournamentId(id)}
            onOpenEventDetails={handleOpenEventModal}
          />
        )}
      </main>

      {/* Public Swiss Grid Footer */}
      <PublicFooter onAdminClick={() => handleNavigateToAdmin('/admin/dashboard')} />

      {/* Global Modals for Cross-Navigation */}
      <PublicTournamentDetailModal
        isOpen={Boolean(selectedTournamentId)}
        tournamentId={selectedTournamentId}
        onClose={() => setSelectedTournamentId(null)}
      />

      <PublicEventDetailModal
        isOpen={Boolean(selectedEvent)}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onViewInCalendar={() => handlePublicTabChange('calendar')}
      />
    </div>
  );
}
