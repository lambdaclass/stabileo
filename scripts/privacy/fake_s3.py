#!/usr/bin/env python3
"""A private S3 bucket on 127.0.0.1 for the drills of the erasure register, never for real data.

It checks AWS Signature Version 4 with its own implementation, honours If-Match and If-None-Match,
refuses to overwrite or delete anything under --lock the way Cloudflare R2 does, and lists in pages
of three. Two credentials: `writer`/`writer-secret` and `reader`/`reader-secret`, which only reads.

    fake_s3.py [--port 0] [--dir DIR] [--lock entries/]

Prints its port. Faults, one JSON object a time, are set with POST /__fault and last until the next:
{"mode": "none" | "drop" | "after" | "error" | "deny", "match": "part of a key", "method": "PUT"}
`drop` cuts the connection before doing anything and `after` once it is done.
"""

import argparse
import hashlib
import hmac
import json
import os
import re
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock

SECRETS = {"writer": "writer-secret", "reader": "reader-secret"}
PAGE = 3


def sign(secret, region, day, to_sign):
    key = ("AWS4" + secret).encode()
    for part in (day, region, "s3", "aws4_request", to_sign):
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    return key.hex()


class Bucket:
    def __init__(self, directory, lock):
        self.dir, self.locked, self.mutex = directory, lock, Lock()
        self.fault = {"mode": "none"}
        os.makedirs(directory, exist_ok=True)

    def path(self, key):
        return os.path.join(self.dir, urllib.parse.quote(key, safe=""))

    def read(self, key):
        try:
            with open(self.path(key), "rb") as file:
                return file.read()
        except FileNotFoundError:
            return None

    def keys(self):
        return sorted(urllib.parse.unquote(name) for name in os.listdir(self.dir))


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    bucket = None

    def log_message(self, *args):
        pass

    def answer(self, status, body=b"", headers=None):
        self.send_response(status)
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def error(self, status, code):
        self.answer(status, f"<Error><Code>{code}</Code><Message>x</Message></Error>".encode())

    def cut(self):
        self.close_connection = True
        self.connection.close()

    def signed(self, body):
        """The access key of a request whose signature is right."""
        match = re.fullmatch(
            r"AWS4-HMAC-SHA256 Credential=([^/]+)/(\d{8})/([^/]+)/s3/aws4_request, "
            r"SignedHeaders=([^,]+), Signature=([0-9a-f]{64})",
            self.headers.get("Authorization", ""),
        )
        if not match:
            return None
        access, day, region, names, given = match.groups()
        payload = hashlib.sha256(body).hexdigest()
        required = {"host", "x-amz-content-sha256", "x-amz-date"}
        if access not in SECRETS or not required <= set(names.split(";")):
            return None
        if self.headers["x-amz-content-sha256"] != payload:
            return None
        path, _, query = self.path.partition("?")
        headers = "".join(f"{n}:{' '.join(self.headers[n].split())}\n" for n in names.split(";"))
        pairs = sorted(urllib.parse.parse_qsl(query, keep_blank_values=True))
        encode = lambda text: urllib.parse.quote(text, safe="-_.~")
        query = "&".join(f"{encode(k)}={encode(v)}" for k, v in pairs)
        canonical = "\n".join([self.command, path, query, headers, names, payload])
        scope = f"{day}/{region}/s3/aws4_request"
        digest = hashlib.sha256(canonical.encode()).hexdigest()
        to_sign = "\n".join(["AWS4-HMAC-SHA256", self.headers["x-amz-date"], scope, digest])
        good = hmac.compare_digest(sign(SECRETS[access], region, day, to_sign), given)
        return access if good else None

    def handle_one(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length)
        if self.path == "/__fault":
            self.bucket.fault = json.loads(body)
            return self.answer(200)

        access = self.signed(body)
        if access is None:
            return self.error(403, "SignatureDoesNotMatch")

        path, _, query = self.path.partition("?")
        _, name, key = (urllib.parse.unquote(path) + "/").split("/", 2)
        key = key.rstrip("/")
        if name != "register":
            return self.error(404, "NoSuchBucket")

        fault = self.bucket.fault
        hit = fault.get("match", "") in key and fault.get("method", self.command) == self.command
        mode = fault["mode"] if hit else "none"
        if mode == "drop":
            return self.cut()
        if mode == "error":
            return self.error(503, "SlowDown")
        if mode == "deny" or (access == "reader" and self.command != "GET"):
            return self.error(403, "AccessDenied")

        with self.bucket.mutex:
            result = self.act(key, dict(urllib.parse.parse_qsl(query)), body)
        if mode == "after":
            return self.cut()
        return self.error(*result) if isinstance(result[1], str) else self.answer(*result)

    def act(self, key, query, body):
        there = self.bucket.read(key) if key else None
        etag = '"%s"' % hashlib.md5(there).hexdigest() if there is not None else None
        locked = there is not None and key.startswith(self.bucket.locked)

        if self.command == "GET" and not key:
            return 200, self.listing(query)
        if self.command == "GET":
            return (404, "NoSuchKey") if there is None else (200, there, {"ETag": etag})
        if locked:
            return 409, "ObjectLockedByBucketPolicy"
        if self.command == "DELETE":
            if there is not None:
                os.remove(self.bucket.path(key))
            return 204, b""

        if self.headers.get("If-None-Match") == "*" and there is not None:
            return 412, "PreconditionFailed"
        if self.headers.get("If-Match") not in (None, etag):
            return 412, "PreconditionFailed"
        with open(self.bucket.path(key), "wb") as file:
            file.write(body)
        return 200, b""

    def listing(self, query):
        after = query.get("continuation-token", "")
        keys = [k for k in self.bucket.keys() if k.startswith(query.get("prefix", "")) and k > after]
        page = keys[:PAGE]
        contents = "".join(
            f"<Contents><Key>{k}</Key><ETag>&quot;{hashlib.md5(self.bucket.read(k)).hexdigest()}"
            f"&quot;</ETag></Contents>"
            for k in page
        )
        more = len(keys) > PAGE
        token = f"<NextContinuationToken>{page[-1]}</NextContinuationToken>" if more else ""
        return (
            f"<ListBucketResult><IsTruncated>{str(more).lower()}</IsTruncated>{token}{contents}"
            f"</ListBucketResult>"
        ).encode()

    do_GET = do_PUT = do_DELETE = do_POST = handle_one


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--dir", required=True)
    parser.add_argument("--lock", default="entries/")
    options = parser.parse_args()
    Handler.bucket = Bucket(options.dir, options.lock)
    server = ThreadingHTTPServer(("127.0.0.1", options.port), Handler)
    print(server.server_address[1], flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)


if __name__ == "__main__":
    main()
