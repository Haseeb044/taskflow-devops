import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function validate() {
    if (name.trim().length > 80) {
      return 'Name must be at most 80 characters.';
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      return 'Enter a valid email address.';
    }
    if (password.length < 8) {
      return 'Password must be at least 8 characters.';
    }
    if (password.length > 72 || new TextEncoder().encode(password).length > 72) {
      return 'Password must be at most 72 characters.';
    }
    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError('');
    const payload = {
      email: email.trim().toLowerCase(),
      password,
    };
    if (name.trim()) {
      payload.name = name.trim();
    }

    try {
      await api.register(payload);
      navigate('/login', {
        replace: true,
        state: { justRegistered: true, registeredEmail: payload.email },
      });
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
          <span className="eyebrow">Create your account</span>
          <h1>Start clearing your list</h1>
          <p className="muted">It takes less than a minute. No credit card required.</p>
        </div>

        {error && (
          <p className="form-error" role="alert" data-testid="form-error">
            {error}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="register-name">
              Name <span className="optional">(optional)</span>
            </label>
            <input
              id="register-name"
              type="text"
              placeholder="Your name"
              value={name}
              autoComplete="name"
              onChange={(event) => setName(event.target.value)}
              data-testid="register-name"
            />
          </div>
          <div className="field">
            <label htmlFor="register-email">Email</label>
            <input
              id="register-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              data-testid="register-email"
            />
          </div>
          <div className="field">
            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              autoComplete="new-password"
              onChange={(event) => setPassword(event.target.value)}
              data-testid="register-password"
            />
            <span className="field-hint">Use 8–72 characters you don&apos;t reuse elsewhere.</span>
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
            data-testid="register-submit"
          >
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account?{' '}
          <Link to="/login" data-testid="register-login-link">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
