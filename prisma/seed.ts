import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }) });
type L3 = [string[], string[], string[]];

const plans: { code: string; name: [string, string, string]; perks: L3; euros: number; packDays?: number }[] = [
  { code: "DAY_PASS", name: ["Day pass", "Dagpas", "Pass journée"], perks: [["One desk for a day", "Fast wifi and coffee", "Meeting rooms by the hour"], ["Eén bureau voor een dag", "Snelle wifi en koffie", "Vergaderzalen per uur"], ["Un bureau pour une journée", "Wifi rapide et café", "Salles de réunion à l'heure"]], euros: 25 },
  { code: "FLEX_10", name: ["Flex pack (10 days)", "Flexpakket (10 dagen)", "Pack flex (10 jours)"], perks: [["Ten days, valid for three months", "Come when it suits you", "Share it with a colleague"], ["Tien dagen, drie maanden geldig", "Kom wanneer het past", "Deel het met een collega"], ["Dix jours, valable trois mois", "Venez quand cela vous arrange", "Partagez-le avec un collègue"]], euros: 190, packDays: 10 },
  { code: "HOT_DESK", name: ["Hot desk", "Hot desk", "Poste flexible"], perks: [["Any free desk, every weekday", "Printing included", "Community events"], ["Elk vrij bureau, elke weekdag", "Printen inbegrepen", "Communityevents"], ["Tout bureau libre, chaque jour ouvrable", "Impression incluse", "Événements communautaires"]], euros: 229 },
  { code: "DEDICATED", name: ["Dedicated desk", "Vast bureau", "Bureau dédié"], perks: [["Your own desk, 24/7 access", "Lockable storage", "Meeting room credit"], ["Je eigen bureau, 24/7 toegang", "Afsluitbare opslag", "Vergaderzaaltegoed"], ["Votre propre bureau, accès 24 h/24", "Rangement verrouillable", "Crédit salle de réunion"]], euros: 349 },
];

async function main() {
  await db.activityLog.deleteMany();
  await db.message.deleteMany();
  await db.dayPass.deleteMany();
  await db.tour.deleteMany();
  await db.member.deleteMany();
  await db.plan.deleteMany();
  await db.user.deleteMany();

  const hash = await bcrypt.hash("demo1234", 10);
  await db.user.create({ data: { email: "owner@coworking.demo", name: "Demo Owner", passwordHash: hash, role: "OWNER" } });
  await db.user.create({ data: { email: "host@coworking.demo", name: "Demo Community Host", passwordHash: hash, role: "STAFF" } });
  for (const [i, p] of plans.entries()) await db.plan.create({ data: { code: p.code, nameEn: p.name[0], nameNl: p.name[1], nameFr: p.name[2], perksEn: p.perks[0], perksNl: p.perks[1], perksFr: p.perks[2], priceCents: p.euros * 100, packDays: p.packDays ?? null, position: i * 10 } });
  const members: { name: string; email: string; planCode: string }[] = [];
  for (let k = 1; k <= 20; k++) members.push({ name: `Member ${k}`, email: `hot${k}@example.com`, planCode: "HOT_DESK" });
  for (let k = 1; k <= 5; k++) members.push({ name: `Flex ${k}`, email: `flex${k}@example.com`, planCode: "FLEX_10" });
  for (let k = 1; k <= 8; k++) members.push({ name: `Desk ${k}`, email: `desk${k}@example.com`, planCode: "DEDICATED" });
  await db.member.createMany({ data: members });

  const weekday = (n: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1); return d; };
  const day = weekday(3);
  for (let k = 1; k <= 6; k++) await db.dayPass.create({ data: { token: k === 1 ? "demo-pass-0001" : `demo-pass-${String(k).padStart(4, "0")}`, name: `Guest ${k}`, email: `guest${k}@example.com`, day } });
  const tourDay = weekday(4);
  const brussels = new Date(tourDay.getTime() + 9 * 3_600_000); // 10:00 Brussels is 09:00 or 08:00 UTC; the exact hour is not important for seed data
  await db.tour.create({ data: { name: "Anna Verbeke", email: "anna@example.com", phone: "+32 470 12 34 56", start: brussels } });
  await db.tour.create({ data: { name: "Bram Claes", email: "bram@example.com", phone: "+32 470 98 76 54", start: new Date(brussels.getTime() + 3_600_000) } });
  console.log("Seeded.");
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
