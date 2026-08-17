import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { BundleError, bundleFile, loadPartials, parseVars } from "./bundle.ts";

export type CliOptions = {
  main: string;
  partials: string;
  vars: Record<string, string>;
  out: string | null;
  maxDepth: number;
  list: boolean;
  check: boolean;
  strict: boolean;
  help: boolean;
};

export const USAGE = [
  "usage: pbundle <main.md> [options]",
  "",
  "  --partials <dir>   directory holding *.md partials (default: partials)",
  "  --var key=value    value for @var(name) placeholders, repeatable",
  "  --out <file>       write the bundle to a file instead of stdout",
  "  --max-depth <n>    include nesting limit (default: 8)",
  "  --list             print partial names and exit",
  "  --check            resolve the bundle without printing it",
  "  --strict           exit 1 when a variable stays unresolved",
  "",
].join("\n");

const VALUE_FLAGS = new Set(["--partials", "--var", "--out", "--max-depth"]);

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    main: "",
    partials: "partials",
    vars: {},
    out: null,
    maxDepth: 8,
    list: false,
    check: false,
    strict: false,
    help: false,
  };
  const pairs: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (VALUE_FLAGS.has(arg)) {
      const value = argv[index + 1];
      if (value === undefined) throw new BundleError("usage", `missing value for ${arg}`);
      index += 1;
      if (arg === "--partials") options.partials = value;
      else if (arg === "--out") options.out = value;
      else if (arg === "--var") pairs.push(value);
      else options.maxDepth = Number.parseInt(value, 10);
    } else if (arg === "--list") {
      options.list = true;
    } else if (arg === "--check") {
      options.check = true;
    } else if (arg === "--strict") {
      options.strict = true;
    } else if (arg.startsWith("-")) {
      throw new BundleError("usage", `unknown flag ${arg}`);
    } else if (options.main === "") {
      options.main = arg;
    } else {
      throw new BundleError("usage", `unexpected argument ${arg}`);
    }
  }
  if (!Number.isInteger(options.maxDepth) || options.maxDepth < 1) {
    throw new BundleError("usage", "--max-depth must be a positive integer");
  }
  options.vars = parseVars(pairs);
  return options;
}

function report(error: unknown): number {
  if (error instanceof BundleError) {
    process.stderr.write(`pbundle: ${error.message}\n`);
    return error.code === "usage" ? 2 : 1;
  }
  process.stderr.write(`pbundle: ${String(error)}\n`);
  return 1;
}

export async function run(argv: string[], print: (text: string) => void): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    return report(error);
  }
  if (options.help) {
    print(USAGE);
    return 0;
  }
  try {
    if (options.list) {
      const partials = await loadPartials(options.partials);
      print(`${[...partials.keys()].join("\n")}\n`);
      return 0;
    }
    if (options.main === "") throw new BundleError("usage", "missing main template path");
    const result = await bundleFile(options.main, {
      partialsDir: options.partials,
      vars: options.vars,
      maxDepth: options.maxDepth,
    });
    if (options.strict && result.missingVars.length > 0) {
      throw new BundleError("missing-var", `unresolved variables: ${result.missingVars.join(", ")}`);
    }
    if (options.check) {
      print(`ok: ${result.used.length} partials\n`);
      return 0;
    }
    if (options.out === null) {
      print(result.text);
      return 0;
    }
    await writeFile(options.out, result.text, "utf8");
    print(`wrote ${options.out}\n`);
    return 0;
  } catch (error) {
    return report(error);
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = await run(process.argv.slice(2), (text) => process.stdout.write(text));
}
