import { createStore, makePool } from './access-db.mjs';

const [action, email, neonId] = process.argv.slice(2);
const connection = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!['grant', 'revoke'].includes(action) || !email || !neonId || !connection) {
  console.error('Uso: node --env-file=<arquivo> tools/bootstrap-adm.mjs <grant|revoke> <email> <neon-user-id>');
  process.exit(1);
}

const pool = makePool(connection);
try {
  await createStore(pool).bootstrap(email, neonId);
  console.log('ADM registrado. Inicie uma nova sessão Google.');
} catch (error) {
  const expected = ['INVALID_IDENTITY', 'VERIFIED_GOOGLE_IDENTITY_REQUIRED', 'IDENTITY_ALREADY_BOUND', 'ACTIVE_ADM_NOT_FOUND_OR_LAST'];
  console.error(expected.includes(error.message) ? error.message : 'ADM_BOOTSTRAP_FAILED');
  process.exitCode = 1;
} finally {
  await pool.end();
}
