import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const git = (args, env = process.env) =>
  execFileSync("git", args, { encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] }).trim();

const { packageManager } = JSON.parse(readFileSync("package.json", "utf8"));
const wanted = packageManager.replace("bun@", "");

function pinnedBunFolder() {
  if (Bun.semver.order(Bun.version, wanted) >= 0) return null;
  const folder = join(homedir(), ".cache", "sm-bun", wanted);
  if (existsSync(join(folder, "bun"))) return folder;
  console.error(`This repo needs Bun ${wanted} and this is ${Bun.version}. Fetching ${wanted} for this command.`);
  const found = execFileSync(process.execPath, ["x", `bun@${wanted}`, "-e", "console.log(process.execPath)"], {
    cwd: tmpdir(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
  mkdirSync(folder, { recursive: true });
  for (const name of ["bunx", "bun"]) {
    const fresh = join(folder, `${name}-${process.pid}`);
    symlinkSync(found, fresh);
    renameSync(fresh, join(folder, name));
  }
  return folder;
}

const passedFile = () => git(["rev-parse", "--git-path", "sm-passed-checks"]);
const passed = () => (existsSync(passedFile()) ? readFileSync(passedFile(), "utf8").split("\n").filter(Boolean) : []);

function filesOnDisk() {
  const folder = mkdtempSync(join(tmpdir(), "sm-index-"));
  const index = join(folder, "index");
  try {
    copyFileSync(git(["rev-parse", "--git-path", "index"]), index);
    const env = { ...process.env, GIT_INDEX_FILE: index };
    git(["add", "--all"], env);
    return git(["write-tree"], env);
  } catch {
    return "";
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function runScript(name, args = ["run", `${name}:all`]) {
  const remembers = !process.env.CI && name === "check";
  const before = remembers ? filesOnDisk() : "";
  const folder = pinnedBunFolder();
  const bun = folder === null ? process.execPath : join(folder, "bun");
  const path = folder === null ? process.env.PATH : `${folder}${delimiter}${process.env.PATH}`;
  const { status, error } = spawnSync(bun, args, {
    env: { ...process.env, PATH: path },
    stdio: "inherit",
  });
  if (error) throw error;
  if (before !== "") {
    const others = passed().filter((tree) => tree !== before);
    const trees = status === 0 && before === filesOnDisk() ? [before, ...others] : others;
    writeFileSync(passedFile(), trees.slice(0, 50).map((tree) => `${tree}\n`).join(""));
  }
  return status ?? 1;
}

function pushAlreadyPassed() {
  const commits = readFileSync(0, "utf8")
    .split("\n")
    .map((line) => line.split(" ")[1])
    .filter((commit) => commit && !/^0+$/.test(commit));
  const trees = passed();
  return commits.length > 0 && commits.every((commit) => trees.includes(git(["rev-parse", `${commit}^{tree}`])));
}

const [command, ...given] = process.argv.slice(2);
const options = given.filter((option) => option !== "--no-script");
if (command === "lint" && options.length > 0) {
  process.exit(runScript(command, ["lint", "--no-script", ...options]));
}
if (options.length > 0) {
  console.error(`"${command}" takes no options here, but got: ${options.join(" ")}.`);
  process.exit(1);
}
if (command === "--bun-folder") {
  console.log(pinnedBunFolder() ?? "");
} else if (command === "--already-passed") {
  const skip = pushAlreadyPassed();
  if (skip) console.log("These exact files already passed the checks here, so the push doesn't run them again.");
  process.exit(skip ? 0 : 1);
} else {
  process.exit(runScript(command));
}
