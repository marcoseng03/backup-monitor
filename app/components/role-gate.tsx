"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const RANK: Record<string, number> = { viewer: 1, operator: 2, admin: 3 };

export function RoleGate({
  minRole,
  children,
}: {
  minRole: "viewer" | "operator" | "admin";
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        const role = data.role || "viewer";
        if ((RANK[role] || 0) < (RANK[minRole] || 99)) {
          router.replace("/dashboard");
          return;
        }
        if (!cancelled) setOk(true);
      } catch {
        router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [minRole, router]);

  if (!ok) {
    return <p className="muted">Verificando permissao...</p>;
  }
  return <>{children}</>;
}
