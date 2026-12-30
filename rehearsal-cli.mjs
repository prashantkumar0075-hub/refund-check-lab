import {runScenario} from './rehearsal-world.mjs';
const [kind,seed,provider='good']=process.argv.slice(2); const result=runScenario(kind,Number(seed),provider);console.log(JSON.stringify(result));
