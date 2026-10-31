// node scripts/make-token.mjs <claude|openclaw>   (reads BRIDGE_JWT_SECRET)
import jwt from 'jsonwebtoken';

const role = process.argv[2];
if (!['claude', 'openclaw'].includes(role) || !process.env.BRIDGE_JWT_SECRET) {
    console.error('usage: BRIDGE_JWT_SECRET=... node scripts/make-token.mjs <claude|openclaw>');
    process.exit(1);
}
console.log(jwt.sign({ email: `${role}@bridge`, role }, process.env.BRIDGE_JWT_SECRET));
