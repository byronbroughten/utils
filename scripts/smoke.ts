// Node runs this bare: build and pack utils, install the tarball into a temp project, import it from Node and check its types with tsc.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

const utilsDir = fileURLToPath(new URL("..", import.meta.url));
// TypeScript's exports leave out its bin, but not its package.json.
const tscPath = join(
  dirname(createRequire(import.meta.url).resolve("typescript/package.json")),
  "bin/tsc",
);

const consumerFiles = {
  "package.json": JSON.stringify({
    name: "utils-smoke",
    private: true,
    type: "module",
  }),
  "runtime.js": `import { SerialDate } from "@byronbroughten/utils/serial-date";
const serial = SerialDate.fromYmd({ year: 1900, month: 1, day: 1 });
if (serial !== 2) {
  throw new Error(\`expected serial 2 for 1900-01-01, got \${serial}\`);
}
`,
  "types.ts": `import { SerialDate } from "@byronbroughten/utils/serial-date";
function takesSerial(serial: SerialDate): SerialDate {
  return serial;
}
takesSerial(SerialDate.fromYmd({ year: 2024, month: 1, day: 1 }));
// @ts-expect-error a raw number is not a SerialDate
takesSerial(45000);
`,
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "nodenext",
      strict: true,
      noEmit: true,
      types: [],
    },
    files: ["types.ts"],
  }),
};

const scratchDir = mkdtempSync(join(tmpdir(), "utils-smoke-"));
try {
  // Built by name, as an `ignore-scripts` npmrc skips the prepack build and would pack a stale dist.
  run({ command: "npm", args: ["run", "build"], cwd: utilsDir });
  const filename = packedFileNameOf(
    run({
      command: "npm",
      args: ["pack", "--json", "--pack-destination", scratchDir],
      cwd: utilsDir,
    }),
  );
  for (const [name, content] of Object.entries(consumerFiles)) {
    writeFileSync(join(scratchDir, name), content);
  }
  run({
    command: "npm",
    args: [
      "install",
      "--no-audit",
      "--no-fund",
      "--no-package-lock",
      join(scratchDir, filename),
    ],
    cwd: scratchDir,
  });
  run({ command: process.execPath, args: ["runtime.js"], cwd: scratchDir });
  process.stdout.write(
    "runtime: Node imports @byronbroughten/utils/serial-date and SerialDate.fromYmd works\n",
  );
  run({
    command: process.execPath,
    args: [tscPath, "-p", "."],
    cwd: scratchDir,
  });
  process.stdout.write(
    "types: tsc resolves the packed types and rejects a raw number as a SerialDate\n",
  );
} finally {
  rmSync(scratchDir, { recursive: true, force: true });
}

function packedFileNameOf(packJson: string): string {
  const packed: unknown = JSON.parse(packJson);
  const tarball: unknown = Array.isArray(packed) ? packed[0] : undefined;
  if (
    !(tarball instanceof Object) ||
    !("filename" in tarball) ||
    typeof tarball.filename !== "string"
  ) {
    throw new Error(
      `npm pack's JSON output has no "filename" on its first entry: ${packJson}`,
    );
  }
  return tarball.filename;
}

function run({
  command,
  args,
  cwd,
}: {
  command: string;
  args: string[];
  cwd: string;
}): string {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}
