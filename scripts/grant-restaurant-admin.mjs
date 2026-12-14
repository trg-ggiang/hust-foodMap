import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';

const email = process.argv[2]?.trim();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Cách dùng: npm run admin:grant -- email@example.com');
  process.exit(1);
}
const env = parseEnv(readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8'));
if (!env.DIRECT_URL) throw new Error('Thiếu DIRECT_URL trong apps/api/.env.');
const client = new pg.Client({ connectionString: env.DIRECT_URL, connectionTimeoutMillis: 7000 });
try {
  await client.connect();
  const { rowCount } = await client.query(
    "UPDATE foodmap.users SET role='admin' WHERE lower(email)=lower($1) AND role='user' AND locked_at IS NULL",
    [email],
  );
  if (!rowCount) {
    console.error('Tài khoản chưa tồn tại, đang bị khóa hoặc đã có quyền quản trị.');
    process.exitCode = 1;
  } else {
    console.log('Đã cấp quyền quản lý quán cho tài khoản được chọn.');
  }
} catch (error) {
  console.error('Không thể cấp quyền qua kết nối quản trị.', error.code ?? '');
  process.exitCode = 1;
} finally {
  await client.end();
}
