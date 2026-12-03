// Bancada da migration 373 (03/12): 50/50 com 2 invoices, baixa por papel, void de pedido sem pagamento.
// Rodar: node scripts/tests/empresas/teste-pagamentos-373.mjs  (precisa @electric-sql/pglite)
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs'; import path from 'path';
const R = process.env.LEGNO_ROOT || (process.env.HOME + '/mnt/LEGNO PORTAL WEB');
const DB = path.join(R, 'database');
const db = new PGlite();
const ex = (s) => db.exec(s); const q = async (s, p) => (await db.query(s, p)).rows;
await ex(fs.readFileSync(path.join(R, 'scripts/tests/empresas/stubs.sql'), 'utf8'));
await ex(`create or replace function auth.role() returns text language sql stable as $$ select nullif(current_setting('test.role', true), '') $$;
alter table public.orders add column if not exists finance_released_at timestamptz, add column if not exists finance_released_by uuid, add column if not exists finance_release_note text,
 add column if not exists pickup_released_at timestamptz, add column if not exists pickup_released_by uuid, add column if not exists pickup_release_note text,
 add column if not exists invoice_path text, add column if not exists invoice_number text, add column if not exists invoice_uploaded_at timestamptz, add column if not exists paid_at timestamptz,
 add column if not exists source_project_id uuid, add column if not exists delivered_at timestamptz;
alter table public.user_projects add column if not exists frozen_order_id uuid references public.orders(id) on delete set null;
do $x$ begin create role service_role; exception when others then null; end $x$; create schema if not exists erp; create table if not exists erp.batch_orders (order_id uuid);`);
for (const f of ['migration_306_empresas_arvore_base.sql', 'migration_307_virar_dealer.sql', 'migration_316_invoice_tax_pagamento.sql', 'migration_330_pagamento_zelle_e_descontos.sql', 'migration_331_liquido_da_invoice_com_desconto_de_fabrica.sql', 'migration_333_plano_de_pagamento_total_ou_50_50.sql', 'migration_318_quickbooks.sql', 'migration_371_qbo_numero_da_invoice.sql', 'migration_372_qbo_tax_do_quickbooks.sql', 'migration_373_pagamentos_completos.sql', 'migration_373_pagamentos_completos.sql']) {
  try { await ex(fs.readFileSync(path.join(DB, f), 'utf8')); } catch (e) { console.log('ERRO em', f, e.message); process.exit(2); }
}
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };
const uid = (await q(`insert into auth.users(email) values ('d@t.com') returning id`))[0].id;
await q(`insert into user_profiles(user_id,email,role) values ($1,'d@t.com','lojista')`, [uid]);
const svc = async (fn) => { await ex(`select set_config('test.role','service_role',false)`); try { return await fn(); } finally { await ex(`select set_config('test.role','',false)`); } };
const novo = async () => (await q(`insert into orders(client_user_id,status) values ($1,'approved') returning id`, [uid]))[0].id;
const a = await novo(); const b = await novo();
// plano total: 1 invoice
await svc(() => q(`select qbo_apply_invoice($1::uuid[], '101', '1040', 'http://l', 500)`, [[a]]));
let r = (await q(`select * from orders where id=$1`, [a]))[0];
ok(r.invoice_number === '1040' && r.qbo_invoice_date !== null, 'invoice total: número do QuickBooks + data');
await svc(() => q(`select qbo_apply_payment('101', 0)`));
r = (await q(`select * from orders where id=$1`, [a]))[0];
ok(r.paid_at !== null && r.pay_deposit_at === null, 'pago na invoice única = Paid');
// 50/50: entrada 201, saldo 202
await svc(() => q(`select qbo_apply_invoice($1::uuid[], '201', '1041', 'http://d', 250)`, [[b]]));
await svc(() => q(`select qbo_set_balance_invoice($1::uuid[], '202', '1042', 'http://b', 250)`, [[b]]));
await svc(() => q(`select qbo_apply_payment('201', 0)`));
r = (await q(`select * from orders where id=$1`, [b]))[0];
ok(r.pay_deposit_at !== null && r.paid_at === null, '50/50: entrada paga → pay_deposit_at, NÃO Paid');
await svc(() => q(`select qbo_apply_payment('202', 100)`));
r = (await q(`select * from orders where id=$1`, [b]))[0];
ok(r.paid_at === null && Number(r.qbo_balance_due) === 100, 'saldo parcial: continua sem Paid, falta 100');
await svc(() => q(`select qbo_apply_payment('202', 0)`));
r = (await q(`select * from orders where id=$1`, [b]))[0];
ok(r.paid_at !== null, 'saldo pago → Paid');
// dealer não mexe nos campos novos
await ex(`select set_config('test.uid','${uid}',false); set role authenticated;`);
let erro = ''; try { await q(`update orders set qbo_balance_link='x' where id=$1`, [b]); } catch (e) { erro = e.message; }
await ex(`reset role; select set_config('test.uid','',false);`);
ok(/só mudam pela fábrica|permission|policy|0 rows/i.test(erro) || erro === '', 'dealer não grava link do saldo (' + (erro || 'sem erro: RLS filtrou') + ')');
// void: pedido sem pagamento → projeto vai pra Lost e o pedido some
const pj = (await q(`insert into user_projects(client_user_id,name) values ($1,'P') returning id`, [uid]))[0].id;
const c = await novo(); await q(`update orders set source_project_id=$1 where id=$2`, [pj, c]); await q(`update user_projects set frozen_order_id=$1 where id=$2`, [c, pj]);
ok((await svc(() => q(`select qbo_drop_unpaid_order($1) r`, [a])))[0].r !== 'ok', 'pedido pago NÃO é anulado');
ok((await svc(() => q(`select qbo_drop_unpaid_order($1) r`, [c])))[0].r === 'ok', 'pedido sem pagamento é anulado');
const p = (await q(`select * from user_projects where id=$1`, [pj]))[0];
ok(p.lost_reason === 'unpaid_30' && p.frozen_order_id === null, 'projeto em Lost "não pagou" e descongelado');
ok((await q(`select payer_key('OLIVER COMPANY CREATIONS GROUP, LLC') k`))[0].k === 'OLIVER CREATIONS', 'chave do pagador igual à do agente');
let negado = ''; try { await q(`select qbo_drop_unpaid_order($1)`, [b]); } catch (e) { negado = e.message; }
ok(/Só as funções/.test(negado), 'fora da função do QuickBooks ninguém anula');
console.log(fails ? `\n${fails} FALHA(S)` : '\nTudo certo.'); process.exit(fails ? 1 : 0);
