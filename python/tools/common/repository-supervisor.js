#!/usr/bin/env node
/**
 * MedOrbits Repository Supervisor
 * Version: 1.0.0
 * Requires: Node.js >= 22, ES modules
 *
 * Continuous polling supervisor with bounded, allowlisted repairs.
 * Publishing is deliberately delegated to a tag-gated GitHub Actions workflow.
 * Security exceptions are read-only records; they never disable security gates.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const VERSION = "1.0.0";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CONFIG_PATH = path.join(ROOT, "tools", "repository-supervisor.config.json");
const STATE_DIR = path.join(ROOT, ".medorbits-supervisor");
const LOG_DIR = path.join(STATE_DIR, "logs");
const BACKUP_DIR = path.join(STATE_DIR, "backups");
const AUDIT_FILE = path.join(STATE_DIR, "audit.jsonl");
const LOG_FILE = path.join(LOG_DIR, "supervisor.log");

const DEFAULTS = {
  pollIntervalMs: 3000,
  debounceMs: 1200,
  maxFiles: 100000,
  maxFileBytes: 5 * 1024 * 1024,
  commandTimeoutMs: 180000,
  maxOutputBytes: 1024 * 1024,
  ignoredDirectories: [
    ".git", "node_modules", ".next", "dist", "build", "coverage",
    ".cache", ".turbo", ".venv", "venv", ".medorbits-supervisor"
  ],
  ignoredFiles: [
    ".env", ".env.local", ".env.production", "deployment/.env"
  ],
  validationCommands: [
    { name: "repository-validation", command: "node", args: ["tools/validate-repository.js", "--strict"] },
    { name: "lockfile-validation", command: "node", args: ["tools/validate-lockfiles.js", "--strict"] },
    { name: "repository-verification", command: "bash", args: ["tools/VERIFY.sh", "--strict", "--json"] }
  ],
  repairs: {
    enabled: true,
    jsonCanonicalization: true,
    ensureFinalNewline: true,
    allowedExtensions: [".json", ".md", ".yml", ".yaml", ".js", ".mjs", ".cjs", ".css", ".html", ".sh", ".py"],
    maxRepairsPerCycle: 100
  },
  security: {
    exceptionsFile: "tools/security-exceptions.json",
    requireExpiry: true,
    maxExceptionDays: 90
  }
};

function now() { return new Date().toISOString(); }
function mkdirs() {
  for (const dir of [STATE_DIR, LOG_DIR, BACKUP_DIR]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}
function log(level, message, details = undefined) {
  mkdirs();
  const line = `${now()} ${level.toUpperCase()} ${message}${details ? " " + JSON.stringify(details) : ""}`;
  process.stdout.write(line + "\n");
  try {
    fs.appendFileSync(LOG_FILE, line + "\n", { mode: 0o600 });
    const st = fs.statSync(LOG_FILE);
    if (st.size > 5 * 1024 * 1024) {
      const rotated = `${LOG_FILE}.${Date.now()}`;
      fs.renameSync(LOG_FILE, rotated);
      const old = fs.readdirSync(LOG_DIR).filter(n => n.startsWith("supervisor.log.")).sort();
      for (const name of old.slice(0, Math.max(0, old.length - 3))) fs.rmSync(path.join(LOG_DIR, name), { force: true });
    }
  } catch { /* stdout remains available if log storage is read-only */ }
}
function audit(event, data = {}) {
  mkdirs();
  const record = { timestamp: now(), event, ...data };
  fs.appendFileSync(AUDIT_FILE, JSON.stringify(record) + "\n", { mode: 0o600 });
}
function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULTS, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    log("info", "Created default supervisor configuration", { path: path.relative(ROOT, CONFIG_PATH) });
  }
  const user = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  return {
    ...DEFAULTS, ...user,
    repairs: { ...DEFAULTS.repairs, ...(user.repairs || {}) },
    security: { ...DEFAULTS.security, ...(user.security || {}) }
  };
}
function insideRoot(p) {
  const rel = path.relative(ROOT, p);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
function isIgnored(rel, config) {
  const normalized = rel.split(path.sep).join("/");
  if (config.ignoredFiles.includes(normalized)) return true;
  const parts = normalized.split("/");
  return parts.some(part => config.ignoredDirectories.includes(part)) ||
    /(^|\/)\.env(\.|$)/i.test(normalized) ||
    /(^|\/)(id_rsa|id_ed25519|.*\.pem|.*\.key)$/i.test(normalized);
}
function snapshot(config) {
  const found = new Map();
  let count = 0;
  function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { log("warn", "Cannot scan directory", { dir, error: e.message }); return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(ROOT, full);
      if (!insideRoot(full) || isIgnored(rel, config)) continue;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { walk(full); continue; }
      if (!entry.isFile()) continue;
      if (++count > config.maxFiles) throw new Error(`File scan limit exceeded (${config.maxFiles})`);
      try {
        const st = fs.statSync(full);
        found.set(rel, `${st.size}:${st.mtimeMs}:${st.ino}:${st.mode}`);
      } catch { /* transient editor rename/deletion */ }
    }
  }
  walk(ROOT);
  return found;
}
function diffSnapshots(a, b) {
  const changed = [];
  for (const [name, sig] of b) if (!a.has(name)) changed.push({ path: name, type: "created" }); else if (a.get(name) !== sig) changed.push({ path: name, type: "modified" });
  for (const name of a.keys()) if (!b.has(name)) changed.push({ path: name, type: "deleted" });
  return changed;
}
function safeRead(file, maxBytes) {
  const full = path.resolve(ROOT, file);
  if (!insideRoot(full)) throw new Error(`Path outside repository: ${file}`);
  const st = fs.lstatSync(full);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error(`Not a regular file: ${file}`);
  if (st.size > maxBytes) throw new Error(`File too large for repair: ${file}`);
  return fs.readFileSync(full);
}
function backupBeforeWrite(file, original) {
  mkdirs();
  const safe = file.replaceAll(/[^a-zA-Z0-9._-]/g, "_");
  const name = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safe}.bak`;
  const target = path.join(BACKUP_DIR, name);
  fs.writeFileSync(target, original, { flag: "wx", mode: 0o600 });
  audit("backup-created", { file, backup: path.relative(ROOT, target), sha256: crypto.createHash("sha256").update(original).digest("hex") });
  return target;
}
function atomicWrite(file, bytes) {
  const full = path.resolve(ROOT, file);
  if (!insideRoot(full)) throw new Error("Refusing write outside repository");
  const st = fs.lstatSync(full);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error("Refusing to replace non-regular file");
  const temp = path.join(path.dirname(full), `.${path.basename(full)}.${crypto.randomBytes(6).toString("hex")}.tmp`);
  fs.writeFileSync(temp, bytes, { flag: "wx", mode: st.mode & 0o777 });
  fs.renameSync(temp, full);
}
function repairFiles(changes, config) {
  if (!config.repairs.enabled) return;
  let repaired = 0;
  for (const item of changes) {
    if (repaired >= config.repairs.maxRepairsPerCycle) break;
    if (!["created", "modified"].includes(item.type)) continue;
    const ext = path.extname(item.path).toLowerCase();
    if (!config.repairs.allowedExtensions.includes(ext)) continue;
    let original;
    try { original = safeRead(item.path, config.maxFileBytes); } catch { continue; }
    let next = Buffer.from(original);
    const text = original.toString("utf8");
    if (text.includes("\u0000") || text.includes("\uFFFD")) continue;
    let reason = [];
    if (ext === ".json" && config.repairs.jsonCanonicalization) {
      try {
        const parsed = JSON.parse(text);
        const canonical = JSON.stringify(parsed, null, 2) + "\n";
        if (canonical !== text) { next = Buffer.from(canonical); reason.push("canonical-json-format"); }
      } catch { /* invalid JSON is never rewritten */ }
    }
    if (config.repairs.ensureFinalNewline && next.length > 0 && next[next.length - 1] !== 0x0a) {
      next = Buffer.concat([next, Buffer.from("\n")]);
      reason.push("final-newline");
    }
    if (reason.length === 0 || next.equals(original)) continue;
    try {
      backupBeforeWrite(item.path, original);
      atomicWrite(item.path, next);
      audit("automatic-repair", { file: item.path, reasons: reason, before: crypto.createHash("sha256").update(original).digest("hex"), after: crypto.createHash("sha256").update(next).digest("hex") });
      log("info", "Applied safe formatting repair", { file: item.path, reasons: reason });
      repaired++;
    } catch (e) {
      audit("repair-failed", { file: item.path, error: e.message });
      log("error", "Repair failed", { file: item.path, error: e.message });
    }
  }
}
function loadSecurityExceptions(config) {
  const file = path.resolve(ROOT, config.security.exceptionsFile);
  if (!insideRoot(file) || !fs.existsSync(file)) return [];
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error("Security exception registry must be a regular file");
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(parsed.exceptions)) throw new Error("Security exception registry must contain an exceptions array");
  const current = Date.now();
  for (const item of parsed.exceptions) {
    if (!item.id || !item.reason || !item.owner || !item.expiresAt) throw new Error("Every security exception needs id, reason, owner and expiresAt");
    const expiry = Date.parse(item.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= current) throw new Error(`Expired or invalid security exception: ${item.id}`);
    const days = (expiry - current) / 86400000;
    if (config.security.requireExpiry && days > config.security.maxExceptionDays) throw new Error(`Exception exceeds maximum duration: ${item.id}`);
    if (item.readOnly !== true) throw new Error(`Exception must be explicitly readOnly: ${item.id}`);
    if (item.bypassSecurity !== false) throw new Error(`Security bypass is prohibited: ${item.id}`);
  }
  audit("security-exceptions-reviewed", { count: parsed.exceptions.length, registry: config.security.exceptionsFile });
  return parsed.exceptions;
}
function runCommand(spec, config) {
  return new Promise(resolve => {
    if (!spec || typeof spec.command !== "string" || !Array.isArray(spec.args)) return resolve({ name: spec?.name || "invalid", code: 2, output: "Invalid command specification" });
    const started = Date.now();
    const child = spawn(spec.command, spec.args, {
      cwd: ROOT, shell: false, windowsHide: true,
      env: { ...process.env, CI: "1", MEDORBITS_SUPERVISOR: "1" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    let bytes = 0;
    const collect = chunk => {
      bytes += chunk.length;
      if (bytes <= config.maxOutputBytes) output += chunk.toString("utf8");
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    let exited = false;
    const timeout = setTimeout(() => {
      if (exited) return;
      child.kill("SIGTERM");
      setTimeout(() => { if (!exited) child.kill("SIGKILL"); }, 3000).unref();
    }, config.commandTimeoutMs);
    child.on("error", e => {
      clearTimeout(timeout);
      resolve({ name: spec.name, code: 2, durationMs: Date.now() - started, output: `${output}\n${e.message}` });
    });
    child.on("close", code => {
      exited = true;
      clearTimeout(timeout);
      resolve({ name: spec.name, code: code ?? 2, durationMs: Date.now() - started, output: output + (bytes > config.maxOutputBytes ? "\n[output truncated]" : "") });
    });
  });
}
async function validate(config) {
  log("info", "Validation cycle started");
  const exceptions = loadSecurityExceptions(config);
  log("info", "Security exception registry is read-only; no controls are bypassed", { recordedExceptions: exceptions.length });
  const results = [];
  for (const spec of config.validationCommands) {
    if (spec.command === "bash" && process.platform === "win32") {
      results.push({ name: spec.name, code: 2, output: "Bash unavailable on Windows; configure an equivalent verifier command." });
      continue;
    }
    const result = await runCommand(spec, config);
    results.push(result);
    log(result.code === 0 ? "info" : "error", `Validator ${result.name} ${result.code === 0 ? "passed" : "failed"}`, { code: result.code, durationMs: result.durationMs });
    audit("validator-result", { name: result.name, code: result.code, durationMs: result.durationMs });
  }
  const passed = results.every(r => r.code === 0);
  audit("validation-cycle-complete", { passed, results: results.map(({ name, code, durationMs }) => ({ name, code, durationMs })) });
  log(passed ? "info" : "error", `Validation cycle ${passed ? "passed" : "failed"}`);
  return passed;
}
function parseArgs(argv) {
  const opts = { once: false, interval: null, debounce: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--once") opts.once = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--version") opts.version = true;
    else if (a === "--interval") opts.interval = Number(argv[++i]);
    else if (a === "--debounce") opts.debounce = Number(argv[++i]);
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node tools/repository-supervisor.js [--once] [--interval MS] [--debounce MS] [--help] [--version]");
    return;
  }
  if (args.version) { console.log(VERSION); return; }
  mkdirs();
  const config = loadConfig();
  if (args.interval) config.pollIntervalMs = args.interval;
  if (args.debounce) config.debounceMs = args.debounce;
  for (const n of ["pollIntervalMs", "debounceMs", "maxFiles", "commandTimeoutMs"]) {
    if (!Number.isSafeInteger(config[n]) || config[n] < 250) throw new Error(`Invalid config value: ${n}`);
  }
  let current = snapshot(config);
  let busy = false;
  let pending = false;
  let stopping = false;
  let debounceTimer;
  let pollTimer;
  const schedule = reason => {
    pending = true;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      if (busy || stopping) return;
      busy = true;
      pending = false;
      try {
        await validate(config);
        // A formatting repair can change files; take a fresh snapshot after it.
        current = snapshot(config);
      } catch (e) {
        log("error", "Validation supervisor cycle error", { error: e.message });
        audit("supervisor-error", { error: e.message });
      } finally {
        busy = false;
        if (pending && !stopping) schedule("queued-change");
      }
    }, config.debounceMs);
    log("info", "Validation scheduled", { reason });
  };
  const stop = signal => {
    if (stopping) return;
    stopping = true;
    clearInterval(pollTimer);
    clearTimeout(debounceTimer);
    audit("supervisor-stopped", { signal });
    log("info", "Supervisor stopped", { signal });
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  log("info", `MedOrbits Repository Supervisor v${VERSION} started`, { root: ROOT, mode: args.once ? "once" : "continuous" });
  audit("supervisor-started", { version: VERSION, platform: os.platform(), pid: process.pid });
  if (args.once) {
    await validate(config);
    return;
  }
  schedule("startup");
  pollTimer = setInterval(() => {
    if (stopping) return;
    try {
      const next = snapshot(config);
      const changes = diffSnapshots(current, next);
      if (changes.length) {
        current = next;
        log("info", "Repository changes detected", { count: changes.length, changes: changes.slice(0, 30) });
        audit("repository-changes-detected", { count: changes.length, changes: changes.slice(0, 100) });
        repairFiles(changes, config);
        // Refresh after repairs so supervisor does not loop on its own writes.
        current = snapshot(config);
        schedule("repository-change");
      }
    } catch (e) {
      log("error", "Repository scan failed; monitoring will continue", { error: e.message });
      audit("scan-failed", { error: e.message });
    }
  }, config.pollIntervalMs);
}
main().catch(error => {
  console.error(`[MedOrbits Supervisor] Fatal startup error: ${error.message}`);
  process.exitCode = 2;
});
