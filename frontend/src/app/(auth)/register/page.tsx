import { LoginView } from '@/components/auth/login-view';

export default function RegisterPage() {
  return (
    <LoginView
      portal="customer"
      title="Welcome back"
      subtitle="Sign in to track orders, manage your wishlist, and checkout faster."
      redirectTo="/"
      defaultMode="signup"
    />
  );
}
