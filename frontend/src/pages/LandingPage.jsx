import { Link } from 'react-router-dom';

const features = [
  {
    title: 'Capture in seconds',
    text: 'Add a task with a title and an optional note. No folders, no clutter, no friction.',
    icon: 'M12 5v14M5 12h14',
  },
  {
    title: 'See real progress',
    text: 'Total, done and pending counts update instantly so you always know where you stand.',
    icon: 'M4 19V5M4 19h16M8 15l3-4 3 2 4-6',
  },
  {
    title: 'Stay in control',
    text: 'Edit details, tick tasks off and delete what no longer matters — from any device.',
    icon: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z',
  },
];

const previewTasks = [
  { title: 'Review project proposal', done: true },
  { title: 'Prepare sprint demo', done: false },
  { title: 'Book team retro room', done: false },
];

export default function LandingPage() {
  return (
    <div className="landing" data-testid="landing-page">
      <section className="hero container">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="eyebrow-dot" aria-hidden="true" />
            Simple work, clearly done
          </span>
          <h1>
            Organize your day now!
            <br />
            <span className="gradient-text">Finish what matters.</span>
          </h1>
          <p className="hero-lead">
            TaskFlow is a focused task manager that turns a messy to-do list into a clear plan.
            Capture tasks, track progress and celebrate every checkbox.
          </p>
          <div className="hero-actions">
            <Link to="/register" className="btn btn-primary btn-lg" data-testid="hero-get-started">
              Start organizing — it&apos;s free
            </Link>
            <Link to="/login" className="btn btn-secondary btn-lg" data-testid="hero-login">
              I already have an account
            </Link>
          </div>
          <ul className="hero-points" aria-label="Highlights">
            <li>No credit card</li>
            <li>Works on every screen</li>
            <li>Your tasks stay private</li>
          </ul>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="preview-card">
            <div className="preview-header">
              <div>
                <span className="preview-kicker">Today</span>
                <h2>My tasks</h2>
              </div>
              <span className="preview-pill">2 pending</span>
            </div>
            <ul className="preview-list">
              {previewTasks.map((task) => (
                <li key={task.title} className={task.done ? 'preview-task preview-done' : 'preview-task'}>
                  <span className="preview-check">{task.done ? '✓' : ''}</span>
                  <span>{task.title}</span>
                </li>
              ))}
            </ul>
            <div className="preview-stats">
              <div>
                <strong>3</strong>
                <span>Total</span>
              </div>
              <div>
                <strong>1</strong>
                <span>Done</span>
              </div>
              <div>
                <strong>2</strong>
                <span>Pending</span>
              </div>
            </div>
          </div>
          <div className="floating-chip floating-chip-top">+ New task added</div>
          <div className="floating-chip floating-chip-bottom">✓ One step closer</div>
        </div>
      </section>

      <section id="features" className="section container">
        <div className="section-heading">
          <span className="eyebrow">Why TaskFlow</span>
          <h2>Everything you need, nothing you don&apos;t</h2>
          <p className="muted">
            Built to get out of your way so you can spend your energy on the work itself.
          </p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <article key={feature.title} className="feature-card">
              <span className="feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={feature.icon} />
                </svg>
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="steps-panel">
          <div className="section-heading section-heading-left">
            <span className="eyebrow">How it works</span>
            <h2>From busy mind to clear plan in three steps</h2>
          </div>
          <ol className="steps-grid">
            <li>
              <span className="step-number">1</span>
              <h3>Create your account</h3>
              <p>Register in seconds. Your tasks are tied to your account and visible only to you.</p>
            </li>
            <li>
              <span className="step-number">2</span>
              <h3>Add what matters</h3>
              <p>Write down the tasks on your mind. Keep them short and actionable.</p>
            </li>
            <li>
              <span className="step-number">3</span>
              <h3>Work through the list</h3>
              <p>Complete, edit or remove tasks and watch your progress counters climb.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="container cta-wrap">
        <div className="cta-band">
          <div>
            <h2>Ready to feel on top of your list?</h2>
            <p>Join TaskFlow and turn today&apos;s intentions into done.</p>
          </div>
          <Link to="/register" className="btn btn-light btn-lg">
            Create your free account
          </Link>
        </div>
      </section>
    </div>
  );
}
