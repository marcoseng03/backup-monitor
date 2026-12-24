"use client";

import { RoleGate } from "@/app/components/role-gate";

import { useCallback, useEffect, useMemo, useState } from "react";
import { UiModal } from "@/app/components/ui-modal";

type ClientRow = {
  id: string;
  displayName: string;
  online: boolean;
  destination?: string | null;
  retention?: number | null;
  sourcesCount: number;
  databasesCount: number;
  config?: any;
  configJson?: string | null;
};

type DbRow = {
  type: string;
  name: string;
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  tool_path: string;
};

const TABS = [
  { id: "cliente", label: "Cliente" },
  { id: "modelos", label: "Modelos" },
  { id: "origens", label: "Origens" },
  { id: "destino", label: "Destino" },
  { id: "bancos", label: "Bancos" },
  { id: "retencao", label: "Retencao" },
  { id: "agendamento", label: "Agendamento" },
  { id: "monitor", label: "Painel web" },
  { id: "acoes", label: "Acoes" },
] as const;

const emptyDb = (): DbRow => ({
  type: "mysql",
  name: "",
  host: "localhost",
  port: "3306",
  user: "root",
  password: "",
  database: "",
  tool_path: "",
});

export default function RemoteConfigPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("cliente");
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [presets, setPresets] = useState<any[]>([]);
  const [copyFrom, setCopyFrom] = useState("");
  const [presetName, setPresetName] = useState("");


  // Origens
  const [sourcesText, setSourcesText] = useState("");

  // Destino
  const [destination, setDestination] = useState("");
  const [destinationType, setDestinationType] = useState("local");
  const [rclonePath, setRclonePath] = useState("rclone");
  const [rcloneRemote, setRcloneRemote] = useState("");
  const [rcloneRemotePath, setRcloneRemotePath] = useState("Backups");
  const [keepLocal, setKeepLocal] = useState(true);

  // Bancos
  const [databases, setDatabases] = useState<DbRow[]>([]);

  // Retencao
  const [retentionFiles, setRetentionFiles] = useState("7");
  const [retentionDb, setRetentionDb] = useState("7");
  const [verifyBackup, setVerifyBackup] = useState(true);
  const [backupMode, setBackupMode] = useState("full");

  // Agendamento arquivos
  const [filesFreq, setFilesFreq] = useState("daily");
  const [filesHour, setFilesHour] = useState("2");
  const [filesMin, setFilesMin] = useState("0");
  const [filesEvery, setFilesEvery] = useState("1");
  // Agendamento bancos
  const [dbFreq, setDbFreq] = useState("daily");
  const [dbHour, setDbHour] = useState("3");
  const [dbMin, setDbMin] = useState("0");
  const [dbEvery, setDbEvery] = useState("1");
  const [applySchedule, setApplySchedule] = useState(true);

  // Monitor
  const [monitorUrl, setMonitorUrl] = useState("https://backup-monitor-three.vercel.app");
  const [clientName, setClientName] = useState("");
  const [monitorEnabled, setMonitorEnabled] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/clients", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setClients(data.clients || []);
    }
    const pr = await fetch("/api/presets", { cache: "no-store" });
    if (pr.ok) {
      const data = await pr.json();
      setPresets(data.presets || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const current = useMemo(
    () => clients.find((c) => c.id === selected) || null,
    [clients, selected]
  );

  function applyConfigObject(cfg: any) {
    if (!cfg || typeof cfg !== "object") return;
    if (cfg.destination) setDestination(String(cfg.destination));
    if (cfg.destination_type) setDestinationType(String(cfg.destination_type));
    if (Array.isArray(cfg.sources)) setSourcesText(cfg.sources.join("\n"));
    if (Array.isArray(cfg.databases)) {
      setDatabases(
        cfg.databases.map((d: any) => ({
          type: d.type || "mysql",
          name: d.name || d.database || "",
          host: d.host || "localhost",
          port: String(d.port || ""),
          user: d.user || "",
          password: d.password || "",
          database: d.database || d.name || "",
          tool_path: d.tool_path || "",
        }))
      );
    }
    if (cfg.retention_files_days != null) setRetentionFiles(String(cfg.retention_files_days));
    if (cfg.retention_databases_days != null) setRetentionDb(String(cfg.retention_databases_days));
    if (cfg.verify_backup != null) setVerifyBackup(!!cfg.verify_backup);
    if (cfg.backup_mode) setBackupMode(String(cfg.backup_mode));
    const cloud = cfg.cloud || {};
    if (cloud.rclone_path) setRclonePath(cloud.rclone_path);
    if (cloud.remote != null) setRcloneRemote(cloud.remote);
    if (cloud.remote_path) setRcloneRemotePath(cloud.remote_path);
    if (cloud.keep_local_copy != null) setKeepLocal(!!cloud.keep_local_copy);
    const sf = cfg.schedule_files || {};
    if (sf.frequency) setFilesFreq(sf.frequency);
    if (sf.hour != null) setFilesHour(String(sf.hour));
    if (sf.minute != null) setFilesMin(String(sf.minute));
    if (sf.every_hours != null) setFilesEvery(String(sf.every_hours));
    const sd = cfg.schedule_databases || {};
    if (sd.frequency) setDbFreq(sd.frequency);
    if (sd.hour != null) setDbHour(String(sd.hour));
    if (sd.minute != null) setDbMin(String(sd.minute));
    if (sd.every_hours != null) setDbEvery(String(sd.every_hours));
    if (cfg.apply_windows_schedule != null) setApplySchedule(!!cfg.apply_windows_schedule);
    const mon = cfg.monitor || {};
    if (mon.url) setMonitorUrl(mon.url);
    if (mon.client_name) setClientName(mon.client_name);
    if (mon.enabled != null) setMonitorEnabled(!!mon.enabled);
  }

  function fillFromClient(c: ClientRow | null) {
    if (!c) return;
    let cfg: any = c.config || null;
    if (!cfg && c.configJson) {
      try {
        cfg = JSON.parse(c.configJson);
      } catch {
        cfg = null;
      }
    }
    setClientName(c.displayName || "");
    setDestination(c.destination || cfg?.destination || "");
    setDestinationType(cfg?.destination_type || "local");
    const sources = cfg?.sources || [];
    setSourcesText(Array.isArray(sources) ? sources.join("\n") : "");
    const dbs = cfg?.databases || [];
    if (Array.isArray(dbs) && dbs.length) {
      setDatabases(
        dbs.map((d: any) => ({
          type: d.type || "mysql",
          name: d.name || d.database || "",
          host: d.host || "localhost",
          port: String(d.port || "3306"),
          user: d.user || d.username || "",
          password: d.password || "",
          database: d.database || d.name || "",
          tool_path: d.tool_path || d.mysqldump_path || d.tool || "",
        }))
      );
    } else {
      setDatabases([]);
    }
    setRetentionFiles(String(cfg?.retention_files_days ?? c.retention ?? 7));
    setRetentionDb(String(cfg?.retention_databases_days ?? c.retention ?? 7));
    setVerifyBackup(cfg?.verify_backup !== false);
    const cloud = cfg?.cloud || {};
    setRclonePath(cloud.rclone_path || "rclone");
    setRcloneRemote(cloud.remote || "");
    setRcloneRemotePath(cloud.remote_path || "Backups");
    setKeepLocal(cloud.keep_local_copy !== false);
    const sf = cfg?.schedule_files || cfg?.schedule || {};
    setFilesFreq(sf.frequency || "daily");
    setFilesHour(String(sf.hour ?? 2));
    setFilesMin(String(sf.minute ?? 0));
    setFilesEvery(String(sf.every_hours ?? 1));
    const sd = cfg?.schedule_databases || {};
    setDbFreq(sd.frequency || "daily");
    setDbHour(String(sd.hour ?? 3));
    setDbMin(String(sd.minute ?? 0));
    setDbEvery(String(sd.every_hours ?? 1));
    const mon = cfg?.monitor || {};
    if (mon.url) setMonitorUrl(mon.url);
    if (mon.client_name) setClientName(mon.client_name);
    if (mon.enabled != null) setMonitorEnabled(!!mon.enabled);
  }

  useEffect(() => {
    if (current) fillFromClient(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  function buildPayload() {
    const sources = sourcesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      sources,
      destination: destination.trim() || undefined,
      destination_type: destinationType,
      cloud: {
        rclone_path: rclonePath.trim() || "rclone",
        remote: rcloneRemote.trim(),
        remote_path: rcloneRemotePath.trim() || "Backups",
        keep_local_copy: keepLocal,
      },
      databases: databases.map((d) => ({
        type: d.type,
        name: d.name || d.database,
        host: d.host,
        port: d.port ? Number(d.port) : undefined,
        user: d.user,
        password: d.password,
        database: d.database || d.name,
        tool_path: d.tool_path,
      })),
      retention_files_days: Number(retentionFiles) || 7,
      retention_databases_days: Number(retentionDb) || 7,
      verify_backup: verifyBackup,
      backup_mode: backupMode,
      schedule_files: {
        enabled: true,
        frequency: filesFreq,
        hour: Number(filesHour) || 0,
        minute: Number(filesMin) || 0,
        every_hours: Number(filesEvery) || 1,
        active: true,
      },
      schedule_databases: {
        enabled: true,
        frequency: dbFreq,
        hour: Number(dbHour) || 0,
        minute: Number(dbMin) || 0,
        every_hours: Number(dbEvery) || 1,
        active: true,
      },
      apply_windows_schedule: applySchedule,
      monitor: {
        url: monitorUrl.trim(),
        client_name: clientName.trim(),
        enabled: monitorEnabled,
      },
      monitor_client_name: clientName.trim(),
    };
  }

  async function sendConfig() {
    if (!selected) {
      setModal({ title: "Selecione", message: "Escolha um cliente." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${selected}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: "apply_config", data: buildPayload() }),
      });
      const data = await res.json();
      setModal({
        title: res.ok ? "Config enviada" : "Erro",
        message:
          data.message ||
          data.error ||
          "O app aplicara no proximo heartbeat (~1 min se estiver online).",
      });
    } catch {
      setModal({ title: "Erro", message: "Falha de conexao" });
    } finally {
      setBusy(false);
    }
  }

  async function sendBackup(type: string) {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/clients/${selected}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: "run_backup", data: { backup_type: type } }),
      });
      const data = await res.json();
      setModal({
        title: res.ok ? "Backup solicitado" : "Erro",
        message: data.message || data.error || "",
      });
    } finally {
      setBusy(false);
    }
  }

  function updateDb(i: number, patch: Partial<DbRow>) {
    setDatabases((prev) => prev.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));
  }

  return (
    <RoleGate minRole="operator">
    
    <div>
      <h1>Configuracao remota</h1>
      <p className="muted">
        Espelho das telas do aplicativo desktop. Selecione o cliente e use as guias. O app precisa
        estar <strong>App online</strong> para receber.
      </p>

      <div className="card">
        <div className="form-row">
          <label>Cliente</label>
          <select
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setTab("origens");
            }}
          >
            <option value="">— selecione —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName} {c.online ? "(online)" : "(offline)"}
              </option>
            ))}
          </select>
        </div>
        {current && (
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
            Destino reportado: {current.destination || "—"} · origens {current.sourcesCount} · bancos{" "}
            {current.databasesCount}
          </p>
        )}
      </div>

      <div className="remote-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "remote-tab active" : "remote-tab"}
            onClick={() => setTab(t.id)}
            disabled={t.id !== "cliente" && t.id !== "modelos" && !selected}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "cliente" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Cliente</h2>
          <p className="muted">
            Fluxo recomendado para cliente novo: instalar o app → abrir como Administrador → ativar
            licenca. O restante (origens, destino, bancos, agenda) pode ser feito 100% por aqui.
          </p>
          <p>
            Status:{" "}
            {current ? (
              <span className={`badge ${current.online ? "ok" : "muted"}`}>
                {current.online ? "App online" : "App offline"}
              </span>
            ) : (
              "—"
            )}
          </p>
          <div className="form-row" style={{ marginTop: 16 }}>
            <label>Copiar configuracao de outro cliente</label>
            <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">— origem —</option>
              {clients
                .filter((c) => c.id !== selected)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
            </select>
          </div>
          <button
            type="button"
            className="secondary"
            disabled={!copyFrom || !selected}
            onClick={() => {
              const src = clients.find((c) => c.id === copyFrom);
              if (!src) return;
              fillFromClient(src);
              let cfg = src.config;
              if (!cfg && src.configJson) {
                try {
                  cfg = JSON.parse(src.configJson);
                } catch {
                  cfg = null;
                }
              }
              if (cfg) applyConfigObject(cfg);
              setModal({
                title: "Copiado",
                message:
                  "Configuracao carregada do cliente selecionado. Revise as guias e clique em Aplicar no cliente de destino.",
              });
            }}
          >
            Copiar para o formulario
          </button>
        </div>
      )}

      {tab === "modelos" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Modelos / padroes</h2>
          <p className="muted">
            Carregue um padrao (MySQL, SQL Server, Oracle, Firebird, PostgreSQL), ajuste e aplique no
            cliente. Ou salve a configuracao atual do formulario como novo modelo.
          </p>
          <div className="stack-gap">
            {presets.map((p) => (
              <div className="entity-card" key={p.id}>
                <div className="title-row">
                  <div>
                    <strong>{p.name}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {p.kind} {p.description ? `· ${p.description}` : ""}
                    </div>
                  </div>
                  <span className="badge muted">{p.kind}</span>
                </div>
                <div className="entity-actions">
                  <button
                    type="button"
                    onClick={() => {
                      applyConfigObject(p.config);
                      setModal({
                        title: "Modelo carregado",
                        message: `"${p.name}" no formulario. Ajuste senhas/caminhos e aplique no cliente.`,
                      });
                      setTab("bancos");
                    }}
                  >
                    Usar modelo
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={async () => {
                      if (!confirm(`Excluir modelo "${p.name}"?`)) return;
                      await fetch(`/api/presets?id=${p.id}`, { method: "DELETE" });
                      load();
                    }}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
          <hr style={{ borderColor: "var(--border)", margin: "20px 0" }} />
          <h3>Salvar formulario atual como modelo</h3>
          <div className="form-row">
            <label>Nome do modelo</label>
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Ex: Cliente padrao Neokoros MySQL"
            />
          </div>
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              if (!presetName.trim()) {
                setModal({ title: "Nome", message: "Informe um nome para o modelo." });
                return;
              }
              const res = await fetch("/api/presets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: presetName.trim(),
                  kind: "general",
                  description: "Salvo a partir do formulario Remoto",
                  config: buildPayload(),
                }),
              });
              const data = await res.json();
              setModal({
                title: res.ok ? "Modelo salvo" : "Erro",
                message: res.ok ? "Modelo disponivel na lista." : data.error || "Falha",
              });
              if (res.ok) {
                setPresetName("");
                load();
              }
            }}
          >
            Salvar como modelo
          </button>
        </div>
      )}

      {tab === "origens" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Origens de arquivos</h2>
          <p className="muted">Um caminho por linha (pastas ou arquivos no PC do cliente).</p>
          <textarea
            rows={8}
            value={sourcesText}
            onChange={(e) => setSourcesText(e.target.value)}
            placeholder={"D:\\DADOS\\fotos\nD:\\INSTALACOES\\app\\config"}
          />
        </div>
      )}

      {tab === "destino" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Destino</h2>
          <div className="form-row">
            <label>Tipo</label>
            <select value={destinationType} onChange={(e) => setDestinationType(e.target.value)}>
              <option value="local">local (pasta / HD)</option>
              <option value="rclone">rclone (nuvem)</option>
            </select>
          </div>
          <div className="form-row">
            <label>Pasta local / HD no PC do cliente</label>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="D:\BACKUPS"
            />
          </div>
          {destinationType === "rclone" && (
            <>
              <div className="form-row">
                <label>Caminho rclone</label>
                <input value={rclonePath} onChange={(e) => setRclonePath(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Remote</label>
                <input value={rcloneRemote} onChange={(e) => setRcloneRemote(e.target.value)} />
              </div>
              <div className="form-row">
                <label>Pasta no remote</label>
                <input
                  value={rcloneRemotePath}
                  onChange={(e) => setRcloneRemotePath(e.target.value)}
                />
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={keepLocal}
                  onChange={(e) => setKeepLocal(e.target.checked)}
                />{" "}
                Manter copia local
              </label>
            </>
          )}
        </div>
      )}

      {tab === "bancos" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Bancos de dados</h2>
          <p className="muted">
            Varios bancos no mesmo job. Caminhos de ferramentas (mysqldump, etc.) sao no PC do
            cliente.
          </p>
          {databases.map((d, i) => (
            <div className="entity-card" key={i}>
              <div className="grid grid-2">
                <div className="form-row">
                  <label>Tipo</label>
                  <select value={d.type} onChange={(e) => updateDb(i, { type: e.target.value })}>
                    <option value="mysql">MySQL</option>
                    <option value="postgres">PostgreSQL</option>
                    <option value="mssql">SQL Server</option>
                    <option value="firebird">Firebird</option>
                    <option value="oracle">Oracle</option>
                  </select>
                </div>
                <div className="form-row">
                  <label>Nome / identificacao</label>
                  <input value={d.name} onChange={(e) => updateDb(i, { name: e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Host</label>
                  <input value={d.host} onChange={(e) => updateDb(i, { host: e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Porta</label>
                  <input value={d.port} onChange={(e) => updateDb(i, { port: e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Usuario</label>
                  <input value={d.user} onChange={(e) => updateDb(i, { user: e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Senha</label>
                  <input
                    type="password"
                    value={d.password}
                    onChange={(e) => updateDb(i, { password: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Database</label>
                  <input
                    value={d.database}
                    onChange={(e) => updateDb(i, { database: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Caminho da ferramenta</label>
                  <input
                    value={d.tool_path}
                    onChange={(e) => updateDb(i, { tool_path: e.target.value })}
                    placeholder="C:\Program Files\MySQL\...\mysqldump.exe"
                  />
                </div>
              </div>
              <button
                type="button"
                className="danger"
                style={{ marginTop: 8 }}
                onClick={() => setDatabases((prev) => prev.filter((_, idx) => idx !== i))}
              >
                Remover banco
              </button>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => setDatabases((p) => [...p, emptyDb()])}>
            Adicionar banco
          </button>
        </div>
      )}

      {tab === "retencao" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Retencao</h2>
          <div className="grid grid-2">
            <div className="form-row">
              <label>Arquivos (Backup_Files_*)</label>
              <input value={retentionFiles} onChange={(e) => setRetentionFiles(e.target.value)} />
            </div>
            <div className="form-row">
              <label>Bancos (Backup_DB_*)</label>
              <input value={retentionDb} onChange={(e) => setRetentionDb(e.target.value)} />
            </div>
          </div>
          <label>
            <input
              type="checkbox"
              checked={verifyBackup}
              onChange={(e) => setVerifyBackup(e.target.checked)}
            />{" "}
            Verificar integridade do ZIP apos o backup
          </label>
          <div className="form-row" style={{ marginTop: 12 }}>
            <label>Modo de backup de arquivos</label>
            <select value={backupMode} onChange={(e) => setBackupMode(e.target.value)}>
              <option value="full">full (completo)</option>
              <option value="incremental">incremental (so novos/alterados)</option>
            </select>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            Incremental usa a data do ultimo backup de arquivos bem-sucedido. Bancos continuam
            sempre completos no job de bancos.
          </p>
        </div>
      )}

      {tab === "agendamento" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Agendamento</h2>
          <p className="muted">
            Horarios independentes. Se um ainda estiver rodando, o outro espera (trava no desktop).
          </p>
          <h3>Arquivos</h3>
          <div className="grid grid-2">
            <div className="form-row">
              <label>Frequencia</label>
              <select value={filesFreq} onChange={(e) => setFilesFreq(e.target.value)}>
                <option value="daily">daily</option>
                <option value="weekly">weekly</option>
                <option value="monthly">monthly</option>
                <option value="hourly">hourly</option>
              </select>
            </div>
            <div className="form-row">
              <label>Hora : Minuto</label>
              <div className="row-wrap">
                <input style={{ width: 70 }} value={filesHour} onChange={(e) => setFilesHour(e.target.value)} />
                <span>:</span>
                <input style={{ width: 70 }} value={filesMin} onChange={(e) => setFilesMin(e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <label>A cada X horas (hourly)</label>
              <input value={filesEvery} onChange={(e) => setFilesEvery(e.target.value)} />
            </div>
          </div>
          <h3>Bancos</h3>
          <div className="grid grid-2">
            <div className="form-row">
              <label>Frequencia</label>
              <select value={dbFreq} onChange={(e) => setDbFreq(e.target.value)}>
                <option value="daily">daily</option>
                <option value="weekly">weekly</option>
                <option value="monthly">monthly</option>
                <option value="hourly">hourly</option>
              </select>
            </div>
            <div className="form-row">
              <label>Hora : Minuto</label>
              <div className="row-wrap">
                <input style={{ width: 70 }} value={dbHour} onChange={(e) => setDbHour(e.target.value)} />
                <span>:</span>
                <input style={{ width: 70 }} value={dbMin} onChange={(e) => setDbMin(e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <label>A cada X horas (hourly)</label>
              <input value={dbEvery} onChange={(e) => setDbEvery(e.target.value)} />
            </div>
          </div>
          <label style={{ display: "block", marginTop: 12 }}>
            <input
              type="checkbox"
              checked={applySchedule}
              onChange={(e) => setApplySchedule(e.target.checked)}
            />{" "}
            Recriar tarefas no Agendador do Windows ao aplicar
          </label>
        </div>
      )}

      {tab === "monitor" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Painel web (no cliente)</h2>
          <div className="form-row">
            <label>URL do painel</label>
            <input value={monitorUrl} onChange={(e) => setMonitorUrl(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Nome do cliente</label>
            <input value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </div>
          <label>
            <input
              type="checkbox"
              checked={monitorEnabled}
              onChange={(e) => setMonitorEnabled(e.target.checked)}
            />{" "}
            Monitoramento habilitado
          </label>
        </div>
      )}

      {tab === "acoes" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Acoes remotas</h2>
          <div className="entity-actions">
            <button type="button" onClick={() => sendBackup("files")} disabled={!selected || busy}>
              Backup arquivos agora
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => sendBackup("databases")}
              disabled={!selected || busy}
            >
              Backup bancos agora
            </button>
            <button type="button" onClick={() => sendBackup("all")} disabled={!selected || busy}>
              Backup completo agora
            </button>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            Comandos ficam pendentes ate o proximo heartbeat do app (~1 min).
          </p>
        </div>
      )}

      <div className="card" style={{ position: "sticky", bottom: 8 }}>
        <div className="entity-actions">
          <button type="button" onClick={sendConfig} disabled={!selected || busy}>
            {busy ? "Enviando..." : "Aplicar configuracao no cliente"}
          </button>
          <button type="button" className="secondary" onClick={load}>
            Atualizar lista
          </button>
        </div>
        <p className="muted" style={{ fontSize: 12, marginBottom: 0, marginTop: 8 }}>
          Envia todas as guias de uma vez. Caminhos e senhas sao aplicados no PC remoto.
        </p>
      </div>

      {modal && (
        <UiModal open title={modal.title} message={modal.message} onlyOk onClose={() => setModal(null)} />
      )}
    </div>
    </RoleGate>
  );
}
