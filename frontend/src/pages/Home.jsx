import BigButton from "../components/BigButton";

export default function Home({ onNavigate }) {
  return (
    <main className="app">
      <h1>Project Umeed</h1>
      <BigButton label="Contacts" icon="📞" onClick={() => onNavigate("contacts")} />
      <BigButton
        label="Register"
        icon="📝"
        variant="secondary"
        onClick={() => onNavigate("register")}
      />
    </main>
  );
}