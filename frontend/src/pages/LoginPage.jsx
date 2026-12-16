import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState(location.state?.registeredEmail || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const notice = location.state?.justRegistered
    ? 'Account created successfully. Sign in to continue.'
    : location.state?.sessionExpired
      ? 'Your session has expired. Please sign in again.'
      : '';

  async function handleSubmit(event) {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const data = await api.login({ email: email.trim().toLowerCase(), password });
      login(data.token, data.user);
      const destination =
        typeof location.state?.from === 'string' && location.state.from.startsWith('/')
          ? location.state.from
          : '/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page container">
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">Welcome back</span>
          <h1>Log in to TaskFlow</h1>
          <p className="muted">Pick up right where you left off.</p>
        </div>

        {notice && (
          <p className="form-success" role="status" data-testid="login-success">
            {notice}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert" data-testid="form-error">
            {error}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              data-testid="login-email"
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              placeholder="Your password"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              data-testid="login-password"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
            data-testid="login-submit"
          >
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="auth-switch">
          New to TaskFlow?{' '}
          <Link to="/register" data-testid="login-register-link">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
