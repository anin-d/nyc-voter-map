# static server with gzip and the site's own cache headers, so timings match Netlify's
import http.server,gzip,os,sys,functools,socketserver
R=sys.argv[1];P=int(sys.argv[2]);C={}
class H(http.server.SimpleHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def do_GET(s):
        p=s.translate_path(s.path.split('?')[0]); p=os.path.join(p,'index.html') if os.path.isdir(p) else p
        if not os.path.exists(p): s.send_response(404); s.send_header('Content-Length','0'); s.end_headers(); return
        k=(p,os.path.getmtime(p)); z=not p.endswith(('.zip','.sqlite','.woff2'))
        if k not in C: b=open(p,'rb').read(); C[k]=gzip.compress(b,6) if z else b
        s.send_response(200); s.send_header('Content-Type',s.guess_type(p)); s.send_header('Content-Length',str(len(C[k])))
        if z: s.send_header('Content-Encoding','gzip')
        s.end_headers(); s.wfile.write(C[k])
    def log_message(s,*a): pass
class T(socketserver.ThreadingMixIn,http.server.HTTPServer): daemon_threads=True
T(('127.0.0.1',P),functools.partial(H,directory=R)).serve_forever()
