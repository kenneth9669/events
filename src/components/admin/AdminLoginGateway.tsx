import React, { useState } from 'react';
import { signInAdmin, type AdminAuthSession } from '../../lib/auth';
import { Card, CardHeader, CardTitle } from '../ui/Card';
import { Logo } from '../ui/Logo';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Lock, Mail, AlertTriangle, ArrowLeft } from 'lucide-react';

export interface AdminLoginGatewayProps {
  onLoginSuccess: (session: AdminAuthSession) => void;
  onCancel: () => void;
}

export const AdminLoginGateway: React.FC<AdminLoginGatewayProps> = ({
  onLoginSuccess,
  onCancel,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both administrator email and password.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setIsLocked(false);

    try {
      const result = await signInAdmin(email.trim(), password);
      if (result.success && result.session) {
        onLoginSuccess(result.session);
      } else {
        setErrorMessage(result.error || 'Authentication failed. Please verify credentials.');
        if (result.isLocked) {
          setIsLocked(true);
        }
      }
    } catch (err) {
      setErrorMessage((err as Error).message || 'Gateway communication error.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] flex flex-col items-center justify-center p-4">
      {/* Top utility bar */}
      <div className="w-full max-w-md flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Public Calendar</span>
        </button>
        <ThemeToggle />
      </div>

      {/* Login Card */}
      <Card className="w-full max-w-md shadow-xs">
        <CardHeader className="text-center pb-4">
          <Logo size="lg" className="justify-center mb-3" />
          <div className="micro-label text-[10px] text-[var(--primary-accent)] font-bold tracking-[0.08em] mb-1">
            ADMINISTRATOR ACCESS GATEWAY
          </div>
          <CardTitle className="text-lg sm:text-xl">Administrator Verification</CardTitle>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Access to the Magsaysay Operations Dashboard is restricted to verified administrative personnel.
          </p>
        </CardHeader>

        {errorMessage && (
          <div className={`p-3 rounded-[4px] border text-xs mb-4 flex items-start gap-2 ${
            isLocked
              ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
          }`}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">{isLocked ? 'Account Locked' : 'Authentication Error'}</div>
              <div>{errorMessage}</div>
              {isLocked && (
                <div className="text-[11px] mt-1 text-red-500">
                  Account is locked for 30 minutes following 15 consecutive failed attempts. Contact a peer administrator for manual unlock.
                </div>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Administrator Email Address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-2.5 pointer-events-none" />
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@magsaysaycity.gov.ph"
                className="pl-8"
                autoComplete="email"
                disabled={isLoading}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Administrative Password
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-2.5 pointer-events-none" />
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="pl-8"
                autoComplete="current-password"
                disabled={isLoading}
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full flex-1 justify-center"
              disabled={isLoading}
            >
              {isLoading ? 'Verifying Gateway...' : 'Sign In to Admin Workspace'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onCancel}
              className="w-full sm:w-auto justify-center"
              disabled={isLoading}
            >
              Cancel
            </Button>
          </div>
        </form>

        <div className="mt-5 pt-3 border-t border-[var(--border)] text-center text-[10px] text-[var(--text-muted)]">
          Argon2id password hashing &bull; ES256 native session tokens &bull; Zero GoTrue password exposure
        </div>
      </Card>
    </div>
  );
};
