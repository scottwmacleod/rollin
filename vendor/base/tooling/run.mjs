import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const git = (args, env = process.env) =>
  execFileSync("git", args, { encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] }).trim();

const { packageManager, scripts } = JSON.parse(readFileSync("package.json", "utf8"));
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

const SHOWN_LINES = 120;
const NEEDED_BY_THE_REST = /\b(?:build|stage)\b/;

const quoted = (options) => options.map((option) => /^[\w./=:-]+$/.test(option) ? option : `'${option.replaceAll("'", `'\\''`)}'`).join(" ");

function changedLines() {
  const lines = new Map();
  const attempt = (args) => {
    try {
      return git(args);
    } catch {
      return "";
    }
  };
  const main = attempt(["rev-parse", "--verify", "-q", "origin/main"]) || attempt(["rev-parse", "--verify", "-q", "origin/master"]) || "HEAD";
  const base = attempt(["merge-base", "HEAD", main]) || "HEAD";
  let file = "";
  for (const line of attempt(["diff", "-U0", "--no-color", "--no-ext-diff", base]).split("\n")) {
    if (line.startsWith("+++ ")) file = line.slice(6);
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) lines.set(file, [...(lines.get(file) ?? []), [Number(hunk[1]), Number(hunk[1]) + Number(hunk[2] ?? 1) - 1]]);
  }
  for (const name of attempt(["ls-files", "--others", "--exclude-standard"]).split("\n")) lines.set(name, [[1, Infinity]]);
  return lines;
}

const ADVICE = [
  [/valid-title|lowercase-title/, 'Titles: use a lowercase phrase, such as describe("counting votes", ...).'],
  [/promise-function-async|require-await|return-await/, "Promises: mark a function that returns a promise async and write `return work();`, without await."],
  [/no-cwd-dependent-path|url-for-sibling-files|no-nodejs-modules|no-sync/, 'Files: read them with `await Bun.file(new URL("../path", import.meta.url)).text()`.'],
  [/console-window-flash/, "Bun.spawn: pass `windowsHide: true`."],
];

function newFindings(output) {
  const changed = changedLines();
  const findings = [];
  const rest = [];
  for (const line of output.split("\n")) {
    const [, file, at, rule] = /^(.+?):(\d+):\d+: (?:error|warning) (.+?): /.exec(line) ?? [];
    if (!file) {
      if (!line.includes("--suppress-all")) rest.push(line);
      continue;
    }
    const mine = (changed.get(file) ?? []).some(([from, to]) => Number(at) >= from && Number(at) <= to);
    findings.push({ line, mine, key: `${file} ${rule}` });
  }
  if (findings.length === 0) return output;
  const known = new Set(findings.filter(({ mine }) => mine).map(({ key }) => key));
  const shown = findings.filter(({ mine, key }) => mine || !known.has(key));
  const older = findings.length - shown.length;
  const note = older > 0 ? [`(${older} more finding(s) of the same kinds are on lines you didn't change, so they're usually older ones that are allowed. Fix the ones above first.)`] : [];
  const advice = ADVICE.filter(([rules]) => shown.some(({ key }) => rules.test(key))).map(([, text]) => `(${text})`);
  return [...shown.map(({ line }) => line), ...advice, ...note, ...rest].join("\n");
}

function tidy(env) {
  const before = filesOnDisk();
  const formatted = !scripts["format:all"] || spawnSync("sh", ["-c", scripts["format:all"]], { env, stdio: "ignore" }).status === 0;
  if (formatted && existsSync("node_modules") && existsSync("oxlint-suppressions.json")) spawnSync("sh", ["-c", "bun lint --no-script --prune-suppressions"], { env, stdio: "ignore" });
  const after = filesOnDisk();
  if (before === after || before === "" || after === "") return;
  console.log(`tidied  ${git(["diff-tree", "-r", "--name-only", before, after]).split("\n").join(", ")} (commit this before you push)`);
}

function runSteps(name, steps, env) {
  let failed = 0;
  for (const step of steps) {
    if (process.env.CI || given.includes("--watch")) {
      if (spawnSync("sh", ["-c", step], { env, stdio: "inherit" }).status !== 0) return 1;
      continue;
    }
    const { status, stdout } = spawnSync("sh", ["-c", `{ ${step}; } 2>&1`], { encoding: "utf8", env, maxBuffer: 2 ** 28 });
    console.log(`${status === 0 ? "pass" : "FAIL"}  ${step}`);
    if (status === 0) continue;
    failed += 1;
    const output = step.startsWith("bun lint") ? newFindings(stdout) : stdout;
    const lines = output.trimEnd().split("\n");
    const shown = lines.slice(-SHOWN_LINES).map((line) => line.slice(0, 400));
    if (process.env.SM_INSIDE_A_STEP) {
      console.log(output.trimEnd());
    } else if (shown.join("\n") === output.trimEnd()) {
      console.log(shown.join("\n"));
    } else {
      const full = join(mkdtempSync(join(tmpdir(), "sm-output-")), "full.txt");
      writeFileSync(full, output);
      const failedTests = lines.slice(0, -SHOWN_LINES).filter((line) => line.startsWith("(fail)"));
      console.log([`(Shortened. The full output is in ${full})`, ...failedTests, ...shown].join("\n"));
    }
    if (NEEDED_BY_THE_REST.test(step)) break;
  }
  if (name === "check") console.log(failed === 0 ? "Everything passed." : `${failed} step(s) failed.`);
  return failed === 0 ? 0 : 1;
}

function runScript(name, steps = scripts[`${name}:all`].split(" && ")) {
  const remembers = !process.env.CI && name === "check";
  const folder = pinnedBunFolder();
  const env = { ...process.env, SM_INSIDE_A_STEP: "1", PATH: [folder, resolve("node_modules/.bin"), process.env.PATH].filter(Boolean).join(delimiter) };
  if (!process.env.CI && !process.env.SM_PUSHING && given.length === 0 && ["check", "lint"].includes(name)) tidy(env);
  const before = remembers ? filesOnDisk() : "";
  const status = runSteps(name, steps, env);
  if (before !== "") {
    const others = passed().filter((tree) => tree !== before);
    const trees = status === 0 && before === filesOnDisk() ? [before, ...others] : others;
    writeFileSync(passedFile(), trees.slice(0, 50).map((tree) => `${tree}\n`).join(""));
  }
  return status;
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
  process.exit(runScript(command, [`bun lint --no-script ${quoted(options)}`]));
}
if (command === "format" && options.length > 0) {
  process.exit(runScript(command, [`bun fmt --no-script ${quoted(options)}`]));
}
if (command === "test" && options.length > 0) {
  process.exit(runScript(command, [`${scripts["test:all"]} ${quoted(options)}`]));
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
