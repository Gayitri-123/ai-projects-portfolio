"""Chat session storage.

A session is {"owner": str, "transcript": list} (transcript format documented in providers.py), plus a lock held while
a reply is being generated, so overlapping requests can't interleave turns.

With REDIS_URL set, sessions live in Redis and are shared by every worker and instance, and survive redeploys of the
web service. Otherwise they stay in this process's memory (local runs and tests), which only works with one worker.
"""

import json
import os
import secrets
import threading
import time

import redis
from redis.exceptions import WatchError

# Sessions expire this many seconds after their last message.
SESSION_TTL = int(os.environ.get("SESSION_TTL", str(24 * 3600)))
# A lock outlives a crashed worker by at most this long. Keep it above the slowest reply (tool rounds included).
LOCK_TTL = int(os.environ.get("SESSION_LOCK_TTL", "900"))


class MemoryStore:
    def __init__(self, ttl=SESSION_TTL):
        self.ttl = ttl
        self._sessions: dict[str, tuple[float, dict]] = {}  # id -> (expires at, session)
        self._locks: dict[str, str] = {}  # id -> token of the request holding it
        self._mutex = threading.Lock()

    def get(self, session_id):
        with self._mutex:
            expires, session = self._sessions.get(session_id, (0, None))
            if session is None or expires < time.monotonic():
                self._sessions.pop(session_id, None)
                return None
            return {"owner": session["owner"], "transcript": list(session["transcript"])}

    def create(self, session_id, owner):
        with self._mutex:
            self._sessions[session_id] = (time.monotonic() + self.ttl, {"owner": owner, "transcript": []})

    def save_transcript(self, session_id, transcript):
        """Replace the transcript and restart the session's TTL. A session reset in the meantime stays deleted."""
        with self._mutex:
            if session_id in self._sessions:
                owner = self._sessions[session_id][1]["owner"]
                self._sessions[session_id] = (time.monotonic() + self.ttl, {"owner": owner, "transcript": transcript})

    def delete(self, session_id):
        with self._mutex:
            self._sessions.pop(session_id, None)

    def try_lock(self, session_id):
        """A token to pass to unlock, or None when another request holds the lock."""
        with self._mutex:
            if session_id in self._locks:
                return None
            token = self._locks[session_id] = secrets.token_hex(16)
            return token

    def unlock(self, session_id, token):
        with self._mutex:
            if self._locks.get(session_id) == token:
                del self._locks[session_id]


class RedisStore:
    def __init__(self, client, ttl=SESSION_TTL, lock_ttl=LOCK_TTL, prefix="voltkart:session:"):
        self.redis, self.ttl, self.lock_ttl, self.prefix = client, ttl, lock_ttl, prefix

    def _key(self, session_id):
        return self.prefix + session_id

    def get(self, session_id):
        raw = self.redis.get(self._key(session_id))
        return json.loads(raw) if raw else None

    def create(self, session_id, owner):
        self.redis.set(self._key(session_id), json.dumps({"owner": owner, "transcript": []}), ex=self.ttl)

    def save_transcript(self, session_id, transcript):
        """Replace the transcript and restart the session's TTL. A session reset in the meantime stays deleted (XX)."""
        session = self.get(session_id)
        if session:
            session["transcript"] = transcript
            self.redis.set(self._key(session_id), json.dumps(session), ex=self.ttl, xx=True)

    def delete(self, session_id):
        self.redis.delete(self._key(session_id))

    def try_lock(self, session_id):
        """A token to pass to unlock, or None when another request (on any worker) holds the lock."""
        token = secrets.token_hex(16)
        return token if self.redis.set(self._key(session_id) + ":lock", token, nx=True, ex=self.lock_ttl) else None

    def unlock(self, session_id, token):
        """Release the lock only if this request still holds it (it may have expired and been taken by another)."""
        key = self._key(session_id) + ":lock"
        with self.redis.pipeline() as pipe:
            try:
                pipe.watch(key)
                if pipe.get(key) == token:
                    pipe.multi()
                    pipe.delete(key)
                    pipe.execute()
            except WatchError:
                pass  # the lock changed hands while we checked: it isn't ours to release


def open_store(redis_url=None):
    if not redis_url:
        return MemoryStore()
    return RedisStore(redis.Redis.from_url(redis_url, decode_responses=True))
