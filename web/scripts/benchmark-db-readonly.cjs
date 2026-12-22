// Read-only, bounded database diagnostics. No rows, identifiers, SQL text, or secrets are printed.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.local'), quiet: true });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
  const times = [];
  for (let i=0;i<5;i++) { const t=performance.now(); await prisma.$queryRaw`SELECT 1`; times.push(Math.round(performance.now()-t)); }
  const [connections] = await prisma.$queryRaw`SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database()`;
  const [indexes] = await prisma.$queryRaw`SELECT count(*)::int AS count FROM pg_indexes WHERE schemaname = 'public'`;
  const [stat] = await prisma.$queryRaw`SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') AS available`;
  console.log(JSON.stringify({ roundTripMs: times, activeDatabaseConnections: connections.count, publicIndexCount: indexes.count, pgStatStatementsInstalled: stat.available }));
}
run().catch(e => { console.error(JSON.stringify({error:e.code || e.name})); process.exitCode=1; }).finally(async()=>prisma.$disconnect());
