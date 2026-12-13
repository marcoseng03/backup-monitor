"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

export function ClientActions({
  clientId,
  displayName,
}: {
  clientId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<{
    title: string;
    message: string;
    danger?: boolean;
    onlyOk?: boolean;
    onConfirm?: () => void;
  } | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState(displayName);

  async function doClearHistory() {
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_history" }),
      });
      const data = await res.json();
      setModal({
        title: res.ok ? "Historico" : "Erro",
        message: data.message || data.error || "",
        onlyOk: true,
      });
      if (res.ok) router.refresh();
    } catch {
      setModal({ title: "Erro", message: "Erro de conexao", onlyOk: true });
    } finally {
      setBusy(false);
    }
  }

  async function doRemove() {
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setModal({ title: "Erro", message: data.error || "Falha", onlyOk: true });
        return;
      }
      router.push("/clients");
      router.refresh();
    } catch {
      setModal({ title: "Erro", message: "Erro de conexao", onlyOk: true });
    } finally {
      setBusy(false);
    }
  }

  async function doRename() {
    const name = renameVal.trim();
    if (!name) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rename", displayName: name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModal({ title: "Erro", message: data.error || "Falha", onlyOk: true });
        return;
      }
      setRenameOpen(false);
      router.refresh();
    } catch {
      setModal({ title: "Erro", message: "Erro de conexao", onlyOk: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="entity-actions" style={{ marginBottom: 12 }}>
        <button type="button" className="secondary" disabled={busy} onClick={() => { setRenameVal(displayName); setRenameOpen(true); }}>
          Renomear
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() =>
            setModal({
              title: "Limpar historico",
              message: `Limpar o historico de backups de "${displayName}"? O cadastro permanece.`,
              onConfirm: doClearHistory,
            })
          }
        >
          Limpar historico
        </button>
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() =>
            setModal({
              title: "Excluir cliente",
              message: `Excluir "${displayName}" e TODO o historico? Nao pode ser desfeito.`,
              danger: true,
              onConfirm: doRemove,
            })
          }
        >
          Excluir cliente
        </button>
      </div>

      {modal && (
        <UiModal
          open={!!modal}
          title={modal.title}
          message={modal.message}
          danger={modal.danger}
          onlyOk={modal.onlyOk}
          confirmLabel={modal.onlyOk ? "OK" : modal.danger ? "Excluir" : "Confirmar"}
          onConfirm={modal.onConfirm}
          onClose={() => setModal(null)}
        />
      )}

      {renameOpen && (
        <div className="modal-backdrop" onClick={() => setRenameOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Renomear cliente</h3>
            <input value={renameVal} onChange={(e) => setRenameVal(e.target.value)} autoFocus />
            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button type="button" className="secondary" onClick={() => setRenameOpen(false)}>
                Cancelar
              </button>
              <button type="button" onClick={doRename} disabled={busy}>
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
