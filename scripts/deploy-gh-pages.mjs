import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const repoRoot = process.cwd();
const dryRun = process.argv.includes("--dry-run");

function runGit(args, envOverrides = {}) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...envOverrides },
  }).trim();
}

function getRepoBasePath() {
  if (process.env.NEXT_PUBLIC_BASE_PATH !== undefined) {
    return process.env.NEXT_PUBLIC_BASE_PATH;
  }
  try {
    const remoteUrl = runGit(["remote", "get-url", "origin"]);
    const match = /\/([^/]+?)(?:\.git)?$/.exec(remoteUrl);
    if (match?.[1]) return `/${match[1]}`;
  } catch {
    // Fallback
  }
  return "/Competency-tracker-";
}

function copyProjectToStage(stageDir) {
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const dirsToCopy = ["src", "public"];
  for (const dir of dirsToCopy) {
    const srcPath = path.join(repoRoot, dir);
    if (fs.existsSync(srcPath)) {
      fs.cpSync(srcPath, path.join(stageDir, dir), { recursive: true });
    }
  }

  const filesToCopy = [
    "next.config.mjs",
    "tsconfig.json",
    "tailwind.config.ts",
    "postcss.config.mjs",
    "package.json",
  ];
  for (const file of filesToCopy) {
    const srcFile = path.join(repoRoot, file);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(stageDir, file));
    }
  }

  const nodeModulesSrc = path.join(repoRoot, "node_modules");
  const nodeModulesDest = path.join(stageDir, "node_modules");
  if (!fs.existsSync(nodeModulesSrc)) {
    throw new Error("node_modules not found. Run npm install first.");
  }
  fs.symlinkSync(
    nodeModulesSrc,
    nodeModulesDest,
    process.platform === "win32" ? "junction" : "dir"
  );
}

function main() {
  const basePath = getRepoBasePath();
  const stageDir = path.join(os.tmpdir(), "competency-tracker-ghpages-stage");
  console.log(`Staging project outside OneDrive at: ${stageDir}`);
  copyProjectToStage(stageDir);

  console.log(`Building static export with NEXT_PUBLIC_BASE_PATH=${basePath}...`);
  const nextBin = path.join(stageDir, "node_modules", "next", "dist", "bin", "next");
  execFileSync(process.execPath, [nextBin, "build"], {
    cwd: stageDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_BASE_PATH: basePath,
    },
  });

  const outDir = path.join(stageDir, "out");
  const indexHtml = path.join(outDir, "index.html");
  const assessmentHtml = path.join(outDir, "assessment", "index.html");
  if (!fs.existsSync(indexHtml) || !fs.existsSync(assessmentHtml)) {
    throw new Error("Static export missing expected index.html or assessment/index.html");
  }

  fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
  console.log("Verified static export artifacts in out/ (index.html, assessment/index.html, .nojekyll).");

  const tempIndex = path.join(stageDir, "gh-pages.index");
  const gitEnv = { GIT_INDEX_FILE: tempIndex };
  const gitDir = path.join(repoRoot, ".git");

  execFileSync("git", [`--git-dir=${gitDir}`, `--work-tree=${outDir}`, "add", "-A"], {
    stdio: "inherit",
    env: { ...process.env, ...gitEnv },
  });

  const treeHash = runGit([`--git-dir=${gitDir}`, "write-tree"], gitEnv);
  const headSha = runGit(["rev-parse", "--short", "HEAD"]);
  const commitHash = runGit(
    [
      `--git-dir=${gitDir}`,
      "commit-tree",
      treeHash,
      "-m",
      `deploy: static export from ${headSha}`,
    ],
    gitEnv
  );

  if (dryRun) {
    console.log(`[dry-run] Created gh-pages commit ${commitHash} (tree ${treeHash}). Skipping push.`);
  } else {
    console.log(`Pushing ${commitHash} to origin/gh-pages...`);
    execFileSync(
      "git",
      [`--git-dir=${gitDir}`, "push", "origin", `${commitHash}:refs/heads/gh-pages`, "--force"],
      { stdio: "inherit" }
    );
    console.log("Successfully published static build to origin/gh-pages!");
  }

  fs.rmSync(stageDir, { recursive: true, force: true });
}

main();
