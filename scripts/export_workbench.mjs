import {fixture,enterprise,stress,reconcile,evaluate} from '../web/workbench/model.mjs';
const mode=process.argv[2]??'enterprise';
const rows=({fixture,enterprise,stress})[mode]();
process.stdout.write(JSON.stringify({rows,...reconcile(rows),evaluation:evaluate(rows)}));
