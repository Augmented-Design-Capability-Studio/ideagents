import { callGemini, generateImage, parseJSON } from "../shared/gemini";
import { getImageModel, getModel } from "../shared/storage";
import { debaterPair, MAX_DEPTH, RADICALITY_LABELS, TEMPERATURE } from "./config";
import rootSystem from "./prompts/root-system.txt?raw";
import debateSystem from "./prompts/debate-system.txt?raw";
import developSystem from "./prompts/develop-system.txt?raw";
import sketchPrompt from "./prompts/sketch-prompt.txt?raw";
import { considerationFor, key, markSelected, pickAssumption } from "./sast";
import { levelOptions } from "./tree";
import {
  LEVEL_FOCUS,
  LEVELS,
  type Consideration,
  type Debate,
  type Feature,
  type RatedIssue,
  type IdeaNode,
  type Level,
  type Outcome,
  type Side,
  type StopReason,
} from "./types";

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function toSide(raw: unknown, fallbackSpeaker: string): Side {
  const s = (raw ?? {}) as Record<string, unknown>;
  return {
    speaker: str(s.speaker, fallbackSpeaker),
    claim: str(s.claim, "(no claim)"),
    argument: str(s.argument, "(no argument)"),
    wouldChangeMyMind: str(s.wouldChangeMyMind, "(did not name a falsifier)"),
  };
}

// The chain of idea versions so far. Without this the developer only sees the
// immediate parent's restatement, and a commitment made three moves back can
// quietly evaporate.
function evolutionSummary(path: IdeaNode[]): string {
  if (path.length === 0) return "(nothing yet)";
  return path
    .map(
      (n, i) =>
        `v${i + 1} [${n.level}]${n.fromOutcome ? ` (after "${n.fromOutcome}" won)` : " (seed)"}: ${
          n.ideaSummary || n.ideaState
        }`
    )
    .join("\n");
}

// The designer's own input anywhere on this path. It's expert knowledge from
// the person running the game, so it carries down the branch: a point made at
// the concept level still constrains the detail.
function inputsBrief(path: IdeaNode[]): string {
  const lines: string[] = [];
  for (const n of path) {
    for (const input of n.inputs) {
      const side =
        input.side === "pro"
          ? "supports you (the Proponent)"
          : input.side === "con"
            ? "supports the opponent (the Skeptic)"
            : "context";
      lines.push(`- On "${n.consideration.title}" — ${side}: ${input.text}`);
    }
  }
  return lines.length > 0
    ? `The designer's own expert input on this path (treat as evidence from someone who knows):\n${lines.join("\n")}`
    : "";
}

function pathSummary(path: IdeaNode[]): string {
  if (path.length === 0) return "(none yet)";
  return path
    .map(
      (n, i) =>
        `${i + 1}. [${n.level}] ${n.consideration.title} — ${n.consideration.text}${
          n.fromOutcome ? ` [resolved as: ${n.fromOutcome}]` : ""
        }`
    )
    .join("\n");
}

// Who argues which side. The Proponent is "you" — the side arguing for the
// idea — and the Skeptic is the opponent. Every prompt gets the same brief, so
// the point raised falls inside the opponent's expertise and the debate is
// argued by the people the designer picked.
function sidesBrief(pairId: string): string {
  const pair = debaterPair(pairId);
  if (pair.id === "auto") {
    return [
      "Who argues:",
      "- Proponent (you, arguing for the idea): a perspective you choose",
      "- Skeptic (the opponent): no one assigned — pick the specific stakeholder whose expertise this point most depends on",
    ].join("\n");
  }
  return [
    "Who argues:",
    `- Proponent (you, arguing for the idea): ${pair.pro.role} — ${pair.pro.stance}`,
    `- Skeptic (the opponent): ${pair.con.role} — ${pair.con.stance}`,
  ].join("\n");
}

function rating(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : 3;
}

function toLevel(v: unknown): Level | undefined {
  return LEVELS.find((l) => l === v);
}

// One rated assumption from the model, or null if it has no wording.
function toIssue(raw: unknown, fallbackFeature: string): RatedIssue | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const assumption = str(r.assumption);
  if (!assumption) return null;
  return {
    feature: str(r.feature, fallbackFeature),
    assumption,
    owner: str(r.owner, "Engineer"),
    importance: rating(r.importance),
    certainty: rating(r.certainty),
    level: toLevel(r.level),
    question: str(r.question, assumption),
    ...(r.carried === true ? { carried: true } : {}),
    ...(r.affected === true ? { affected: true } : {}),
  };
}

function toFeatures(raw: unknown): Feature[] {
  return (Array.isArray(raw) ? raw : [])
    .map((f) => {
      const r = (f ?? {}) as Record<string, unknown>;
      return { text: str(r.text), isNew: r.isNew === true };
    })
    .filter((f) => f.text)
    .slice(0, 6);
}

