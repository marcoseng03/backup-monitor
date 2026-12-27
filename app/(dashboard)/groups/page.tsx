"use client";

import { RoleGate } from "@/app/components/role-gate";
import { useCallback, useEffect, useState } from "react";

type Member = { user: { id: string; name: string; email: string } };
type Group = {
  id: string;
  name: string;
  description?: string | null;
  _count?: { clients: number; members: number };
  members?: Member[];
};
type User = { id: string; name: string; email: string };
type Client = { id: string; displayName: string; groupId?: string | null };

export default function GroupsPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = groups.find((g) => g.id === selectedId) || null;

  const load = useCallback(async () => {
    const res = await fetch("/api/groups", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setGroups(data.groups || []);
      setCanManage(!!data.canManage);
    }
  }, []);

  const loadUsersClients = useCallback(async () => {
    const [u, c] = await Promise.all([
      fetch("/api/users", { cache: "no-store" }),
      fetch("/api/clients", { cache: "no-store" }),
    ]);
    if (u.ok) {
      const d = await u.json();
      setUsers((d.users || []).map((x: any) => ({ id: x.id, name: x.name, email: x.email })));
    }
    if (c.ok) {
      const d = await c.json();
      setClients(
        (d.clients || []).map((x: any) => ({
          id: x.id,
          displayName: x.displayName,
          groupId: x.groupId,
        }))
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (canManage) loadUsersClients();
  }, [canManage, loadUsersClients]);

  async function createGroup() {
    setBusy(true);
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    const data = await res.json();
    setMsg(res.ok ? "Grupo criado" : data.error || "Erro");
    setBusy(false);
    if (res.ok) {
      setName("");
      setDescription("");
      await load();
      if (data.group?.id) setSelectedId(data.group.id);
    }
  }

  async function removeGroup(id: string) {
    if (!confirm("Excluir grupo? Clientes ficam sem grupo; usuarios perdem o vinculo.")) return;
    await fetch(`/api/groups?id=${id}`, { method: "DELETE" });
    if (selectedId === id) setSelectedId(null);
    await load();
  }

  async function addMember(groupId: string, userId: string) {
    if (!userId) return;
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: groupId, addMemberUserId: userId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg(data.error || "Falha ao vincular usuario");
      return;
    }
    setMsg("Usuario vinculado ao grupo");
    await load();
  }

  async function removeMember(groupId: string, userId: string) {
    setBusy(true);
    await fetch("/api/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: groupId, removeMemberUserId: userId }),
    });
    setBusy(false);
    setMsg("Usuario removido do grupo");
    await load();
  }

  async function setClientGroup(clientId: string, groupId: string | null) {
    const gid = groupId || selectedId || groups[0]?.id;
    if (!gid && groupId) return;
    if (!groupId && !gid) return;
    await fetch("/api/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: groupId || gid,
        setClientId: clientId,
        groupId: groupId,
      }),
    });
    await loadUsersClients();
    await load();
  }

  const memberIds = new Set((selected?.members || []).map((m) => m.user.id));

  return (
    <RoleGate minRole="viewer">
      <div>
        <header className="page-hero">
          <div className="page-hero-text">
            <h1>Grupos</h1>
            <p className="muted">
              1) Crie um grupo · 2) Vincule <strong>usuarios</strong> ao grupo · 3) Coloque{" "}
              <strong>clientes</strong> no grupo. O usuario so vera esses clientes no Monitor.
            </p>
          </div>
        </header>

        {msg && (
          <div className="alert ok" style={{ marginBottom: 12 }}>
            {msg}
          </div>
        )}

        {canManage && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Novo grupo</h2>
            <div className="form-grid two">
              <div className="form-row">
                <label>Nome</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Empresa Alpha"
                />
              </div>
              <div className="form-row">
                <label>Descricao</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
            <button type="button" disabled={busy || !name.trim()} onClick={createGroup}>
              Criar grupo
            </button>
          </div>
        )}

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Lista de grupos</h2>
          <div className="stack-gap">
            {groups.map((g) => (
              <div
                className="entity-card"
                key={g.id}
                style={{
                  outline: selectedId === g.id ? "2px solid rgba(59,130,246,0.6)" : undefined,
                }}
              >
                <div className="title-row">
                  <div>
                    <strong>{g.name}</strong>
                    {g.description && (
                      <div className="muted" style={{ fontSize: 13 }}>
                        {g.description}
                      </div>
                    )}
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                      Usuarios:{" "}
                      {(g.members || []).length
                        ? (g.members || []).map((m) => m.user.name).join(", ")
                        : "nenhum vinculado"}
                    </div>
                  </div>
                  <span className="badge muted">
                    {g._count?.clients ?? 0} clientes · {g._count?.members ?? 0} usuarios
                  </span>
                </div>
                {canManage && (
                  <div className="entity-actions">
                    <button type="button" onClick={() => setSelectedId(g.id)}>
                      Vincular usuarios / clientes
                    </button>
                    <button type="button" className="danger" onClick={() => removeGroup(g.id)}>
                      Excluir
                    </button>
                  </div>
                )}
              </div>
            ))}
            {groups.length === 0 && (
              <p className="muted">Nenhum grupo. Crie o primeiro acima.</p>
            )}
          </div>
        </div>

        {selected && canManage && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Vinculos do grupo: {selected.name}</h2>

            <h3>Usuarios que veem este grupo</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Escolha um usuario abaixo para vincula-lo. Ele passara a ver somente os clientes dos
              grupos em que estiver (exceto se tiver &quot;ver todos os grupos&quot;).
            </p>
            {(selected.members || []).length === 0 && (
              <p className="muted">Nenhum usuario neste grupo ainda.</p>
            )}
            <ul style={{ paddingLeft: 18 }}>
              {(selected.members || []).map((m) => (
                <li key={m.user.id} style={{ marginBottom: 8 }}>
                  <strong>{m.user.name}</strong>{" "}
                  <span className="muted">({m.user.email})</span>{" "}
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => removeMember(selected.id, m.user.id)}
                  >
                    Desvincular
                  </button>
                </li>
              ))}
            </ul>
            <div className="form-row" style={{ maxWidth: 420 }}>
              <label>Vincular usuario ao grupo</label>
              <select
                key={selected.id + "-" + (selected.members || []).length}
                defaultValue=""
                disabled={busy}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) addMember(selected.id, v);
                }}
              >
                <option value="">Selecione o usuario...</option>
                {users
                  .filter((u) => !memberIds.has(u.id))
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {u.email}
                    </option>
                  ))}
              </select>
            </div>
            {users.length === 0 && (
              <p className="muted">
                Lista de usuarios vazia. Confirme que sua conta e admin e que existem usuarios
                cadastrados em Usuarios.
              </p>
            )}

            <h3 style={{ marginTop: 24 }}>Clientes neste grupo</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Defina a qual grupo cada cliente pertence.
            </p>
            <div className="stack-gap">
              {clients.map((c) => (
                <div key={c.id} className="entity-card" style={{ padding: 10 }}>
                  <div className="title-row">
                    <strong>{c.displayName}</strong>
                    <select
                      value={c.groupId || ""}
                      onChange={(e) => setClientGroup(c.id, e.target.value || null)}
                    >
                      <option value="">Sem grupo</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
              {clients.length === 0 && <p className="muted">Nenhum cliente no monitor ainda.</p>}
            </div>

            <button
              type="button"
              className="secondary"
              style={{ marginTop: 16 }}
              onClick={() => setSelectedId(null)}
            >
              Fechar painel
            </button>
          </div>
        )}
      </div>
    </RoleGate>
  );
}
