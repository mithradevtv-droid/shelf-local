"use client";

import { useCallback, useEffect, useState } from "react";

type Backup = { id: number; kind: string; at: string; products: number; sales: number; returns: number };

export function BackupPage() {
  const [list, setList] = useState<Backup[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/backups", { cache: "no-store" });
    const data = await response.json();
    if (response.ok) setList(data.backups);
    else setMessage(data.error);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function send(body: object, done: string) {
    setBusy(true);
    setMessage("Working…");
    try {
      const response = await fetch("/api/backups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      setMessage(response.ok ? done : data.error);
      await load();
      return response.ok;
    } catch {
      setMessage("Network problem. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function restore(backup: Backup) {
    if (!window.confirm("Replace ALL current data with this backup? A safety backup of today is made first.")) return;
    if (await send({ action: "restore", id: backup.id }, "Restored.")) window.location.reload();
  }

  async function upload(file: File) {
    try {
      await send({ action: "upload", data: JSON.parse(await file.text()) }, "File added to the list. Press Restore on it to use it.");
    } catch {
      setMessage("This is not a Shelf backup file.");
    }
  }

  return (
    <section className="dashboard-panel">
      <h2>Backups</h2>
      <p>One is made automatically every month, the first time you open the app. Download a copy now and then and keep it outside the database.</p>
      <p>
        <button type="button" className="button" disabled={busy} onClick={() => void send({ action: "create" }, "Backup made.")}>Back up now</button>
      </p>
      <label className="fld">
        <span>Add a downloaded backup file</span>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />
      </label>
      {message && <p role="status">{message}</p>}
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Date and time</th><th>Type</th><th>Products</th><th>Sales</th><th>Returns</th><th>Actions</th></tr></thead>
          <tbody>
            {list.length ? list.map((b) => (
              <tr key={b.id}>
                <td>{new Date(b.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td>{b.kind}</td><td>{b.products}</td><td>{b.sales}</td><td>{b.returns}</td>
                <td>
                  <button type="button" className="button button-secondary" disabled={busy} onClick={() => void restore(b)}>Restore</button>{" "}
                  <a className="button button-secondary" href={"/api/backups?id=" + b.id}>Download</a>{" "}
                  <button type="button" className="button button-secondary" disabled={busy} onClick={() => { if (window.confirm("Delete this backup?")) void send({ action: "delete", id: b.id }, "Deleted."); }}>Delete</button>
                </td>
              </tr>
            )) : <tr><td colSpan={6}>No backups yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
