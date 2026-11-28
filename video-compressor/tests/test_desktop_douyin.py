import unittest
from unittest.mock import patch
from lightvid_engine import LightVidDL
from lightvid_douyin import LightVidDouyinIE,parse_aweme

class DesktopDouyin(unittest.TestCase):
    def test_desktop_uses_the_web_douyin_extractor(self):
        detail={'desc':'中文作品标题','author':{'nickname':'作者'},'video':{'bit_rate':[{'gear_name':'normal_1080_0','play_addr':{'url_list':['https://media.douyin.com/video.mp4']}}]}}
        web=parse_aweme(detail)
        with patch('lightvid_douyin.aweme_id',return_value='7712779174536072463'),patch('lightvid_douyin.aweme_detail',return_value=detail):
            with LightVidDL({'quiet':True,'skip_download':True}) as engine:
                info=engine.extract_info('https://v.douyin.com/I3PRqVkF8kw/',download=False,process=False)
        self.assertEqual(info['extractor'],'lightvid:douyin')
        self.assertEqual(info['title'],web['title'])
        self.assertEqual(info['formats'][0]['url'],web['url'])
        self.assertNotEqual(info['formats'][0]['acodec'],'none')
        self.assertEqual(info['formats'][0]['height'],1080)
    def test_matches_douyin_only(self):
        for url in ['https://v.douyin.com/abc/','https://www.douyin.com/video/7712779174536072463','https://www.iesdouyin.com/share/video/7712779174536072463']:
            self.assertTrue(LightVidDouyinIE.suitable(url))
        self.assertFalse(LightVidDouyinIE.suitable('https://douyin.com.evil.test/video/123'))
if __name__=='__main__':unittest.main()
