package relate

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"zoo-eval/pkg/game"
)

type LevelMeta struct {
	ID       int    `json:"id"`
	Title    string `json:"title"`
	ParMoves int    `json:"par"`
}

type Client struct {
	DBPath     string
	RelatePath string
}

func NewClient(dbPath string) *Client {
	bin, err := exec.LookPath("relate")
	if err != nil {
		home, _ := os.UserHomeDir()
		if home != "" {
			candidate := filepath.Join(home, ".local", "bin", "relate")
			if _, statErr := os.Stat(candidate); statErr == nil {
				bin = candidate
			}
		}
		if bin == "" {
			bin = "relate"
		}
	}
	return &Client{
		DBPath:     dbPath,
		RelatePath: bin,
	}
}

type QueryResponse struct {
	Data []map[string]interface{} `json:"data"`
}

func (c *Client) Query(cypher string) ([]map[string]interface{}, error) {
	var lastErr error
	var out []byte

	// Retry up to 12 times with backoff if database storage lock is encountered
	for attempt := 0; attempt < 12; attempt++ {
		cmd := exec.Command(c.RelatePath, "--database", c.DBPath, "--json", "-c", cypher)
		var err error
		out, err = cmd.CombinedOutput()
		if err == nil {
			var resp QueryResponse
			// Trim any leading non-JSON lines (such as first-run telemetry notices)
			trimmed := out
			if idx := strings.IndexByte(string(out), '{'); idx >= 0 {
				trimmed = out[idx:]
			}
			if jsonErr := json.Unmarshal(trimmed, &resp); jsonErr == nil {
				return resp.Data, nil
			}
		}

		lastErr = err
		// If locked, back off briefly
		if strings.Contains(string(out), "storage locked") {
			time.Sleep(time.Duration(40*(attempt+1)) * time.Millisecond)
			continue
		}
		break
	}

	return nil, fmt.Errorf("relate query failed (%v): %s", lastErr, string(out))
}

func (c *Client) FetchLevels() ([]LevelMeta, error) {
	q := "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
	rows, err := c.Query(q)
	if err != nil {
		return nil, err
	}

	levels := make([]LevelMeta, 0, len(rows))
	for _, r := range rows {
		var id, par int
		if v, ok := r["id"].(float64); ok {
			id = int(v)
		}
		if v, ok := r["par"].(float64); ok {
			par = int(v)
		}
		title, _ := r["title"].(string)

		levels = append(levels, LevelMeta{
			ID:       id,
			Title:    title,
			ParMoves: par,
		})
	}
	return levels, nil
}

