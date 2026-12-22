# Servidor local de OpenUkulele: igual que "python -m http.server", pero sin caché,
# para que el navegador siempre cargue la versión más nueva.
# Además hace de puente con ukulele-tabs.com (el navegador no puede leer esa web directo):
#   /api/tab?url=...      trae el cifrado de una página de ukulele-tabs como texto
#   /api/tabsearch?q=...  busca canciones en ukulele-tabs (&lang=en: en sus páginas en inglés)
#   /api/ytsearch?q=...   busca videos en YouTube (sin clave de API)
#   /api/ytinfo?id=...    título y canal de un video (oEmbed de YouTube)
# Uso: python serve.py   (y abre http://localhost:8790)
#
# AVISO: este programa lee páginas de terceros (ukulele-tabs.com y YouTube) para tu uso
# personal. No está afiliado a ellos. Revisa sus términos de uso: cada persona decide si lo
# usa y lo hace bajo su propia responsabilidad y riesgo. La app funciona sin él.
import html, http.server, json, os, re, socketserver, sys, urllib.error, urllib.parse, urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
os.chdir(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://www.ukulele-tabs.com'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) MiUkulele/1.0'}


class Coded(Exception):
    # error con un código que la app traduce (js/tabs.js): pausa, solo-ukulele-tabs, sin-cifrado
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code


HOSTS = ('www.ukulele-tabs.com', 'ukulele-tabs.com', 'www.youtube.com')  # las únicas páginas que lee


def get(url):
    p = urllib.parse.urlparse(url)
    if p.scheme != 'https' or p.netloc not in HOSTS:
        raise Coded('solo-ukulele-tabs', 'Solo páginas de ukulele-tabs.com')
    host = p.netloc.replace('www.', '')
    pausa = Coded('pausa', f'{host} pidió una pausa por muchas búsquedas seguidas. Intenta en unos minutos.')
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
            text = r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        if e.code == 429:
            raise pausa
        raise
    if len(text) < 20000 and re.search(r'captcha|unusual traffic|tráfico inusual', text, re.I):
        raise pausa
    return text


def tab_text(url):
    p = urllib.parse.urlparse(url)
    if p.scheme != 'https' or p.netloc not in ('www.ukulele-tabs.com', 'ukulele-tabs.com'):
        raise Coded('solo-ukulele-tabs', 'Solo páginas de ukulele-tabs.com')
    page = get(url)
    m = re.search(r'<pre[^>]*>(.*?)</pre>', page, re.S)
    if not m:
        raise Coded('sin-cifrado', 'No encontré el cifrado en esa página')
    t = re.sub(r'<br\s*/?>', '\n', m.group(1))
    t = re.sub(r'<[^>]+>', '', t)
    t = html.unescape(t).replace('\xa0', ' ').replace('\r', '')
    t = '\n'.join(l.rstrip() for l in t.split('\n'))
    t = re.sub(r'\n{3,}', '\n\n', t).strip('\n')
    title = re.search(r'<title>(.*?)</title>', page, re.S)
    return {'text': t, 'title': html.unescape(title.group(1).strip()) if title else ''}


# El sitio tiene las mismas canciones en varios idiomas; solo cambia la página alrededor del cifrado.
SEARCH = {
    'es': ('/es/busqueda-acordes-ukulele.html', r'href="(/es/tablaturas/[^"]+-uke-tab-\d+\.html)"[^>]*>([^<]+)'),
    'en': ('/search-uke-chords.html', r'href="(/uke-songs/[^"]+-uke-tab-\d+\.html)"[^>]*>([^<]+)'),
}


def tab_search(q, lang='es'):
    path, pattern = SEARCH.get(lang, SEARCH['es'])
    page = get(f'{SITE}{path}?find=' + urllib.parse.quote_plus(q))
    out, seen = [], set()
    for href, name in re.findall(pattern, page):
        if href in seen:
            continue
        seen.add(href)
        artist = href.split('/')[-2].replace('-', ' ')
        out.append({'url': SITE + href, 'title': html.unescape(name).strip(), 'artist': artist})
    return out


def yt_search(q, lang='es'):
    page = get(f'https://www.youtube.com/results?hl={"en" if lang == "en" else "es"}&search_query=' + urllib.parse.quote_plus(q))
    m = re.search(r'var ytInitialData = (\{.*?\});</script>', page, re.S)
    if not m:
        return []
    out = []

    def walk(o):
        if isinstance(o, dict):
            v = o.get('videoRenderer')
            if v and v.get('videoId'):
                out.append({
                    'id': v['videoId'],
                    'title': ''.join(r.get('text', '') for r in v.get('title', {}).get('runs', [])),
                    'channel': (v.get('ownerText', {}).get('runs') or [{}])[0].get('text', ''),
                    'length': v.get('lengthText', {}).get('simpleText', ''),
                })
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)
    walk(json.loads(m.group(1)))
    return [v for v in out if v['length']][:10]  # sin transmisiones en vivo


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if not u.path.startswith('/api/'):
            return super().do_GET()
        q = urllib.parse.parse_qs(u.query)
        try:
            if u.path == '/api/huella':  # cambia cuando cambia algún archivo: una pestaña abierta se actualiza sola
                data, code = {'huella': max(os.stat(os.path.join(d, f)).st_mtime_ns for top in ('js', 'css', 'index.html') for d, _, fs in (os.walk(top) if os.path.isdir(top) else [('', 0, [top])]) for f in fs)}, 200
            elif u.path == '/api/tab':
                data, code = tab_text(q['url'][0]), 200
            elif u.path == '/api/ytinfo':
                vid = re.sub(r'[^\w-]', '', q['id'][0])[:11]
                data, code = json.loads(get('https://www.youtube.com/oembed?format=json&url=' + urllib.parse.quote('https://www.youtube.com/watch?v=' + vid))), 200
            elif u.path == '/api/ytsearch':
                data, code = yt_search(q['q'][0], q.get('lang', ['es'])[0]), 200
            elif u.path == '/api/tabsearch':
                data, code = tab_search(q['q'][0], q.get('lang', ['es'])[0]), 200
            else:
                data, code = {'error': 'no existe'}, 404
        except Exception as e:
            data, code = {'error': str(e), 'code': getattr(e, 'code', '')}, 502
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    request_queue_size = 64  # la app pide muchos archivos a la vez al abrir


with Server(('', PORT), Handler) as httpd:
    print(f'OpenUkulele en http://localhost:{PORT}')
    print('Aviso: este programa lee páginas de terceros (ukulele-tabs.com, YouTube). Úsalo bajo tu propia responsabilidad.')
    httpd.serve_forever()
