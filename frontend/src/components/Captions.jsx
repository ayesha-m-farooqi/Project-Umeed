// Deaf users aur noisy jagah ke liye: jo bola ya suna jaye, wo text mein bhi dikhao.
export default function Captions({ text, label = "Captions" }) {
  return (
    <div className="captions" role="status" aria-live="polite" aria-label={label}>
      {text ? text : <span className="captions__empty">Captions will appear here</span>}
    </div>
  );
}