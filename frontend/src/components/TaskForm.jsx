import { useState } from 'react';

export default function TaskForm({ onAdd }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (!trimmedTitle) {
      setError('Please enter a task title.');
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

    setSubmitting(true);
    setError('');
    const payload = { title: trimmedTitle };
    if (trimmedDescription) {
      payload.description = trimmedDescription;
    }
    const result = await onAdd(payload);
    setSubmitting(false);

    if (result && result.ok === false) {
      setError(result.error);
      return;
    }
    setTitle('');
    setDescription('');
  }

  return (
    <form className="card task-form" onSubmit={handleSubmit} noValidate>
      <div className="task-form-heading">
        <div>
          <h2>Add a new task</h2>
          <p className="muted">Capture it now, finish it when you are ready.</p>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert" data-testid="task-form-error">
          {error}
        </p>
      )}

      <div className="task-form-fields">
        <div className="field">
          <label htmlFor="new-task-title">Task title</label>
          <input
            id="new-task-title"
            type="text"
            placeholder="e.g. Prepare DevOps demo"
            value={title}
            maxLength={220}
            autoComplete="off"
            onChange={(event) => setTitle(event.target.value)}
            data-testid="task-title-input"
          />
        </div>
        <div className="field">
          <label htmlFor="new-task-description">
            Description <span className="optional">(optional)</span>
          </label>
          <input
            id="new-task-description"
            type="text"
            placeholder="Add a short note"
            value={description}
            maxLength={2100}
            autoComplete="off"
            onChange={(event) => setDescription(event.target.value)}
            data-testid="task-description-input"
          />
        </div>
        <button
          type="submit"
          className="btn btn-primary task-add-button"
          disabled={submitting}
          data-testid="task-add-button"
        >
          {submitting ? 'Adding…' : 'Add task'}
        </button>
      </div>
    </form>
  );
}
