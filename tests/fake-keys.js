// SC-35 test keys. Every key is built here at run time from a documented prefix, the word FAKE and
// seeded filler, so the repo holds no text that looks like a real secret and none of these is a
// working key for any service.
const LETTERS_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function filler(length, seed = 1, alphabet = LETTERS_DIGITS) {
  // mulberry32: even enough to stand in for a real random token.
  let value = seed >>> 0;
  let out = "";
  for (let index = 0; index < length; index += 1) {
    value = (value + 0x6D2B79F5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out += alphabet[((t ^ (t >>> 14)) >>> 0) % alphabet.length];
  }
  return out;
}

// prefix + "FAKE" + filler, `length` characters after the prefix.
function fakeKey(prefix, length, seed = 7, alphabet = LETTERS_DIGITS) {
  return `${prefix}FAKE${filler(Math.max(0, length - 4), seed, alphabet)}`;
}

const fake = {
  github: () => fakeKey("ghp_", 36, 11),
  githubFineGrained: () => fakeKey("github_pat_", 82, 12, `${LETTERS_DIGITS}_`),
  gitlab: () => fakeKey("glpat-", 20, 13),
  openai: () => fakeKey("sk-proj-", 48, 14),
  anthropic: () => fakeKey("sk-ant-api03-", 64, 15),
  stripe: () => fakeKey("sk_test_", 24, 16),
  aws: () => fakeKey("AKIA", 16, 17, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"),
  google: () => fakeKey("AIza", 35, 18),
  slack: () => fakeKey("xoxb-", 40, 19),
  npm: () => fakeKey("npm_", 36, 20),
  jwt: () => `eyJ${filler(16, 21)}.eyJ${filler(24, 22)}.${fakeKey("", 30, 23)}`,
  privateKey: () => ["-----BEGIN", "OPENSSH PRIVATE KEY-----"].join(" "),
  // Cloudflare API tokens have no prefix: 40 letters, digits, - and _.
  cloudflare: () => fakeKey("", 40, 24),
  // A pasted password: one word of mixed letters and digits.
  password: () => `FAKE${filler(10, 25)}9x`
};

module.exports = { fakeKey, filler, fake };
