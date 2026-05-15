import { createFileRoute } from "@tanstack/react-router";
import React, { useEffect, useState } from "react";

export const Route = createFileRoute("/super-admin")({ component: SuperAdmin });

function SuperAdmin() {
  const [key, setKey] = useState("");
  const [todos, setTodos] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const headers = { "x-super-admin-key": key };

  useEffect(() => { if (key) fetchTodos(); }, [key]);

  async function fetchTodos() {
    setLoading(true);
    try {
      const r = await fetch('/super-admin/todos', { headers });
      if (!r.ok) throw new Error(await r.text());
      const data = await r.json();
      setTodos(data || []);
    } catch (err) {
      console.error(err);
      setTodos([]);
    } finally { setLoading(false); }
  }

  async function addTodo() {
    if (!title.trim()) return;
    setLoading(true);
    try {
      const r = await fetch('/super-admin/todos', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ title }) });
      if (!r.ok) throw new Error(await r.text());
      const t = await r.json();
      setTodos((p) => [t, ...p]);
      setTitle("");
    } catch (err) { console.error(err); } finally { setLoading(false); }
  }

  async function toggleTodo(id: string, completed: boolean) {
    try {
      await fetch('/super-admin/todos', { method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ id, completed: !completed }) });
      setTodos((p) => p.map((t) => t.id === id ? { ...t, completed: !completed } : t));
    } catch (err) { console.error(err); }
  }

  async function deleteTodo(id: string) {
    try {
      await fetch('/super-admin/todos', { method: 'DELETE', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ id }) });
      setTodos((p) => p.filter((t) => t.id !== id));
    } catch (err) { console.error(err); }
  }

  async function downloadBackup() {
    setBackupMessage(null);
    setBackupLoading(true);
    try {
      const r = await fetch('/super-admin/backup', { headers });
      if (!r.ok) throw new Error(await r.text());
      const blob = await r.blob();
      const disposition = r.headers.get('content-disposition') ?? '';
      const filenameMatch = disposition.match(/filename="(.+)"/);
      const filename = filenameMatch?.[1] ?? `gym-backup-${Date.now()}.json`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBackupMessage('Backup downloaded successfully. Save the file in a secure place such as Google Drive or Gmail attachments.');
    } catch (err: any) {
      setBackupMessage('Error downloading backup: ' + String(err?.message ?? err));
    } finally {
      setBackupLoading(false);
    }
  }

  function handleRestoreFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setRestoreFile(file);
    setRestoreMessage(null);
  }

  async function restoreBackup() {
    if (!restoreFile) return;
    setRestoreMessage(null);
    setRestoreLoading(true);
    try {
      const text = await restoreFile.text();
      const payload = JSON.parse(text);
      const r = await fetch('/super-admin/restore', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error(await r.text());
      const result = await r.json();
      setRestoreMessage('Restore completed: ' + JSON.stringify(result));
    } catch (err: any) {
      setRestoreMessage('Error restoring backup: ' + String(err?.message ?? err));
    } finally {
      setRestoreLoading(false);
    }
  }

  function openEmailBackupTemplate() {
    const subject = encodeURIComponent('Gym System Backup File');
    const body = encodeURIComponent(
      'A new database backup has been created. Please attach the exported JSON backup file to this email and send it to your secure backup address or save it in Google Drive.',
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  return (
    <div style={{ padding:24 }}>
      <h2 style={{ fontSize:20, marginBottom:8 }}>Super Admin</h2>
      <p style={{ marginBottom:12 }}>Developer-only tools. Enter your Super Admin Key to manage data and reset client admin passwords.</p>

      <div style={{ display:'flex', gap:8, marginBottom:14 }}>
        <input placeholder="SUPER_ADMIN_KEY" value={key} onChange={(e) => setKey(e.target.value)} style={{ padding:8, flex:1 }} />
        <button onClick={fetchTodos} disabled={!key} style={{ padding:'8px 12px' }}>Load Todos</button>
      </div>

      <div style={{ marginBottom:20 }}>
        <input placeholder="New task title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding:8, width:'60%', marginRight:8 }} />
        <button onClick={addTodo} disabled={!title.trim() || !key}>Add</button>
      </div>

      <div>
        {loading && <div>Loading...</div>}
        {!loading && todos.length === 0 && <div>No tasks.</div>}
        <ul style={{ listStyle:'none', padding:0, maxWidth:800 }}>
          {todos.map((t) => (
            <li key={t.id} style={{ display:'flex', alignItems:'center', gap:10, padding:10, borderBottom:'1px solid #eee' }}>
              <input type="checkbox" checked={t.completed} onChange={() => toggleTodo(t.id, t.completed)} />
              <div style={{ flex:1 }}>{t.title}</div>
              <button onClick={() => deleteTodo(t.id)} style={{ padding:'6px 10px' }}>Delete</button>
            </li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop:24, padding:16, border:'1px solid #ddd', borderRadius:10, maxWidth:800, background:'#fafafa' }}>
        <h3 style={{ marginTop:0, fontSize:18 }}>Database Backup & Restore</h3>
        <p style={{ margin:'8px 0 16px' }}>
          Export a full JSON backup of the app tables and authentication metadata. Save the JSON securely to Google Drive, Gmail, or another backup location.
        </p>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', marginBottom:12 }}>
          <button onClick={downloadBackup} disabled={!key || backupLoading} style={{ padding:'8px 12px' }}>
            {backupLoading ? 'Exporting...' : 'Download Backup'}
          </button>
          <button onClick={openEmailBackupTemplate} disabled={!key} style={{ padding:'8px 12px' }}>
            Create Email Backup Template
          </button>
        </div>
        {backupMessage && <div style={{ marginBottom:12 }}>{backupMessage}</div>}

        <div style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center' }}>
          <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
            Select backup JSON file to restore:
            <input type="file" accept="application/json,.json" onChange={handleRestoreFileChange} />
          </label>
          <button onClick={restoreBackup} disabled={!key || !restoreFile || restoreLoading} style={{ padding:'8px 12px' }}>
            {restoreLoading ? 'Restoring...' : 'Restore Backup'}
          </button>
        </div>
        {restoreFile && <div style={{ marginTop:8 }}>Selected file: {restoreFile.name}</div>}
        {restoreMessage && <div style={{ marginTop:8 }}>{restoreMessage}</div>}
      </div>

      <hr style={{ margin:'24px 0' }} />

      <PasswordResetSection keyHeader={key} setKey={setKey} />
    </div>
  );
}

function PasswordResetSection({ keyHeader, setKey }: { keyHeader: string; setKey: (k: string) => void }) {
  const [email, setEmail] = useState("");
  const [userId, setUserId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function resetPassword() {
    setMsg(null);
    try {
      const r = await fetch('/super-admin/reset-password', { method: 'POST', headers: { 'content-type': 'application/json', 'x-super-admin-key': keyHeader }, body: JSON.stringify({ userId: userId || undefined, email: email || undefined, newPassword }) });
      const txt = await r.text();
      if (!r.ok) throw new Error(txt);
      setMsg('Password reset successful');
      setEmail(''); setUserId(''); setNewPassword('');
    } catch (err: any) { setMsg('Error: ' + String(err?.message ?? err)); }
  }

  return (
    <div>
      <h3 style={{ fontSize:16 }}>Reset Client Admin Password</h3>
      <div style={{ display:'flex', gap:8, marginTop:8, marginBottom:8 }}>
        <input placeholder="user id (optional)" value={userId} onChange={(e) => setUserId(e.target.value)} style={{ padding:8, flex:1 }} />
        <input placeholder="email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} style={{ padding:8, flex:1 }} />
      </div>
      <div style={{ display:'flex', gap:8, marginBottom:8 }}>
        <input placeholder="new password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ padding:8, flex:1 }} />
        <button onClick={resetPassword} style={{ padding:'8px 12px' }}>Reset</button>
      </div>
      {msg && <div style={{ marginTop:8 }}>{msg}</div>}
    </div>
  );
}
