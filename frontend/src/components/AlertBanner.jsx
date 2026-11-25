const MESSAGES = {
  starting: "Starting alert...",
  countdown: "Are you okay?",
  cancelling: "Cancelling...",
  cancelled: "Alert cancelled. Glad you are okay.",
  confirming: "No response. Sending alert...",
  confirmed: "Alert sent.",
  error: "Something went wrong.",
};

export default function AlertBanner({ phase, secondsLeft }) {
  if (!MESSAGES[phase]) return null;

  const danger = phase === "countdown" || phase === "confirming" || phase === "confirmed";

  return (
    <div
      className={`alert-banner ${danger ? "alert-banner--danger" : ""}`}
      role="alert"
      aria-live="assertive"
    >
      <div>{MESSAGES[phase]}</div>
      {phase === "countdown" && (
        <div className="alert-banner__count" aria-hidden="true">
          {secondsLeft}
        </div>
      )}
    </div>
  );
}