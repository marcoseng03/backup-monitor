"use client";

import { useState } from "react";

export function RemoteBackupButton({ clientId, online, name }: { clientId: string; online: boolean; name: string }) {
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!confirm(`Solicitar backup agora em "${name}"?\nO aplicativo precisa estar aberto (App online).`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: "run_backup" }),
      });
      const data = await res.json();
      alert(data.message || data.error || (res.ok ? "Comando enviado" : "Falha"));
    } catch {
      alert("Erro de conexao");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" onClick={run} disabled={busy || !online} title={!online ? "App offline" : ""}>
      {busy ? "Enviando..." : "Executar backup remoto"}
    </button>
  );
}
