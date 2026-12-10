// src/cli/macro-parser.js
import { ActionResolver } from "../core/action-resolver.js";

/**
 * Tokenizes user input, respecting quotes (e.g. `milo move "Main Plaza"`).
 */
export function tokenize(str) {
  const tokens = [];
  const regex = /[^\s"']+|"([^"]*)"|'([^']*)'/g;
  let match;
  while ((match = regex.exec(str)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[0]);
  }
  return tokens;
}

/**
 * Fuzzy/substring case-insensitive match helper.
 */
function fuzzyMatch(candidate, query) {
  if (!candidate || !query) return false;
  const c = candidate.toLowerCase();
  const q = query.toLowerCase();
  return c === q || c.includes(q) || q.includes(c);
}

/**
 * Parses user input against the current graph snapshot and returns an actionable instruction.
 *
 * @param {string} input - Raw text typed by the player
 * @param {Object} snapshot - { nodes: Array, edges: Array }
 * @returns {Object} Parsed command object
 */
export function parseCommand(input, snapshot = { nodes: [], edges: [] }) {
  const trimmed = (input || "").trim();
  if (!trimmed) {
    return { type: "empty" };
  }

  // 1. Direct Cypher or 'cypher' prefix
  const cypherPrefixMatch = trimmed.match(/^cypher\s+(.*)$/i);
  const isDirectCypher = /^(MATCH|CREATE|SET|DELETE|MERGE|DETACH)\b/i.test(trimmed);

  if (cypherPrefixMatch || isDirectCypher) {
    const cypher = (cypherPrefixMatch ? cypherPrefixMatch[1] : trimmed).replace(/;\s*$/, "").trim();
    const hasMutation = /\b(CREATE|SET|DELETE|MERGE|DETACH)\b/i.test(cypher);
    const isInspection = /\bRETURN\b/i.test(cypher) && !hasMutation;
    return {
      type: "cypher",
      cypher,
      isInspection
    };
  }

  // 2. Tokenize for macro / meta commands
  const tokens = tokenize(trimmed);
  const first = tokens[0].toLowerCase();

  // Meta commands
  if (first === "help" || first === "?") return { type: "meta", action: "help" };
  if (first === "solve") return { type: "meta", action: "solve", args: tokens.slice(1).join(" ") };
  if (first === "map") return { type: "meta", action: "map" };
  if (first === "status") return { type: "meta", action: "status" };
  if (first === "hint") return { type: "meta", action: "hint" };
  if (first === "solution") return { type: "meta", action: "solution" };
  if (first === "reset") return { type: "meta", action: "reset" };
  if (first === "levels") return { type: "meta", action: "levels" };
  if (first === "quit" || first === "exit" || first === "q") return { type: "meta", action: "exit" };

  if (first === "level") {
    const lvlId = parseInt(tokens[1], 10);
    if (!isNaN(lvlId)) {
      return { type: "meta", action: "level", levelId: lvlId };
    }
    return { type: "meta", action: "levels" };
  }

  // 3. Animal Macro Commands
  const nodes = snapshot.nodes || [];
  const edges = snapshot.edges || [];
  const animals = nodes.filter((n) => {
    const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
    return lbls.includes("Animal");
  });

  // Find animal: first token or partial match
  const animal = animals.find(
    (a) => (a.props?.name || "").toLowerCase() === first || (a.props?.name || "").toLowerCase().startsWith(first)
  );

  if (!animal) {
    return {
      type: "error",
      message: `Unknown animal '${tokens[0]}'. Available squad members: ${animals.map((a) => a.props?.name).join(", ")}.`
    };
  }

  if (tokens.length < 2) {
    return {
      type: "error",
      message: `What should ${animal.props?.name} do? (move, take, crack, unlock, trade, drop, escape)`
    };
  }

  const verbToken = tokens[1].toLowerCase();
  const restTokens = tokens.slice(2);
  const restArg = restTokens.join(" ").trim();

  // Resolve actions via ActionResolver
  const { actions, dropActions, currentZone, isBlocked, wantedItems } = ActionResolver.resolve(animal, snapshot);

  if (isBlocked && wantedItems.length > 0) {
    const wantsStr = wantedItems.map((w) => `${w.props?.emoji || ""} ${w.props?.name}`).join(", ");
    return {
      type: "error",
      message: `${animal.props?.name} is distracted by hunger/cravings! (Wants: ${wantsStr}). Satisfy craving first with 'trade'.`
    };
  }

  // 3.1 MOVE / GOTO / TRAVERSE
  if (verbToken === "move" || verbToken === "goto" || verbToken === "traverse") {
    if (!restArg) {
      return {
        type: "error",
        message: `Specify destination: '${animal.props?.name.toLowerCase()} move <zone>'.`
      };
    }

    const traverseActions = actions.filter((a) => a.verb === "TRAVERSE");
    const matched = traverseActions.find((a) => fuzzyMatch(a.targetZoneName, restArg));

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "TRAVERSE",
        action: matched,
        cypher: matched.cypher
      };
    }

    // Diagnostic if move failed:
    // Did they try to move to a connected but locked zone?
    const connectedEdges = edges.filter(
      (e) => e.type === "CONNECTS_TO" && (e.source === currentZone?.id || e.target === currentZone?.id)
    );
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const lockedGate = connectedEdges.find((e) => {
      const otherId = e.source === currentZone?.id ? e.target : e.source;
      const otherZone = nodeById.get(otherId);
      return fuzzyMatch(otherZone?.props?.name, restArg);
    });

    if (lockedGate && lockedGate.props?.locked) {
      return {
        type: "error",
        message: `${animal.props?.name} cannot move to ${restArg}: the pathway is locked! Unlock it first.`
      };
    }

    if (lockedGate && lockedGate.props?.trait && lockedGate.props?.trait !== animal.props?.trait) {
      return {
        type: "error",
        message: `${animal.props?.name} cannot traverse this passage: requires '${lockedGate.props.trait}' trait.`
      };
    }

    return {
      type: "error",
      message: `No valid pathway from ${currentZone?.props?.name} to '${restArg}'.`
    };
  }

  // 3.2 TAKE / GRAB / STEAL
  if (verbToken === "take" || verbToken === "grab" || verbToken === "pick" || verbToken === "steal") {
    const takeActions = actions.filter((a) => a.verb === "TAKE");
    let matched = null;

    if (!restArg && takeActions.length === 1) {
      matched = takeActions[0];
    } else if (restArg) {
      matched = takeActions.find((a) => fuzzyMatch(a.itemName, restArg));
    }

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "TAKE",
        action: matched,
        cypher: matched.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} cannot take '${restArg || "item"}'. No matching item in ${currentZone?.props?.name}.`
    };
  }

  // 3.3 CRACK / SMASH / PICK (Container)
  if (verbToken === "crack" || verbToken === "smash") {
    const unlockActions = actions.filter((a) => a.verb === "UNLOCK" && a.containerName);
    let matched = null;
    if (!restArg && unlockActions.length === 1) {
      matched = unlockActions[0];
    } else if (restArg) {
      matched = unlockActions.find((a) => fuzzyMatch(a.containerName, restArg));
    }

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "UNLOCK",
        action: matched,
        cypher: matched.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} cannot crack '${restArg || "container"}'. Ensure container is present and ${animal.props?.name} has the key or required trait.`
    };
  }

  // 3.4 UNLOCK / OPEN (Gate or Container)
  if (verbToken === "unlock" || verbToken === "open") {
    const unlockActions = actions.filter((a) => a.verb === "UNLOCK");
    let matched = null;

    if (!restArg && unlockActions.length === 1) {
      matched = unlockActions[0];
    } else if (restArg) {
      matched = unlockActions.find(
        (a) =>
          fuzzyMatch(a.targetZoneName, restArg) ||
          fuzzyMatch(a.containerName, restArg) ||
          fuzzyMatch(a.keyName, restArg) ||
          fuzzyMatch("gate", restArg)
      );
    }

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "UNLOCK",
        action: matched,
        cypher: matched.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} cannot unlock '${restArg || "lock"}'. Missing keycard/token or lock not reachable.`
    };
  }

  // 3.5 TRADE / GIVE
  if (verbToken === "trade" || verbToken === "give") {
    const tradeActions = actions.filter((a) => a.verb === "TRADE");
    let matched = null;

    if (!restArg && tradeActions.length === 1) {
      matched = tradeActions[0];
    } else if (restArg) {
      // Could be partner name or item name or "with <partner>"
      const cleanTarget = restArg.replace(/^with\s+/i, "");
      matched = tradeActions.find(
        (a) =>
          fuzzyMatch(a.partnerName, cleanTarget) ||
          fuzzyMatch(a.wantedItemId, cleanTarget) ||
          cleanTarget.includes(a.partnerName?.toLowerCase() || "")
      );
    }

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "TRADE",
        action: matched,
        cypher: matched.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} cannot trade with '${restArg || "partner"}'. Ensure partner is in the same zone and ${animal.props?.name} holds what they crave.`
    };
  }

  // 3.6 DROP
  if (verbToken === "drop") {
    let matched = null;
    if (!restArg && dropActions.length === 1) {
      matched = dropActions[0];
    } else if (restArg) {
      matched = dropActions.find((a) => fuzzyMatch(a.itemName, restArg));
    }

    if (matched) {
      return {
        type: "macro",
        animal,
        verb: "DROP",
        action: matched,
        cypher: matched.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} is not carrying '${restArg || "item"}' to drop.`
    };
  }

  // 3.7 ESCAPE
  if (verbToken === "escape") {
    const escapeAction = actions.find((a) => a.verb === "ESCAPE");
    if (escapeAction) {
      return {
        type: "macro",
        animal,
        verb: "ESCAPE",
        action: escapeAction,
        cypher: escapeAction.cypher
      };
    }

    return {
      type: "error",
      message: `${animal.props?.name} cannot escape yet! Must reach the Exit Zone through unlocked passages.`
    };
  }

  return {
    type: "error",
    message: `Unknown command '${verbToken}' for ${animal.props?.name}. Available verbs: move, take, crack, unlock, trade, drop, escape.`
  };
}
