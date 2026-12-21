"""Render free demo. One ephemeral cluster, inaccessible outside this container."""
import os, re
from pathlib import Path
import subprocess
from urllib.parse import quote

def main():
    if os.environ.get('K_SERVICE'):
        host=os.environ.get('B4R_PUBLIC_HOST','')
        if not re.fullmatch(re.escape(os.environ['K_SERVICE']) + r'-[0-9]+\.[a-z0-9-]+\.run\.app',host):
            raise RuntimeError('Set B4R_PUBLIC_HOST to the deterministic Cloud Run hostname')
        os.environ['RENDER_EXTERNAL_HOSTNAME']=host
    elif os.environ.get('B4R_RENDER')!='1' or not os.environ.get('RENDER_EXTERNAL_HOSTNAME','').endswith('.onrender.com'):
        raise RuntimeError('Run only in the Render demo container')
    # Only the bootstrap process can read the cluster administrator password.
    subprocess.run(['gosu','postgres','python3','-c',
                    'import devdb,referral_catalog; devdb.ensure(); referral_catalog.update()'],check=True)
    pw=Path('/var/lib/build4real/Build4Real/dev-db/b4r_app-password').read_text().strip()
    env={k:os.environ[k] for k in ('PATH','PORT','K_SERVICE','RENDER_EXTERNAL_HOSTNAME','B4R_RENDER') if k in os.environ}
    env['B4R_DB']='postgres://b4r_app:'+quote(pw,safe='')+'@127.0.0.1:55476/postgres'
    os.execvpe('gosu',['gosu','nobody','/usr/local/bin/build4real'],env)

if __name__=='__main__':
    main()
