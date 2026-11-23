export default function BigButton({
  label,
  onClick,
  variant = "primary", // "primary" | "danger" | "secondary"
  icon,
  disabled = false,
  ariaLabel,
}) {
  return (
    <button
      type="button"
      className={`big-button big-button--${variant}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel || label}
    >
      {icon && (
        <span className="big-button__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{label}</span>
    </button>
  );
}