import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from lightvid_youtube_probe import handler as ProbeHandler
class handler(ProbeHandler):
    pass
