import { dialectic, type DemoDef, type Spec } from "../demo";
import type { Feature, RatedIssue } from "../types";
import droneRootSketch from "./images/drone-root.webp";

// The case: a home-maintenance drone, a product category that doesn't exist
// yet. The tree follows the 7-step method:
//
//   1. Features   — the original idea, kept as written, is broken into its
//                   features, and fans out: one branch per feature.
//   2. Issues     — each feature raises assumptions it depends on, each owned
//                   by one engineering discipline.
//   3. Select     — every assumption is rated for importance and certainty
//                   (1–5, as in SAST). One that's both important (≥4) and
//                   uncertain (≤2) is open; the node debates the top one.
//                   A feature with no open assumption is settled at once.
//   4. Debate     — the designer's plan bets the assumption holds; the
//                   engineer who owns it argues a counterplan that bets it
//                   fails (dialectical inquiry).
//   5. Deadlock   — the debate is left unresolved, naming what blocks it. The
//                   synthesis is the expert's to give.
//   6. Branch     — "if it holds" leads to the plan's design, "if it fails" to
//                   the counterplan's, each adding features.
//   7. Levels     — a path stays at a level while it has open questions there
//                   (up to two debates per level), then moves down.
//
// Two rules keep single-issue nodes honest:
//   - Re-rate: each node re-rates the assumptions it carries from earlier on
//     the path. When its change makes one less certain, that conflict is
//     flagged and can become the next debate (see "Rests on the gutter lip").
//   - Park, don't drop: open assumptions that weren't picked stay visible as
//     parked (see the vacuum feature's nozzle question).
//
// The technical content is illustrative, written to show the method. It hasn't
// been checked by a drone engineer.

const PAIR_ID = "designer-drone";

const PROBLEM =
  "Gutter and roof upkeep means a ladder or a contractor, so homeowners put it off until something overflows or leaks. Ladder work is also one of the riskier household chores.";

// The designer's concept, kept as written.
const SEED =
  "A compact drone that lives in a weatherproof dock on the roof and, after storms, clears the gutters with an onboard vacuum and checks the roof for damage.";

const PROPULSION = "Drone propulsion engineer";
const FLIGHT = "Flight-control engineer";
const AIRFRAME = "Airframe engineer";
const SENSING = "Sensing engineer";
const SAFETY = "Safety and compliance assessor";

const kept = (text: string): Feature => ({ text, isNew: false });
const added = (text: string): Feature => ({ text, isNew: true });

function issue(
  feature: string,
  assumption: string,
  owner: string,
  importance: number,
  certainty: number,
  flags: Pick<RatedIssue, "selected" | "carried" | "affected"> = {}
): RatedIssue {
  return { feature, assumption, owner, importance, certainty, ...flags };
}

// The original idea's features.
const F_DOCK = "Lives in a weatherproof dock on the roof";
const F_AUTO = "Flies on its own after storms";
const F_VACUUM = "Clears gutters with an onboard vacuum";
const F_INSPECT = "Checks the roof for damage";
const ROOT_FEATURES = [F_DOCK, F_AUTO, F_VACUUM, F_INSPECT];

// Assumptions the original idea rests on, rated once at the root. Each
// feature's branch debates its own top one.
const A_SUCTION = "Onboard suction can lift storm debris within the battery budget";
const A_NOZZLE = "The drone can hold a nozzle in the gutter beside the roof edge";
const A_ALLOWED = "Flying unattended over your own house is allowed";
const A_STORM = "The drone can tell when a storm has passed";
const A_WEATHER = "A rooftop dock survives a year of weather";
const A_CHARGE = "The dock charges the drone reliably";
const A_DAMAGE = "A camera can spot storm damage on a roof";
const A_QUOTE = "Roof photos are enough for a roofer to quote a repair";

