import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const makefile = fileURLToPath(new URL("../Makefile", import.meta.url));
const unverifiable = /cannot verify embedded Go release/;

for (const [name, options, error] of [
  ["accepts the current Snowkit pairing", { go: "1.27.5", pin: "2.16.0", built: "go1.27.4" }],
  ["accepts a linter built with a newer language line", { go: "1.24.6", pin: "2.15.0", built: "go1.27.0" }],
  ["accepts Go 1.27.4 in linter 2.16.0 against the Go 1.27.5 floor", {}],
  ["sorts minor versions numerically", { go: "1.9.9", built: "go1.10.0" }],
  ["accepts a newer major with a lower minor", { go: "1.99.9", built: "go2.0.0" }],
  ["rejects a previous minor even with a higher patch", { built: "go1.26.99" }, /below go.mod's Go 1\.27 language floor/],
  ["rejects a different linter release", { installed: "2.16.1" }, /expected golangci-lint 2\.16\.0, found 2\.16\.1/],
  ["rejects a failed linter version command", { versionStatus: 1 }, /cannot verify golangci-lint 2\.16\.0/],
  ["rejects a linter pin that is not an exact release", { pin: "2.16" }, /mise.toml has no exact golangci-lint release pin/],
  ["rejects an unreadable Go pin", { go: "1.27" }, /go.mod has no exact Go release pin/],
  ["rejects an empty compiler version", { built: "" }, unverifiable],
  ["rejects malformed compiler metadata instead of accepting its numeric prefix", { built: "go1.27.4.0" }, unverifiable],
  ["rejects prerelease compiler metadata", { built: "go1.28rc1" }, unverifiable],
  ["rejects ambiguous multiline compiler metadata", { built: "go1.27.4\n1.28.0" }, unverifiable],
  ["rejects a failed build-info command even with plausible stdout", { metadataStatus: 1 }, unverifiable],
]) {
  test(`lint-version-check ${name}`, (t) => {
    const {
      go = "1.27.5", pin = "2.16.0", installed = pin, built = "go1.27.4",
      versionStatus = 0, metadataStatus = 0,
    } = options;
    const root = mkdtempSync(join(tmpdir(), "snowkit-lint-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const bin = join(root, "fixture bin");
    mkdirSync(bin);
    // Invoke the production target with fixture pins, not Make variable overrides.
    writeFileSync(join(root, "go.mod"), `module example.test/lint\n\ngo ${go}\n`);
    writeFileSync(join(root, "mise.toml"), `[tools]\ngolangci-lint = "${pin}"\n`);
    writeFileSync(join(bin, "golangci-lint"), `#!/bin/sh
case "$*" in
  'version --short') printf '%s\n' "$FIXTURE_LINTER_VERSION" ;;
  version) printf 'golangci-lint has version %s built with %s from abcdef0 on 2026-12-09T12:11:09Z\n' "$FIXTURE_LINTER_VERSION" "$FIXTURE_BUILD_VERSION" ;;
  *) exit 2 ;;
esac
exit "$FIXTURE_VERSION_STATUS"
`, { mode: 0o755 });
    writeFileSync(join(bin, "go"), `#!/bin/sh
[ "$#" -eq 2 ] && [ "$1" = version ] && [ "$2" = "$FIXTURE_LINTER_PATH" ] || exit 2
printf '%s: %s\n' "$2" "$FIXTURE_BUILD_VERSION"
exit "$FIXTURE_METADATA_STATUS"
`, { mode: 0o755 });
    const result = spawnSync("make", ["--no-print-directory", "-f", makefile, "lint-version-check"], {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        MAKEFLAGS: "",
        MFLAGS: "",
        PATH: `${bin}${delimiter}${process.env.PATH}`,
        FIXTURE_LINTER_PATH: join(bin, "golangci-lint"),
        FIXTURE_LINTER_VERSION: installed,
        FIXTURE_BUILD_VERSION: built,
        FIXTURE_VERSION_STATUS: String(versionStatus),
        FIXTURE_METADATA_STATUS: String(metadataStatus),
      },
    });
    const output = `${result.stdout}\n${result.stderr}`;
    assert.ifError(result.error);
    assert.equal(result.status, error ? 2 : 0, output);
    if (error) assert.match(output, error);
  });
}
