"use strict";
let cases = {};
const $ = id => document.getElementById(id);
const text = (tag, value, cls) => { const node = document.createElement(tag); node.textContent = value; if (cls) node.className=cls; return node; };
const displayAmount = (value, currency) => {
  if (value === null || value === undefined || !currency) return "—";
  const units=currency === "JPY" ? value : value/100;
  return new Intl.NumberFormat("en-IN",{style:"currency",currency}).format(units);
};
function loadCase() {
  const chosen=cases[$("case-select").value];
  if (chosen) $("case-json").value=JSON.stringify(chosen.input,null,2);
}
function render(result) {
  const labels={recommend_review:"Ready for human review",duplicate:"Duplicate · do not repeat",abstain:"Held · human review"};
  const card=$("decision");card.className="decision "+(labels[result.decision]?result.decision:"abstain");
  const desc=document.createElement("div");
  desc.append(text("strong",labels[result.decision]||"Held"),text("p",result.reason||"No safe result."));
  card.replaceChildren(text("span","●","statusmark"),desc);
  $("requested").textContent=displayAmount(result.requested_amount_cents,result.currency);
  $("remaining").textContent=displayAmount(result.remaining_cents,result.currency);
  $("after").textContent=displayAmount(result.remaining_after_requested_cents,result.currency);
  const evidence=$("evidence");evidence.replaceChildren();
  for(const id of result.evidence_ids||[]) evidence.append(text("li",id));
  if(!evidence.children.length) evidence.append(text("li","No trusted evidence."));
  const box=$("adviser");box.replaceChildren();box.hidden=!result.adviser;
  if(result.adviser) {const a=result.adviser;box.append(text("strong","Local AI adviser · human follow-up"),text("p",a.review_question||"No model suggestion used."),text("p","Validated model choice: "+(a.action_code||a.status)+" · refund decision unchanged"));}
  const steps=$("steps");steps.replaceChildren();
  for(const step of result.trace||[]) {
    const item=document.createElement("li");
    item.append(text("strong",step.tool.replaceAll("_"," ")+" · "+step.outcome),
                text("span",step.detail||""),
                text("div",(step.evidence_ids||[]).join(" · ")));
    steps.append(item);
  }
}
async function run() {
  $("run").disabled=true;$("busy").textContent="Checking…";
  try {
    const reply=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:$("case-json").value});
    const result=await reply.json();
    if(!result.decision) throw new Error("No decision received");
    render(result);$("busy").textContent="Check complete";
  } catch {
    render({decision:"abstain",reason:"Unable to safely evaluate input. No action taken.",trace:[],evidence_ids:[]});
    $("busy").textContent="Check failed";
  } finally {$("run").disabled=false;}
}
async function start() {
  try {
    const res=await fetch("/api/cases"), data=await res.json();cases=data.cases;
    for(const [key,c] of Object.entries(cases)) {const option=text("option",c.label);option.value=key;$("case-select").append(option);}
    loadCase();
  } catch {$("busy").textContent="Unable to load scenarios.";}
  $("case-select").addEventListener("change",loadCase);
  $("reset").addEventListener("click",loadCase);
  $("run").addEventListener("click",run);
}
start();
