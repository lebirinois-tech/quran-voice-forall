import http.server, socketserver, os
os.chdir('/tmp/word/dist')
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        p=self.path.split('?')[0]
        if not os.path.exists('.'+p) or p=='/': self.path='/index.html'
        return super().do_GET()
    def log_message(self,*a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads=True; allow_reuse_address=True
S(('127.0.0.1',8090),H).serve_forever()
