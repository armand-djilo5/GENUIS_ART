"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";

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
    <main className="grid min-h-screen bg-mist text-ink lg:grid-cols-[1.1fr_1fr]">
      <div className="hero !hidden lg:!flex" style={{ "--v-under": "#f4f7fb" } as React.CSSProperties}>
        <div className="hero__content">
          <p className="display max-w-md text-[48px] leading-[1.1]">
            Chaque événement mérite sa galerie.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-10">
      <form onSubmit={handleSubmit} className="surface-card appear w-full max-w-md space-y-6 p-6 sm:p-10">
        <div className="flex justify-center text-center">
          <div className="flex flex-col items-center gap-2">
            <BrandLogo />
            <p className="text-[14px] leading-5 text-muted">Espace photographe</p>
          </div>
        </div>

        <h1 className="display text-center text-[32px] leading-10">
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
      </div>
    </main>
  );
}
