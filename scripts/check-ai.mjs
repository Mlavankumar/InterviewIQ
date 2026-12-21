/**
 * AI configuration check.
 *
 *   node scripts/check-ai.mjs
 *
 * Reads .env.local, lists the models the key can actually use, and makes one
 * tiny live call with the configured model. Exists because a wrong model name
 * surfaces as a bare 404 with no body, which is impossible to diagnose from
 * the app's error alone.
 *
 * Prints no secrets.
 */
import fs from "node:fs";
import path from "node:path";

function readEnv() {
  const out = {};
  for (const file of [".env", ".env.local"]) {
    const p = path.resolve(process.cwd(), file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  return out;
}

const env = readEnv();
const provider = (env.AI_PROVIDER || "gemini").toLowerCase();
const key = env.GEMINI_API_KEY || "";
const model = env.GEMINI_MODEL || env.AI_MODEL || "gemini-3.8-flash";

console.log(`AI_PROVIDER   : ${provider}`);
console.log(`GEMINI_MODEL  : ${model}`);
console.log(`Key present   : ${key ? `yes (${key.length} chars, starts ${key.slice(0, 4)}…)` : "NO"}`);
console.log(`JWT_SECRET    : ${env.JWT_SECRET ? "set" : "MISSING"}`);
console.log(`DATABASE_URL  : ${env.DATABASE_URL || "MISSING"}`);
console.log("");

if (provider !== "gemini") {
  console.log(`AI_PROVIDER is "${provider}" — this check only covers gemini.`);
  process.exit(0);
}
if (!key) {
  console.log("No GEMINI_API_KEY found. Add it to .env.local.");
  process.exit(1);
}

// 1) Which models can this key use?
const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
let usable = [];
try {
  const res = await fetch(listUrl);
  if (!res.ok) {
    console.log(`Listing models failed: HTTP ${res.status}`);
    if (res.status === 400 || res.status === 403) console.log("That usually means the API key is invalid or restricted.");
    process.exit(1);
  }
  const data = await res.json();
  usable = (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""));

  console.log(`Models available to this key (${usable.length}):`);
  for (const m of usable.filter((m) => m.startsWith("gemini"))) console.log(`  ${m}`);
  console.log("");
} catch (e) {
  console.log("Could not reach the Gemini API:", e.message);
  process.exit(1);
}

if (!usable.includes(model)) {
  console.log(`✗ "${model}" is NOT in that list — this is the 404.`);
  const suggest = usable.find((m) => /flash/.test(m));
  if (suggest) console.log(`  Set  GEMINI_MODEL="${suggest}"  in .env.local, then restart.`);
  process.exit(1);
}

// 2) One real call through the same OpenAI-compatible path the app uses.
console.log(`Testing a live call with "${model}" …`);
try {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, max_tokens: 20, messages: [{ role: "user", content: "Reply with the word READY." }] }),
  });
  const body = await res.text();
  if (!res.ok) {
    console.log(`✗ HTTP ${res.status}`);
    console.log(body.slice(0, 500) || "(no body)");
    process.exit(1);
  }
  const json = JSON.parse(body);
  console.log(`✓ Live call succeeded: "${json.choices?.[0]?.message?.content?.trim()}"`);
  console.log("\nYour AI configuration is working.");
} catch (e) {
  console.log("✗ Live call failed:", e.message);
  process.exit(1);
}
