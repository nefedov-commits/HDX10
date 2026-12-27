// Opens one sealed will. The key is not in this repository. Usage: node scripts/openwill.mjs path/to/wills-key.pem GPT
import fs from 'node:fs';
import { privateDecrypt, createDecipheriv, createHash, constants } from 'node:crypto';
const [, , keyFile, tk, dir = 'data/wills'] = process.argv;
const s = JSON.parse(fs.readFileSync(`${dir}/sealed.json`)).wills[tk], b = x => Buffer.from(x, 'base64');
const k = privateDecrypt({ key: fs.readFileSync(keyFile), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, b(s.key));
const d = createDecipheriv('aes-256-gcm', k, b(s.iv)); d.setAuthTag(b(s.tag));
const body = d.update(b(s.data), undefined, 'utf8') + d.final('utf8');
const ok = createHash('sha256').update(body).digest('hex') === JSON.parse(fs.readFileSync(`${dir}/record.json`)).stones[tk].sha256;
console.log(JSON.stringify({ ...JSON.parse(body), fingerprint_matches: ok }, null, 1));
