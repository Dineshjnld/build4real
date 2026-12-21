"""Install the two browser bundles and license from a pinned npm distribution."""
import base64
import hashlib
import io
from pathlib import Path
import tarfile
from urllib.request import urlopen

VERSION='6.5.438'
EXPECTED='vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=='
ROOT=Path(__file__).resolve().parent/'assets'/'pdfjs'

if __name__=='__main__':
    with urlopen(f'https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-{VERSION}.tgz',timeout=45) as response:
        content=response.read(32000000)
    if hashlib.sha512(content).digest()!=base64.b64decode(EXPECTED):
        raise ValueError('Unexpected pdfjs-dist package integrity')
    ROOT.mkdir(exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(content),mode='r:gz') as dist:
        for path in ['LICENSE','legacy/build/pdf.min.mjs','legacy/build/pdf.worker.min.mjs']:
            member=dist.getmember('package/'+path)
            if not member.isfile():
                raise ValueError(path)
            target=ROOT/Path(path).name
            target.write_bytes(dist.extractfile(member).read())
            print(target.name,target.stat().st_size)