func (c *Client) LoadLevelState(levelID int) (*game.State, error) {
	// 1. Fetch Level Meta
	lvlQ := fmt.Sprintf("MATCH (l:Level {id: %d}) RETURN l.id AS id, l.title AS title, l.parMoves AS par", levelID)
	lvlRows, err := c.Query(lvlQ)
	if err != nil || len(lvlRows) == 0 {
		return nil, fmt.Errorf("level %d not found in database", levelID)
	}
	par := int(lvlRows[0]["par"].(float64))
	title := lvlRows[0]["title"].(string)

	s := game.NewState(levelID, title, par)

	// 2. Fetch Zones
	zq := fmt.Sprintf("MATCH (z:Zone)-[:IN_LEVEL]->(l:Level {id: %d}) RETURN z.name AS name, z.isExit AS isExit", levelID)
	zRows, err := c.Query(zq)
	if err != nil {
		return nil, err
	}
	for _, r := range zRows {
		name := r["name"].(string)
		isExit := false
		if v, ok := r["isExit"].(bool); ok {
			isExit = v
		}
		s.AddZone(name, isExit)
	}

	// 3. Fetch Animals & their starting zones
	aq := fmt.Sprintf("MATCH (a:Animal)-[:IN_LEVEL]->(l:Level {id: %d}), (a)-[:IN_ZONE]->(z:Zone) RETURN a.name AS name, a.species AS species, a.trait AS trait, z.name AS zone, a.wants AS wants", levelID)
	aRows, err := c.Query(aq)
	if err != nil {
		return nil, err
	}
	for _, r := range aRows {
		name := r["name"].(string)
		species := ""
		if v, ok := r["species"].(string); ok {
			species = v
		}
		trait := ""
		if v, ok := r["trait"].(string); ok {
			trait = v
		}
		zone := r["zone"].(string)
		s.AddAnimal(name, species, trait, zone)
		if v, ok := r["wants"].(string); ok && v != "" {
			s.Animals[name].Wants = v
		}
	}

	// 3b. Fetch Animal cravings (WANTS edge if present)
	wq := fmt.Sprintf("MATCH (a:Animal)-[:IN_LEVEL]->(l:Level {id: %d}), (a)-[:WANTS]->(i:Item) RETURN a.name AS animal, i.name AS item", levelID)
	wRows, _ := c.Query(wq)
	for _, r := range wRows {
		aName := r["animal"].(string)
		iName := r["item"].(string)
		if an, has := s.Animals[aName]; has {
			an.Wants = iName
		}
	}

	// 4. Fetch Items & their starting locations
	iq := fmt.Sprintf("MATCH (i:Item)-[:IN_LEVEL]->(l:Level {id: %d}) OPTIONAL MATCH (i)-[:IN_ZONE]->(z:Zone) RETURN i.name AS name, i.unlocks AS unlocks, z.name AS zone", levelID)
	iRows, err := c.Query(iq)
	if err != nil {
		return nil, err
	}
	for _, r := range iRows {
		name := r["name"].(string)
		unlocks := ""
		if v, ok := r["unlocks"].(string); ok {
			unlocks = v
		}
		zone := ""
		if v, ok := r["zone"].(string); ok {
			zone = v
		}
		s.AddItem(name, unlocks, zone)
	}

	// 4b. Fetch Items carried by animals initially
	carq := fmt.Sprintf("MATCH (a:Animal)-[:IN_LEVEL]->(l:Level {id: %d}), (a)-[:CARRIES]->(i:Item) RETURN a.name AS animal, i.name AS item", levelID)
	carRows, _ := c.Query(carq)
	for _, r := range carRows {
		aName := r["animal"].(string)
		iName := r["item"].(string)
		if an, has := s.Animals[aName]; has {
			an.Inventory = append(an.Inventory, iName)
			if it, hasIt := s.Items[iName]; hasIt {
				it.Zone = "" // carried
			}
		}
	}

	// 5. Fetch Containers
	cq := fmt.Sprintf("MATCH (c:Container)-[:IN_LEVEL]->(l:Level {id: %d}), (c)-[:IN_ZONE]->(z:Zone) RETURN c.name AS name, c.emoji AS emoji, c.lockType AS lockType, c.locked AS locked, z.name AS zone", levelID)
	cRows, _ := c.Query(cq)
	for _, r := range cRows {
		name := r["name"].(string)
		lockType := ""
		if v, ok := r["lockType"].(string); ok {
			lockType = v
		}
		locked := true
		if v, ok := r["locked"].(bool); ok {
			locked = v
		}
		zone := r["zone"].(string)
		s.AddContainer(name, lockType, zone, locked)
		if em, ok := r["emoji"].(string); ok && em != "" {
			s.Containers[name].Emoji = em
		}
	}

	// 5b. Fetch Container carried items
	contCarQ := fmt.Sprintf("MATCH (c:Container)-[:IN_LEVEL]->(l:Level {id: %d}), (c)-[:CARRIES]->(i:Item) RETURN c.name AS container, i.name AS item", levelID)
	contCarRows, _ := c.Query(contCarQ)
	for _, r := range contCarRows {
		cName := r["container"].(string)
		iName := r["item"].(string)
		if cont, has := s.Containers[cName]; has {
			cont.Carries = append(cont.Carries, iName)
			if it, hasIt := s.Items[iName]; hasIt {
				it.Zone = "" // inside container
			}
		}
	}

	// 6. Fetch Connections
	connQ := fmt.Sprintf("MATCH (from:Zone)-[r:CONNECTS_TO]->(to:Zone), (from)-[:IN_LEVEL]->(l:Level {id: %d}) RETURN from.name AS from, to.name AS to, r.locked AS locked, r.lockType AS lockType, r.trait AS trait", levelID)
	connRows, err := c.Query(connQ)
	if err != nil {
		return nil, err
	}
	for _, r := range connRows {
		from := r["from"].(string)
		to := r["to"].(string)
		locked := false
		if v, ok := r["locked"].(bool); ok {
			locked = v
		}
		lockType := ""
		if v, ok := r["lockType"].(string); ok {
			lockType = v
		}
		trait := ""
		if v, ok := r["trait"].(string); ok {
			trait = v
		}
		s.AddConnection(from, to, locked, lockType, trait)
		if trait == "" {
			s.AddConnection(to, from, locked, lockType, trait)
		}
	}

	return s, nil
}

