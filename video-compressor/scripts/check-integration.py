"""Opt-in live integration probe; run from video-compressor with the project Python.
Reads public sample URLs, emits redacted metadata only. desktop-engine is not installed-app QA.
No downloads or third-party parsers; never run automatically in unit tests.
"""
import sys,json,urllib.request,importlib.util,concurrent.futures,time
from pathlib import Path
root=Path.cwd();sys.path.insert(0,str(root));spec=importlib.util.spec_from_file_location('extract',root/'api/extract.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
from lightvid_desktop_network import DesktopLightVidDL
samples=[(v['platform'],v['url']) for v in json.loads((root/'tests/fixtures/integration-media.json').read_text())]
def check(pair):
 name,url=pair;rows=[]
 for mode in ['web','desktop-engine']:
  start=time.time()
  try:
   if mode=='web':
    req=urllib.request.Request('https://www.lightvid.app/api/extract',data=json.dumps({'url':url}).encode(),headers={'Content-Type':'application/json'})
    try:
     with urllib.request.urlopen(req,timeout=55) as r:value=json.load(r)
    except urllib.error.HTTPError as e:value=json.load(e)
    if not value.get('ok'):raise RuntimeError(value.get('error','failed'))
    d=value['data'];fs=d.get('formats',[]);row={'ok':True,'title':d.get('title'),'formats':len(fs),'video':any(not f.get('audioOnly') for f in fs),'independentAudio':any(f.get('audioOnly') for f in fs),'subtitles':bool(d.get('subtitles'))}
   else:
    with DesktopLightVidDL({'quiet':True,'no_warnings':True,'skip_download':True,'noplaylist':True,'socket_timeout':10,'retries':0,'extractor_retries':0,'cachedir':False,'js_runtimes':{'node':{}},'remote_components':set()}) as dl:d=dl.extract_info(url,download=False)
    fs=d.get('formats',[]);row={'ok':True,'title':d.get('title'),'formats':len(fs),'video':any(f.get('vcodec') not in [None,'none'] for f in fs),'independentAudio':any(f.get('vcodec')=='none' and f.get('acodec') not in [None,'none'] for f in fs),'subtitles':bool(d.get('subtitles') or d.get('automatic_captions'))}
   rows.append({'platform':name,'mode':mode,**row,'seconds':round(time.time()-start,1)})
  except Exception as e:rows.append({'platform':name,'mode':mode,**m.error_response(e),'seconds':round(time.time()-start,1)})
 return rows
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
 rows=[r for group in pool.map(check,samples) for r in group]
print(json.dumps(rows,ensure_ascii=False,indent=2))
