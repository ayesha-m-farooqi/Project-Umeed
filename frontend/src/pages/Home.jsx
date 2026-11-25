import BigButton from "../components/BigButton";

export default function Home({ onNavigate }) {
  return (
    <main className="app">
      <h1>Project Umeed</h1>
      <BigButton label="SOS" icon="🚨" variant="danger" onClick={() => onNavigate("sos")} />
      <BigButton label="Assistant" icon="🤖" onClick={() => onNavigate("assistant")} />
      <BigButton label="Contacts" icon="📞" onClick={() => onNavigate("contacts")} />
      <BigButton label="Learn" icon="📚" onClick={() => onNavigate("learn")} />
      <BigButton
        label="Register"
        icon="📝"
        variant="secondary"
        onClick={() => onNavigate("register")}
      />
    </main>
  );
}