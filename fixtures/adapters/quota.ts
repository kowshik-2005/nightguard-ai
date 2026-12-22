export function withinQuota(used: number, limit: number): boolean {
  return used < limit;
}
