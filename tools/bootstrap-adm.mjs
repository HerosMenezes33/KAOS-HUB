import { createStore, makePool } from './access-db.mjs';

const [action, email, neonId] = process.argv.slice(2);
const connection = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connection || (action !== 'migrate' && (!['grant', 'revoke'].includes(action) || !email || !neonId))) {
  console.error('Uso: node --env-file=<arquivo> tools/bootstrap-adm.mjs migrate | <grant|revoke> <email> <neon-user-id>');
  process.exit(1);
}

const pool = makePool(connection);
try {
  const store = createStore(pool);
  if (action === 'migrate') {
    await store.migrate();
    console.log('Schema CRM preparado.');
  } else if (action === 'revoke') {
    await store.revokeAdm(email, neonId);
    console.log('Acesso ADM revogado.');
  } else {
    await store.bootstrap(email, neonId);
    console.log('ADM registrado. Inicie uma nova sessao Google.');
  }
} catch (error) {
  const expected = ['INVALID_IDENTITY', 'VERIFIED_GOOGLE_IDENTITY_REQUIRED', 'IDENTITY_ALREADY_BOUND', 'ACTIVE_ADM_NOT_FOUND_OR_LAST'];
  console.error(expected.includes(error.message) ? error.message : 'ADM_BOOTSTRAP_FAILED');
  process.exitCode = 1;
} finally {
  await pool.end();
}
