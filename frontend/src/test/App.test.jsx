import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { TOKEN_KEY, USER_KEY } from '../api.js';

const alice = { id: 'u1', email: 'alice@example.com', name: 'Alice' };

function makeTask(overrides = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Default task',
    description: '',
    completed: false,
    created_at: '2026-01-10T10:00:00.000Z',
    updated_at: '2026-01-10T10:00:00.000Z',
    ...overrides,
  };
}

const taskA = makeTask({ id: '11111111-1111-4111-8111-111111111111', title: 'Write report' });
const taskB = makeTask({
  id: '22222222-2222-4222-8222-222222222222',
  title: 'Buy milk',
  description: 'Semi-skimmed',
  completed: true,
});

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

function mockFetch(handler) {
  const fn = vi.fn((url, options = {}) => {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    return handler({ url: String(url), method, body, options });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

function renderApp(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function signIn() {
  localStorage.setItem(TOKEN_KEY, 'jwt.header.payload');
  localStorage.setItem(USER_KEY, JSON.stringify(alice));
}

function findTask(title) {
  return screen.getAllByTestId('task-item').find((item) => within(item).queryByText(title));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('landing page and routing', () => {
  it('renders the landing page and navigates to registration', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Organize your day.');
    expect(screen.getByText("Everything you need, nothing you don't")).toBeInTheDocument();

    await user.click(screen.getByTestId('hero-get-started'));
    expect(screen.getByRole('heading', { name: 'Start clearing your list' })).toBeInTheDocument();
  });

  it('navigates from the hero to login', async () => {
    const user = userEvent.setup();
    renderApp(['/']);
    await user.click(screen.getByTestId('hero-login'));
    expect(screen.getByRole('heading', { name: 'Log in to TaskFlow' })).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors away from the dashboard', () => {
    renderApp(['/dashboard']);
    expect(screen.getByRole('heading', { name: 'Log in to TaskFlow' })).toBeInTheDocument();
  });

  it('redirects to login when local storage is corrupt', () => {
    localStorage.setItem(TOKEN_KEY, 'stale-token');
    localStorage.setItem(USER_KEY, 'not-json');
    renderApp(['/dashboard']);
    expect(screen.getByRole('heading', { name: 'Log in to TaskFlow' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('renders a 404 page for unknown routes', () => {
    renderApp(['/missing-page']);
    expect(screen.getByRole('heading', { name: 'This page wandered off' })).toBeInTheDocument();
  });
});

describe('registration', () => {
  it('validates fields client-side before calling the API', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(() => {
      throw new Error('fetch should not be called');
    });
    renderApp(['/register']);

    await user.click(screen.getByTestId('register-submit'));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Enter a valid email address.');

    await user.type(screen.getByTestId('register-email'), 'new@example.com');
    await user.type(screen.getByTestId('register-password'), 'short');
    await user.click(screen.getByTestId('register-submit'));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Password must be at least 8 characters.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('registers a user and redirects to login with a success message', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(({ url, method }) => {
      if (url === '/api/register' && method === 'POST') {
        return jsonResponse({ user: alice }, 201);
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/register']);

    await user.type(screen.getByTestId('register-name'), '  Alice  ');
    await user.type(screen.getByTestId('register-email'), '  Alice@Example.com ');
    await user.type(screen.getByTestId('register-password'), 'correct-horse-battery');
    await user.click(screen.getByTestId('register-submit'));

    expect(await screen.findByTestId('login-success')).toHaveTextContent('Account created successfully');
    expect(screen.getByTestId('login-email')).toHaveValue('alice@example.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({
      email: 'alice@example.com',
      password: 'correct-horse-battery',
      name: 'Alice',
    });
  });

  it('shows server-side registration errors', async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse({ error: 'Email is already registered' }, 409));
    renderApp(['/register']);

    await user.type(screen.getByTestId('register-email'), 'alice@example.com');
    await user.type(screen.getByTestId('register-password'), 'correct-horse-battery');
    await user.click(screen.getByTestId('register-submit'));

    expect(await screen.findByTestId('form-error')).toHaveTextContent('Email is already registered');
  });
});

describe('login and logout', () => {
  it('logs in, stores the session and loads the dashboard', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(({ url, method }) => {
      if (url === '/api/login' && method === 'POST') {
        return jsonResponse({ token: 'jwt.header.payload', user: alice });
      }
      if (url === '/api/tasks' && method === 'GET') {
        return jsonResponse({ tasks: [] });
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/login']);

    expect(screen.queryByTestId('login-success')).not.toBeInTheDocument();
    await user.type(screen.getByTestId('login-email'), 'Alice@Example.com');
    await user.type(screen.getByTestId('login-password'), 'correct-horse-battery');
    await user.click(screen.getByTestId('login-submit'));

    expect(await screen.findByTestId('dashboard-page')).toBeInTheDocument();
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-greeting')).toHaveTextContent('Alice (alice@example.com)');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt.header.payload');
    expect(JSON.parse(localStorage.getItem(USER_KEY))).toEqual(alice);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).email).toBe('alice@example.com');

    await user.click(screen.getByTestId('logout-button'));
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(USER_KEY)).toBeNull();
  });

  it('shows an error for invalid credentials', async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse({ error: 'Invalid email or password' }, 401));
    renderApp(['/login']);

    await user.type(screen.getByTestId('login-email'), 'alice@example.com');
    await user.type(screen.getByTestId('login-password'), 'wrong-password');
    await user.click(screen.getByTestId('login-submit'));

    expect(await screen.findByTestId('form-error')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByTestId('dashboard-page')).not.toBeInTheDocument();
  });

  it('validates missing password and malformed email without a request', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(() => {
      throw new Error('fetch should not be called');
    });
    renderApp(['/login']);

    await user.type(screen.getByTestId('login-email'), 'not-an-email');
    await user.click(screen.getByTestId('login-submit'));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Enter a valid email address.');

    await user.clear(screen.getByTestId('login-email'));
    await user.type(screen.getByTestId('login-email'), 'alice@example.com');
    await user.click(screen.getByTestId('login-submit'));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Password is required.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a session-expired notice when the stored token is rejected', async () => {
    const user = userEvent.setup();
    signIn();
    mockFetch(() => jsonResponse({ error: 'Invalid or expired token' }, 401));
    renderApp(['/dashboard']);

    expect(await screen.findByTestId('login-success')).toHaveTextContent('Your session has expired');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();

    await user.click(screen.getByTestId('login-register-link'));
    expect(screen.getByRole('heading', { name: 'Start clearing your list' })).toBeInTheDocument();
  });
});

describe('dashboard task management', () => {
  function dashboardFetch(handler) {
    return mockFetch((request) => {
      if (request.url === '/api/tasks' && request.method === 'GET' && !handler) {
        return jsonResponse({ tasks: [] });
      }
      return handler(request);
    });
  }

  it('shows summary counts and supports add, complete, edit and delete', async () => {
    const user = userEvent.setup();
    signIn();
    const created = makeTask({
      id: '33333333-3333-4333-8333-333333333333',
      title: 'New task from UI',
      description: 'With a note',
    });
    const completedA = { ...taskA, completed: true };
    const edited = { ...created, title: 'Edited task', description: 'Updated note' };

    const fetchMock = dashboardFetch(({ url, method, body }) => {
      if (url === '/api/tasks' && method === 'GET') return jsonResponse({ tasks: [taskA, taskB] });
      if (url === '/api/tasks' && method === 'POST') return jsonResponse({ task: created }, 201);
      if (url === `/api/tasks/${taskA.id}` && method === 'PUT' && body.completed === true) {
        return jsonResponse({ task: completedA });
      }
      if (url === `/api/tasks/${created.id}` && method === 'PUT') return jsonResponse({ task: edited });
      if (url === `/api/tasks/${taskB.id}` && method === 'DELETE') {
        return Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve({}) });
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });

    renderApp(['/dashboard']);
    expect(await screen.findByTestId('task-list')).toBeInTheDocument();
    expect(screen.getByTestId('summary-total')).toHaveTextContent('2');
    expect(screen.getByTestId('summary-done')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-pending')).toHaveTextContent('1');

    // Add a task.
    await user.type(screen.getByTestId('task-title-input'), '  New task from UI  ');
    await user.type(screen.getByTestId('task-description-input'), 'With a note');
    await user.click(screen.getByTestId('task-add-button'));
    expect(await screen.findByText('New task from UI')).toBeInTheDocument();
    expect(screen.getByTestId('summary-total')).toHaveTextContent('3');
    expect(screen.getByTestId('summary-pending')).toHaveTextContent('2');
    expect(screen.getByTestId('task-title-input')).toHaveValue('');

    const postCall = fetchMock.mock.calls.find(([, opts]) => opts.method === 'POST');
    expect(JSON.parse(postCall[1].body)).toEqual({
      title: 'New task from UI',
      description: 'With a note',
    });

    // Complete a task.
    const reportItem = findTask('Write report');
    await user.click(within(reportItem).getByTestId('task-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('summary-done')).toHaveTextContent('2');
    });
    expect(screen.getByTestId('summary-pending')).toHaveTextContent('1');
    expect(findTask('Write report')).toHaveAttribute('data-completed', 'true');

    // Edit the new task.
    await user.click(within(findTask('New task from UI')).getByTestId('task-edit-button'));
    const titleInput = screen.getByTestId('task-edit-title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Edited task');
    const descriptionInput = screen.getByTestId('task-edit-description');
    await user.clear(descriptionInput);
    await user.type(descriptionInput, 'Updated note');
    await user.click(screen.getByTestId('task-edit-save'));
    expect(await screen.findByText('Edited task')).toBeInTheDocument();
    expect(screen.getByText('Updated note')).toBeInTheDocument();

    // Delete a task.
    await user.click(within(findTask('Buy milk')).getByTestId('task-delete-button'));
    await waitFor(() => {
      expect(screen.queryByText('Buy milk')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('summary-total')).toHaveTextContent('2');
    expect(screen.getByTestId('summary-done')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-pending')).toHaveTextContent('1');
  });

  it('validates task creation and edit forms locally', async () => {
    const user = userEvent.setup();
    signIn();
    const fetchMock = dashboardFetch(({ url, method, body }) => {
      if (method === 'GET') return jsonResponse({ tasks: [taskA] });
      if (url === `/api/tasks/${taskA.id}` && method === 'PUT' && body.title) {
        return jsonResponse({ task: { ...taskA, title: body.title } });
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/dashboard']);
    await screen.findByText('Write report');

    await user.click(screen.getByTestId('task-add-button'));
    expect(screen.getByTestId('task-form-error')).toHaveTextContent('Please enter a task title.');
    expect(fetchMock.mock.calls.filter(([, opts]) => opts.method === 'POST')).toHaveLength(0);

    await user.click(screen.getByTestId('task-edit-button'));
    await user.clear(screen.getByTestId('task-edit-title'));
    await user.click(screen.getByTestId('task-edit-save'));
    expect(screen.getByTestId('task-edit-error')).toHaveTextContent('Title is required.');

    await user.click(screen.getByTestId('task-edit-cancel'));
    expect(screen.getByTestId('task-edit-button')).toBeInTheDocument();
  });

  it('creates a task without a description field when the note is blank', async () => {
    const user = userEvent.setup();
    signIn();
    const created = makeTask({ id: '44444444-4444-4444-8444-444444444444', title: 'Only title' });
    const fetchMock = dashboardFetch(({ url, method }) => {
      if (method === 'GET') return jsonResponse({ tasks: [] });
      if (method === 'POST') return jsonResponse({ task: created }, 201);
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/dashboard']);
    await screen.findByTestId('empty-state');

    await user.type(screen.getByTestId('task-title-input'), 'Only title');
    await user.click(screen.getByTestId('task-add-button'));
    expect(await screen.findByText('Only title')).toBeInTheDocument();
    const postCall = fetchMock.mock.calls.find(([, opts]) => opts.method === 'POST');
    expect(JSON.parse(postCall[1].body)).toEqual({ title: 'Only title' });
  });

  it('shows a load error and recovers when retrying', async () => {
    const user = userEvent.setup();
    signIn();
    let attempts = 0;
    dashboardFetch(() => {
      attempts += 1;
      if (attempts === 1) return jsonResponse({ error: 'Database is waking up' }, 500);
      return jsonResponse({ tasks: [taskB] });
    });
    renderApp(['/dashboard']);

    expect(await screen.findByTestId('load-error')).toHaveTextContent('Database is waking up');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Buy milk')).toBeInTheDocument();
  });

  it('reports action errors from the API', async () => {
    const user = userEvent.setup();
    signIn();
    dashboardFetch(({ url, method }) => {
      if (method === 'GET') return jsonResponse({ tasks: [taskA] });
      if (method === 'POST') return jsonResponse({ error: 'Title is not allowed' }, 400);
      if (url === `/api/tasks/${taskA.id}` && method === 'PUT') {
        return jsonResponse({ error: 'Could not save task' }, 500);
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/dashboard']);
    await screen.findByText('Write report');

    await user.type(screen.getByTestId('task-title-input'), 'Bad task');
    await user.click(screen.getByTestId('task-add-button'));
    expect(await screen.findByTestId('task-form-error')).toHaveTextContent('Title is not allowed');

    await user.click(screen.getByTestId('task-edit-button'));
    await user.click(screen.getByTestId('task-edit-save'));
    expect(await screen.findByTestId('task-edit-error')).toHaveTextContent('Could not save task');
  });

  it('reports toggle and delete failures', async () => {
    const user = userEvent.setup();
    signIn();
    dashboardFetch(({ url, method }) => {
      if (method === 'GET') return jsonResponse({ tasks: [taskA] });
      if (url === `/api/tasks/${taskA.id}` && method === 'PUT') {
        return jsonResponse({ error: 'Toggle failed' }, 500);
      }
      if (url === `/api/tasks/${taskA.id}` && method === 'DELETE') {
        return jsonResponse({ error: 'Delete failed' }, 500);
      }
      throw new Error(`Unexpected request ${method} ${url}`);
    });
    renderApp(['/dashboard']);
    await screen.findByText('Write report');

    await user.click(screen.getByTestId('task-toggle'));
    expect(await screen.findByTestId('dashboard-error')).toHaveTextContent('Toggle failed');

    await user.click(screen.getByTestId('task-delete-button'));
    await waitFor(() => {
      expect(screen.getByTestId('dashboard-error')).toHaveTextContent('Delete failed');
    });
    expect(screen.getByText('Write report')).toBeInTheDocument();
  });

  it('handles a network failure gracefully', async () => {
    const user = userEvent.setup();
    signIn();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    renderApp(['/dashboard']);
    expect(await screen.findByTestId('load-error')).toHaveTextContent('Unable to reach the server');
    expect(user).toBeDefined();
  });
});
