import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
"""Temporary bounded public-video deployment diagnostic; no caller URLs or media output."""
import json,os,time,shutil,subprocess
from urllib.parse import urlsplit,parse_qs
from http.server import BaseHTTPRequestHandler
from lightvid_engine import LightVidDL
_CACHE={}
EXPIRES=1796326220
class handler(BaseHTTPRequestHandler):
 def do_GET(self):
  mode='default' if parse_qs(urlsplit(self.path).query).get('mode')==['default'] else 'captae'
  CACHE=_CACHE.get(mode)
  try:node_version=subprocess.check_output([str(Path(__file__).resolve().parents[1]/'server/bin/node'),'--version'],timeout=5,text=True).strip()
  except Exception:node_version='unavailable'
  if time.time()>EXPIRES:self.send_response(410);self.end_headers();return
  if CACHE is None:
   options={'quiet':True,'no_warnings':True,'skip_download':True,'noplaylist':True,'socket_timeout':8,'retries':0,'extractor_retries':0,'cachedir':False,'proxy':'','js_runtimes':{'node':{'path':str(Path(__file__).resolve().parents[1]/'server/bin/node')}},'remote_components':set(),'extractor_args':{'youtube':{'player_client':['tv_simply','web_embedded']}}}
   if mode=='default':options.pop('extractor_args',None)
   try:
    with LightVidDL(options) as dl:info=dl.extract_info('https://www.youtube.com/watch?v=bA5EKWpYJpM',download=False)
    fs=info.get('formats',[]);CACHE={'ok':True,'formats':len(fs),'complete':sum(f.get('vcodec') not in (None,'none') and f.get('acodec') not in (None,'none') and f.get('protocol') in ('http','https') for f in fs)}
   except Exception as e:
    msg=str(e).lower();CACHE={'ok':False,'reason':'bot_verification' if 'not a bot' in msg else 'timeout' if 'timed out' in msg or 'timeout' in msg else 'unavailable'}
  _CACHE[mode]=CACHE
  self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(json.dumps({**CACHE,'mode':mode,'region':os.environ.get('VERCEL_REGION'),'nodeAvailable':(Path(__file__).resolve().parents[1]/'server/bin/node').is_file(),'nodeVersion':node_version}).encode())
