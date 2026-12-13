"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UiModal } from "@/app/components/ui-modal";

export function RemoteBackupButton({
  clientId,
  online,
  name,
}: {
  clientId: string;
  online: boolean;
  name: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<{
    title: string;
    message: string;
    onlyOk?: boolean;
    onConfirm?: () => void;
  } | null>(null);

  function run() {
    if (!online) {
      setModal({
        title: "App offline",
        message: "O aplicativo precisa estar aberto (App online) para receber o comando.",
        onlyOk: true,
      });
      return;
    }
    setModal({
      title: "Backup remoto",
      message: `Solicitar backup agora em "${name}"?\n\nO comando sera executado no proximo sinal do app (~1 min).`,
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/clients/${clientId}/command`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ command: "run_backup" }),
          });
          const data = await res.json();
          setModal({
            title: res.ok ? "Comando enviado" : "Falha",
            message: data.message || data.error || (res.ok ? "Agendado." : "Erro"),
            onlyOk: true,
          });
          if (res.ok) {
            [10, 30, 60, 90].forEach((s) => setTimeout(() => router.refresh(), s * 1000));
          }
        } catch {
          setModal({ title: "Erro", message: "Erro de conexao", onlyOk: true });
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <>
      <button type="button" onClick={run} disabled={busy || !online} title={!online ? "App offline" : ""}>
        {busy ? "Enviando..." : "Executar backup remoto"}
      </button>
      {modal && (
        <UiModal
          open={!!modal}
          title={modal.title}
          message={modal.message}
          onlyOk={modal.onlyOk}
          confirmLabel={modal.onlyOk ? "OK" : "Confirmar"}
          onConfirm={modal.onConfirm}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}
