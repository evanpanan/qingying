import unittest
from unittest.mock import patch
import urllib.request
from lightvid_desktop_network import DesktopLightVidDL, DesktopProxyRH, DesktopHTTPHandler
from lightvid_engine import LightVidDL, PublicRH, PublicHTTPHandler
from yt_dlp.networking import Request


class DesktopNetworkTests(unittest.TestCase):
    def test_only_desktop_honors_configured_proxy(self):
        options = {'quiet': True, 'proxy': 'http://127.0.0.1:7892'}
        with DesktopLightVidDL(options) as desktop, LightVidDL(options) as website:
            rh = next(iter(desktop._request_director.handlers.values()))
            self.assertIsInstance(rh, DesktopProxyRH)
            self.assertEqual(rh._get_proxies(Request('https://www.youtube.com/'))['all'], options['proxy'])
            web = next(iter(website._request_director.handlers.values()))
            self.assertIsInstance(web, PublicRH)
            self.assertEqual(web._get_proxies(Request('https://www.youtube.com/')), {})

    def test_desktop_without_proxy_keeps_pinned_transport(self):
        with DesktopLightVidDL({'quiet': True, 'proxy': ''}) as dl:
            self.assertIsInstance(next(iter(dl._request_director.handlers.values())), PublicRH)

    def test_proxy_requests_still_reject_private_entry_urls(self):
        handler = DesktopHTTPHandler()
        with patch.object(PublicHTTPHandler, 'https_open') as open_request:
            with self.assertRaises(ValueError):
                handler.https_open(urllib.request.Request('https://127.0.0.1/secret'))
            open_request.assert_not_called()

    def test_unproxied_requests_keep_dns_pinning_handler(self):
        handler = DesktopHTTPHandler()
        req = urllib.request.Request('https://public.example/video')
        with patch.object(PublicHTTPHandler, 'https_open', return_value='pinned') as opened:
            self.assertEqual(handler.https_open(req), 'pinned')
            opened.assert_called_once_with(handler, req)

    def test_proxy_extraction_has_bounded_request_budget(self):
        with DesktopLightVidDL({'quiet': True, 'skip_download': True, 'proxy': 'http://127.0.0.1:7892'}) as dl:
            handler = next(iter(dl._request_director.handlers.values()))
            handler._requests_left = 0
            with self.assertRaises(ValueError):
                handler._send(Request('https://www.youtube.com/'))

    def test_download_does_not_inherit_extraction_time_limit(self):
        with DesktopLightVidDL({'quiet': True, 'proxy': 'http://127.0.0.1:7892'}) as dl:
            handler = next(iter(dl._request_director.handlers.values()))
            self.assertEqual(handler._deadline, float('inf'))
