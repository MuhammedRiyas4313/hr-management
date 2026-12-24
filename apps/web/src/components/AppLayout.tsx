import {
  BarChart3,
  Building2,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Moon,
  Network,
  ShieldCheck,
  Sun,
  UserCircle,
  Users,
} from 'lucide-react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { PermissionCode } from '@hrms/shared';
import { Badge, Button } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { useThemeStore } from '@/store/theme.store';

export function AppLayout() {
  const { user, refreshToken, clearSession } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore logout network errors
    }
    clearSession();
    navigate('/login');
  };

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, show: true },
    {
      to: '/employees/dashboard',
      label: 'Employee Analytics',
      icon: BarChart3,
      show: user.permissions.includes(PermissionCode.EMPLOYEE_REPORT_VIEW),
    },
    {
      to: '/employees',
      label: 'Employees',
      icon: Users,
      show: user.permissions.includes(PermissionCode.EMPLOYEE_VIEW),
    },
    {
      to: '/onboarding/templates',
      label: 'Onboarding',
      icon: ClipboardCheck,
      show: user.permissions.includes(PermissionCode.EMPLOYEE_ONBOARDING_VIEW),
    },
    {
      to: '/me',
      label: 'My Profile',
      icon: UserCircle,
      show: user.permissions.includes(PermissionCode.EMPLOYEE_SELF_VIEW),
    },
    {
      to: '/branches',
      label: 'Branches',
      icon: Building2,
      show: user.permissions.includes(PermissionCode.BRANCHES_READ),
    },
    {
      to: '/organization',
      label: 'Departments & Designations',
      icon: Network,
      show: user.permissions.includes(PermissionCode.DEPARTMENTS_READ),
    },
    {
      to: '/users',
      label: 'Users & Access',
      icon: ShieldCheck,
      show: user.permissions.includes(PermissionCode.USERS_READ),
    },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="w-64 border-r bg-card hidden md:flex flex-col">
        <div className="p-5 border-b">
          <h1 className="text-lg font-bold tracking-tight">Internal HRMS</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Multi-Branch Core</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t text-xs text-muted-foreground space-y-1">
          <div className="font-medium text-foreground truncate">{user.fullName}</div>
          <div className="truncate">{user.email}</div>
          <Badge variant="secondary">{user.effectiveScope}</Badge>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card px-4 md:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2 md:hidden">
            <span className="font-semibold">Internal HRMS</span>
          </div>
          <div className="hidden md:flex items-center gap-2 text-sm text-muted-foreground">
            <span>Scope:</span>
            <Badge>{user.effectiveScope}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-1.5" />
              Logout
            </Button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
