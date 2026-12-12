#!/usr/bin/env node

import { execFile as execFileCallback } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const scriptRoot = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(scriptRoot, "..");
const sourceReleaseScript = path.join(scriptRoot, "package-release.mjs");
const sourceReadinessScript = path.join(scriptRoot, "release-readiness.mjs");

async function run(command, args, options = {}) {
  // A stalled lock probe must let the parent reach cleanup before the child
  // stops waiting for its next signal. The full fixture builds opt into more.
  return execFile(command, args, { encoding: "utf8", timeout: 30_000, ...options });
}

async function waitForFile(filePath, build) {
  // The first signal follows a clean npm ci, which can take several seconds.
  // Surface a failed child directly instead of hiding it behind a timeout.
  let earlyExit;
  void build.then(
    () => { earlyExit = new Error(`Build stopped before ${path.basename(filePath)}.`); },
    (error) => { earlyExit = error; },
  );
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (earlyExit) throw earlyExit;
    try {
      await stat(filePath);
      return;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for isolated build signal ${path.basename(filePath)}.`);
}

const fixtureParent = await mkdtemp(path.join(tmpdir(), "patterdraw-release-isolation-"));
const fixtureRoot = path.join(fixtureParent, "repo");
const fixtureRemote = path.join(fixtureParent, "origin.git");
const readyPath = path.join(fixtureParent, "build-ready");
const allowReadPath = path.join(fixtureParent, "allow-read");
const readDonePath = path.join(fixtureParent, "read-done");
const allowFinishPath = path.join(fixtureParent, "allow-finish");
const safeSource = "committed source\n";
const safeDependency = "committed dependency\n";
let activeBuild;

function startFixtureBuild(args) {
  const build = run(process.execPath, args, {
    cwd: fixtureRoot,
    timeout: 120_000,
    env: {
      ...process.env,
      PATTERDRAW_ISOLATION_ALLOW_FINISH: allowFinishPath,
      PATTERDRAW_ISOLATION_ALLOW_READ: allowReadPath,
      PATTERDRAW_ISOLATION_READ_DONE: readDonePath,
      PATTERDRAW_ISOLATION_READY: readyPath,
    },
  });
  activeBuild = build;
  const finished = () => { activeBuild = undefined; };
  void build.then(finished, finished);
  return build;
}

try {
  await mkdir(path.join(fixtureRoot, "scripts"), { recursive: true });
  await mkdir(path.join(fixtureRoot, "licenses"), { recursive: true });
  await mkdir(path.join(fixtureRoot, "public"), { recursive: true });
  await mkdir(path.join(fixtureRoot, "vendor", "fixture-dependency"), { recursive: true });
  await copyFile(sourceReleaseScript, path.join(fixtureRoot, "scripts", "package-release.mjs"));
  await copyFile(sourceReadinessScript, path.join(fixtureRoot, "scripts", "release-readiness.mjs"));
  await copyFile(
    path.join(scriptRoot, "verify-geogon-vendor.mjs"),
    path.join(fixtureRoot, "scripts", "verify-geogon-vendor.mjs"),
  );
  await cp(path.join(sourceRoot, "public", "geogon"), path.join(fixtureRoot, "public", "geogon"), {
    recursive: true,
  });
  await cp(path.join(sourceRoot, "licenses"), path.join(fixtureRoot, "licenses"), {
    recursive: true,
  });
  await writeFile(path.join(fixtureRoot, ".gitignore"), "node_modules/\ndist/\n.patterdraw-dist-stage-*/\n.patterdraw-release.lock/\n");
  await writeFile(path.join(fixtureRoot, "LICENSE"), "fixture license\n");
  await writeFile(path.join(fixtureRoot, "THIRD_PARTY_NOTICES.md"), "fixture notices\n");
  await writeFile(path.join(fixtureRoot, "licenses", "Fixture-LICENSE.txt"), "fixture dependency license\n");
  await writeFile(path.join(fixtureRoot, "source.txt"), safeSource);
  await writeFile(
    path.join(fixtureRoot, "vendor", "fixture-dependency", "package.json"),
    `${JSON.stringify({ name: "fixture-dependency", version: "1.0.0" }, null, 2)}\n`,
  );
  await writeFile(path.join(fixtureRoot, "vendor", "fixture-dependency", "value.txt"), safeDependency);
  await writeFile(
    path.join(fixtureRoot, "package.json"),
    `${JSON.stringify({
      name: "patterdraw-release-isolation-fixture",
      version: "1.0.0",
      private: true,
      type: "module",
      scripts: { build: "node scripts/fixture-build.mjs" },
      dependencies: { "fixture-dependency": "file:vendor/fixture-dependency" },
    }, null, 2)}\n`,
  );
  await writeFile(
    path.join(fixtureRoot, "scripts", "fixture-build.mjs"),
    `import { copyFile, cp, mkdir, readFile, writeFile } from "node:fs/promises";

async function waitForSignal(filePath) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    try {
      await readFile(filePath);
      return;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for parent test signal " + filePath);
}

await writeFile(process.env.PATTERDRAW_ISOLATION_READY, "ready\\n");
await waitForSignal(process.env.PATTERDRAW_ISOLATION_ALLOW_READ);
const source = await readFile("source.txt", "utf8");
const dependency = await readFile("node_modules/fixture-dependency/value.txt", "utf8");
await writeFile(process.env.PATTERDRAW_ISOLATION_READ_DONE, "read\\n");
await waitForSignal(process.env.PATTERDRAW_ISOLATION_ALLOW_FINISH);
await mkdir("dist/licenses", { recursive: true });
await cp("public/geogon", "dist/geogon", { recursive: true });
await cp("licenses", "dist/licenses", { recursive: true });
await writeFile("dist/index.html", source + dependency);
await copyFile("LICENSE", "dist/licenses/PatterDraw-LICENSE.txt");
await copyFile("THIRD_PARTY_NOTICES.md", "dist/licenses/THIRD_PARTY_NOTICES.md");
`,
  );

  await run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: fixtureRoot });
  await run("git", ["init", "--quiet"], { cwd: fixtureRoot });
  await run("git", ["config", "user.name", "PatterDraw Release Test"], { cwd: fixtureRoot });
  await run("git", ["config", "user.email", "release-test@invalid.example"], { cwd: fixtureRoot });
  await run("git", ["commit", "--quiet", "--allow-empty", "-m", "Base"], { cwd: fixtureRoot });
  await run("git", ["add", "."], { cwd: fixtureRoot });
  await run("git", ["commit", "--quiet", "-m", "Fixture"], { cwd: fixtureRoot });
  await run("git", ["init", "--bare", "--quiet", fixtureRemote], { cwd: fixtureRoot });
  await run("git", ["remote", "add", "origin", fixtureRemote], { cwd: fixtureRoot });
  await run("git", ["push", "--quiet", "--set-upstream", "origin", "HEAD:refs/heads/main"], {
    cwd: fixtureRoot,
  });

  const installedNpm = (await run("npm", ["--version"], { cwd: fixtureRoot })).stdout.trim();
  const developmentOverrides = /^v22\.13\.\d+$/.test(process.version) && installedNpm === "11.12.1"
    ? []
    : ["--allow-toolchain-mismatch-development"];
  const packagingArguments = ["scripts/package-release.mjs", "--build", ...developmentOverrides];

  const packaging = startFixtureBuild(packagingArguments);
  await waitForFile(readyPath, packaging);
  try {
    await run(process.execPath, packagingArguments, { cwd: fixtureRoot });
    throw new Error("A concurrent release command unexpectedly acquired the release lock.");
  } catch (error) {
    if (!String(error?.stderr || error?.message || error).includes("Another release package or verification is active")) {
      throw error;
    }
  }
  await writeFile(path.join(fixtureRoot, "source.txt"), "transient uncommitted source\n");
  const installedDependency = path.join(fixtureRoot, "node_modules", "fixture-dependency", "value.txt");
  await writeFile(installedDependency, "transient dependency bytes\n");
  await writeFile(allowReadPath, "read now\n");
  await waitForFile(readDonePath, packaging);
  await writeFile(path.join(fixtureRoot, "source.txt"), safeSource);
  await writeFile(installedDependency, safeDependency);
  await writeFile(allowFinishPath, "finish now\n");
  await packaging;

  const packagedSource = await readFile(path.join(fixtureRoot, "dist", "release", "index.html"), "utf8");
  if (packagedSource !== safeSource + safeDependency) {
    throw new Error("Release included transient source or dependency bytes instead of the committed snapshot.");
  }
  const provenance = JSON.parse(
    await readFile(path.join(fixtureRoot, "dist", "release", "provenance.json"), "utf8"),
  );
  const expectedReleaseMode = developmentOverrides.length > 0 ? "development" : "final";
  if (provenance.releaseMode !== expectedReleaseMode || provenance.source?.dirty !== false) {
    throw new Error("Fixture release did not retain clean, correctly labelled provenance.");
  }

  const verificationArguments = [
    "scripts/package-release.mjs",
    "--verify",
    ...developmentOverrides,
  ];
  await run(process.execPath, verificationArguments, { cwd: fixtureRoot });
  try {
    await run(process.execPath, [
      ...verificationArguments,
      "--allow-unpushed-development",
    ], { cwd: fixtureRoot });
    throw new Error("Release verification unexpectedly accepted different development flags.");
  } catch (error) {
    if (!String(error?.stderr || error?.message || error).match(
      /exact development override flags|cannot be used to verify a final release/,
    )) {
      throw error;
    }
  }

  const installedManifestBeforeRace = await readFile(
    path.join(fixtureRoot, "dist", "release", "release-manifest.json"),
  );
  await Promise.all([
    readyPath,
    allowReadPath,
    readDonePath,
    allowFinishPath,
  ].map((filePath) => rm(filePath, { force: true })));
  const racingPackage = startFixtureBuild(packagingArguments);
  await waitForFile(readyPath, racingPackage);
  const remoteHead = (await run("git", ["rev-parse", "HEAD"], { cwd: fixtureRoot })).stdout.trim();
  const remoteParent = (await run("git", ["rev-parse", "HEAD^"], { cwd: fixtureRoot })).stdout.trim();
  await run("git", ["--git-dir", fixtureRemote, "update-ref", "refs/heads/main", remoteParent], {
    cwd: fixtureRoot,
  });
  await writeFile(allowReadPath, "read now\n");
  await waitForFile(readDonePath, racingPackage);
  await writeFile(allowFinishPath, "finish now\n");
  try {
    await racingPackage;
    throw new Error("Release packaging ignored a remote main change during the build.");
  } catch (error) {
    if (!String(error?.stderr || error?.message || error).match(
      /does not exactly match|Release readiness changed/,
    )) {
      throw error;
    }
  }
  const installedManifestAfterRace = await readFile(
    path.join(fixtureRoot, "dist", "release", "release-manifest.json"),
  );
  if (!installedManifestAfterRace.equals(installedManifestBeforeRace)) {
    throw new Error("A stale-readiness build replaced the canonical release artifact.");
  }
  await run("git", ["--git-dir", fixtureRemote, "update-ref", "refs/heads/main", remoteHead], {
    cwd: fixtureRoot,
  });
  console.log("Immutable release source isolation check passed.");
} finally {
  // A failed assertion or slow startup can leave the fixture waiting on us.
  // Release both gates and wait for the child before removing its workspace.
  const pending = activeBuild;
  if (pending) {
    await Promise.allSettled([
      writeFile(allowReadPath, "cleanup\n"),
      writeFile(allowFinishPath, "cleanup\n"),
      pending,
    ]);
  }
  await rm(fixtureParent, { force: true, recursive: true });
}
