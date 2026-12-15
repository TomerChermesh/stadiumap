/**
 * One-shot: upgrade every users.visited row from legacy id strings to stadium snapshots.
 * Usage: npx tsx scripts/backfillVisited.ts
 */
import { neon } from "@neondatabase/serverless";
import { upgradeVisitedPayload, visitedNeedsUpgrade } from "../shared/upgradeVisited";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const sql = neon(databaseUrl);

const rows = (await sql`SELECT google_sub, email, visited FROM users`) as {
  google_sub: string;
  email: string | null;
  visited: unknown;
}[];

let upgradedCount = 0;
for (const row of rows) {
  if (!visitedNeedsUpgrade(row.visited)) {
    console.log(`skip ${row.email ?? row.google_sub} (already snapshots)`);
    continue;
  }

  const upgraded = upgradeVisitedPayload(row.visited);
  if (!upgraded) {
    console.error(`invalid visited for ${row.email ?? row.google_sub}`);
    continue;
  }

  const byCountry = new Map<string, number>();
  for (const stadium of upgraded) {
    byCountry.set(stadium.country, (byCountry.get(stadium.country) ?? 0) + 1);
  }

  await sql`
    UPDATE users
    SET visited = ${JSON.stringify(upgraded)}::jsonb, updated_at = now()
    WHERE google_sub = ${row.google_sub}
  `;

  upgradedCount += 1;
  console.log(
    `upgraded ${row.email ?? row.google_sub}: ${upgraded.length} visits →`,
    Object.fromEntries(byCountry)
  );
}

console.log(`done. upgraded ${upgradedCount}/${rows.length} users`);
