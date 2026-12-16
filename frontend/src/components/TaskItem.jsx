import { useState } from 'react';

export default function TaskItem({ task, busy, onToggle, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [error, setError] = useState('');

  function startEditing() {
    setTitle(task.title);
    setDescription(task.description || '');
    setError('');
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setError('');
  }

  async function handleSave(event) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      return;
    }
    if (trimmedTitle.length > 200) {
      setError('Title must be at most 200 characters.');
      return;
    }
    if (trimmedDescription.length > 2000) {
      setError('Description must be at most 2000 characters.');
      return;
    }

    setError('');
    const result = await onSave(task.id, {
      title: trimmedTitle,
      description: trimmedDescription,
    });
    if (result && result.ok === false) {
      setError(result.error);
      return;
    }
    setEditing(false);
  }

  const createdLabel = task.created_at
    ? new Date(task.created_at).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <li
      className={`task-item ${task.completed ? 'task-completed' : ''}`}
      data-testid="task-item"
      data-completed={task.completed ? 'true' : 'false'}
    >
      {editing ? (
        <form className="edit-form" onSubmit={handleSave} noValidate>
          {error && (
            <p className="form-error" role="alert" data-testid="task-edit-error">
              {error}
            </p>
          )}
          <div className="field">
            <label htmlFor={`edit-title-${task.id}`}>Title</label>
            <input
              id={`edit-title-${task.id}`}
              type="text"
              value={title}
              maxLength={220}
              onChange={(event) => setTitle(event.target.value)}
              data-testid="task-edit-title"
            />
          </div>
          <div className="field">
            <label htmlFor={`edit-description-${task.id}`}>Description</label>
            <input
              id={`edit-description-${task.id}`}
              type="text"
              value={description}
              maxLength={2100}
              onChange={(event) => setDescription(event.target.value)}
              data-testid="task-edit-description"
            />
          </div>
          <div className="task-actions">
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={busy}
              data-testid="task-edit-save"
            >
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={cancelEditing}
              disabled={busy}
              data-testid="task-edit-cancel"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <label className="task-check">
            <input
              type="checkbox"
              checked={task.completed}
              disabled={busy}
              onChange={() => onToggle(task)}
              aria-label={
                task.completed
                  ? `Mark ${task.title} as pending`
                  : `Mark ${task.title} as complete`
              }
              data-testid="task-toggle"
            />
            <span className="checkmark" aria-hidden="true" />
          </label>

          <div className="task-content">
            <div className="task-title-row">
              <h3 className="task-title">{task.title}</h3>
              <span className={`badge ${task.completed ? 'badge-done' : 'badge-pending'}`}>
                {task.completed ? 'Done' : 'Pending'}
              </span>
            </div>
            {task.description && <p className="task-description">{task.description}</p>}
            {createdLabel && <p className="task-meta">Created {createdLabel}</p>}
          </div>

          <div className="task-actions task-item-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={startEditing}
              disabled={busy}
              data-testid="task-edit-button"
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => onDelete(task.id)}
              disabled={busy}
              data-testid="task-delete-button"
            >
              Delete
            </button>
          </div>
        </>
      )}
    </li>
  );
}
