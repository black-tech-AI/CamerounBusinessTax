// Applies the SQL files of ../supabase/migrations in order, once each.
// Usage (Windows CMD):  set DATABASE_URL=postgresql://...  &&  npm run migrate
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const dir = path.join(__dirname, "..", "..", "supabase", "migrations");
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query(
      "create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    for (const file of files) {
      const done = await client.query("select 1 from public.schema_migrations where name = $1", [file]);
      if (done.rowCount > 0) {
        console.log(`skip   ${file}`);
        continue;
      }
      await client.query("begin");
      try {
        await client.query(fs.readFileSync(path.join(dir, file), "utf8"));
        await client.query("insert into public.schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
        console.log(`applied ${file}`);
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    await client.query("alter table public.schema_migrations enable row level security");
    await client.query("revoke all on public.schema_migrations from anon, authenticated");
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
