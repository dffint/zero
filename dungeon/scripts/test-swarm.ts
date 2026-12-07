import { startAgentServer } from "./agent-server";
import { runHeroAgent } from "./swarm-bot";

(async()=>{
  const s = await startAgentServer(0,'swarm-coop-seed');
  const url = `ws://localhost:${s.port}`;
  console.log('server',url);
  const start = Date.now();
  try{
    await Promise.all(['h0','h1'].map(id=>runHeroAgent(url,id,20)));
    console.log('finished in',Date.now()-start);
  }catch(e){
    console.error('error',e);
  }finally{
    s.stop(true);
  }
})();
