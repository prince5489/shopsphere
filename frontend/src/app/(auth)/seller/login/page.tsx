import { LoginView } from '@/components/auth/login-view';

export default function SellerLoginPage() {
  return (
    <LoginView
      portal="seller"
      title="Seller Portal"
      subtitle="Manage your catalog, inventory, sub-orders, and earnings ledger."
      redirectTo="/seller"
      showRegisterLink={false}
    />
  );
}
