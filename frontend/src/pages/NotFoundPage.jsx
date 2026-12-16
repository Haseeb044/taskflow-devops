import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="auth-page container">
      <div className="auth-card not-found">
        <span className="eyebrow">404</span>
        <h1>This page wandered off</h1>
        <p className="muted">The page you are looking for does not exist or has been moved.</p>
        <Link to="/" className="btn btn-primary" data-testid="not-found-home">
          Back to home
        </Link>
      </div>
    </div>
  );
}
