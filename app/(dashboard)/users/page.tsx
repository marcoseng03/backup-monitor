"use client";

import { RoleGate } from "@/app/components/role-gate";

import { useCallback, useEffect, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  isOwner?: boolean;
};

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("viewer");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/users", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createUser() {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, name, password, role }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Usuario criado" : "Erro",
      message: res.ok ? `${email} (${role})` : data.error || "Falha",
    });
    if (res.ok) {
      setEmail("");
      setName("");
      setPassword("");
      setRole("viewer");
      load();
    }
  }

  async function setUserRole(id: string, role: string) {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    load();
  }

  async function toggleActive(id: string, active: boolean) {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active: !active }),
    });
    load();
  }

  async function removeUser(id: string) {
    if (!confirm("Excluir este usuario?")) return;
    await fetch(`/api/users?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <RoleGate minRole="admin">
    
    <div>
      <h1>Usuarios e perfis</h1>
      <p className="muted">
        <strong>admin</strong> — tudo · <strong>operator</strong> — monitor, licencas, remoto ·{" "}
        <strong>viewer</strong> — so visualizacao e alertas
      </p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Novo usuario</h2>
        <div className="grid grid-2">
          <div className="form-row">
            <label>Nome</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-row">
            <label>E-mail</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Senha forte</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Perfil</label>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="viewer">viewer</option>
              <option value="operator">operator</option>
              <option value="admin">admin</option>
            </select>
          </div>
        </div>
        <button type="button" onClick={createUser}>
          Criar usuario
        </button>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Lista</h2>
        <div className="stack-gap">
          {users.map((u) => (
            <div className="entity-card" key={u.id}>
              <div className="title-row">
                <div>
                  <strong>{u.name}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {u.email}
                  </div>
                </div>
                <span className={`badge ${u.active ? "ok" : "muted"}`}>
                  {u.active ? u.role : "inativo"}
                </span>
              </div>
              <div className="entity-actions">
                {u.isOwner ? (
                  <span className="badge ok">Dono do sistema (protegido)</span>
                ) : (
                  <>
                    <select
                      value={u.role}
                      onChange={(e) => setUserRole(u.id, e.target.value)}
                      style={{ maxWidth: 140 }}
                    >
                      <option value="viewer">viewer</option>
                      <option value="operator">operator</option>
                      <option value="admin">admin</option>
                    </select>
                    <button type="button" className="secondary" onClick={() => toggleActive(u.id, u.active)}>
                      {u.active ? "Desativar" : "Ativar"}
                    </button>
                    <button type="button" className="danger" onClick={() => removeUser(u.id)}>
                      Excluir
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {modal && (
        <UiModal open title={modal.title} message={modal.message} onlyOk onClose={() => setModal(null)} />
      )}
    </div>
    </RoleGate>
  );
}
