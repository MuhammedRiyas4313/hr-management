import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ValidateInvitationResponseDto } from '@hrms/shared';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { apiFetch, ApiError } from '@/lib/api';

export function ActivateAccountPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  const [checking, setChecking] = useState(true);
  const [validation, setValidation] = useState<ValidateInvitationResponseDto | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activatedMessage, setActivatedMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function check() {
      if (!token) {
        if (active) {
          setValidation({ valid: false, reason: 'MISSING_TOKEN' });
          setChecking(false);
        }
        return;
      }
      try {
        const res = await apiFetch<ValidateInvitationResponseDto>(
          `/auth/invitations/validate?token=${encodeURIComponent(token)}`,
        );
        if (active) setValidation(res);
      } catch {
        if (active) setValidation({ valid: false, reason: 'INVALID_OR_EXPIRED' });
      } finally {
        if (active) setChecking(false);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [token]);

  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumberOrSpecial = /[\d@$!%*#?&^_-]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const policyValid = hasMinLength && hasLetter && hasNumberOrSpecial && passwordsMatch;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!policyValid || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>('/auth/invitations/activate', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setActivatedMessage(res.message);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Activation failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Activate HRMS Account</h1>
          <p className="text-sm text-muted-foreground">
            Set your password to activate your employee login.
          </p>
        </div>

        {checking && <p className="text-sm text-muted-foreground">Validating invitation...</p>}

        {!checking && !validation?.valid && !activatedMessage && (
          <div className="space-y-4">
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              This invitation link is invalid, expired, or has already been used. Please contact HR for a new invitation.
            </div>
            <Link to="/login">
              <Button variant="outline" className="w-full">
                Back to Sign In
              </Button>
            </Link>
          </div>
        )}

        {activatedMessage && (
          <div className="space-y-4">
            <div className="rounded-md bg-green-500/10 border border-green-500/30 p-3 text-sm text-green-700 dark:text-green-400">
              {activatedMessage} Redirecting to login...
            </div>
            <Link to="/login">
              <Button className="w-full">Go to Sign In</Button>
            </Link>
          </div>
        )}

        {!checking && validation?.valid && !activatedMessage && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium">{validation.employeeName}</span>
                <Badge variant="outline">Valid Invitation</Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                Account: {validation.officialEmailMasked}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">New Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Confirm Password</label>
              <Input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
              />
            </div>

            <ul className="text-xs space-y-1 text-muted-foreground">
              <li className={hasMinLength ? 'text-green-600 dark:text-green-400' : ''}>
                • At least 8 characters
              </li>
              <li className={hasLetter ? 'text-green-600 dark:text-green-400' : ''}>
                • At least one letter
              </li>
              <li className={hasNumberOrSpecial ? 'text-green-600 dark:text-green-400' : ''}>
                • At least one number or special character
              </li>
              <li className={passwordsMatch ? 'text-green-600 dark:text-green-400' : ''}>
                • Passwords match
              </li>
            </ul>

            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={!policyValid || submitting}>
              {submitting ? 'Activating Account...' : 'Activate Account'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