// LoadStandaloneState loads a level from an ephemeral or standalone database where IN_LEVEL edges are omitted
func (c *Client) LoadStandaloneState() (*game.State, error) {
	// 1. Fetch Level Meta
	lvlRows, err := c.Query("MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par LIMIT 1")
	if err != nil || len(lvlRows) == 0 {
		return nil, fmt.Errorf("no Level node found in database: %v", err)
	}
	levelID := 1
	if v, ok := lvlRows[0]["id"].(float64); ok {
		levelID = int(v)
	}
	par := 4
	if v, ok := lvlRows[0]["par"].(float64); ok {
		par = int(v)
	}
	title := "Standalone Level"
	if v, ok := lvlRows[0]["title"].(string); ok {
		title = v
	}

	s := game.NewState(levelID, title, par)

	// 2. Fetch Zones
	zRows, err := c.Query("MATCH (z:Zone) RETURN z.name AS name, z.isExit AS isExit")
	if err == nil {
		for _, r := range zRows {
			name := r["name"].(string)
			isExit := false
			if v, ok := r["isExit"].(bool); ok {
				isExit = v
			}
			s.AddZone(name, isExit)
		}
	}

	// 3. Fetch Animals
	aRows, err := c.Query("MATCH (a:Animal)-[:IN_ZONE]->(z:Zone) RETURN a.name AS name, a.species AS species, a.trait AS trait, z.name AS zone, a.wants AS wants")
	if err == nil {
		for _, r := range aRows {
			name := r["name"].(string)
			species := ""
			if v, ok := r["species"].(string); ok {
				species = v
			}
			trait := ""
			if v, ok := r["trait"].(string); ok {
				trait = v
			}
			zone := r["zone"].(string)
			s.AddAnimal(name, species, trait, zone)
			if v, ok := r["wants"].(string); ok && v != "" {
				s.Animals[name].Wants = v
			}
		}
	}

	// 3b. Fetch Animal cravings (WANTS edges)
	wRows, _ := c.Query("MATCH (a:Animal)-[:WANTS]->(i:Item) RETURN a.name AS animal, i.name AS item")
	for _, r := range wRows {
		aName := r["animal"].(string)
		iName := r["item"].(string)
		if an, has := s.Animals[aName]; has {
			an.Wants = iName
		}
	}

	// 4. Fetch Items
	iRows, err := c.Query("MATCH (i:Item) OPTIONAL MATCH (i)-[:IN_ZONE]->(z:Zone) RETURN i.name AS name, i.unlocks AS unlocks, z.name AS zone")
	if err == nil {
		for _, r := range iRows {
			name := r["name"].(string)
			unlocks := ""
			if v, ok := r["unlocks"].(string); ok {
				unlocks = v
			}
			zone := ""
			if v, ok := r["zone"].(string); ok {
				zone = v
			}
			s.AddItem(name, unlocks, zone)
		}
	}

	// 5. Fetch Containers
	cRows, err := c.Query("MATCH (c:Container)-[:IN_ZONE]->(z:Zone) RETURN c.name AS name, c.lockType AS lockType, c.locked AS locked, z.name AS zone")
	if err == nil {
		for _, r := range cRows {
			name := r["name"].(string)
			lockType := ""
			if v, ok := r["lockType"].(string); ok {
				lockType = v
			}
			locked := false
			if v, ok := r["locked"].(bool); ok {
				locked = v
			}
			zone := r["zone"].(string)
			s.AddContainer(name, lockType, zone, locked)
		}
	}

	// 5b. Container Carries
	carriesRows, _ := c.Query("MATCH (c:Container)-[:CARRIES]->(i:Item) RETURN c.name AS container, i.name AS item")
	for _, r := range carriesRows {
		cName := r["container"].(string)
		iName := r["item"].(string)
		if cont, has := s.Containers[cName]; has {
			cont.Carries = append(cont.Carries, iName)
		}
	}

	// 5c. Animal Carries
	animalCarriesRows, _ := c.Query("MATCH (a:Animal)-[:CARRIES]->(i:Item) RETURN a.name AS animal, i.name AS item")
	for _, r := range animalCarriesRows {
		aName := r["animal"].(string)
		iName := r["item"].(string)
		if an, has := s.Animals[aName]; has {
			an.Inventory = append(an.Inventory, iName)
		}
	}

	// 6. Connections
	connRows, err := c.Query("MATCH (z1:Zone)-[r:CONNECTS_TO]->(z2:Zone) RETURN z1.name AS from, z2.name AS to, r.locked AS locked, r.lockType AS lockType, r.trait AS trait")
	if err == nil {
		for _, r := range connRows {
			from := r["from"].(string)
			to := r["to"].(string)
			locked := false
			if v, ok := r["locked"].(bool); ok {
				locked = v
			}
			lockType := ""
			if v, ok := r["lockType"].(string); ok {
				lockType = v
			}
			trait := ""
			if v, ok := r["trait"].(string); ok {
				trait = v
			}
			s.AddConnection(from, to, locked, lockType, trait)
			if trait == "" {
				s.AddConnection(to, from, locked, lockType, trait)
			}
		}
	}

	return s, nil
}

