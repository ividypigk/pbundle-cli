# pbundle-cli

Resolve `@include(name)` partials and `@var(name)` placeholders in prompt
templates into one flat Markdown file that any model or pipeline can consume.

```console
$ pbundle prompts/main.md --partials prompts/partials --var tone=brief
You are a release assistant.
Answer in a brief voice.
Rules:
- never invent a version number
```

## Install and run

Node 22 is the only requirement; there is nothing to install.

```console
$ node --experimental-strip-types src/cli.ts prompts/main.md --partials prompts/partials
```

Add `--out build/main.md` to write the bundle to disk instead of stdout, or
`--check` to validate a template tree without emitting it.

## Template syntax

A template is plain Markdown with two kinds of markers:

- `@include(name)` inlines `partials/name.md`, recursively, before variable
  substitution runs.
- `@var(key)` is replaced by the value passed with `--var key=value`.

Includes resolve depth first, so a partial may include other partials. A
repeated include is inlined every time it appears; only genuine cycles and
nesting past `--max-depth` are rejected.

## Options

| Flag | Default | Purpose |
| --- | --- | --- |
| `--partials <dir>` | `partials` | Directory scanned for `*.md` partials |
| `--var key=value` | none | Placeholder value, repeatable |
| `--out <file>` | stdout | Write the bundle to a file |
| `--max-depth <n>` | `8` | Maximum include nesting |
| `--list` | off | Print partial names and exit |
| `--check` | off | Resolve without printing the bundle |
| `--strict` | off | Exit 1 when a variable stays unresolved |

## Project layout

```
src/bundle.ts   resolver, partial loader, variable substitution
src/cli.ts      argument parsing and exit codes
tests/          node:test coverage for the resolver and the CLI
```

## Development and tests

```console
$ node --experimental-strip-types --test tests/
```

The resolver is a pure function over an in-memory partial map, so tests build
templates as strings instead of touching the filesystem.

## Limitations

Front matter is passed through untouched, include names are case sensitive, and
non-UTF-8 partials are out of scope. Released under the MIT license.

Source: https://github.com/ividypigk/pbundle-cli
