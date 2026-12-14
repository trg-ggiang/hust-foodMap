import { resolve } from "node:path";

// Resolve from apps/api/dist (or src), independently of the service's working directory.
export function databaseUrl(raw: string): string {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (!host.endsWith(".pooler.supabase.com") && !/^db[.][a-z0-9-]+[.]supabase[.]co$/.test(host)) {
    return raw;
  }

  // Never carry a developer's absolute Windows certificate path into production.
  url.searchParams.set("sslmode", "verify-full");
  url.searchParams.set(
    "sslrootcert",
    resolve(__dirname, "../../../database/certs/supabase-root-2021.crt"),
  );
  return url.toString();
}
