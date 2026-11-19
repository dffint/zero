import json
from pathlib import Path
import sys
sys.path.insert(0, 'tools')
from solver import solve_level

nodes = [
    {"id":101,"labels":["Animal"],"props":{"name":"Milo","species":"Monkey","emoji":"🐒","trait":"climber","escaped":False}},
    {"id":102,"labels":["Animal"],"props":{"name":"Inky","species":"Octopus","emoji":"🐙","trait":"aquatic","escaped":False}},
    {"id":103,"labels":["Animal"],"props":{"name":"Zazu","species":"Parrot","emoji":"🦜","trait":"flyer","escaped":False}},
    {"id":104,"labels":["Animal"],"props":{"name":"Brutus","species":"Bear","emoji":"🐻","trait":"heavy","escaped":False}},
    {"id":105,"labels":["Guard"],"props":{"name":"Guard1","emoji":"👮"}},
    {"id":201,"labels":["Item"],"props":{"name":"Keycard","emoji":"🪪","unlocks":"security_gate"}},
    {"id":202,"labels":["Item"],"props":{"name":"Peanuts","emoji":"🥜"}},
    {"id":203,"labels":["Item"],"props":{"name":"Fish","emoji":"🐟"}},
    {"id":204,"labels":["Item"],"props":{"name":"Banana","emoji":"🍌"}},
    {"id":301,"labels":["Zone"],"props":{"name":"Arctic Ice","emoji":"❄️","isExit":False}},
    {"id":302,"labels":["Zone"],"props":{"name":"Jungle Canopy","emoji":"🌿","isExit":False}},
    {"id":303,"labels":["Zone"],"props":{"name":"Desert Oasis","emoji":"🏜️","isExit":False}},
    {"id":304,"labels":["Zone"],"props":{"name":"Main Plaza","emoji":"⛲","isExit":False}},
    {"id":305,"labels":["Zone"],"props":{"name":"Service Exit","emoji":"🚪","isExit":True}},
]

edges = [
    {"id":401,"source":101,"target":302,"type":"IN_ZONE","props":{}},
    {"id":402,"source":102,"target":301,"type":"IN_ZONE","props":{}},
    {"id":403,"source":103,"target":303,"type":"IN_ZONE","props":{}},
    {"id":404,"source":104,"target":304,"type":"IN_ZONE","props":{}},
    {"id":405,"source":105,"target":304,"type":"IN_ZONE","props":{}},
    {"id":406,"source":105,"target":201,"type":"CARRIES","props":{}},
    {"id":407,"source":104,"target":203,"type":"CARRIES","props":{}},
    {"id":408,"source":202,"target":304,"type":"IN_ZONE","props":{}},
    {"id":409,"source":204,"target":301,"type":"IN_ZONE","props":{}},
    {"id":410,"source":102,"target":203,"type":"WANTS","props":{}},
    {"id":411,"source":104,"target":202,"type":"WANTS","props":{}},
    {"id":412,"source":103,"target":204,"type":"WANTS","props":{}},
    {"id":413,"source":301,"target":304,"type":"CONNECTS_TO","props":{"icon":"🕳️","trait":"aquatic","locked":False}},
    {"id":414,"source":304,"target":301,"type":"CONNECTS_TO","props":{"icon":"🕳️","trait":"aquatic","locked":False}},
    {"id":415,"source":302,"target":304,"type":"CONNECTS_TO","props":{"icon":"🪜","trait":"climber","locked":False}},
    {"id":416,"source":304,"target":302,"type":"CONNECTS_TO","props":{"icon":"🪜","trait":"climber","locked":False}},
    {"id":417,"source":303,"target":304,"type":"CONNECTS_TO","props":{"icon":"➡️","locked":False}},
    {"id":418,"source":304,"target":303,"type":"CONNECTS_TO","props":{"icon":"➡️","locked":False}},
    {"id":419,"source":304,"target":305,"type":"CONNECTS_TO","props":{"icon":"🚪","lockType":"security_gate","locked":True}},
]

level = {
    "id":4,
    "title":"Level 4: Four-Way Barter Heist",
    "subtitle":"Progressive multi-trade + trait gates + locked exit",
    "parMoves":0,
    "unlockedVerbs":["TRAVERSE","TAKE","TRADE","UNLOCK","ESCAPE"],
    "nodes":nodes,
    "edges":edges,
    "cypherSeed":""
}

res = solve_level(level)
print(json.dumps(res, indent=2))
if res["solvable"]:
    level["parMoves"] = res["par_moves"]
    level["solutionSteps"] = res["solution_steps"]
    out_path = Path("levels/level-04.json")
    out_path.write_text(json.dumps(level, indent=2))
    print("Saved to", out_path)
else:
    print("Unsolvable:", res.get("reason"))
