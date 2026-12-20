// Skerry Post — Dawn Courier: hand-in program.
//
// Copies the static game (game/) and its screenshots (screenshots/) from
// this repository into the output directory — /output in the grader, or
// $MAKEFUN_OUTPUT_DIR when run locally — then writes dossier.json there
// using the vendored make.fun library, exactly as the scorer rebuilds it.
// Nothing is written back into the repository, and two runs over the same
// repository produce byte-identical output.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

// The caps this bounty grades with. Only the text cap shapes the dossier
// bytes; the rest make this program refuse locally what the gate would
// refuse anyway (too many or too large screenshots, an oversized game).
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const DOSSIER_LIMIT_BYTES = 1536 * 1024; // 1.5 MiB

function copyTree(from: string, to: string): number {
  if (!existsSync(from)) {
    throw new Error(`missing ${from} — the entry needs game/ and screenshots/ beside main.ts`);
  }
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, dereference: false });
  let files = 0;
  for (const entry of readdirSync(to, { withFileTypes: true })) {
    if (entry.isDirectory()) files += countFiles(join(to, entry.name));
    else if (entry.isFile()) files += 1;
  }
  return files;
}

function countFiles(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countFiles(join(dir, entry.name));
    else if (entry.isFile()) n += 1;
  }
  return n;
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  const gameFiles = copyTree(join(repoRoot, "game"), join(outputDir, "game"));
  const shotFiles = copyTree(join(repoRoot, "screenshots"), join(outputDir, "screenshots"));

  const dossier = buildDossier(outputDir, DOSSIER_CAPS);
  if (dossier.length > DOSSIER_LIMIT_BYTES) {
    throw new Error(`dossier.json would be ${dossier.length} bytes, over the 1.5 MiB limit`);
  }
  const dossierPath = join(outputDir, "dossier.json");
  writeFileSync(dossierPath, dossier);

  const written = statSync(dossierPath).size;
  console.log(
    `Skerry Post handed in: ${gameFiles} game files, ${shotFiles} screenshots, ` +
      `dossier.json ${written} bytes -> ${outputDir}`,
  );
}

main();
