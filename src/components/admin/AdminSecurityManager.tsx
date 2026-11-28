import React, { useState } from 'react';
import {
  Shield, Key, Lock, Unlock, CheckCircle2,
  Users, Activity, Clock, ShieldCheck, ShieldAlert
} from 'lucide-react';
import {
  getStoredAdminSession,
  unlockPeerAdmin
} from '../../lib/auth';
import { Button } from '../ui/Button';

interface AdminAccountItem {
  id: string;
  email: string;
  full_name: string;
  role: 'admin';
  status: 'active' | 'locked';
  failed_attempts: number;
  last_login: string;
  created_at: string;
}

interface SecurityAuditItem {
  id: string;
  timestamp: string;
  admin_email: string;
  action_type: string;
  target_resource: string;
  details: string;
}

export const AdminSecurityManager: React.FC = () => {
  const currentSession = getStoredAdminSession();
  const currentAdmin = currentSession?.user;

  // Administrative accounts state
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountItem[]>([
    {
      id: 'admin-1',
      email: 'admin@magsaysaycity.gov.ph',
      full_name: 'Lead Operations Administrator',
      role: 'admin',
      status: 'active',
      failed_attempts: 0,
      last_login: new Date().toISOString(),
      created_at: '2026-01-15T08:00:00.000Z',
    },
    {
      id: 'admin-2',
      email: 'sports.coordinator@magsaysaycity.gov.ph',
      full_name: 'Sports & Athletics Coordinator',
      role: 'admin',
      status: 'active',
      failed_attempts: 0,
      last_login: new Date(Date.now() - 3600000 * 24).toISOString(),
      created_at: '2026-02-01T09:30:00.000Z',
    },
    {
      id: 'admin-3',
      email: 'esports.desk@magsaysaycity.gov.ph',
      full_name: 'Esports Tournament Desk',
      role: 'admin',
      status: 'locked',
      failed_attempts: 15,
      last_login: new Date(Date.now() - 3600000 * 48).toISOString(),
      created_at: '2026-02-10T11:15:00.000Z',
    },
  ]);

  // Security audit log state
  const [auditLogs, setAuditLogs] = useState<SecurityAuditItem[]>([
    {
      id: 'sec-log-1',
      timestamp: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
      admin_email: 'admin@magsaysaycity.gov.ph',
      action_type: 'AUTH_LOGIN_SUCCESS',
      target_resource: 'AdminLoginGateway',
      details: 'Successful password verification with equal admin privileges.',
    },
    {
      id: 'sec-log-2',
      timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
      admin_email: 'esports.desk@magsaysaycity.gov.ph',
      action_type: 'BRUTE_FORCE_LOCKOUT',
      target_resource: 'AccountSecurity',
      details: 'Account automatically locked out after 15 consecutive failed login attempts (30 min lockout).',
    },
    {
      id: 'sec-log-3',
      timestamp: new Date(Date.now() - 1000 * 3600 * 2).toISOString(),
      admin_email: 'sports.coordinator@magsaysaycity.gov.ph',
      action_type: 'SCORE_CORRECTION',
      target_resource: 'matches / m-3',
      details: 'Authorized score adjustment recorded with append-only audit verification.',
    },
    {
      id: 'sec-log-4',
      timestamp: new Date(Date.now() - 1000 * 3600 * 6).toISOString(),
      admin_email: 'admin@magsaysaycity.gov.ph',
      action_type: 'REPORT_EXPORT',
      target_resource: 'ReportsManager',
      details: 'Generated official municipal tournament printable records and JSON export.',
    },
  ]);

  const [unlockStatus, setUnlockStatus] = useState<{
    targetId: string;
    isUnlocking: boolean;
    message?: string;
    isError?: boolean;
  } | null>(null);

  const handleUnlockPeer = async (targetAccount: AdminAccountItem) => {
    if (!currentAdmin) return;

    if (currentAdmin.email === targetAccount.email || currentAdmin.id === targetAccount.id) {
      setUnlockStatus({
        targetId: targetAccount.id,
        isUnlocking: false,
        message: 'MUNICIPAL SECURITY VIOLATION: Self-unlocking is strictly prohibited by city charter.',
        isError: true,
      });
      return;
    }

    setUnlockStatus({
      targetId: targetAccount.id,
      isUnlocking: true,
    });

    try {
      const res = await unlockPeerAdmin(currentAdmin.id || 'admin-1', targetAccount.id);
      if (res.success) {
        setAdminAccounts((prev) =>
          prev.map((acc) =>
            acc.id === targetAccount.id
              ? { ...acc, status: 'active', failed_attempts: 0 }
              : acc
          )
        );

        // Append to audit log
        setAuditLogs((prev) => [
          {
            id: `sec-log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            admin_email: currentAdmin.email,
            action_type: 'PEER_ADMIN_UNLOCK',
            target_resource: targetAccount.email,
            details: `Peer administrator ${targetAccount.email} unlocked by ${currentAdmin.email}.`,
          },
          ...prev,
        ]);

        setUnlockStatus({
          targetId: targetAccount.id,
          isUnlocking: false,
          message: `Account ${targetAccount.email} unlocked successfully.`,
          isError: false,
        });
      } else {
        setUnlockStatus({
          targetId: targetAccount.id,
          isUnlocking: false,
          message: res.error || 'Failed to unlock administrator account.',
          isError: true,
        });
      }
    } catch (err: unknown) {
      setUnlockStatus({
        targetId: targetAccount.id,
        isUnlocking: false,
        message: err instanceof Error ? err.message : 'Error unlocking account.',
        isError: true,
      });
    }

    setTimeout(() => setUnlockStatus(null), 5000);
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Header Card */}
      <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-[var(--text-primary)] font-heading font-bold text-lg sm:text-xl tracking-tight">
              <Shield className="w-5 h-5 text-[var(--primary-accent)]" />
              <span>Admin Security & Access Management</span>
            </h1>
            <p className="text-[var(--text-muted)] text-xs font-mono mt-0.5">
              Role isolation, equal-permission peer accounts, brute-force safeguards, and security audit log.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Role: Equal Admin Privileges</span>
            </span>
          </div>
        </div>

        {/* Global Security Posture Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-[var(--border)] font-mono text-xs">
          <div className="p-2.5 rounded bg-[var(--canvas)] border border-[var(--border)] space-y-1">
            <div className="text-[10px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
              <Lock className="w-3 h-3 text-blue-500" />
              <span>Brute-Force Lockout</span>
            </div>
            <div className="text-xs text-[var(--text-primary)]">
              15 incorrect attempts trigger 30-min auto-lockout. Peer unlock permitted; self-unlock prohibited.
            </div>
          </div>

          <div className="p-2.5 rounded bg-[var(--canvas)] border border-[var(--border)] space-y-1">
            <div className="text-[10px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
              <Users className="w-3 h-3 text-purple-500" />
              <span>Equal Permissions</span>
            </div>
            <div className="text-xs text-[var(--text-primary)]">
              All administrators share identical capabilities. No super admin hierarchy exists.
            </div>
          </div>

          <div className="p-2.5 rounded bg-[var(--canvas)] border border-[var(--border)] space-y-1">
            <div className="text-[10px] text-[var(--text-muted)] uppercase font-bold flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-500" />
              <span>25-Day Retention</span>
            </div>
            <div className="text-xs text-[var(--text-primary)]">
              Automated database retention safeguard. Completed records purged on Day 25 with Day 20 export warnings.
            </div>
          </div>
        </div>
      </div>

      {/* Unlock Notice Toast */}
      {unlockStatus?.message && (
        <div
          className={`p-3 rounded text-xs font-mono flex items-center gap-2 border ${
            unlockStatus.isError
              ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {unlockStatus.isError ? (
            <ShieldAlert className="w-4 h-4 shrink-0 text-red-500" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span>{unlockStatus.message}</span>
        </div>
      )}

      {/* Admin Accounts Table */}
      <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
        <div className="p-3 border-b border-[var(--border)] bg-[var(--canvas)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[var(--text-primary)]">
            <Users className="w-4 h-4 text-[var(--primary-accent)]" />
            <span>Authorized Administrator Accounts ({adminAccounts.length})</span>
          </div>
          <span className="text-[10px] font-mono text-[var(--text-muted)]">
            Signed in as: <strong>{currentAdmin?.email || 'admin@magsaysaycity.gov.ph'}</strong>
          </span>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead className="bg-[var(--canvas)] border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase text-[11px] tracking-wider">
              <tr>
                <th className="py-2 px-3">Administrator Email</th>
                <th className="py-2 px-3">Account Name</th>
                <th className="py-2 px-3 text-center">Permissions</th>
                <th className="py-2 px-3 text-center">Security Status</th>
                <th className="py-2 px-3 text-center">Failed Attempts</th>
                <th className="py-2 px-3 text-center">Last Active</th>
                <th className="py-2 px-3 text-right">Peer Security Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] font-mono">
              {adminAccounts.map((acc) => {
                const isSelf = currentAdmin?.email === acc.email || acc.id === 'admin-1';
                const isLocked = acc.status === 'locked';

                return (
                  <tr key={acc.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                    <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)] font-sans">
                      <div className="flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>{acc.email}</span>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--primary-accent)]/10 text-[var(--primary-accent)] font-bold">
                            YOU
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-muted)]">{acc.full_name}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        Admin (Equal)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30">
                          <Lock className="w-3 h-3" />
                          LOCKED OUT
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          ACTIVE
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold">
                      <span className={acc.failed_attempts >= 15 ? 'text-red-500' : 'text-[var(--text-muted)]'}>
                        {acc.failed_attempts} / 15
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center text-[var(--text-muted)]">
                      {new Date(acc.last_login).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {isLocked ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isSelf || unlockStatus?.isUnlocking}
                          onClick={() => handleUnlockPeer(acc)}
                          className={`text-xs font-mono py-1 px-2.5 ${
                            isSelf
                              ? 'opacity-40 cursor-not-allowed'
                              : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                          }`}
                          title={
                            isSelf
                              ? 'Self-unlocking is strictly prohibited by city security rules.'
                              : 'Unlock locked peer administrator account.'
                          }
                        >
                          <Unlock className="w-3.5 h-3.5 mr-1" />
                          <span>{isSelf ? 'Self-Unlock Blocked' : 'Unlock Peer'}</span>
                        </Button>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)] italic">Account Secured</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security Audit Trail Table */}
      <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
        <div className="p-3 border-b border-[var(--border)] bg-[var(--canvas)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[var(--text-primary)]">
            <Activity className="w-4 h-4 text-[var(--primary-accent)]" />
            <span>Immutable Security Activity Log</span>
          </div>
          <span className="text-[10px] font-mono text-[var(--text-muted)]">Append-Only Audit Trail</span>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse font-mono min-w-[620px]">
            <thead className="bg-[var(--canvas)] border-b border-[var(--border)] text-[var(--text-muted)] uppercase text-[11px] tracking-wider">
              <tr>
                <th className="py-2 px-3 w-40">Timestamp</th>
                <th className="py-2 px-3">Administrator</th>
                <th className="py-2 px-3">Action Event</th>
                <th className="py-2 px-3">Target / Module</th>
                <th className="py-2 px-3">Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[11px]">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                  <td className="py-2 px-3 text-[var(--text-muted)] whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2 px-3 font-semibold text-[var(--text-primary)]">
                    {log.admin_email}
                  </td>
                  <td className="py-2 px-3">
                    <span className="px-1.5 py-0.5 rounded font-bold uppercase text-[10px] bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text-primary)]">
                      {log.action_type}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-[var(--text-muted)]">{log.target_resource}</td>
                  <td className="py-2 px-3 text-[var(--text-muted)] max-w-sm truncate" title={log.details}>
                    {log.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
