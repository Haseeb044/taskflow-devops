import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import SummaryCards from '../components/SummaryCards.jsx';
import TaskForm from '../components/TaskForm.jsx';
import TaskItem from '../components/TaskItem.jsx';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const handleUnauthorized = useCallback(() => {
    logout();
    navigate('/login', { replace: true, state: { sessionExpired: true } });
  }, [logout, navigate]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.listTasks();
      setTasks(data.tasks);
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function handleAdd(payload) {
    setActionError('');
    try {
      const data = await api.createTask(payload);
      if (!data || !data.task) {
        return { ok: false, error: 'Unexpected response from the server.' };
      }
      setTasks((previous) => [data.task, ...previous]);
      return { ok: true };
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return { ok: false, error: 'Your session has expired.' };
      }
      return { ok: false, error: err.message };
    }
  }

  async function handleToggle(task) {
    setBusyId(task.id);
    setActionError('');
    try {
      const data = await api.updateTask(task.id, { completed: !task.completed });
      if (!data || !data.task) {
        throw new Error('Unexpected response from the server.');
      }
      setTasks((previous) => previous.map((item) => (item.id === task.id ? data.task : item)));
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSave(id, payload) {
    setBusyId(id);
    setActionError('');
    try {
      const data = await api.updateTask(id, payload);
      if (!data || !data.task) {
        return { ok: false, error: 'Unexpected response from the server.' };
      }
      setTasks((previous) => previous.map((item) => (item.id === id ? data.task : item)));
      return { ok: true };
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return { ok: false, error: 'Your session has expired.' };
      }
      return { ok: false, error: err.message };
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    setBusyId(id);
    setActionError('');
    try {
      await api.deleteTask(id);
      setTasks((previous) => previous.filter((item) => item.id !== id));
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const total = tasks.length;
  const done = tasks.filter((task) => task.completed).length;
  const pending = total - done;

  return (
    <div className="dashboard container" data-testid="dashboard-page">
      <section className="dashboard-head">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>Your tasks</h1>
          <p className="muted" data-testid="dashboard-greeting">
            Signed in as {user?.name ? `${user.name} (${user.email})` : user?.email}
          </p>
        </div>
      </section>

      <SummaryCards total={total} done={done} pending={pending} />

      <TaskForm onAdd={handleAdd} />

      {actionError && (
        <p className="form-error dashboard-error" role="alert" data-testid="dashboard-error">
          {actionError}
        </p>
      )}

      <section className="card task-panel" aria-label="Your tasks">
        <div className="task-panel-head">
          <h2>Task list</h2>
          {!loading && !loadError && (
            <span className="muted task-count">
              {total} {total === 1 ? 'task' : 'tasks'}
            </span>
          )}
        </div>

        {loading && (
          <p className="muted empty-state" data-testid="tasks-loading">
            Loading your tasks…
          </p>
        )}

        {!loading && loadError && (
          <div className="load-error" role="alert" data-testid="load-error">
            <p>{loadError}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadTasks}>
              Try again
            </button>
          </div>
        )}

        {!loading && !loadError && tasks.length === 0 && (
          <div className="empty-state" data-testid="empty-state">
            <span className="empty-icon" aria-hidden="true">
              ✓
            </span>
            <h3>No tasks yet</h3>
            <p className="muted">Add your first task above and start making progress.</p>
          </div>
        )}

        {!loading && !loadError && tasks.length > 0 && (
          <ul className="task-list" data-testid="task-list">
            {tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                busy={busyId === task.id}
                onToggle={handleToggle}
                onSave={handleSave}
                onDelete={handleDelete}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
