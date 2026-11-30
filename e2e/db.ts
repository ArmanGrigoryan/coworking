import "dotenv/config";
import pg from "pg";

const client = () => new pg.Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });

/** Removes what an e2e run created and puts the dedicated desk perks back. */
export async function cleanup() {
  const c = client();
  await c.connect();
  try {
    await c.query(`delete from "Tour" where email like '%@e2e.example'`);
    await c.query(`delete from "DayPass" where email like '%@e2e.example'`);
    await c.query(`delete from "Member" where email like '%@e2e.example'`);
    await c.query(`delete from "Message" where name like 'E2E%'`);
    await c.query(`update "Plan" set "perksEn" = $1 where code = 'DEDICATED'`, [["Your own desk, 24/7 access", "Lockable storage", "Meeting room credit"]]);
  } finally {
    await c.end();
  }
}
