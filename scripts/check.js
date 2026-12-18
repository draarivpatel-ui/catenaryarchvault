"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const ignored = new Set([".git", "node_modules"]);
const failures = [];
const files = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile()) files.push(full);
  }
}

function containsSequence(buffer, sequence) {
  outer: for (let i = 0; i <= buffer.length - sequence.length; i += 1) {
    for (let j = 0; j < sequence.length; j += 1) {
      if (buffer[i + j] !== sequence[j]) continue outer;
    }
    return true;
  }
  return false;
}

function requireFile(relative) {
  if (!fs.existsSync(path.join(root, relative))) failures.push("missing required file " + relative);
}

walk(root);

for (const relative of [
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "sw.js",
  "package.json",
  "src/app.js",
  "src/catenaryarchvault_engine.js",
  "tests/catenaryarchvault.test.mjs",
  "assets/icon-192.png",
  "assets/icon-512.png"
]) {
  requireFile(relative);
}

const forbidden = [
  { name: "insecure web scheme", sequence: [104, 116, 116, 112, 58, 47, 47] },
  { name: "secure web scheme", sequence: [104, 116, 116, 112, 115, 58, 47, 47] },
  { name: "em dash bytes", sequence: [0xe2, 0x80, 0x94] },
  { name: "en dash bytes", sequence: [0xe2, 0x80, 0x93] }
];

for (const file of files) {
  const buffer = fs.readFileSync(file);
  const relative = path.relative(root, file);
  for (const item of forbidden) {
    if (containsSequence(buffer, item.sequence)) failures.push(relative + " contains " + item.name);
  }
}

for (const file of files.filter((name) => /\.(?:js|mjs)$/i.test(name))) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failures.push(path.relative(root, file) + " syntax check failed: " + (result.stderr || result.stdout).trim());
  }
}

try {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  if (!packageJson.dependencies || Object.keys(packageJson.dependencies).length !== 0) failures.push("dependencies must be empty");
  if (!packageJson.devDependencies || Object.keys(packageJson.devDependencies).length !== 0) failures.push("devDependencies must be empty");
} catch (error) {
  failures.push("package.json parse failed: " + error.message);
}

try {
  JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
} catch (error) {
  failures.push("manifest parse failed: " + error.message);
}

for (const icon of ["assets/icon-192.png", "assets/icon-512.png"]) {
  const full = path.join(root, icon);
  if (fs.existsSync(full)) {
    const buffer = fs.readFileSync(full);
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!containsSequence(buffer.subarray(0, 8), signature)) {
      failures.push(icon + " is not a PNG");
    } else {
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      const expected = Number(icon.match(/icon-(\d+)\.png/)[1]);
      if (width !== expected || height !== expected) failures.push(icon + " dimensions are " + width + "x" + height);
    }
  }
}

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write("CHECK_FAIL " + failure + "\n");
  process.exitCode = 1;
} else {
  process.stdout.write("CHECK_OK files=" + files.length + "\n");
}
