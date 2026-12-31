import {runEvidence} from './evidence-world.mjs';const [kind,seed,provider='good']=process.argv.slice(2);console.log(JSON.stringify(runEvidence(kind,Number(seed),provider)));