// Steps 1–3 for the original idea: its features, and the rated assumptions
// each depends on. Each feature becomes its own branch; App picks the
// question each one debates.
export async function generateRoot(
  apiKey: string,
  problem: string,
  seed: string,
  radicality: number
): Promise<{
  ideaSummary: string;
  features: Feature[];
  issues: RatedIssue[];
}> {
  const user = [
    `Design problem:\n${problem}`,
    `Seed idea:\n${seed}`,
    `Radicality level: ${radicality} of 5 — ${RADICALITY_LABELS[radicality]}`,
  ].join("\n\n");
  const text = await callGemini(apiKey, getModel(), rootSystem, user, {
    temperature: TEMPERATURE,
    json: true,
  });
  const raw = parseJSON<Record<string, unknown>>(text);
  const rawFeatures = Array.isArray(raw.features) ? raw.features : [];
  const features: Feature[] = [];
  const issues: RatedIssue[] = [];
  for (const f of rawFeatures.slice(0, 6)) {
    const featureText = str((f as Record<string, unknown>)?.text);
    if (!featureText) continue;
    features.push({ text: featureText, isNew: true });
    const assumptions = (f as Record<string, unknown>).assumptions;
    for (const a of Array.isArray(assumptions) ? assumptions.slice(0, 3) : []) {
      const issue = toIssue({ ...(a as object), feature: featureText }, featureText);
      if (issue) issues.push({ ...issue, level: issue.level ?? "concept" });
    }
  }
  if (features.length === 0) throw new Error("The model didn't break the idea into features.");
  return { ideaSummary: str(raw.ideaSummary), features, issues };
}

// A debated assumption is argued by the discipline that owns it: the designer's
// plan bets it holds, the owner's counterplan bets it fails.
function ownerBrief(node: IdeaNode): string | null {
  if (node.consideration.kind !== "assumption" || !node.consideration.raisedBy) return null;
  return [
    "Who argues:",
    "- Plan (you, arguing for the idea): Designer — bets this assumption holds",
    `- Counterplan (the opponent): ${node.consideration.raisedBy} — owns this assumption, bets it fails`,
  ].join("\n");
}

export async function runDebate(
  apiKey: string,
  problem: string,
  node: IdeaNode,
  path: IdeaNode[],
  radicality: number,
  pairId: string
): Promise<{ debate: Debate; blocking: string }> {
  const user = [
    `Design problem:\n${problem}`,
    `The idea as it stands:\n${node.ideaState}`,
    `Assumption under debate:\n${node.consideration.text}\n(debate topic: ${node.consideration.title})`,
    `Level of this consideration: ${node.level} — ${LEVEL_FOCUS[node.level]}`,
    `Path so far:\n${pathSummary(path.slice(0, -1))}`,
    inputsBrief(path),
    `Radicality level: ${radicality} of 5 — ${RADICALITY_LABELS[radicality]}`,
    ownerBrief(node) ?? sidesBrief(pairId),
  ]
    .filter(Boolean)
    .join("\n\n");

  const text = await callGemini(apiKey, getModel(), debateSystem, user, {
    temperature: TEMPERATURE,
    json: true,
  });
  const raw = parseJSON<Record<string, unknown>>(text);
  // Dialectical inquiry: no winner — the deadlock is left for the expert,
  // with the fact that would settle it.
  return {
    debate: {
      pro: toSide(raw.pro, "Designer"),
      con: toSide(raw.con, node.consideration.raisedBy || "Engineer"),
      suggestedWinner: null,
      suggestionReason: "",
    },
    blocking: str(raw.blocking),
  };
}

// Sketches the idea at a node. When an ancestor already has one (the nearest
// sketched one — with sparse sketching it's often not the direct parent), it's
// passed as the input image so the branch reads as one drawing evolving rather than a
// set of unrelated pictures — the visual counterpart of the continuity rule in
// the develop prompt.
export async function generateSketch(
  apiKey: string,
  problem: string,
  node: IdeaNode,
  parentImageDataUrl: string | null
): Promise<string> {
  const parts = [sketchPrompt, `Design problem:\n${problem}`, `The idea:\n${node.ideaState}`];

  let input: { mimeType: string; base64Data: string } | undefined;
  if (parentImageDataUrl) {
    const comma = parentImageDataUrl.indexOf(",");
    const mimeMatch = /^data:([^;]+)/.exec(parentImageDataUrl);
    if (comma > -1 && mimeMatch) {
      input = { mimeType: mimeMatch[1], base64Data: parentImageDataUrl.slice(comma + 1) };
      parts.push(
        "The supplied image is an EARLIER version of this same idea (possibly several steps back). Keep the same subject, viewpoint and drawing style, and change only what the description above says is different. This is one idea evolving, not a new one."
      );
    }
  }

  const result = await generateImage(apiKey, getImageModel(), parts.join("\n\n"), input, "4:3");
  return `data:${result.mimeType};base64,${result.base64Data}`;
}

