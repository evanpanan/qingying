"""Desktop-only system proxy support. The public API keeps its pinned transport."""
import urllib.request
from lightvid_engine import LightVidDL, PublicRH, PublicHTTPHandler, validate_url
from yt_dlp.networking._urllib import HTTPHandler, RedirectHandler, UrllibRH


class DesktopHTTPHandler(HTTPHandler):
    def http_open(self, request):
        validate_url(request.full_url)
        if request.has_proxy() or getattr(request, "_tunnel_host", None):
            return super().http_open(request)
        return PublicHTTPHandler.http_open(self, request)

    def https_open(self, request):
        validate_url(request.full_url)
        if request.has_proxy() or getattr(request, "_tunnel_host", None):
            return super().https_open(request)
        return PublicHTTPHandler.https_open(self, request)


class DesktopProxyRH(UrllibRH):
    RH_NAME = 'LightVid desktop system proxy'
    _SUPPORTED_PROXY_SCHEMES = ('http', 'https')

    def _create_instance(self, proxies, cookiejar, legacy_ssl_support=None):
        opener = urllib.request.OpenerDirector()
        for handler in [urllib.request.ProxyHandler(proxies),
                        DesktopHTTPHandler(context=self._make_sslcontext()),
                        urllib.request.HTTPCookieProcessor(cookiejar),
                        urllib.request.UnknownHandler(), urllib.request.HTTPDefaultErrorHandler(),
                        urllib.request.HTTPErrorProcessor(), RedirectHandler()]:
            opener.add_handler(handler)
        opener.addheaders = []
        return opener

    def _send(self, request):
        validate_url(request.url)
        return super()._send(request)


class DesktopLightVidDL(LightVidDL):
    def build_request_director(self, handlers, preferences=None):
        # yt-dlp supplies OS/environment proxy settings. Do not hard-code an address,
        # read browser cookies, or change the website's network policy.
        # CLI aliases YoutubeDL to this class; call the actual original base method.
        base = LightVidDL.__mro__[1]
        if self.params.get("proxy") != "" and any(
                self.proxies.get(key) not in (None, "", "__noproxy__")
                for key in ("http", "https", "all")):
            return base.build_request_director(self, [DesktopProxyRH], preferences)
        return super().build_request_director(handlers, preferences)
