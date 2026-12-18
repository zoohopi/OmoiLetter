import { createHash } from "node:crypto";

export function canPlaceFreeTestOrder(email?: string | null): boolean {
  if (!email) return false;
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex") === "8de8e34163b1b89749c139df15f0e55a956be4a33e3df40896d6d00f78f5dbf2";
}
