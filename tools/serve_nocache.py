"""Local static server with Cache-Control: no-store for instant ES module and JSON updates."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import socket
import sys
import threading
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
PORT_START = 9165
PORT_END = 9200
EXPECTED_MARKER = "tsuzuki-1.9"


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        super().end_headers()


def is_tsuzuki_server(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.15):
            pass
    except OSError:
        return False

    try:
        with urllib.request.urlopen(f"http://{host}:{port}/index.html", timeout=0.5) as resp:
            if resp.status != 200:
                return False
            body = resp.read().decode("utf-8", errors="ignore")
            return EXPECTED_MARKER in body
    except Exception:
        return False


class GameServer(ThreadingHTTPServer):
    # Chrome opens several connections at once for modules and scenario data.
    request_queue_size = 64


def bind_server(host: str) -> ThreadingHTTPServer:
    last_error = None
    for port in list(range(PORT_START, PORT_END)) + [0]:
        try:
            return GameServer((host, port), NoCacheHandler)
        except OSError as exc:
            last_error = exc
    raise last_error


def main():
    open_browser = "--open" in sys.argv and "--no-browser" not in sys.argv
    if "--open" in sys.argv:
        for port in range(PORT_START, 9201):
            if is_tsuzuki_server(HOST, port):
                url = f"http://{HOST}:{port}/"
                print(f"Server already running at {url}")
                if open_browser:
                    webbrowser.open(url)
                return

    os.chdir(ROOT)
    server = bind_server(HOST)
    port = server.server_address[1]
    url = f"http://{HOST}:{port}/"
    print("Serving", ROOT, f"at {url} (no-store)", flush=True)
    if open_browser:
        timer = threading.Timer(0.6, webbrowser.open, args=(url,))
        timer.daemon = True
        timer.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
