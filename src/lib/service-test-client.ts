// Tests only: a stand-in Supabase client for the shared services (src/lib/*-service.test.ts).
// Each table call returns a chainable query that resolves to the next reply queued for that table,
// and rpc() to the next reply queued for that function. Every call is recorded, so tests can check
// what was sent. The phone app's tests have their own copy (mobile/src/test/fake-supabase.ts), because
// the two projects run different copies of Vitest.
import { vi } from "vitest";
import type { DbClient, ServiceContext } from "@/lib/service-context";

type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

export function testClient() {
  const tableReplies = new Map<string, Reply[]>();
  const rpcReplies = new Map<string, Reply[]>();
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const rpcCalls: { name: string; args: unknown }[] = [];

  function next(map: Map<string, Reply[]>, key: string): Reply {
    return map.get(key)?.shift() ?? { data: null, error: null };
  }

  function query(table: string) {
    let reply: Reply | undefined;
    const chain: Record<string, unknown> = {};
    const methods = ["select", "insert", "update", "upsert", "delete", "eq", "neq", "in", "gte", "lte", "lt", "not", "ilike", "order", "limit", "maybeSingle"];
    for (const method of methods) {
      chain[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return chain;
      };
    }
    chain.then = (resolve: (value: Reply) => unknown, reject: (reason: unknown) => unknown) => {
      reply ??= next(tableReplies, table);
      return Promise.resolve(reply).then(resolve, reject);
    };
    return chain;
  }

  const client = {
    from: vi.fn((table: string) => query(table)),
    rpc: vi.fn(async (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      return next(rpcReplies, name);
    }),
    auth: { updateUser: vi.fn<(attributes: unknown) => Promise<{ error: Reply["error"] }>>(async () => ({ error: null })) },
  };

  const context: ServiceContext = { supabase: client as unknown as DbClient, userId: "user-1" };

  return {
    client,
    context,
    calls,
    rpcCalls,
    /** The calls made on one table with one method, for example ("meals", "update"). */
    callsTo(table: string, method: string) {
      return calls.filter((call) => call.table === table && call.method === method);
    },
    onTable(table: string, ...replies: Reply[]) {
      tableReplies.set(table, [...(tableReplies.get(table) ?? []), ...replies]);
    },
    onRpc(name: string, ...replies: Reply[]) {
      rpcReplies.set(name, [...(rpcReplies.get(name) ?? []), ...replies]);
    },
  };
}