// LoadCypherFile loads a standalone .cypher file by executing it into an ephemeral RelateDB
func LoadCypherFile(cypherPath string) (*game.State, error) {
	cypherBytes, err := os.ReadFile(cypherPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read cypher file: %w", err)
	}
	return LoadCypherString(string(cypherBytes))
}

// LoadCypherString loads a standalone Cypher script by executing it into an ephemeral RelateDB
func LoadCypherString(cypher string) (*game.State, error) {
	tmpDB := filepath.Join(os.TempDir(), fmt.Sprintf("zoo_eval_tmp_%d_%d.rl", time.Now().UnixNano(), os.Getpid()))
	defer os.Remove(tmpDB)

	bin, err := exec.LookPath("relate")
	if err != nil {
		home, _ := os.UserHomeDir()
		if home != "" {
			candidate := filepath.Join(home, ".local", "bin", "relate")
			if _, statErr := os.Stat(candidate); statErr == nil {
				bin = candidate
			}
		}
		if bin == "" {
			bin = "relate"
		}
	}

	cmd := exec.Command(bin, "--database", tmpDB, "query")
	cmd.Stdin = strings.NewReader(cypher)
	if out, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("relate query import failed (%v): %s", err, string(out))
	}

	client := &Client{
		DBPath:     tmpDB,
		RelatePath: bin,
	}

	return client.LoadStandaloneState()
}

// Convert string id to int helper
func ParseInt(s string) int {
	v, _ := strconv.Atoi(s)
	return v
}
