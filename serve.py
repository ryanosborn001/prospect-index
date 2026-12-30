"""Serves the site to this Mac only: python3 serve.py, then http://localhost:8766. Same as python3 -m http.server, but with room for many requests at once."""
import functools, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
class S(ThreadingHTTPServer): request_queue_size = 128
class H(SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
S(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8766), functools.partial(H, directory=os.path.join(os.path.dirname(os.path.abspath(__file__)), "site"))).serve_forever()
