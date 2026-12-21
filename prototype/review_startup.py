"""Local operator only. Never fetch or follow a submitted URL automatically."""
import argparse
import json
import os
import subprocess
from uuid import UUID
from devdb import base, port


def review(decision='list', listing=None, events=False):
    table='opportunities' if events else 'startups'
    sql = """SELECT json_build_object('id',id,'name',name,'careers',careers,
             'city',city,'state',state,'sector',sector,'summary',summary,'website',website,'work_mode',work_mode) FROM startups ORDER BY submitted"""
    if events:
        sql="""SELECT to_json(s) FROM (SELECT id,name,organizer,city,category,url,starts,deadline,state
               FROM opportunities ORDER BY deadline) s"""
    if decision != 'list':
        status = {'approve':'approved','reject':'rejected'}[decision]
        uid = UUID(str(listing))
        sql = f"""UPDATE {table} SET state='{status}', reviewed=now()
                  WHERE id='{uid}' AND state IN ('pending', 'approved')
                  AND state<>'{status}' RETURNING to_json(id)"""
    env = dict(os.environ,PGPASSWORD=(base/'b4r_review-password').read_text().strip(),PGCLIENTENCODING='UTF8')
    output = subprocess.check_output(['psql','-X','-qAt','-v','ON_ERROR_STOP=1',
        '-h','127.0.0.1','-p',port,'-U','b4r_review','-d','postgres','-c',sql],env=env)
    return [json.loads(line) for line in output.splitlines()]


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('decision',choices=['list','approve','reject'])
    parser.add_argument('listing',nargs='?',type=UUID)
    parser.add_argument('--events',action='store_true')
    args=parser.parse_args()
    if args.decision!='list' and not args.listing:
        parser.error('Supply the immutable listing ID from list.')
    print(json.dumps(review(args.decision,args.listing,args.events),indent=2))
