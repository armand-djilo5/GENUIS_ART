"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleLogout() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/admin/logout", { method: "POST" });
      if (!res.ok) throw new Error();
      // Rechargement complet : aucune donnée admin ne reste en mémoire.
      window.location.replace("/admin/login");
    } catch {
      setFailed(true);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={handleLogout} disabled={loading} className="button-secondary">
        <LogOut size={17} aria-hidden="true" />
        {loading ? "Déconnexion…" : "Se déconnecter"}
      </button>
      {failed && (
        <p className="text-[14px] leading-5 text-error" role="alert">
          Échec de la déconnexion, réessayez.
        </p>
      )}
    </div>
  );
}
