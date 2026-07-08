import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { makeAgentLaunchTool } from "../src/tools/agent-launch";
import { setPluginConfig } from "../src/config";
import { setPluginRuntime } from "../src/runtime-store";
import { setSessionManager } from "../src/singletons";

describe("agent_launch hard harness gates", () => {
  beforeEach(() => {
    setPluginConfig({});
    setPluginRuntime(undefined);
    setSessionManager(null);
  });

  it("blocks report-writing tasks that omit a confirmed report path", async () => {
    let spawned = false;
    setSessionManager({
      resolveHarnessSessionId: (id: string) => id,
      spawn() {
        spawned = true;
        return { id: "sess-report", name: "report", model: undefined };
      },
    } as any);

    const tool = makeAgentLaunchTool({ workspaceDir: "/tmp" } as any);
    const result = await tool.execute("tool-id", { prompt: "Write a markdown report with the findings" });
    const text = (result.content[0] as { text: string }).text;

    assert.equal(spawned, false);
    assert.match(text, /report\/artifact output path is unconfirmed/);
  });

  it("requires repo confirmation for non-Codex harness launches too", async () => {
    let spawned = false;
    let confirmationHarness: string | undefined;
    setSessionManager({
      resolveHarnessSessionId: (id: string) => id,
      isCodexRepoTargetConfirmed: () => false,
      requestCodexRepoConfirmationForLaunch(args: { harness?: string }) {
        confirmationHarness = args.harness;
        return "confirm repo first";
      },
      spawn() {
        spawned = true;
        return { id: "sess-opencode", name: "opencode", model: undefined };
      },
    } as any);

    const repo = mkdtempSync(join(tmpdir(), "oca-hard-gate-"));
    execFileSync("git", ["init"], { cwd: repo, stdio: "ignore" });
    try {
      const tool = makeAgentLaunchTool({ workspaceDir: repo } as any);
      const result = await tool.execute("tool-id", { prompt: "Make a reversible edit", harness: "opencode", workdir: repo });
      const text = (result.content[0] as { text: string }).text;

      assert.equal(spawned, false);
      assert.equal(confirmationHarness, "opencode");
      assert.equal(text, "confirm repo first");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
