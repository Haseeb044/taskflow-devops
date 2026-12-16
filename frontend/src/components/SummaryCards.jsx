export default function SummaryCards({ total, done, pending }) {
  const items = [
    { label: 'Total tasks', value: total, tone: 'indigo', testId: 'summary-total' },
    { label: 'Done', value: done, tone: 'green', testId: 'summary-done' },
    { label: 'Pending', value: pending, tone: 'amber', testId: 'summary-pending' },
  ];

  return (
    <section className="summary-grid" aria-label="Task summary">
      {items.map((item) => (
        <article key={item.label} className={`summary-card summary-${item.tone}`}>
          <span className="summary-label">{item.label}</span>
          <span className="summary-value" data-testid={item.testId}>
            {item.value}
          </span>
        </article>
      ))}
    </section>
  );
}
