import { homedir } from "os";
import { isAbsolute, resolve, sep } from "path";

const REPORT_ARTIFACT_INTENT = /\b(?:write|create|save|generate|produce|output|place|persist|store)\b[\s\S]{0,120}\b(?:report|artifact|markdown|\.md\b|summary document)\b|\b(?:report|artifact)\b[\s\S]{0,120}\b(?:to|at|in|under|path|file|folder|directory)\b/i;
const PATH_TOKEN = /(?:~|\/|\.\/|\.\.\/|\.openclaw\/)[^\s`'"<>)]*/g;

export interface ReportPathGateArgs {
  prompt: string;
  systemPrompt?: string;
  reportPath?: string;
}

export type HardGateResult = { ok: true } | { ok: false; text: string };

export function openClawReposRoot(): string {
  return resolve(homedir(), ".openclaw", "repos");
}

export function normalizeCandidatePath(pathValue: string): string {
  const trimmed = pathValue.trim().replace(/[.,;:]+$/g, "");
  if (trimmed === ".openclaw/repos" || trimmed.startsWith(".openclaw/repos/")) {
    return resolve(homedir(), trimmed);
  }
  if (trimmed === "~/.openclaw/repos" || trimmed.startsWith("~/.openclaw/repos/")) {
    return resolve(homedir(), trimmed.slice(2));
  }
  if (trimmed.startsWith("~/")) {
    return resolve(homedir(), trimmed.slice(2));
  }
  return isAbsolute(trimmed) ? resolve(trimmed) : resolve(process.cwd(), trimmed);
}

export function isUnderOpenClawRepos(pathValue: string): boolean {
  const root = openClawReposRoot();
  const candidate = normalizeCandidatePath(pathValue);
  return candidate === root || candidate.startsWith(`${root}${sep}`);
}

export function extractCandidatePaths(text: string): string[] {
  return [...text.matchAll(PATH_TOKEN)]
    .map((match) => match[0])
    .filter(Boolean);
}

export function hasReportArtifactIntent(text: string): boolean {
  return REPORT_ARTIFACT_INTENT.test(text);
}

export function checkReportPathGate(args: ReportPathGateArgs): HardGateResult {
  const texts = [args.prompt, args.systemPrompt].filter((value): value is string => Boolean(value));
  const combined = texts.join("\n");
  const hasIntent = hasReportArtifactIntent(combined);
  if (!args.reportPath && !hasIntent) return { ok: true };

  const explicitCandidates = [
    ...(args.reportPath ? [args.reportPath] : []),
    ...extractCandidatePaths(combined).filter((candidate) => /report|artifact|\.md\b|\.openclaw\/repos|^~?\//i.test(candidate)),
  ];

  if (explicitCandidates.length > 0) {
    const accepted = explicitCandidates.find(isUnderOpenClawRepos);
    if (accepted) return { ok: true };
    return {
      ok: false,
      text: [
        `Blocked: report/artifact path is not confirmed under ${openClawReposRoot()}.`,
        `Confirmed report paths must be under \`~/.openclaw/repos/\` unless the harness is extended with an explicit override approval.`,
        `Requested path candidate(s): ${explicitCandidates.join(", ")}`,
      ].join("\n"),
    };
  }

  return {
    ok: false,
    text: [
      `Blocked: report/artifact output path is unconfirmed.`,
      `Please provide an exact report path under \`~/.openclaw/repos/\`.`,
      `The code-agent harness will not infer report paths from the working directory, temp paths, or prior context.`,
    ].join("\n"),
  };
}

export function formatUnconfirmedRepoPathBlock(workdir: string, harness: string): string {
  return [
    `Blocked: repo location is unconfirmed for ${harness} code-agent launch.`,
    `Please confirm the exact target repo path before launch:`,
    workdir,
    `The code-agent harness will not infer or reuse a repo path without confirmation.`,
  ].join("\n");
}

export function appendConfirmedReportPathInstruction(text: string, reportPath?: string): string {
  if (!reportPath) return text;
  return [
    text,
    "",
    `Confirmed report/artifact output path: ${reportPath}`,
    "Do not write report/artifact output anywhere else unless the user explicitly confirms a new path.",
  ].join("\n");
}
