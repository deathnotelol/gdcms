import { LoginForm } from '../components/LoginForm';

export function LoginPage() {
  return (
    <main className="auth-layout">
      <section className="auth-brand" aria-label="About GDCMS">
        <div className="auth-brand-inner">
          <p className="auth-brand-heading">MINISTRY OF HOME AFFAIRS</p>
          <img
            src="/logo.jpg"
            alt="Ministry of Home Affairs"
            className="auth-brand-logo"
          />
          <h1 className="auth-brand-title">
            Government Document &amp; Case Management System
          </h1>
          <p className="auth-brand-desc">
            A secure workspace to register, route, and track official Documents and Cases across Departments and offices.
          </p>
          <ul className="brand-points">
            <li>Department and Section access restrictions</li>
            <li>Auditable assignment history</li>
            <li>Centralized document control</li>
          </ul>
        <div className='auth-brand-footer'>&copy;2026 Ministry of Home Affairs, Development by e-Government Department, Phone - 067-3412238 Email-messenger@e-moha.gov.mm </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2>Welcome back</h2>
          <p className="auth-subtitle">Sign in with your account to continue.</p>
          <LoginForm />
        </div>
        <p className="auth-footer">
          For authorized government staff only. All access is logged.
        </p>
      </section>
    </main>
  );
}