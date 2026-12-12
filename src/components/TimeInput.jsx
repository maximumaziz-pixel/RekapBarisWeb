export function formatTimeInput(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export default function TimeInput({ value, onChange, ...props }) {
  return <input
    {...props}
    type="text"
    inputMode="numeric"
    autoComplete="off"
    maxLength={5}
    pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
    placeholder="HH:MM"
    value={value}
    onChange={(event) => onChange(formatTimeInput(event.target.value))}
  />;
}
