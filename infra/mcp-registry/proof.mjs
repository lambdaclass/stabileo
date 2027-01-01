#!/usr/bin/env node
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DOMAIN = 'stabileo.com';
export const WELL_KNOWN = '.well-known/mcp-registry-auth';
export const PROOF_FILE = fileURLToPath(new URL(`../../web/public/${WELL_KNOWN}`, import.meta.url));
export const MAX_BYTES = 4096;
const RECORD = /^v=MCPv1; k=ed25519; p=([A-Za-z0-9+/]{43}=)$/;
const PKCS8_ED25519 = Buffer.from('302e020100300506032b657004220420', 'hex');

export class ProofError extends Error {}

export function publicKeyOf(seedHex) {
  const seed = String(seedHex).trim();
  if (!/^[0-9a-f]{64}$/i.test(seed)) throw new ProofError('the private key is not 64 hexadecimal digits');
  const key = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, Buffer.from(seed, 'hex')]), format: 'der', type: 'pkcs8' });
  return createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
}

export const recordOf = (publicKey) => `v=MCPv1; k=ed25519; p=${publicKey}`;

export function readRecords(text) {
  if (Buffer.byteLength(text) > MAX_BYTES) throw new ProofError(`the proof is larger than ${MAX_BYTES} bytes`);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new ProofError('the proof is empty');
  return lines.map((line, i) => {
    const found = RECORD.exec(line);
    if (!found) throw new ProofError(`line ${i + 1} of the proof is not a public MCPv1 ed25519 record`);
    return found[1];
  });
}

const readProof = (path) => {
  const found = lstatSync(path, { throwIfNoEntry: false });
  if (!found) return [];
  if (!found.isFile()) throw new ProofError(`${path} is not a regular file`);
  if (found.size > MAX_BYTES) throw new ProofError(`the proof is larger than ${MAX_BYTES} bytes`);
  return readRecords(readFileSync(path, 'utf8'));
};

const insideRepository = (path) => {
  let folder = resolve(path);
  while (!existsSync(folder)) folder = dirname(folder);
  for (folder = realpathSync(folder); ; folder = dirname(folder)) {
    if (existsSync(join(folder, '.git'))) return true;
    if (dirname(folder) === folder) return false;
  }
};

export function createKey({ keyFile, proofFile = PROOF_FILE, keep = false }) {
  if (insideRepository(keyFile)) throw new ProofError(`${keyFile} is inside a repository: keep the private key outside of it`);
  const current = readProof(proofFile);
  if (current.length && !keep) throw new ProofError(`${proofFile} already has a key: use --rotate to add the new one beside it`);
  const { privateKey } = generateKeyPairSync('ed25519');
  const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('hex');
  const publicKey = publicKeyOf(seed);
  const proof = `${[...current, publicKey].map(recordOf).join('\n')}\n`;
  readRecords(proof);
  mkdirSync(dirname(keyFile), { recursive: true, mode: 0o700 });
  const file = openSync(keyFile, 'wx', 0o600);
  try { writeSync(file, seed); } finally { closeSync(file); }
  mkdirSync(dirname(proofFile), { recursive: true });
  writeFileSync(proofFile, proof);
  return publicKey;
}

export async function fetchProof(origin, fetcher = fetch) {
  const url = `${origin}/${WELL_KNOWN}`;
  const response = await fetcher(url, {
    redirect: 'manual', signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'text/plain', 'User-Agent': 'mcp-registry/1.0' },
  });
  if (response.status !== 200) throw new ProofError(`${url} answers ${response.status}; the registry accepts only 200, without redirects`);
  return readRecords(await response.text());
}

export async function checkKey({ seed, origin = `https://${DOMAIN}`, fetcher }) {
  const publicKey = publicKeyOf(seed);
  const published = await fetchProof(origin, fetcher);
  if (!published.includes(publicKey)) throw new ProofError(`${origin}/${WELL_KNOWN} does not publish the public half of this private key`);
  return { publicKey, published: published.length };
}

export function checkBuild({ dist, proofFile = PROOF_FILE }) {
  const built = join(dist, WELL_KNOWN);
  if (!existsSync(proofFile)) {
    if (existsSync(built)) throw new ProofError(`${built} exists and the repository has no proof`);
    return null;
  }
  const source = readFileSync(proofFile, 'utf8');
  const keys = readRecords(source);
  if (!existsSync(built)) throw new ProofError(`${built} is missing: the build dropped the proof`);
  if (readFileSync(built, 'utf8') !== source) throw new ProofError(`${built} differs from ${proofFile}`);
  return keys;
}

const USAGE = `usage:
  proof.mjs new [--rotate] [<private key file>]   make a key pair; the private half is never printed
  proof.mjs check [<origin>]                      the private key in MCP_PRIVATE_KEY or MCP_PRIVATE_KEY_FILE matches the published proof
  proof.mjs build <folder>                        the built site carries the repository's proof`;

async function main([command, ...args]) {
  if (command === 'new') {
    const keyFile = resolve(args.find((a) => !a.startsWith('--')) ?? join(homedir(), '.config/stabileo/mcp-registry.key'));
    const publicKey = createKey({ keyFile, keep: args.includes('--rotate') });
    console.log(`private key: ${keyFile} (only your user can read it)\npublic proof: ${PROOF_FILE}\npublic key: ${publicKey}`);
  } else if (command === 'check') {
    const seed = process.env.MCP_PRIVATE_KEY || (process.env.MCP_PRIVATE_KEY_FILE && readFileSync(process.env.MCP_PRIVATE_KEY_FILE, 'utf8'));
    if (!seed) throw new ProofError('set MCP_PRIVATE_KEY or MCP_PRIVATE_KEY_FILE');
    const { publicKey, published } = await checkKey({ seed, origin: args[0] });
    console.log(`the published proof matches this key: ${publicKey} (${published} published)`);
  } else if (command === 'build' && args[0]) {
    const keys = checkBuild({ dist: resolve(args[0]) });
    console.log(keys ? `the build carries the MCP Registry proof: ${keys.join(', ')}` : 'no MCP Registry proof in the repository yet');
  } else throw new ProofError(USAGE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => { console.error(error instanceof ProofError ? error.message : error); process.exit(1); });
}
