import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listProjectFilesRel } from "../src/core/slotScanner";

describe("Public repository hygiene & zero leakage gate", () => {
  const repoRoot = process.cwd();
  const trackedRelFiles = listProjectFilesRel(repoRoot, 6).filter(
    (f) => !f.startsWith("package-lock.json")
  );

  it("does not leak current OS username or home directory paths", () => {
    const username = os.userInfo().username;
    const homeNorm = os.homedir().replace(/\\/g, "/");

    for (const rel of trackedRelFiles) {
      const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
      if (username && username.length >= 3) {
        expect(
          content.toLowerCase().includes(username.toLowerCase()),
          `OS username leaked in ${rel}`
        ).toBe(false);
      }
      expect(
        content.includes(homeNorm),
        `OS home path leaked in ${rel}`
      ).toBe(false);
    }
  });

  it("contains zero emojis across source and test files", () => {
    const emojiRe = /\p{Extended_Pictographic}/u;
    for (const rel of trackedRelFiles) {
      if (!rel.startsWith("src/") && !rel.startsWith("tests/")) continue;
      const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
      expect(emojiRe.test(content), `Emoji found in ${rel}`).toBe(false);
    }
  });

  it("does not reference paid external API keys in source code", () => {
    const paidKeyPatterns = [
      "OPENAI_" + "API_KEY",
      "ANTHROPIC_" + "API_KEY",
      "GEMINI_" + "API_KEY",
      "FAL_" + "KEY"
    ];
    for (const rel of trackedRelFiles) {
      if (!rel.startsWith("src/")) continue;
      const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
      for (const pat of paidKeyPatterns) {
        expect(content.includes(pat), `Paid key ${pat} found in ${rel}`).toBe(
          false
        );
      }
    }
  });
});
