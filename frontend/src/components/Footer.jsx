export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="brand brand-muted">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5 10 17.5 19 7" />
            </svg>
          </span>
          <span>TaskFlow</span>
        </div>
        <p className="footer-text">Plan clearly. Finish calmly. Built for the TaskFlow DevOps project.</p>
      </div>
    </footer>
  );
}
