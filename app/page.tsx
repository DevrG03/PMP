import Link from "next/link";

export default function HomePage() {
  return (
    <main className="container">
      <h1>PMP SPC Tool</h1>
      <p>Bootstrap complete. Continue with authentication.</p>
      <Link href="/login">Go to Login</Link>
    </main>
  );
}