const SPECS: Spec[] = [
  // ── The original idea: fans out by feature ─────────────────────────────
  {
    id: "d0",
    parent: null,
    from: null,
    level: "concept",
    idea: SEED,
    summary: SEED,
    image: droneRootSketch,
    features: ROOT_FEATURES.map(added),
    issues: [
      issue(F_VACUUM, A_SUCTION, PROPULSION, 5, 1),
      issue(F_AUTO, A_ALLOWED, SAFETY, 5, 2),
      issue(F_VACUUM, A_NOZZLE, FLIGHT, 4, 2),
      issue(F_DOCK, A_WEATHER, AIRFRAME, 3, 3),
      issue(F_AUTO, A_STORM, SENSING, 3, 3),
      issue(F_INSPECT, A_QUOTE, SENSING, 3, 3),
      issue(F_DOCK, A_CHARGE, AIRFRAME, 3, 4),
      issue(F_INSPECT, A_DAMAGE, SENSING, 3, 4),
    ],
    point: {
      title: "Broken into 4 features, each developed on its own branch",
      text: "The concept's features, each with the assumptions it rests on.",
      kind: "features",
    },
  },

  // ── Feature: the dock — nothing to debate ──────────────────────────────
  {
    id: "fd",
    parent: "d0",
    from: null,
    feature: F_DOCK,
    level: "concept",
    idea: SEED,
    summary: F_DOCK,
    features: ROOT_FEATURES.map((f) => (f === F_DOCK ? added(f) : kept(f))),
    issues: [issue(F_DOCK, A_WEATHER, AIRFRAME, 3, 3), issue(F_DOCK, A_CHARGE, AIRFRAME, 3, 4)],
    point: { title: "Anything to debate?", text: "No open assumption.", kind: "assumption" },
    stop: {
      reason: "settled",
      note: "None of the dock's assumptions is both important and uncertain — nothing to debate yet.",
    },
  },

  // ── Feature: flies on its own ──────────────────────────────────────────
  {
    id: "fa",
    parent: "d0",
    from: null,
    feature: F_AUTO,
    level: "concept",
    idea: SEED,
    summary: F_AUTO,
    features: ROOT_FEATURES.map((f) => (f === F_AUTO ? added(f) : kept(f))),
    issues: [
      issue(F_AUTO, A_ALLOWED, SAFETY, 5, 2, { selected: true }),
      issue(F_AUTO, A_STORM, SENSING, 3, 3),
    ],
    point: {
      title: "Is flying unattended over your own house allowed?",
      text: A_ALLOWED,
      kind: "assumption",
    },
    by: SAFETY,
    debate: dialectic(
      [
        "Fully automatic, but only ever over your own roof and a few metres up.",
        "The drone never leaves the property and stays close to the roof, so it's closer to a roof-mounted appliance than an aircraft out in the world.",
        "A rule that treats any flight without someone watching as unattended operation.",
      ],
      [
        SAFETY,
        "Keep a person in the loop: the homeowner starts each job and keeps it in sight.",
        "Most drone rules expect someone watching the drone while it flies. The app asks the homeowner to step outside and start the job, which is allowed almost everywhere.",
        "A clear exemption for flights that stay over the operator's own property.",
      ]
    ),
    blocking: "Which rules apply to a drone that only flies over its owner's roof, a few metres up.",
  },
  {
    id: "fah",
    parent: "fa",
    from: "proponent",
    level: "embodiment",
    idea: "The drone flies fully automatically after storms, fenced in to the owner's property and kept a few metres above the roof.",
    summary: "Automatic, fenced in to your property",
    carried: "Still flies on its own after storms.",
    changed: "Fenced the flights in to the property.",
    features: [kept(F_AUTO), added("Geofence around the property line"), added("Stays a few metres above the roof")],
    issues: [
      issue("Geofence around the property line", "GPS is accurate enough beside the house to keep it inside the property", FLIGHT, 4, 1, { selected: true }),
      issue("Stays a few metres above the roof", "It notices people or pets below and holds off", SENSING, 4, 2),
      issue("Geofence around the property line", "Homeowners can draw their property line in the app", SAFETY, 2, 4),
    ],
    point: {
      title: "Is GPS good enough next to the house?",
      text: "GPS is accurate enough beside the house to keep it inside the property.",
      kind: "assumption",
    },
    by: FLIGHT,
    debate: dialectic(
      [
        "Use GPS with a safety margin inside the property line.",
        "A margin of a couple of metres absorbs GPS error, and the drone only flies where the margin still leaves room to work.",
        "Logs showing GPS drifting further than the margin beside walls.",
      ],
      [
        FLIGHT,
        "Don't trust GPS by the walls — navigate by markers on the roof.",
        "Close to a house, GPS signals bounce off walls and drift metres. A few printed markers on the roof give the drone a position it can trust at that range.",
        "Roofs where markers can't be placed or seen.",
      ]
    ),
    blocking: "How far GPS drifts within a couple of metres of a house wall.",
  },
  {
    id: "faf",
    parent: "fa",
    from: "skeptic",
    level: "embodiment",
    idea: "After a storm the app asks the homeowner to step outside and start the job, and they keep the drone in sight while it works.",
    summary: "Homeowner starts each job and watches",
    carried: "Still clears and checks the roof after storms.",
    changed: "Put the homeowner in the loop for every flight.",
    features: [kept(F_VACUUM), added("Homeowner starts each job from the app"), added("Homeowner keeps it in sight")],
    issues: [
      issue(F_VACUUM, "A whole job fits in one supervised session", PROPULSION, 5, 2, { selected: true, carried: true, affected: true }),
      issue("Homeowner keeps it in sight", "The homeowner can see the whole roof from the ground", SAFETY, 4, 3),
    ],
    point: {
      title: "Does a whole job fit in one session?",
      text: "A whole job fits in one supervised session.",
      kind: "assumption",
    },
    by: PROPULSION,
    debate: dialectic(
      [
        "One side of the house per session — about fifteen minutes.",
        "Splitting the job by side keeps each session short enough for the homeowner to watch and for one battery to cover.",
        "Homeowners who won't come out four times for one storm.",
      ],
      [
        PROPULSION,
        "Swap batteries at the dock so one session covers the whole house.",
        "Asking someone out four times will fail. A dock that swaps the battery in a minute lets one session run as long as the job takes.",
        "A battery swap mechanism that's too heavy or costly for a home dock.",
      ]
    ),
    blocking: "How long a full gutter run takes on a typical two-storey house.",
  },

  // ── Feature: clears gutters with an onboard vacuum ─────────────────────
  {
    id: "fv",
    parent: "d0",
    from: null,
    feature: F_VACUUM,
    level: "concept",
    idea: SEED,
    summary: F_VACUUM,
    features: ROOT_FEATURES.map((f) => (f === F_VACUUM ? added(f) : kept(f))),
    issues: [
      issue(F_VACUUM, A_SUCTION, PROPULSION, 5, 1, { selected: true }),
      issue(F_VACUUM, A_NOZZLE, FLIGHT, 4, 2),
    ],
    point: {
      title: "Can onboard suction lift storm debris on battery power?",
      text: A_SUCTION,
      kind: "assumption",
    },
    by: PROPULSION,
    debate: dialectic(
      [
        "Vacuum it: right after a storm, debris is mostly loose leaves.",
        "Fresh debris sits loose on top. A short, strong suction pass with a small bin lifts it before it packs down, and the drone empties the bin at the dock between passes.",
        "Weighing real gutter debris the day after a storm and finding it's mostly wet, packed mat.",
      ],
      [
        PROPULSION,
        "Don't carry debris at all: find the clogs and let people clear them.",
        "Wet debris is heavy, and the fan, bin and load are payload for the whole flight — minutes on a small battery. A drone that only inspects carries a camera, covers the house, and tells the homeowner where to clear.",
        "A suction unit and bin light enough to leave flight time for one full side of the house.",
      ]
    ),
    blocking: "How heavy and how packed real gutter debris is the day after a storm.",
  },

  // Vacuum, if it holds: small bin, shuttle to the dock.
  {
    id: "vh",
    parent: "fv",
    from: "proponent",
    level: "embodiment",
    idea: "The drone vacuums the gutters with a small onboard bin, flying back to the dock to empty it between passes.",
    summary: "Vacuums with a small bin, empties at the dock",
    carried: "Still clears the gutters itself.",
    changed: "Kept the payload small by emptying often.",
    features: [kept(F_VACUUM), added("Small onboard bin"), added("Empties the bin at the dock between passes")],
    issues: [
      issue(F_VACUUM, "The drone can hold the nozzle in the gutter while hovering beside the eaves", FLIGHT, 5, 1, { selected: true, carried: true }),
      issue("Small onboard bin", "A bin small enough to carry holds a useful amount per pass", PROPULSION, 4, 2),
      issue("Empties the bin at the dock between passes", "The dock can empty a bin of wet debris", AIRFRAME, 3, 2),
    ],
    point: {
      title: "Can it hold the nozzle in the gutter beside the eaves?",
      text: "The drone can hold the nozzle in the gutter while hovering beside the eaves.",
      kind: "assumption",
    },
    by: FLIGHT,
    debate: dialectic(
      [
        "Hover beside the gutter with the nozzle on a short arm.",
        "A short arm puts the nozzle in the gutter while the drone stays clear of the roof, and cameras watching the gutter edge correct its position many times a second.",
        "Flight tests where the nozzle still wanders out of the gutter in light wind.",
      ],
      [
        FLIGHT,
        "Don't hover next to the house — lean on it.",
        "Wind curls over a roof edge, so a drone hovering a hand's width away is pushed around exactly where precision matters. A light roller cage resting on the gutter lip holds it in place by contact instead.",
        "Gutters that can't take even a small push without flexing.",
      ]
    ),
    blocking: "How much the air coming off a roof edge pushes a small drone around in ordinary wind.",
  },
  {
    id: "vhh",
    parent: "vh",
    from: "proponent",
    level: "embodiment",
    idea: "The vacuum drone hovers beside the gutter with its nozzle on a short arm, holding position from cameras that watch the gutter edge.",
    summary: "Hovers with the nozzle on a short arm",
    carried: "Same small-bin vacuum and dock.",
    changed: "Committed to hovering, with the nozzle on an arm.",
    features: [
      kept("Small onboard bin"),
      added("Nozzle on a short arm under the drone"),
      added("Position hold from cameras watching the gutter edge"),
    ],
    issues: [
      issue("Nozzle on a short arm under the drone", "Rotor downwash doesn't scatter the debris before the nozzle reaches it", PROPULSION, 5, 1, { selected: true }),
      issue("Small onboard bin", "A bin small enough to carry holds a useful amount per pass", PROPULSION, 4, 2, { carried: true }),
      issue("Nozzle on a short arm under the drone", "The arm survives knocking into the gutter lip", AIRFRAME, 3, 3),
    ],
    point: {
      title: "Will the rotors blow the debris away first?",
      text: "Rotor downwash doesn't scatter the debris before the nozzle reaches it.",
      kind: "assumption",
    },
    by: PROPULSION,
    debate: dialectic(
      [
        "Reach below the downwash with a longer arm.",
        "Downwash weakens with distance. An arm long enough to put the nozzle well below the rotors works in still air at the gutter.",
        "Measurements showing leaves still lift at the arm's length.",
      ],
      [
        PROPULSION,
        "Shield the gutter from the rotors instead.",
        "A longer arm makes the drone swing and still sits in the wash. A shroud around the nozzle, or ducted rotors that send the air sideways, keeps the gutter calm.",
        "A shroud light enough not to cost the flight time it saves.",
      ]
    ),
    blocking: "How far below the rotors the downwash still lifts loose leaves.",
  },
  {
    id: "vhf",
    parent: "vh",
    from: "skeptic",
    level: "embodiment",
    idea: "The vacuum drone rests a light roller cage on the gutter lip and presses gently against it while it vacuums, instead of hovering beside it.",
    summary: "Rests a roller cage on the gutter lip",
    carried: "Same small-bin vacuum and dock.",
    changed: "Swapped hovering for contact — and added a cage's weight.",
    features: [
      kept("Small onboard bin"),
      added("Roller cage that rests on the gutter lip"),
      added("Small, steady push against the lip"),
    ],
    issues: [
      // Rule 1 at work: this branch took the suction-and-battery assumption as
      // holding, but the cage's weight makes it uncertain again.
      issue(F_VACUUM, "Suction and bin still fit the battery budget with the cage's weight added", PROPULSION, 5, 1, { selected: true, carried: true, affected: true }),
      issue("Small, steady push against the lip", "Gutters take the push without bending or pulling off the fascia", AIRFRAME, 5, 2),
      issue("Roller cage that rests on the gutter lip", "The rollers get past gutter hangers", AIRFRAME, 4, 3),
    ],
    point: {
      title: "With the cage on, does it still fit the battery?",
      text: "Suction and bin still fit the battery budget with the cage's weight added.",
      kind: "assumption",
    },
    by: PROPULSION,
    debate: dialectic(
      [
        "Make the cage do double duty, so it replaces weight instead of adding it.",
        "The cage can also be the landing gear and the prop guards. Counted against the parts it replaces, it adds little.",
        "A weighed prototype where the cage still costs more than a few minutes of flight.",
      ],
      [
        PROPULSION,
        "Stop carrying the energy: power it by a thin tether from the dock.",
        "Once the drone is working by contact at the gutter, it barely moves. A light tether from the dock removes the battery limit for the whole job.",
        "A tether that snags on the roof or gutter as the drone moves along.",
      ]
    ),
    blocking: "What a cage that doubles as landing gear and guards weighs, against the parts it replaces.",
  },

  // Vacuum, if it fails: inspect and map clogs only.
  {
    id: "vf",
    parent: "fv",
    from: "skeptic",
    level: "embodiment",
    idea: "The drone flies a camera pass along the gutters after storms, maps clogs, and tells the homeowner or a contractor exactly where to clear.",
    summary: "Inspects and maps clogs; people do the clearing",
    carried: "Still looks after the gutters after storms.",
    changed: "Dropped clearing: the drone finds problems instead of fixing them.",
    features: [added("Downward camera pass along the gutters"), added("Clog map sent to the homeowner")],
    issues: [
      issue("Downward camera pass along the gutters", "A camera can tell a blocked gutter from a flowing one under leaves", SENSING, 5, 1, { selected: true }),
      issue("Downward camera pass along the gutters", "The drone can fly close enough to see into the gutters", FLIGHT, 4, 3),
      issue("Clog map sent to the homeowner", "A clog map is precise enough to act on", SENSING, 3, 3),
    ],
    point: {
      title: "Can a camera see a clog under the leaves?",
      text: "A camera can tell a blocked gutter from a flowing one under leaves.",
      kind: "assumption",
    },
    by: SENSING,
    debate: dialectic(
      [
        "Look where clogs start: the downspout openings.",
        "Most clogs form where the gutter drains into the downspout. A low pass that stops at each opening, with an angled camera and its own light, checks the spot that matters.",
        "Inspection records showing most clogs form along the run, away from the downspouts.",
      ],
      [
        SENSING,
        "Look for the water, not the leaves.",
        "Whether a gutter drains depends on what's under the leaves, which a camera can't see. A blocked gutter holds water after rain; fly once the rain stops and look for standing water with a thermal camera.",
        "Standing water that doesn't show up clearly against wet leaves.",
      ]
    ),
    blocking: "Where gutter clogs usually form — at the downspouts or along the run.",
  },
  {
    id: "vfh",
    parent: "vf",
    from: "proponent",
    level: "detail",
    idea: "The inspection drone makes a low pass along each gutter and stops over every downspout opening, looking in with an angled camera and its own light.",
    summary: "Stops at each downspout with an angled camera",
    carried: "Same inspect-only drone and clog map.",
    changed: "Focused the inspection on the downspout openings.",
    features: [
      kept("Clog map sent to the homeowner"),
      added("Low pass that stops at each downspout"),
      added("Angled camera with its own light"),
    ],
    issues: [
      issue("Low pass that stops at each downspout", "The propellers clear the gutter lip at the pass height", FLIGHT, 4, 4),
      issue("Angled camera with its own light", "A small light is enough to see into a downspout opening", SENSING, 3, 4),
    ],
    point: {
      title: "Anything left to argue?",
      text: "No open assumption at embodiment or detail.",
      kind: "assumption",
    },
    stop: {
      reason: "settled",
      note: "No assumption here is both important and uncertain — what's left is testing, not debate.",
    },
  },
  {
    id: "vff",
    parent: "vf",
    from: "skeptic",
    level: "embodiment",
    idea: "The inspection drone flies once the rain stops and looks for standing water in the gutters with a thermal camera, marking where water isn't draining.",
    summary: "Thermal camera finds standing water after rain",
    carried: "Same inspect-only drone and clog map.",
    changed: "Switched from seeing clogs to seeing the water they hold back.",
    features: [
      kept("Clog map sent to the homeowner"),
      added("Flies soon after the rain stops"),
      added("Thermal camera to find standing water"),
    ],
    issues: [
      issue("Thermal camera to find standing water", "Standing water shows up on thermal against wet leaves", SENSING, 5, 1, { selected: true }),
      issue("Flies soon after the rain stops", "Flying right after rain is safe for the drone", PROPULSION, 4, 2),
      issue("Thermal camera to find standing water", "A thermal camera fits the weight budget", PROPULSION, 3, 3),
    ],
    point: {
      title: "Does standing water show up on thermal?",
      text: "Standing water shows up on thermal against wet leaves.",
      kind: "assumption",
    },
    by: SENSING,
    debate: dialectic(
      [
        "Fly at first light, when water and roof differ most in temperature.",
        "Water holds its temperature longer than shingles and metal. In the early morning, standing water stands out from everything around it.",
        "Thermal images where wet leaves and standing water look the same.",
      ],
      [
        SENSING,
        "Skip thermal: a polarising filter shows water's glare.",
        "Wet leaves and water can sit at the same temperature. Still water reflects sky light in a way leaves don't, and a polarising filter on an ordinary camera picks that up for a fraction of the weight and cost.",
        "Overcast days when there's no glare to see.",
      ]
    ),
    blocking: "Whether standing water in a gutter looks different from wet leaves on a thermal image.",
  },

  // ── Feature: checks the roof — nothing to debate ───────────────────────
  {
    id: "fi",
    parent: "d0",
    from: null,
    feature: F_INSPECT,
    level: "concept",
    idea: SEED,
    summary: F_INSPECT,
    features: ROOT_FEATURES.map((f) => (f === F_INSPECT ? added(f) : kept(f))),
    issues: [issue(F_INSPECT, A_QUOTE, SENSING, 3, 3), issue(F_INSPECT, A_DAMAGE, SENSING, 3, 4)],
    point: { title: "Anything to debate?", text: "No open assumption.", kind: "assumption" },
    stop: {
      reason: "settled",
      note: "None of the roof check's assumptions is both important and uncertain — nothing to debate yet.",
    },
  },
];

export const DRONE_DEMO: DemoDef = {
  id: "drone",
  label: "Home-maintenance drone",
  problem: PROBLEM,
  seed: SEED,
  pairId: PAIR_ID,
  rootId: "d0",
  specs: SPECS,
};
