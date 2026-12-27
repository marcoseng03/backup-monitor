"use client";

import { RoleGate } from "@/app/components/role-gate";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  isOwner?: boolean;
  maxLicensesCreate?: number | null;
  seeAllGroups?: boolean;
  groupIds?: string[];
  groups?: { id: string; name: string }[];
};

type RoleOpt = { key: string; name: string };

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("viewer");
  const [maxLicensesCreate, setMaxLicensesCreate] = useState<string>("0");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);
  const [edit, setEdit] = useState<User | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("viewer");
  const [editPassword, setEditPassword] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editQuota, setEditQuota] = useState<string>("");
  const [editSeeAll, setEditSeeAll] = useState(false);
  const [editGroupIds, setEditGroupIds] = useState<string[]>([]);
  const [allGroups, setAllGroups] = useState<{ id: string; name: string }[]>([]);

  const [roles, setRoles] = useState<RoleOpt[]>([
    { key: "viewer", name: "viewer" },
    { key: "operator", name: "operator" },
    { key: "admin", name: "admin" },
  ]);
  const [maxLicenseCreators, setMaxLicenseCreators] = useState(5);
  const [customRoles, setCustomRoles] = useState<any[]>([]);
  const [newRoleKey, setNewRoleKey] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRolePerms, setNewRolePerms] = useState<string[]>(["view"]);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [visible, setVisible] = useState(10);

  const load = useCallback(async () => {
    const res = await fetch("/api/users", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.roles) && data.roles.length) {
        setRoles(data.roles.map((r: any) => ({ key: r.key, name: r.name || r.key })));
      }
      if (data.maxLicenseCreators) setMaxLicenseCreators(Number(data.maxLicenseCreators));
      if (Array.isArray(data.customRoles)) setCustomRoles(data.customRoles);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
    loadSettings();
    fetch("/api/groups", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.groups)) {
          setAllGroups(d.groups.map((g: any) => ({ id: g.id, name: g.name })));
        }
      })
      .catch(() => {});
  }, [load, loadSettings]);

  const sortedUsers = useMemo(() => {
    const list = [...users];
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "email") cmp = a.email.localeCompare(b.email);
      else if (sortBy === "role") cmp = a.role.localeCompare(b.role);
      else if (sortBy === "status") cmp = Number(b.active) - Number(a.active);
      else cmp = a.name.localeCompare(b.name, "pt-BR");
      return cmp * dir;
    });
    return list;
  }, [users, sortBy, sortDir]);

  const shown = sortedUsers.slice(0, visible);

  async function createUser() {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        name,
        password,
        role,
        maxLicensesCreate: maxLicensesCreate === "" ? null : Number(maxLicensesCreate),
      }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Usuario criado" : "Erro",
      message: res.ok
        ? `${email} (${role}). Ja pode entrar com e-mail e senha.`
        : data.error || "Falha",
    });
    if (res.ok) {
      setEmail("");
      setName("");
      setPassword("");
      setRole("viewer");
      setMaxLicensesCreate("0");
      load();
    }
  }

  function openEdit(u: User) {
    setEdit(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditPassword("");
    setEditActive(u.active);
    setEditQuota(u.maxLicensesCreate == null ? "" : String(u.maxLicensesCreate));
    setEditSeeAll(!!u.seeAllGroups);
    setEditGroupIds(u.groupIds || (u.groups || []).map((g) => g.id));

  }

  async function saveEdit() {
    if (!edit) return;
    const body: any = {
      id: edit.id,
      name: editName,
      role: editRole,
      active: editActive,
      maxLicensesCreate: editQuota === "" ? null : Number(editQuota),
      seeAllGroups: editSeeAll,
      groupIds: editGroupIds,

    };
    if (editPassword.trim()) body.password = editPassword.trim();
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Usuario atualizado" : "Erro",
      message: res.ok ? "Dados salvos." : data.error || "Falha",
    });
    if (res.ok) {
      setEdit(null);
      load();
    }
  }

  async function toggleActive(id: string, active: boolean) {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active: !active }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setModal({ title: "Erro", message: data.error || "Falha" });
    load();
  }

  async function removeUser(id: string) {
    if (!confirm("Excluir este usuario?")) return;
    const res = await fetch(`/api/users?id=${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setModal({ title: "Erro", message: data.error || "Falha" });
    load();
  }

  async function saveMaxCreators() {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ maxLicenseCreators }),
    });
    const data = await res.json();
    setModal({
      title: res.ok ? "Salvo" : "Erro",
      message: res.ok
        ? `Limite: ${maxLicenseCreators}`
        : data.error || "Rode prisma db push se SystemSettings nao existir",
    });
    loadSettings();
  }

  async function addCustomRole() {
    const key = newRoleKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!key || !newRoleName.trim()) {
      setModal({ title: "Erro", message: "Informe chave e nome." });
      return;
    }
    if (["admin", "operator", "viewer"].includes(key)) {
      setModal({ title: "Erro", message: "Chave reservada." });
      return;
    }
    const next = [
      ...customRoles.filter((r) => r.key !== key),
      { key, name: newRoleName.trim(), rank: 1, perms: newRolePerms, system: false },
    ];
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customRoles: next }),
    });
    const data = await res.json();
    setModal({ title: res.ok ? "Perfil criado" : "Erro", message: res.ok ? key : data.error || "Falha" });
    if (res.ok) {
      setNewRoleKey("");
      setNewRoleName("");
      setNewRolePerms(["view"]);
      loadSettings();
    }
  }

  async function removeCustomRole(key: string) {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customRoles: customRoles.filter((r) => r.key !== key) }),
    });
    loadSettings();
  }

  return (
    <RoleGate minRole="admin">
      <div>
        <h1>Usuarios</h1>
        <p className="muted">
          Edite dados e senha. Senha forte: 12+ caracteres, maiuscula, numero e simbolo.
        </p>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Novo usuario</h2>
          <div className="form-grid two">
            <div className="form-row">
              <label>Nome</label>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="form-row">
              <label>E-mail</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="form-row">
              <label>Senha forte</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="form-row">
              <label>Perfil</label>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label>Cota de licencas (vazio = ilimitado, 0 = nenhuma)</label>
              <input
                type="number"
                min={0}
                placeholder="Ilimitado se vazio"
                value={maxLicensesCreate}
                onChange={(e) => setMaxLicensesCreate(e.target.value)}
              />
            </div>
          </div>
          <button type="button" onClick={createUser}>
            Criar usuario
          </button>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Lista</h2>
          <div className="list-controls">
            <label className="toolbar-field">
              <span>Ordenar</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="name">Nome</option>
                <option value="email">E-mail</option>
                <option value="role">Perfil</option>
                <option value="status">Ativo</option>
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            >
              {sortDir === "asc" ? "A → Z" : "Z → A"}
            </button>
          </div>
          <div className="stack-gap">
            {shown.map((u) => (
              <div className="entity-card" key={u.id}>
                <div className="title-row">
                  <div>
                    <strong>{u.name}</strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {u.email}
                      {" · cota licencas: "}
                      {u.maxLicensesCreate == null ? "ilimitado" : u.maxLicensesCreate}
                      {u.seeAllGroups
                        ? " · todos os grupos"
                        : u.groups && u.groups.length
                          ? ` · grupos: ${u.groups.map((g) => g.name).join(", ")}`
                          : " · sem grupo"}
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
                      <button type="button" className="secondary" onClick={() => openEdit(u)}>
                        Editar / senha
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => toggleActive(u.id, u.active)}
                      >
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
          {sortedUsers.length > visible && (
            <div className="pager show-more" style={{ marginTop: 12 }}>
              <span className="muted">
                Mostrando {shown.length} de {sortedUsers.length}
              </span>
              <button type="button" className="secondary" onClick={() => setVisible((v) => v + 10)}>
                Mostrar mais
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setVisible(sortedUsers.length)}
              >
                Mostrar todos
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Limite global legado (opcional)</h2>
          <p className="muted">
            Preferivel definir cota por usuario. Este valor global e legado.
          </p>
          <div className="form-row" style={{ maxWidth: 160 }}>
            <label>Maximo</label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxLicenseCreators}
              onChange={(e) => setMaxLicenseCreators(Number(e.target.value) || 5)}
            />
          </div>
          <button type="button" className="secondary" onClick={saveMaxCreators}>
            Salvar limite
          </button>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Perfis personalizados</h2>
          <div className="form-grid two">
            <div className="form-row">
              <label>Chave</label>
              <input
                value={newRoleKey}
                onChange={(e) => setNewRoleKey(e.target.value)}
                placeholder="suporte"
              />
            </div>
            <div className="form-row">
              <label>Nome</label>
              <input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} />
            </div>
          </div>
          <div className="form-row">
            <label>Permissoes</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              {["view", "licenses", "remote", "users", "alerts"].map((p) => (
                <label key={p} className="check-line">
                  <input
                    type="checkbox"
                    checked={newRolePerms.includes(p)}
                    onChange={() =>
                      setNewRolePerms((prev) =>
                        prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                      )
                    }
                  />
                  {p}
                </label>
              ))}
            </div>
          </div>
          <button type="button" onClick={addCustomRole}>
            Criar perfil
          </button>
          {customRoles.length > 0 && (
            <ul style={{ marginTop: 12, paddingLeft: 18 }}>
              {customRoles.map((r) => (
                <li key={r.key} style={{ marginBottom: 8 }}>
                  <strong>{r.name}</strong> ({r.key}) — {(r.perms || []).join(", ")}{" "}
                  <button type="button" className="danger" onClick={() => removeCustomRole(r.key)}>
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {edit && (
          <div className="modal-backdrop" onClick={() => setEdit(null)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h2 style={{ marginTop: 0 }}>Editar usuario</h2>
              <p className="muted">{edit.email}</p>
              <div className="form-row">
                <label>Nome</label>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Perfil</label>
                <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>Nova senha (vazio = manter)</label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                />
              </div>
              <div className="form-row">
                <label>Cota de licencas (vazio = ilimitado)</label>
                <input
                  type="number"
                  min={0}
                  value={editQuota}
                  onChange={(e) => setEditQuota(e.target.value)}
                />
              </div>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                Ativo (pode fazer login)
              </label>
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={editSeeAll}
                  onChange={(e) => setEditSeeAll(e.target.checked)}
                />
                Ver todos os grupos (como o dono)
              </label>
              {!editSeeAll && (
                <div className="form-row">
                  <label>Grupos que este usuario pode ver</label>
                  {allGroups.length === 0 ? (
                    <p className="muted" style={{ fontSize: 13 }}>
                      Nenhum grupo criado. Va em Menu → Grupos.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {allGroups.map((g) => (
                        <label key={g.id} className="check-line">
                          <input
                            type="checkbox"
                            checked={editGroupIds.includes(g.id)}
                            onChange={(e) => {
                              setEditGroupIds((prev) =>
                                e.target.checked
                                  ? [...prev, g.id]
                                  : prev.filter((x) => x !== g.id)
                              );
                            }}
                          />
                          {g.name}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button type="button" onClick={saveEdit}>
                  Salvar
                </button>
                <button type="button" className="secondary" onClick={() => setEdit(null)}>
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {modal && (
          <UiModal
            open
            title={modal.title}
            message={modal.message}
            onlyOk
            onClose={() => setModal(null)}
          />
        )}
      </div>
    </RoleGate>
  );
}
