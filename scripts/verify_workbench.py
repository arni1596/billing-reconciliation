"""Independent Decimal recalculation of the generated browser evidence; optional PostgreSQL parity."""
from argparse import ArgumentParser
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from tempfile import TemporaryDirectory
import csv
import json
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))

def expected(r):
    if r['model']=='proration':
        start,end=date.fromisoformat(r['effective']),date.fromisoformat(r['periodEnd'])
        n=(end-start).days
        if r['basis']=='30E/360':
            n=(end.year-start.year)*360+(end.month-start.month)*30+min(end.day,30)-min(start.day,30)
        d={'ACT/365':365,'ACT/366':366,'30E/360':360}[r['basis']]
        return int((Decimal(r['annual'])*n/d).quantize(Decimal(1),rounding=ROUND_HALF_UP))
    if r['model']=='usage':
        return max(0,r['usage']-r['committed']-r['committed']*r['graceBps']//10000)*r['unitRate']
    return r['rate']*r['qty']

def independent(r):
    e=expected(r)
    same=r['priorRef'] is not None and r['priorRef']==r['chargeRef']
    p=r['posted']+(r['priorPosted'] if same else 0)
    if not r['approved'] or not r['chargeRef']: return 'EVIDENCE',None,e,p
    if r['quoteAmount']!=r['orderAmount']: return 'ORDER',r['orderAmount']-r['quoteAmount'],e,p
    if r['expectedFrequency']!=r['scheduleFrequency']: return 'FREQUENCY',None,e,p
    if same: return 'DUPLICATE',p-e,e,p
    if r['model']=='proration' and e!=p: return 'PRORATION',p-e,e,p
    if r['model']=='ramp' and (e!=p or r['scheduled']!=e): return 'RAMP',p-e,e,p
    if r['model']=='usage' and e!=p: return 'USAGE',p-e,e,p
    if r['creditApplied']!=r['creditIssued']: return 'CREDIT',r['creditApplied']-r['creditIssued'],e,p
    if r['unpaid']>0: return 'RECEIVABLE',r['unpaid'],e,p
    if e!=p: return 'ROUNDING' if r['rounding'] else 'RAMP',p-e,e,p
    return None

def pg_compare(rows, expected_cases, psql):
    from run import local_postgres, resolve_psql, quoted_path, call
    with TemporaryDirectory(prefix='workbench-') as tmp:
        path=Path(tmp)
        with (path/'source.csv').open('w',newline='',encoding='utf-8') as f:
            writer=csv.writer(f)
            for r in rows: writer.writerow([json.dumps({k:v for k,v in r.items() if k!='label'})])
        with local_postgres(resolve_psql(psql),path) as dsn:
            script=path/'verify.sql'
            script.write_text((ROOT/'sql/workbench.sql').read_text()+f"\n\\copy wb_source(payload) FROM {quoted_path(path/'source.csv')} CSV\n\\copy (SELECT id,rule,variance,expected,posted FROM wb_findings ORDER BY id) TO {quoted_path(path/'result.csv')} CSV HEADER\n",encoding='utf-8')
            call([str(resolve_psql(psql)),'-Xq','-v','ON_ERROR_STOP=1','-d',dsn,'-f',str(script)],'Workbench PostgreSQL parity')
            if len(rows)==12:
                checks=path/'closure.sql'
                checks.write_text("""
DO $$
DECLARE target text; v bigint; state text;
BEGIN
 SELECT id,variance INTO target,v FROM wb_findings WHERE rule='PRORATION';
 INSERT INTO wb_adjustment_events(case_id,event_type,action,amount_minor,owner_team,reason)
 VALUES(target,'proposed','Credit memo',-v,'Billing Ops','test proposal');
 SELECT status INTO state FROM wb_resolution WHERE id=target;
 IF state<>'Pending Verification' THEN RAISE EXCEPTION 'Proposal did not enter pending state'; END IF;
 INSERT INTO wb_adjustment_events(case_id,event_type,action,amount_minor,owner_team,reason)
 VALUES(target,'applied','Credit memo',-v/2,'Billing Ops','test partial');
 SELECT status INTO state FROM wb_resolution WHERE id=target;
 IF state<>'Pending Verification' THEN RAISE EXCEPTION 'Partial correction incorrectly closed'; END IF;
 INSERT INTO wb_adjustment_events(case_id,event_type,action,amount_minor,owner_team,reason)
 VALUES(target,'applied','Credit memo',-(v-v/2),'Billing Ops','test final');
 SELECT status INTO state FROM wb_resolution WHERE id=target;
 IF state<>'Pending Verification' THEN RAISE EXCEPTION 'Closed before verification'; END IF;
 INSERT INTO wb_adjustment_events(case_id,event_type,action,amount_minor,owner_team,reason)
 VALUES(target,'verified','Credit memo',0,'Billing Ops','rerun');
 SELECT status INTO state FROM wb_resolution WHERE id=target;
 IF state<>'Verified Closed' THEN RAISE EXCEPTION 'Exact correction did not close after verification'; END IF;
END $$;
""",encoding='utf-8')
                call([str(resolve_psql(psql)),'-Xq','-v','ON_ERROR_STOP=1','-d',dsn,'-f',str(checks)],'Workbench PostgreSQL closure checks')
        with (path/'result.csv').open(newline='',encoding='utf-8') as f:
            actual={r['id']:(r['rule'],int(r['variance']) if r['variance'] else None,int(r['expected']),int(r['posted'])) for r in csv.DictReader(f)}
        assert actual==expected_cases,'PostgreSQL vs browser mismatch'

def run(mode,psql=None):
    data=json.loads(subprocess.check_output(['node',str(ROOT/'scripts/export_workbench.mjs'),mode]))
    expected_cases={r['id']: result for r in data['rows'] if (result:=independent(r)) is not None}
    actual={c['id']:(c['rule'],c['variance'],c['expected'],c['posted']) for c in data['cases']}
    assert expected_cases==actual,mode
    if psql: pg_compare(data['rows'],actual,psql)
    print(f"{mode}: {len(data['rows']):,} records; {len(actual):,} findings; independent Decimal parity PASS; evaluation {data['evaluation']}")
    return data

if __name__=='__main__':
    p=ArgumentParser();p.add_argument('--psql');args=p.parse_args()
    for mode in ['fixture','stress','enterprise']:run(mode,args.psql)
