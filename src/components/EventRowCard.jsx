export default function EventRowCard({
  status,
  statusTone = '',
  category,
  title,
  description,
  metadata = [],
  metrics = [],
  actions,
  footer,
  posterUrl = '',
  className = '',
  id,
}) {
  return (
    <article id={id} className={`event-row-card${className ? ` ${className}` : ''}`}>
      <div className="event-row-leading">
        {posterUrl && <div className="event-row-poster"><img src={posterUrl} alt={`Poster ${title}`} decoding="async" loading="lazy" /></div>}
        {status && <span className={`event-row-status${statusTone ? ` is-${statusTone}` : ''}`}>{status}</span>}
        {category && <span className="event-row-category">{category}</span>}
      </div>
      <div className="event-row-content">
        <h3 title={title}>{title}</h3>
        {description && <p className="event-row-description">{description}</p>}
        {metadata.length > 0 && <div className="event-row-meta">
          {metadata.map((item, index) => <span key={index}>{item}</span>)}
        </div>}
        {metrics.length > 0 && <div className="event-row-metrics">
          {metrics.map((metric, index) => <span key={metric.label || index}>
            <strong className="tabular-nums">{metric.value}</strong> {metric.label}
          </span>)}
        </div>}
      </div>
      {actions && <div className="event-row-actions">{actions}</div>}
      {footer && <div className="event-row-footer">{footer}</div>}
    </article>
  );
}
