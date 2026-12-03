import type { CSSProperties } from "react";
import { isTerminal, type NodeMap } from "../tree";
import {
  isParked,
  issueScore,
  OUTCOME_COLORS,
  STOP_COLORS,
  STOP_LABELS,
  STOP_SYMBOLS,
  type IdeaNode,
  type Outcome,
  type RatedIssue,
  type Side,
} from "../types";

interface Props {
  nodes: NodeMap;
  node: IdeaNode;
  onResume: () => void;
  // Kept for App's sake; Prototype 9 has no winner to mark.
  onWinnerChange: (winner: Outcome | null) => void;
  onDevelop: (outcome: Outcome) => void;
  onGoTo: (id: string) => void;
  onRunDebate: () => void;
  // Opens the "+" pop-up on this node, where the expert adds what they know.
  onAddInput: () => void;
  // Draws (or redraws) this node's sketch.
  onSketch: () => void;
}

// Kept to what someone reacting to the node needs: the question, the two
// sides, and what's unknown. The method's working — the design's features and
// the rated assumptions the question was picked from — is folded away above.
export function NodePanel({
  nodes,
  node,
  onResume,
  onDevelop,
  onGoTo,
  onRunDebate,
  onAddInput,
  onSketch,
}: Props) {
  const stopped = isTerminal(node) && node.stop ? node.stop : null;
  const raisedBy = node.consideration.raisedBy || node.debate?.con.speaker || "";
  const isRoot = node.parentId === null;
  const features = node.features ?? [];
  const featureKids = (node.featureChildren ?? []).map((id) => nodes[id]).filter(Boolean);
  // The debated assumption first, then conflicts this node caused, then parked
  // ones, then the rest by score.
  const rank = (i: RatedIssue) =>
    (i.selected ? 3000 : 0) + (i.affected ? 2000 : 0) + (isParked(i) ? 1000 : 0) + issueScore(i);
  const issues = [...(node.issues ?? [])].sort((a, b) => rank(b) - rank(a));
  const added = node.inputs.length;

  // One side of the debate, with the branch it leads to.
  const sideCard = (side: Side, role: string, outcome: Outcome) => {
    const childId = node.childByOutcome[outcome];
    const child = childId ? nodes[childId] : null;
    const developing = node.developing.includes(outcome);
    return (
      <div
        className={`p8-side p8-side-${outcome === "proponent" ? "pro" : "con"}`}
        style={{ "--outcome": OUTCOME_COLORS[outcome] } as CSSProperties}
      >
        <div className="p8-side-head">
          <strong>{role}</strong>
          <span className="p8-hint">{side.speaker}</span>
        </div>
        <p className="p8-claim">{side.claim}</p>
        <div className="p9-side-foot">
          <details className="p8-side-detail">
            <summary>Full argument</summary>
            <p className="p8-argument">{side.argument}</p>
            <p className="p8-falsifier">
              <strong>Would change its mind:</strong> {side.wouldChangeMyMind}
            </p>
          </details>
          {child ? (
            <button className="p9-branch" onClick={() => onGoTo(child.id)}>
              Go to →
            </button>
          ) : (
            <button
              className="p9-branch"
              onClick={() => onDevelop(outcome)}
              disabled={developing}
            >
              {developing ? "Developing…" : "Develop →"}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside className="p8-panel">
      <h2 className="p8-panel-title">{isRoot ? "Original idea" : node.ideaSummary}</h2>
      {isRoot && <p className="p9-idea">{node.ideaState}</p>}

      {node.image ? (
        <img className="p8-sketch" src={node.image} alt={`Concept sketch: ${node.ideaSummary}`} />
      ) : (
        node.imageStatus === "loading" && (
          <div className="p8-sketch-placeholder">
            <span className="p8-dot-spinner" aria-hidden="true" />
            Drawing…
          </div>
        )
      )}
      {/* A failed sketch says why, rather than the spinner just vanishing. */}
      {node.imageStatus === "error" && node.imageError && (
        <div className="p9-sketch-error">
          <p className="p8-error">
            <strong>Sketch failed.</strong> {node.imageError}
          </p>
          <button onClick={onSketch}>Try again</button>
        </div>
      )}

      {featureKids.length > 0 && (
        <section className="p8-panel-part">
          <p className="p8-part-label">Features</p>
          <ul className="p9-feature-links">
            {featureKids.map((kid) => {
              const status = isTerminal(kid)
                ? "nothing to debate"
                : kid.inputs.length > 0
                  ? "answered"
                  : kid.debate
                    ? "open impasse"
                    : "";
              return (
                <li key={kid.id}>
                  <span>{kid.feature ?? kid.ideaSummary}</span>
                  <span className="p9-feature-status">{status}</span>
                  <button className="p9-branch" onClick={() => onGoTo(kid.id)}>
                    Go to →
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {features.length > 0 && featureKids.length === 0 && (
        <details className="p9-fold">
          <summary>Features ({features.length})</summary>
          <ul className="p9-features">
            {features.map((f) => (
              <li key={f.text} className={f.isNew ? "p9-new" : ""}>
                {f.text}
                {f.isNew && !isRoot && <span className="p9-new-tag">new</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {issues.length > 0 && (
        <details className="p9-fold">
          <summary>Assumptions ({issues.length})</summary>
          <ul className="p9-issues">
            {issues.map((i) => (
              <li key={i.assumption} className={i.selected ? "p9-selected" : ""}>
                <span className="p9-issue-text">{i.assumption}</span>
                <span className="p9-issue-meta">
                  {i.owner} · importance {i.importance} · certainty {i.certainty}
                  {i.selected && <span className="p9-selected-tag">debated</span>}
                  {i.affected && (
                    <span className="p9-affected-tag">
                      affected by this change
                    </span>
                  )}
                  {isParked(i) && (
                    <span className="p9-parked-tag">
                      parked
                    </span>
                  )}
                  {i.carried && !i.affected && (
                    <span className="p9-carried-tag">
                      carried
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {featureKids.length > 0 ? null : stopped ? (
        <div
          className="p8-stop"
          style={{ "--stop": STOP_COLORS[stopped.reason] } as CSSProperties}
        >
          <strong>
            {STOP_SYMBOLS[stopped.reason]} {STOP_LABELS[stopped.reason]}
          </strong>
          {stopped.note && <p>{stopped.note}</p>}
          <button onClick={onResume}>Keep going anyway</button>
        </div>
      ) : (
        <>
          <div className="p9-question">
            <h3 className="p8-topic-title">{node.consideration.title}</h3>
            {raisedBy && <span className="p8-hint">raised by {raisedBy}</span>}
          </div>

          {node.status === "debating" ? (
            <p className="p8-waiting">
              <span className="p8-dot-spinner" aria-hidden="true" />
              Agents are arguing…
            </p>
          ) : !node.debate ? (
            <>
              <p className="p8-topic-text">{node.consideration.text}</p>
              {node.error && <p className="p8-error">{node.error}</p>}
              <button onClick={onRunDebate}>Run the debate</button>
            </>
          ) : (
            <>
              {node.error && <p className="p8-error">{node.error}</p>}
              {sideCard(node.debate.pro, "Plan", "proponent")}
              {sideCard(node.debate.con, "Counterplan", "skeptic")}
              <div className="p9-unknown">
                <p>
                  <strong>Unknown:</strong>{" "}
                  {node.blockingUnknown || "what would settle this — neither side can tell."}
                </p>
                <button onClick={onAddInput}>
                  + Add what you know{added > 0 ? ` (${added} added)` : ""}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
