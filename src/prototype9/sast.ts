import { DEBATES_PER_LEVEL } from "./config";
import {
  LEVELS,
  isOpen,
  issueScore,
  type Consideration,
  type Level,
  type RatedIssue,
} from "./types";

// Steps 3 and 7, decided in code rather than by the model: which assumption a
// node debates, and at which level.
//
// - Only OPEN assumptions are debated: important (≥4) and uncertain (≤2).
// - The most important, least certain one goes first; on a tie, one this
//   node's change made less certain (a conflict) goes first.
// - An assumption already debated on this path is never picked again.
// - A path stays at a level for up to DEBATES_PER_LEVEL debates while it has
//   open assumptions there, then moves down exactly one level.
// - With nothing open at either level, the node is settled.

export interface Pick {
  level: Level;
  selected: RatedIssue | null;
}

const levelOf = (issue: RatedIssue, fallback: Level): Level => issue.level ?? fallback;

const rank = (issue: RatedIssue) => issueScore(issue) * 2 + (issue.affected ? 1 : 0);

export function pickAssumption(
  issues: RatedIssue[],
  current: Level,
  // Debates this path has already had at the current level, not counting
  // this node.
  debatesAtLevel: number,
  // Assumptions already debated on this path.
  debated: Set<string>
): Pick {
  const next = LEVELS[LEVELS.indexOf(current) + 1] ?? null;
  const openAt = (level: Level) =>
    issues
      .filter((i) => isOpen(i) && levelOf(i, current) === level && !debated.has(key(i)))
      .sort((a, b) => rank(b) - rank(a));

  const here = openAt(current);
  const below = next ? openAt(next) : [];
  if (here.length > 0 && (debatesAtLevel < DEBATES_PER_LEVEL || below.length === 0)) {
    return { level: current, selected: here[0] };
  }
  if (next && below.length > 0) return { level: next, selected: below[0] };
  return { level: current, selected: null };
}

// Marks the picked assumption on the node's list.
export function markSelected(issues: RatedIssue[], selected: RatedIssue | null): RatedIssue[] {
  return issues.map((i) => ({ ...i, selected: selected !== null && key(i) === key(selected) }));
}

// The node's debate topic: the picked assumption, argued by its owner.
export function considerationFor(selected: RatedIssue | null): Consideration {
  return selected
    ? {
        title: selected.question || selected.assumption,
        text: selected.assumption,
        raisedBy: selected.owner,
        kind: "assumption",
      }
    : { title: "Anything to debate?", text: "No open assumption.", raisedBy: "", kind: "assumption" };
}

// Assumptions are matched by their wording, loosely.
export function key(issue: RatedIssue): string {
  return issue.assumption.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
