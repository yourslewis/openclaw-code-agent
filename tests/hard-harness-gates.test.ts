import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkReportPathGate, isUnderOpenClawRepos } from "../src/hard-harness-gates";

describe("hard harness gates", () => {
  it("allows ordinary prompts that mention unrelated absolute paths", () => {
    const result = checkReportPathGate({ prompt: "Edit /tmp/example.txt and run tests" });
    assert.equal(result.ok, true);
  });

  it("blocks report-writing prompts without a confirmed output path", () => {
    const result = checkReportPathGate({ prompt: "Write a markdown report with the findings" });
    assert.equal(result.ok, false);
    if (result.ok === false) assert.match(result.text, /report\/artifact output path is unconfirmed/);
  });

  it("accepts confirmed report paths under ~/.openclaw/repos", () => {
    const result = checkReportPathGate({
      prompt: "Write a markdown report with the findings",
      reportPath: "~/.openclaw/repos/reports/mi200.md",
    });
    assert.equal(result.ok, true);
  });

  it("blocks report paths outside ~/.openclaw/repos", () => {
    const result = checkReportPathGate({
      prompt: "Write a markdown report with the findings",
      reportPath: "/tmp/mi200.md",
    });
    assert.equal(result.ok, false);
    if (result.ok === false) assert.match(result.text, /not confirmed under/);
  });

  it("treats .openclaw/repos as the home OpenClaw repo root", () => {
    assert.equal(isUnderOpenClawRepos(".openclaw/repos/report.md"), true);
  });
});
