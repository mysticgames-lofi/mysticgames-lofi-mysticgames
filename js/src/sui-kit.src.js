// Mystic Games x Sui (testnet): connect a wallet, claim the 100B badge,
// and the one-time publish tools. Bundled into /js/vendor/sui-kit.js.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { getWallets, signAndExecuteTransaction } from '@mysten/wallet-standard';
import { registerSlushWallet } from '@mysten/slush-wallet';

const CHAIN = 'sui:testnet';
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
try { registerSlushWallet('Mystic Games'); } catch (e) { /* already registered */ }

let wallet = null, account = null;

export function wallets() {
  return getWallets().get().filter((w) =>
    w.features['standard:connect'] && w.features['sui:signAndExecuteTransaction'] &&
    (w.chains || []).some((c) => c.startsWith('sui:')));
}
export function onWalletsChange(fn) { return getWallets().on('register', fn); }

export async function connect(w) {
  const res = await w.features['standard:connect'].connect();
  const accs = (res && res.accounts && res.accounts.length ? res.accounts : w.accounts) || [];
  if (!accs.length) throw new Error('No account');
  wallet = w; account = accs[0];
  return { address: account.address, wallet: w.name };
}
export function current() { return account ? { address: account.address, wallet: wallet.name } : null; }
export async function disconnect() {
  try { if (wallet && wallet.features['standard:disconnect']) await wallet.features['standard:disconnect'].disconnect(); } catch (e) {}
  wallet = null; account = null;
}

async function run(tx) {
  if (!account) throw new Error('Connect a wallet first');
  tx.setSenderIfNotSet(account.address);
  const out = await signAndExecuteTransaction(wallet, { transaction: tx, account, chain: CHAIN });
  const r = await client.waitForTransaction({ digest: out.digest, include: { effects: true, objectTypes: true } });
  const t = r.Transaction || r.FailedTransaction;
  if (r.$kind !== 'Transaction' || !t.effects.status.success) {
    const err = t && t.effects && t.effects.status && t.effects.status.error;
    throw new Error(typeof err === 'string' ? err : JSON.stringify(err || 'Transaction failed'));
  }
  return t;
}
function created(t) {
  const types = t.objectTypes || {};
  return t.effects.changedObjects
    .filter((o) => o.idOperation === 'Created')
    .map((o) => ({ id: o.objectId, type: types[o.objectId] || (o.outputState === 'PackageWrite' ? 'package' : '') }));
}

/* Badge --------------------------------------------------------------- */
export async function findBadge(cfg, owner) {
  const res = await client.listOwnedObjects({ owner: owner || account.address, type: cfg.packageId + '::badge::Badge', limit: 1 });
  return res.objects && res.objects[0] ? res.objects[0].objectId : null;
}
export async function claimBadge(cfg) {
  const tx = new Transaction();
  tx.moveCall({ target: cfg.packageId + '::badge::claim', arguments: [tx.object(cfg.registryId)] });
  const t = await run(tx);
  const b = created(t).find((o) => o.type.endsWith('::badge::Badge'));
  return { digest: t.digest, badgeId: b ? b.id : null };
}
export async function balance() {
  const b = await client.getBalance({ owner: account.address });
  return Number((b.balance && (b.balance.balance || b.balance.coinBalance)) || 0) / 1e9;
}

/* One-time publish tools ---------------------------------------------- */
export async function publish(compiled) {
  const tx = new Transaction();
  const cap = tx.publish({ modules: compiled.modules, dependencies: compiled.dependencies });
  tx.transferObjects([cap], account.address);
  const t = await run(tx);
  const objs = created(t);
  const pkg = objs.find((o) => o.type === 'package') || t.effects.changedObjects.find((o) => o.outputState === 'PackageWrite');
  return {
    digest: t.digest,
    packageId: pkg && (pkg.id || pkg.objectId),
    registryId: (objs.find((o) => o.type.endsWith('::badge::Registry')) || {}).id,
    adminCapId: (objs.find((o) => o.type.endsWith('::badge::AdminCap')) || {}).id,
    objects: objs
  };
}
export async function setupDisplay(cfg, adminCapId) {
  const tx = new Transaction();
  tx.moveCall({ target: cfg.packageId + '::badge::setup_display', arguments: [tx.object(adminCapId), tx.object('0xd')] });
  const t = await run(tx);
  return { digest: t.digest };
}
export const explorer = {
  object: (id) => 'https://suiscan.xyz/testnet/object/' + id,
  tx: (d) => 'https://suiscan.xyz/testnet/tx/' + d,
  account: (a) => 'https://suiscan.xyz/testnet/account/' + a
};
