import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/AppLayout';
import { ActivateAccountPage } from '@/pages/ActivateAccountPage';
import { BranchesPage } from '@/pages/BranchesPage';
import { ChangePasswordPage } from '@/pages/ChangePasswordPage';
import { CreateEmployeePage } from '@/pages/CreateEmployeePage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EmployeeDashboardPage } from '@/pages/EmployeeDashboardPage';
import { EmployeeDirectoryPage } from '@/pages/EmployeeDirectoryPage';
import { EmployeeProfilePage } from '@/pages/EmployeeProfilePage';
import { LoginPage } from '@/pages/LoginPage';
import { MyProfilePage } from '@/pages/MyProfilePage';
import { OnboardingTemplatesPage } from '@/pages/OnboardingTemplatesPage';
import { OrganizationPage } from '@/pages/OrganizationPage';
import { UsersPage } from '@/pages/UsersPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/activate-account" element={<ActivateAccountPage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
            <Route path="/employees/dashboard" element={<EmployeeDashboardPage />} />
            <Route path="/employees" element={<EmployeeDirectoryPage />} />
            <Route path="/employees/new" element={<CreateEmployeePage />} />
            <Route path="/employees/:id" element={<EmployeeProfilePage />} />
            <Route path="/onboarding/templates" element={<OnboardingTemplatesPage />} />
            <Route path="/me" element={<MyProfilePage />} />
            <Route path="/branches" element={<BranchesPage />} />
            <Route path="/organization" element={<OrganizationPage />} />
            <Route path="/users" element={<UsersPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
