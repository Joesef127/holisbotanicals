import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { eq, isNotNull, sql } from 'drizzle-orm';
import { db } from '../server/db';
import { auditLogs, adminSessions } from '../server/db/schema';
import { hashIpAddress, isAlreadyHashedIp } from '../server/utils/ipHash';

export type BackfillMode = 'hash' | 'null';

export interface IpGroup {
  ipAddress: string | null;
  count: number;
}

export interface BackfillPlanItem {
  rawIp: string;
  nextValue: string | null;
  count: number;
}

export interface BackfillSummary {
  scanned: number;
  alreadyHashed: number;
  toHash: number;
  toNull: number;
  updates: BackfillPlanItem[];
}

export function buildBackfillPlan(groups: IpGroup[], mode: BackfillMode): BackfillSummary {
  const summary: BackfillSummary = {
    scanned: 0,
    alreadyHashed: 0,
    toHash: 0,
    toNull: 0,
    updates: [],
  };

  for (const group of groups) {
    if (group.ipAddress == null) continue;
    const count = Number(group.count);
    summary.scanned += count;

    if (isAlreadyHashedIp(group.ipAddress)) {
      summary.alreadyHashed += count;
      continue;
    }

    const nextValue = mode === 'null' ? null : hashIpAddress(group.ipAddress);
    if (nextValue === null) {
      summary.toNull += count;
    } else {
      summary.toHash += count;
    }

    summary.updates.push({
      rawIp: group.ipAddress,
      nextValue,
      count,
    });
  }

  return summary;
}

async function backfillTable(
  label: string,
  table: typeof auditLogs | typeof adminSessions,
  options: { dryRun: boolean; mode: BackfillMode },
): Promise<void> {
  const groups = await db
    .select({
      ipAddress: table.ipAddress,
      count: sql<number>`count(*)::int`,
    })
    .from(table)
    .where(isNotNull(table.ipAddress))
    .groupBy(table.ipAddress);

  const plan = buildBackfillPlan(groups, options.mode);

  if (!options.dryRun) {
    for (const item of plan.updates) {
      await db
        .update(table)
        .set({ ipAddress: item.nextValue })
        .where(eq(table.ipAddress, item.rawIp));
    }
  }

  const verb = options.dryRun ? 'Would' : 'Did';
  console.log(
    `[${label}] scanned=${plan.scanned} alreadyHashed=${plan.alreadyHashed} ` +
      `${verb.toLowerCase()}Hash=${plan.toHash} ${verb.toLowerCase()}Null=${plan.toNull} ` +
      `(distinctUpdates=${plan.updates.length})`,
  );
}

export async function runBackfill(options: { dryRun: boolean; mode: BackfillMode }): Promise<void> {
  if (
    options.mode === 'hash' &&
    !process.env.IP_HASH_SECRET?.trim() &&
    !process.env.JWT_SECRET?.trim()
  ) {
    throw new Error(
      'Refusing to backfill: set IP_HASH_SECRET or JWT_SECRET before hashing IPs.',
    );
  }

  console.log(
    `Starting IP backfill (mode=${options.mode}, dryRun=${options.dryRun})...`,
  );

  await backfillTable('audit_logs', auditLogs, options);
  await backfillTable('admin_sessions', adminSessions, options);

  console.log(options.dryRun ? 'Dry run complete — no rows were modified.' : 'Backfill complete.');
}

const isDirectExecution =
  Boolean(process.argv[1]) && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const mode: BackfillMode = args.has('--null') ? 'null' : 'hash';

  runBackfill({ dryRun, mode }).catch((err) => {
    console.error('IP backfill failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
