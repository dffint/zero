set -x

LEVEL_PROMPT="./examples/prompts/05-macro-test.prompt.txt"
export LEVEL=${1:-653}

OLLAMA=localhost:11434 uv run --directory zoo-gen zoo-gen compile --model muse:30b -i $LEVEL_PROMPT --id $LEVEL --title "6 rooms, 5 animals" | tee ./zoo-web/levels/level-${LEVEL}.cypher
uv run --directory zoo-gen zoo-gen build-db --levels ../zoo-web/levels --out ../zoo-web/data/zoo-escape.rl
./zoo-eval/bin/zoo-eval grade -level $LEVEL 
relate --database ./zoo-web/data/zoo-escape.rl -c 'MATCH (a:Animal)-[:IN_LEVEL]->(l:Level {id: '$LEVEL'}) RETURN a.name AS Animal, a.species AS Species, a.emoji AS Icon;'
bun run zoo2dungeon ./zoo-web/levels/level-${LEVEL}.cypher --register --rl
relate --database ./dungeon/public/dungeons/floor-zoo-$LEVEL.rl -c 'MATCH (h:Hero) RETURN h.name AS Hero, h.role AS Role, h.glb AS Model;'

