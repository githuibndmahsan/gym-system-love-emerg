import "./lib/error-capture";
import { supabaseAdmin } from "./integrations/supabase/client.server";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return brandedErrorResponse();
}

function jsonError(message: string, status = 500) {
  return new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });
}

function verifySuperAdminKey(request: Request) {
  const key = request.headers.get("x-super-admin-key") ?? "";
  if (key !== process.env.SUPER_ADMIN_KEY) {
    return jsonError("Unauthorized", 401);
  }
  return null;
}

async function fetchAllAuthUsers() {
  const users: unknown[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const list = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if ((list as any).error) {
      throw new Error((list as any).error.message ?? "Failed to list auth users");
    }
    const current = (list.data as any)?.users ?? [];
    users.push(...current);
    if (current.length < perPage) break;
    page += 1;
  }

  return users;
}

async function restoreTableRows(table: string, rows: unknown[]) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { table, restored: 0 };
  }

  const hasId = rows.every((row) => row && typeof (row as any).id !== "undefined");
  const res = hasId
    ? await supabaseAdmin.from<any>(table).upsert(rows, { onConflict: "id" })
    : await supabaseAdmin.from<any>(table).insert(rows);

  if (res.error) {
    throw new Error(res.error.message);
  }

  return { table, restored: (res.data as any[])?.length ?? 0 };
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);

      // Developer-only Super Admin API: reset client admin password
      if (url.pathname === "/super-admin/reset-password" && request.method === "POST") {
        try {
          const key = request.headers.get("x-super-admin-key") ?? "";
          if (key !== process.env.SUPER_ADMIN_KEY) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
          }

          const body = await request.json();
          const { userId, email, newPassword } = body as { userId?: string; email?: string; newPassword?: string };
          if (!newPassword || (!userId && !email)) {
            return new Response(JSON.stringify({ error: "Missing parameters" }), { status: 400, headers: { "content-type": "application/json" } });
          }

          let uid = userId;
          if (!uid && email) {
            const list = await supabaseAdmin.auth.admin.listUsers();
            const users = (list.data as any)?.users ?? [];
            const user = users.find((u: any) => u.email === email);
            if (!user) return new Response(JSON.stringify({ error: "User not found" }), { status: 404, headers: { "content-type": "application/json" } });
            uid = user.id;
          }

          const res = await supabaseAdmin.auth.admin.updateUserById(uid as string, { password: newPassword });
          if ((res as any).error) {
            return new Response(JSON.stringify({ error: (res as any).error.message ?? "Failed" }), { status: 500, headers: { "content-type": "application/json" } });
          }

          return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: String(err?.message ?? err) }), { status: 500, headers: { "content-type": "application/json" } });
        }
      }

      if (url.pathname === "/super-admin/backup" && request.method === "GET") {
        const authError = verifySuperAdminKey(request);
        if (authError) return authError;

        try {
          const tables = ["super_admin_todos"];
          const exportedTables: Record<string, unknown[]> = {};

          for (const table of tables) {
            const res = await supabaseAdmin.from<any>(table).select("*");
            if (res.error) {
              return jsonError(`Failed to export table ${table}: ${res.error.message}`);
            }
            exportedTables[table] = (res.data as unknown[]) ?? [];
          }

          const users = await fetchAllAuthUsers();
          const payload = {
            exported_at: new Date().toISOString(),
            version: 1,
            tables: exportedTables,
            auth_users: users,
          };

          const filename = `gym-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
          return new Response(JSON.stringify(payload), {
            headers: {
              "content-type": "application/json",
              "content-disposition": `attachment; filename="${filename}"`,
            },
          });
        } catch (err: any) {
          return jsonError(String(err?.message ?? err));
        }
      }

      if (url.pathname === "/super-admin/restore" && request.method === "POST") {
        const authError = verifySuperAdminKey(request);
        if (authError) return authError;

        try {
          const body = await request.json();
          const { tables } = body as { tables?: Record<string, unknown[]> };
          if (!tables || typeof tables !== "object") {
            return jsonError("Invalid backup payload: missing tables object", 400);
          }

          const restoreResults: Array<{ table: string; restored: number }> = [];
          for (const tableName of Object.keys(tables)) {
            const rows = tables[tableName] ?? [];
            if (!Array.isArray(rows)) {
              continue;
            }
            restoreResults.push(await restoreTableRows(tableName, rows));
          }

          return new Response(JSON.stringify({ ok: true, restored: restoreResults }), {
            headers: { "content-type": "application/json" },
          });
        } catch (err: any) {
          return jsonError(String(err?.message ?? err));
        }
      }

      // Super Admin todos CRUD
      if (url.pathname.startsWith("/super-admin/todos")) {
        try {
          const key = request.headers.get("x-super-admin-key") ?? "";
          if (key !== process.env.SUPER_ADMIN_KEY) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
          }

          if (request.method === "GET") {
            const res = await supabaseAdmin.from('super_admin_todos').select('*').order('created_at', { ascending: false });
            if (res.error) return new Response(JSON.stringify({ error: res.error.message }), { status: 500, headers: { "content-type": "application/json" } });
            return new Response(JSON.stringify(res.data), { headers: { "content-type": "application/json" } });
          }

          if (request.method === "POST") {
            const body = await request.json();
            const { title } = body as { title?: string };
            if (!title) return new Response(JSON.stringify({ error: "Missing title" }), { status: 400, headers: { "content-type": "application/json" } });
            const insert = await supabaseAdmin.from('super_admin_todos').insert({ title }).select('*');
            if (insert.error) return new Response(JSON.stringify({ error: insert.error.message }), { status: 500, headers: { "content-type": "application/json" } });
            return new Response(JSON.stringify(insert.data?.[0] ?? null), { headers: { "content-type": "application/json" } });
          }

          if (request.method === "PUT") {
            const body = await request.json();
            const { id, title, completed } = body as { id?: string; title?: string; completed?: boolean };
            if (!id) return new Response(JSON.stringify({ error: "Missing id" }), { status: 400, headers: { "content-type": "application/json" } });
            const upd = await supabaseAdmin.from('super_admin_todos').update({ title, completed, updated_at: new Date().toISOString() }).eq('id', id).select('*');
            if (upd.error) return new Response(JSON.stringify({ error: upd.error.message }), { status: 500, headers: { "content-type": "application/json" } });
            return new Response(JSON.stringify(upd.data?.[0] ?? null), { headers: { "content-type": "application/json" } });
          }

          if (request.method === "DELETE") {
            const body = await request.json();
            const { id } = body as { id?: string };
            if (!id) return new Response(JSON.stringify({ error: "Missing id" }), { status: 400, headers: { "content-type": "application/json" } });
            const del = await supabaseAdmin.from('super_admin_todos').delete().eq('id', id).select('*');
            if (del.error) return new Response(JSON.stringify({ error: del.error.message }), { status: 500, headers: { "content-type": "application/json" } });
            return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
          }

          return new Response(null, { status: 405 });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: String(err?.message ?? err) }), { status: 500, headers: { "content-type": "application/json" } });
        }
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
