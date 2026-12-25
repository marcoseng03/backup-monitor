"use client";

import { RoleGate } from "@/app/components/role-gate";
import { useCallback, useEffect, useState } from "react";

type Member = { user: { id: string; name: string; email: string } };
type Group = {
  id: string;
  name: string;
  description?: string | null;
  color?: string | null;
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
  const [selected, setSelected] = useState<Group | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/groups", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setGroups(data.groups || []);
      setCanManage(!!data.canManage);
    }
  }, []);

  const loadUsersClients = useCallback(async () => {
    if (!canManage) return;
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
  }, [canManage]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadUsersClients();
  }, [loadUsersClients]);

  async function createGroup() {
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    const data = await res.json();
    setMsg(res.ok ? "Grupo criado" : data.error || "Erro");
    if (res.ok) {
      setName("");
      setDescription("");
      load();
    }
  }

  async function removeGroup(id: string) {
    if (!confirm("Excluir grupo? Clientes ficam sem grupo.")) return;
    await fetch(`/api/groups?id=${id}`, { method: "DELETE" });
    if (selected?.id === id) setSelected(null);
    load();
  }

  async function addMember(groupId: string, userId: string) {
    await fetch("/api/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: groupId, addMemberUserId: userId }),
    });
    load();
  }

  async function removeMember(groupId: string, userId: string) {
    await fetch("/api/groups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: groupId, removeMemberUserId: userId }),
    });
    load();
  }

  async function setClientGroup(clientId: string, groupId: string | null) {
    if (!groupId) {
      // unassign: need any group patch - use clear via update on first group workaround
      // send setClient with groupId null using selected or a dummy
      const gid = selected?.id || groups[0]?.id;
      if (!gid) return;
      await fetch("/api/groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: gid, setClientId: clientId, groupId: null }),
      });
    } else {
      await fetch("/api/groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: groupId, setClientId: clientId }),
      });
    }
    loadUsersClients();
    load();
  }

  return (
    <RoleGate minRole="viewer">
      <div>
        <header className="page-hero">
          <div className="page-hero-text">
            <h1>Grupos</h1>
            <p className="muted">
              Separe clientes por empresa ou carteira. Usuarios membros de um grupo so veem esses
              clientes. O dono do sistema ve todos.
            </p>
          </div>
        </header>

        {msg && <div className="alert ok">{msg}</div>}

        {canManage && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Novo grupo</h2>
            <div className="form-grid two">
              <div className="form-row">
                <label>Nome</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Empresa X" />
              </div>
              <div className="form-row">
                <label>Descricao</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
            <button type="button" onClick={createGroup}>
              Criar grupo
            </button>
          </div>
        )}

        <div className="stack-gap">
          {groups.map((g) => (
            <div className="entity-card" key={g.id}>
              <div className="title-row">
                <div>
                  <strong>{g.name}</strong>
                  {g.description && (
                    <div className="muted" style={{ fontSize: 13 }}>
                      {g.description}
                    </div>
                  )}
                </div>
                <span className="badge muted">
                  {g._count?.clients ?? 0} clientes · {g._count?.members ?? 0} usuarios
                </span>
              </div>
              {canManage && (
                <div className="entity-actions">
                  <button type="button" className="secondary" onClick={() => setSelected(g)}>
                    Gerenciar
                  </button>
                  <button type="button" className="danger" onClick={() => removeGroup(g.id)}>
                    Excluir
                  </button>
                </div>
              )}
              {!canManage && g.members && g.members.length > 0 && (
                <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
                  Membros: {g.members.map((m) => m.user.name).join(", ")}
                </p>
              )}
            </div>
          ))}
          {groups.length === 0 && (
            <div className="card muted">Nenhum grupo ainda. Crie um para organizar clientes.</div>
          )}
        </div>

        {selected && canManage && (
          <div className="card" style={{ marginTop: 16 }}>
            <h2 style={{ marginTop: 0 }}>Gerenciar: {selected.name}</h2>
            <h3>Usuarios do grupo</h3>
            <ul style={{ paddingLeft: 18 }}>
              {(selected.members || []).map((m) => (
                <li key={m.user.id}>
                  {m.user.name} ({m.user.email}){" "}
                  <button
                    type="button"
                    className="danger"
                    onClick={() => removeMember(selected.id, m.user.id)}
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
            <div className="form-row">
              <label>Adicionar usuario</label>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addMember(selected.id, e.target.value);
                    e.target.value = "";
                  }
                }}
              >
                <option value="">Selecione...</option>
                {users
                  .filter((u) => !(selected.members || []).some((m) => m.user.id === u.id))
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
              </select>
            </div>

            <h3>Clientes neste grupo</h3>
            <div className="stack-gap">
              {clients.map((c) => (
                <div
                  key={c.id}
                  className="entity-card"
                  style={{
                    opacity: c.groupId === selected.id || !c.groupId ? 1 : 0.55,
                    padding: 10,
                  }}
                >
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
            </div>
            <button type="button" className="secondary" style={{ marginTop: 12 }} onClick={() => setSelected(null)}>
              Fechar
            </button>
          </div>
        )}
      </div>
    </RoleGate>
  );
}
