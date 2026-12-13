"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ClientActions({
  clientId,
  displayName,
}: {
  clientId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function clearHistory() {
    if (
      !confirm(
        `Limpar o historico de backups de "${displayName}"?\nO cadastro do cliente permanece.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_history" }),
      });
      const data = await res.json();
      alert(data.message || data.error || (res.ok ? "Historico limpo" : "Falha"));
      if (res.ok) router.refresh();
    } catch {
      alert("Erro de conexao");
    } finally {
      setBusy(false);
    }
  }

  async function removeClient() {
    if (
      !confirm(
        `EXCLUIR o cliente "${displayName}" e TODO o historico?\nEsta acao nao pode ser desfeita.`
      )
    ) {
      return;
    }
    if (!confirm("Confirma a exclusao permanente?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Falha ao excluir");
        return;
      }
      alert(data.message || "Cliente removido");
      router.push("/clients");
      router.refresh();
    } catch {
      alert("Erro de conexao");
    } finally {
      setBusy(false);
    }
  }

  async function rename() {
    const name = prompt("Novo nome do cliente:", displayName);
    if (name == null) return;
    const displayNameNew = name.trim();
    if (!displayNameNew) {
      alert("Nome invalido");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rename", displayName: displayNameNew }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Falha");
        return;
      }
      router.refresh();
    } catch {
      alert("Erro de conexao");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="entity-actions" style={{ marginBottom: 12 }}>
      <button type="button" className="secondary" disabled={busy} onClick={rename}>
        Renomear
      </button>
      <button type="button" className="secondary" disabled={busy} onClick={clearHistory}>
        Limpar historico
      </button>
      <button type="button" className="danger" disabled={busy} onClick={removeClient}>
        Excluir cliente
      </button>
    </div>
  );
}
