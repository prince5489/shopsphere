import { LoginView } from '@/components/auth/login-view';

export default function AdminLoginPage() {
  return (
    <LoginView
      portal="admin"
      title="Admin Console"
      subtitle="Authorized platform administrators only. All actions are audit-logged."
      redirectTo="/admin"
      showRegisterLink={false}
    />
  );
}
