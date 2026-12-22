"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (res.ok) {
      router.push("/admin");
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Échec de la connexion.");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-admin-bg px-4 py-10 text-ink">
      <form onSubmit={handleSubmit} className="surface-card w-full max-w-md space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <div>
            <p className="font-sans text-[20px] font-bold leading-7 text-accent">GeniusArt</p>
            <p className="text-[14px] leading-5 text-muted">Espace photographe</p>
          </div>
        </div>

        <h1 className="font-sans text-[28px] font-semibold leading-10">
          Connexion
        </h1>

        <div>
          <label htmlFor="admin-email" className="field-label">Adresse e-mail</label>
          <input
            id="admin-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            className="input-control"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="field-label">Mot de passe</label>
          <input
            id="admin-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="input-control"
          />
        </div>

        {error && <p className="text-[14px] leading-5 text-error">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="button-primary w-full"
        >
          {loading ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
