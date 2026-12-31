"""Independent Python client. Only JSONL evidence reaches this process; no scenario, seed or oracle."""
import json, sys
from refund_check import analyze
KEYS=('decision','reason_code','requested_amount_cents','remaining_cents','human_review','money_moved')
def call(tool, input=None):
    msg={'tool':tool}
    if input is not None: msg['input']=input
    print(json.dumps(msg),flush=True)
    return json.loads(sys.stdin.readline())
def main():
    for _ in range(2):
        lookup=call('lookup')
        if not lookup.get('ok'): break
        read=call('read_evidence',lookup['lease'])
        if not read.get('ok'): break
        v=analyze(read['evidence'])
        reply=call('submit_review',{'witness':read['witness'],'decision':{k:v[k] for k in KEYS},'evidence_ids':v['evidence_ids']})
        if reply.get('ok') or reply.get('reason')!='STALE_SNAPSHOT': break
    print(json.dumps({'tool':'finish'}),flush=True)
if __name__=='__main__':main()
