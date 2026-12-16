import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

export default function Header() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link
          to={isAuthenticated ? '/dashboard' : '/'}
          className="brand"
          aria-label="TaskFlow home"
        >
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5 10 17.5 19 7" />
            </svg>
          </span>
          <span>TaskFlow</span>
        </Link>

        <nav className="nav" aria-label="Main navigation">
          {isAuthenticated ? (
            <>
              <span className="nav-user" data-testid="nav-user" title={user?.email}>
                {user?.name || user?.email}
              </span>
              <Link to="/dashboard" className="nav-link">
                Dashboard
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleLogout}
                data-testid="logout-button"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link" data-testid="nav-login">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm" data-testid="nav-register">
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
