// scripts/cypher-repl.ts
const wsUrl = Bun.env.DUNGEON_WS_URL ?? "ws://localhost:4000";
const ws = new WebSocket(wsUrl);
let activeHero = Bun.env.HERO_ID ?? "h0";

await new Promise<void>((res) => (ws.onopen = () => res()));
console.log(`Connected to ${wsUrl} (active hero: ${activeHero}). Type ':help' or raw Cypher.`);

function printHelp() {
  console.log(`
Shortcuts:
  :use <heroId>                 Switch active hero (e.g. :use h1)
  :obs                          Observe active hero's room, inventory & valid commands
  :move <zoneId>                Move active hero to adjacent zone (e.g. :move z1)
  :take <itemId>                Pick up an item in current room (e.g. :take k0)
  :drop <itemId>                Drop a carried item onto current floor
  :trade <itemId> <heroId>      Give carried item to co-located hero (e.g. :trade item_potion h0)
  :unlock <zoneId>              Unlock door to target zone using a carried key
  :load <seed> [rooms]          Generate and load a new floor (e.g. :load crypt-42 10)
  <any Cypher query>            Execute raw Cypher directly against RelateDB
`);
}

ws.onmessage = (ev) => {
  const msg = JSON.parse(String(ev.data));
  if (msg.type === "CYPHER_RESULT") {
    console.table(msg.rows);
  } else if (msg.type === "STATE") {
    const r = msg.room;
    console.log(`\n[${msg.heroId}] ${r.zone.name} (${r.zone.id}) | Escaped: ${msg.escaped}`);
    console.log(`  Inventory: ${r.inventory.map((i: any) => `${i.name} (${i.id})`).join(", ") || "Empty"}`);
    console.log(`  Commands:`);
    for (const c of r.commands) {
      console.log(`    - [${c.disabled ? "LOCKED" : c.type}] ${c.label} (target: ${c.targetId})`);
    }
  } else if (msg.type === "LEVEL_LOADED") {
    console.log(`Loaded new level with ${msg.roster.length} heroes.`);
  } else if (msg.type === "ERROR") {
    console.error("Error:", msg.message);
  }
  process.stdout.write(`\n${activeHero}> `);
};

process.stdout.write(`${activeHero}> `);
for await (const line of console) {
  const trimmed = line.trim();
  if (!trimmed) {
    process.stdout.write(`${activeHero}> `);
    continue;
  }
  if (trimmed === "exit" || trimmed === "quit") break;

  if (trimmed.startsWith(":")) {
    const [verb, arg1, arg2] = trimmed.split(/\s+/);

    // Allow ':h0', ':h1', ':h_cleric' as shorthand for ':use h0'
    // Must start with :h followed by digit or underscore to avoid matching :help
    if (verb && /^:h[\d_]\w*$/.test(verb)) {
      activeHero = verb.slice(1);
      console.log(`Switched REPL hero to ${activeHero}`);
      process.stdout.write(`${activeHero}> `);
      continue;
    }

    switch (verb) {
      case ":help":
        printHelp();
        process.stdout.write(`${activeHero}> `);
        continue;
      case ":use":
        if (arg1) activeHero = arg1;
        console.log(`Switched REPL hero to ${activeHero}`);
        process.stdout.write(`${activeHero}> `);
        continue;
      case ":obs":
        ws.send(JSON.stringify({ type: "OBSERVE", heroId: activeHero }));
        continue;
      case ":move":
        ws.send(JSON.stringify({
          type: "COMMAND",
          command: { type: "MOVE", label: `Move to ${arg1}`, actorId: activeHero, targetId: arg1 },
        }));
        continue;
      case ":take":
        ws.send(JSON.stringify({
          type: "COMMAND",
          command: { type: "TAKE", label: `Take ${arg1}`, actorId: activeHero, targetId: arg1 },
        }));
        continue;
      case ":drop":
        ws.send(JSON.stringify({
          type: "COMMAND",
          command: { type: "DROP", label: `Drop ${arg1}`, actorId: activeHero, targetId: arg1 },
        }));
        continue;
      case ":trade":
        ws.send(JSON.stringify({
          type: "COMMAND",
          command: {
            type: "TRADE",
            label: `Trade ${arg1} -> ${arg2}`,
            actorId: activeHero,
            targetId: arg1,
            payload: { recipientId: arg2 },
          },
        }));
        continue;
      case ":unlock":
        ws.send(JSON.stringify({
          type: "COMMAND",
          command: { type: "UNLOCK", label: `Unlock ${arg1}`, actorId: activeHero, targetId: arg1 },
        }));
        continue;
      case ":load":
        ws.send(JSON.stringify({
          type: "LOAD_LEVEL",
          seed: arg1 || `seed-${Date.now()}`,
          rooms: arg2 ? Number(arg2) : 8,
        }));
        continue;
      default:
        console.log(`Unknown shortcut '${verb}'. Type ':help' for commands.`);
        process.stdout.write(`${activeHero}> `);
        continue;
    }
  }

  // Otherwise, treat as raw Cypher
  ws.send(JSON.stringify({ type: "CYPHER", cypher: trimmed }));
}

ws.close();
