import { OrganizationRegistrationForm } from "@/components/portal/organization-registration-form";

export default function RegisterPage() {
  return (
    <main id="main" className="page form-page">
      <h1>Register your hospital</h1>
      <p>Once approved, you can correct what patients see about it.</p>
      <OrganizationRegistrationForm />
    </main>
  );
}
