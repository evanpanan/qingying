import json,sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlsplit,parse_qs
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from lightvid_engine import LightVidDL,engine_info
class handler(BaseHTTPRequestHandler):
 def do_GET(self):
  client=parse_qs(urlsplit(self.path).query).get('client',['default'])[0]
  if client not in ('default','web_embedded','web_safari','tv_samsung','mweb'):
   self.send_response(400);self.end_headers();return
  options={'quiet':True,'no_warnings':True,'skip_download':True,'noplaylist':True,'socket_timeout':8,'retries':0,'extractor_retries':0,'cachedir':False,'proxy':'','js_runtimes':{'node':{}},'remote_components':set()}
  if client!='default':options['extractor_args']={'youtube':{'player_client':[client]}}
  try:
   with LightVidDL(options) as dl:info=dl.extract_info('https://www.youtube.com/watch?v=jNQXAC9IVRw',download=False)
   formats=info.get('formats',[])
   data={'ok':True,'client':client,'engine':engine_info()['version'],'title':info.get('title'),'formats':len(formats),'complete':sum(f.get('vcodec') not in (None,'none') and f.get('acodec') not in (None,'none') for f in formats),'audio':sum(f.get('vcodec')=='none' for f in formats)}
  except Exception as e:
   text=str(e).lower();data={'ok':False,'client':client,'reason':'bot_verification' if 'not a bot' in text else 'timeout' if 'timeout' in text or 'timed out' in text else 'unavailable'}
  self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(json.dumps(data).encode())
