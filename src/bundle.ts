import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";

export type PartialMap = Map<string, string>;

export type BundleOptions = {
  partialsDir: string;
  vars: Record<string, string>;
  maxDepth: number;
};

export type BundleResult = {
  text: string;
  used: string[];
  missingVars: string[];
};

const includePattern = (): RegExp => /@include\(\s*([A-Za-z0-9._-]+)\s*\)/g;
const varPattern = (): RegExp => /@var\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g;

export class BundleError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "BundleError";
    this.code = code;
  }
}

export function parseVars(pairs: string[]): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const pair of pairs) {
    const split = pair.indexOf("=");
    if (split <= 0) {
      throw new BundleError("usage", `expected key=value, received "${pair}"`);
    }
    vars[pair.slice(0, split)] = pair.slice(split + 1);
  }
  return vars;
}

export async function loadPartials(dir: string): Promise<PartialMap> {
  const entries = await readdir(dir, { withFileTypes: true });
  const partials: PartialMap = new Map();
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile() || extname(entry.name) !== ".md") continue;
    const name = basename(entry.name, ".md");
    partials.set(name, await readFile(join(dir, entry.name), "utf8"));
  }
  return partials;
}

export function resolveTemplate(
  source: string,
  partials: PartialMap,
  vars: Record<string, string>,
  maxDepth = 8,
): BundleResult {
  const used: string[] = [];
  const missingVars: string[] = [];

  const walk = (text: string, trail: string[], depth: number): string => {
    if (depth > maxDepth) {
      throw new BundleError("depth", `include depth exceeded: ${trail.join(" -> ")}`);
    }
    const expanded = text.replace(includePattern(), (_match: string, name: string) => {
      const partial = partials.get(name);
      if (partial === undefined) {
        throw new BundleError("missing-partial", `unknown partial "${name}"`);
      }
      if (trail.includes(name)) {
        throw new BundleError("cycle", `include cycle: ${[...trail, name].join(" -> ")}`);
      }
      if (!used.includes(name)) used.push(name);
      return walk(partial, [...trail, name], depth + 1);
    });
    return expanded.replace(varPattern(), (match: string, name: string) => {
      const value = vars[name];
      if (value === undefined) {
        if (!missingVars.includes(name)) missingVars.push(name);
        return match;
      }
      return value;
    });
  };

  return { text: walk(source, [], 0), used, missingVars };
}

export async function bundleFile(mainPath: string, options: BundleOptions): Promise<BundleResult> {
  const source = await readFile(mainPath, "utf8");
  const partials = await loadPartials(options.partialsDir);
  return resolveTemplate(source, partials, options.vars, options.maxDepth);
}
