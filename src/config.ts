import type { Role } from "@/lib/session";

/** The one project-specific file of the shell: brand, public navigation and the admin menu per role. */
export const brand = { name: "Werkplek", initial: "W", tagline: "Coworking · Ghent" };

export const publicNav: { path: string; key: string }[] = [
  { path: "/plans", key: "plans" },
  { path: "/tour", key: "tour" },
  { path: "/pass", key: "pass" },
  { path: "/contact", key: "contact" },
];

export function adminItems(role: Role): [string, string][] {
  const base: [string, string][] = [["", "dashboard"], ["/tours", "tours"], ["/passes", "passes"], ["/messages", "messages"]];
  if (role === "OWNER") return [...base, ["/members", "members"], ["/plans", "plans"], ["/activity", "activity"]];
  return base;
}
