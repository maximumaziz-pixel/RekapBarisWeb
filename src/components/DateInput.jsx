export function formatDateInput(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

export default function DateInput({ value, onChange, ...props }) {
  return <input
    {...props}
    type="text"
    inputMode="numeric"
    autoComplete="off"
    maxLength={10}
    pattern="\d{2}-\d{2}-\d{4}"
    placeholder="dd-mm-yyyy"
    value={value}
    onChange={(event) => onChange(formatDateInput(event.target.value))}
  />;
}
