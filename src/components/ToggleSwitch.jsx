import { useId } from "react";

export default function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  ariaLabel,
  title,
  id,
  name,
  className = "",
  size = "md",
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const isChecked = Boolean(checked);

  return (
    <span className={`ui-toggle-switch${className ? ` ${className}` : ""}`}>
      <button
        id={controlId}
        name={name}
        type="button"
        role="switch"
        aria-checked={isChecked}
        aria-label={ariaLabel || (!label ? title || "Ubah status" : undefined)}
        title={title || label || ariaLabel}
        className={`ui-toggle-switch-button ui-toggle-switch-${size === "sm" ? "sm" : "md"}`}
        disabled={disabled}
        onClick={() => onChange?.(!isChecked)}
      >
        <span className="ui-toggle-track" aria-hidden="true">
          <span className="ui-toggle-knob" />
        </span>
      </button>
      {label && <label htmlFor={controlId} className="ui-toggle-label">{label}</label>}
    </span>
  );
}