// The parent's assumptions, for the develop prompt to carry and re-rate.
function issuesBrief(issues: RatedIssue[]): string {
  if (issues.length === 0) return "(none listed)";
  return issues
    .map(
      (i) =>
        `- [${i.level ?? "?"}] ${i.assumption} — feature: ${i.feature}; owner: ${i.owner}; importance ${i.importance}, certainty ${i.certainty}${i.selected ? " (THE ONE JUST DEBATED)" : ""}`
    )
    .join("\n");
}

// The feature a branch develops: set on the original idea's children and
// inherited by everything below them.
function branchFeature(path: IdeaNode[]): string {
  for (let i = path.length - 1; i >= 0; i--) if (path[i].feature) return path[i].feature!;
  return "";
}

// Steps 6, 7 and 1–3 again: the branch takes one bet (the assumption holds,
// or it fails), the idea is carried forward on it, and the new design's
// features and rated assumptions are listed. Code then picks what the new
// node debates and at which level (sast.ts).
export async function developOutcome(
  apiKey: string,
  problem: string,
  node: IdeaNode,
  path: IdeaNode[],
  outcome: Outcome,
  radicality: number
): Promise<{
  ideaState: string;
  ideaSummary: string;
  carriedForward: string;
  whatChanged: string;
  features: Feature[];
  issues: RatedIssue[];
  consideration: Consideration;
  level: Level;
  stop: { reason: StopReason; note: string } | null;
}> {
  if (!node.debate) throw new Error("Run the debate before developing an outcome.");

  const levels = levelOptions(path);
  const feature = branchFeature(path);
  const bet = outcome === "skeptic" ? "fails" : "holds";

  const user = [
    `Design problem:\n${problem}`,
    `How the idea has evolved so far:\n${evolutionSummary(path)}`,
    feature ? `The feature this branch develops:\n${feature}` : "",
    inputsBrief(path),
    `The idea as it stands now (the version you are developing):\n${node.ideaState}`,
    `Its features:\n${(node.features ?? []).map((f) => `- ${f.text}`).join("\n") || "(none listed)"}`,
    `Its assumptions, with ratings:\n${issuesBrief(node.issues ?? [])}`,
    `Assumption just debated:\n${node.consideration.text}`,
    `Plan (${node.debate.pro.speaker}) — bets it holds: ${node.debate.pro.claim}\n${node.debate.pro.argument}`,
    `Counterplan (${node.debate.con.speaker}) — bets it fails: ${node.debate.con.claim}\n${node.debate.con.argument}`,
    node.blockingUnknown ? `What would settle it: ${node.blockingUnknown}` : "",
    `This branch's bet: the assumption ${bet.toUpperCase()}.`,
    `Current level: ${levels.current} — ${LEVEL_FOCUS[levels.current]}` +
      (levels.next ? `\nNext level down: ${levels.next} — ${LEVEL_FOCUS[levels.next]}` : "\nThis is the last level."),
    `Radicality level: ${radicality} of 5 — ${RADICALITY_LABELS[radicality]}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const text = await callGemini(apiKey, getModel(), developSystem, user, {
    temperature: TEMPERATURE,
    json: true,
  });
  const raw = parseJSON<Record<string, unknown>>(text);
  const carriedForward = str(raw.carriedForward);
  const features = toFeatures(raw.features);
  const issues = (Array.isArray(raw.assumptions) ? raw.assumptions : [])
    .map((a) => toIssue(a, feature))
    .filter((i): i is RatedIssue => i !== null)
    .slice(0, 8)
    .map((i) => ({ ...i, level: i.level ?? levels.current }));

  // Step 3 and 7, in code: the next assumption to debate and its level.
  const debated = new Set(
    path.flatMap((n) => (n.issues ?? []).filter((i) => i.selected).map(key))
  );
  const debatesAtLevel = levels.countAtLevel;
  const pick = pickAssumption(issues, levels.current, debatesAtLevel, debated);

  return {
    ideaState: str(raw.ideaState, "(no idea state returned)"),
    ideaSummary: str(raw.ideaSummary),
    carriedForward,
    whatChanged: str(raw.whatChanged),
    features,
    issues: markSelected(issues, pick.selected),
    consideration: considerationFor(pick.selected),
    level: pick.level,
    stop: decideStop(raw, carriedForward, pick.selected === null, node.depth + 1),
  };
}

// How a branch ends. Settled is decided by the assumptions, not the model:
// nothing left that's both important and uncertain. An empty carriedForward is
// drift by definition, and depth is capped.
function decideStop(
  raw: Record<string, unknown>,
  carriedForward: string,
  nothingOpen: boolean,
  depth: number
): { reason: StopReason; note: string } | null {
  const note = str(raw.statusReason);
  if (!carriedForward) {
    return { reason: "drifted", note: "Nothing substantial carried forward from the previous version." };
  }
  if (raw.status === "dead_end" || raw.status === "drifted") {
    return { reason: raw.status, note };
  }
  if (nothingOpen) {
    return { reason: "settled", note: "No assumption left that's both important and uncertain." };
  }
  if (depth >= MAX_DEPTH) {
    return { reason: "depth_limit", note: `Reached the ${MAX_DEPTH}-step limit for one branch.` };
  }
  return null;
}
