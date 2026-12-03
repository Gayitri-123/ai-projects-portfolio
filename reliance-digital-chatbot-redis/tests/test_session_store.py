import time

import fakeredis
import pytest
from fastapi.testclient import TestClient

import app as app_module
from session_store import MemoryStore, RedisStore, open_store


def fake_turn(model_id, transcript, usage):
    return f"re: {transcript[-1]['text']} after {len(transcript) - 1}", []


@pytest.fixture(params=["memory", "redis"])
def store(request):
    return MemoryStore() if request.param == "memory" else RedisStore(fakeredis.FakeRedis(decode_responses=True))


def test_create_get_save_delete(store):
    assert store.get("s") is None
    store.create("s", "alice")
    assert store.get("s") == {"owner": "alice", "transcript": []}
    store.save_transcript("s", [{"role": "user", "text": "hi"}])
    assert store.get("s")["transcript"] == [{"role": "user", "text": "hi"}]
    store.delete("s")
    assert store.get("s") is None


def test_save_after_reset_does_not_bring_the_session_back(store):
    store.create("s", "alice")
    store.delete("s")  # reset while a reply was being generated
    store.save_transcript("s", [{"role": "user", "text": "hi"}])
    assert store.get("s") is None


def test_lock_is_exclusive_and_only_released_by_its_holder(store):
    token = store.try_lock("s")
    assert token and store.try_lock("s") is None
    store.unlock("s", "someone-else")
    assert store.try_lock("s") is None
    store.unlock("s", token)
    assert store.try_lock("s")


def test_sessions_expire():
    memory = MemoryStore(ttl=0.05)
    memory.create("s", "alice")
    time.sleep(0.1)
    assert memory.get("s") is None

    server = fakeredis.FakeServer()
    redis_store = RedisStore(fakeredis.FakeRedis(server=server, decode_responses=True), ttl=60)
    redis_store.create("s", "alice")
    assert 0 < redis_store.redis.ttl("voltkart:session:s") <= 60


def test_redis_lock_expires_if_its_worker_dies():
    store = RedisStore(fakeredis.FakeRedis(decode_responses=True), lock_ttl=1)
    assert store.try_lock("s")
    assert 0 < store.redis.ttl("voltkart:session:s:lock") <= 1


def test_open_store():
    assert isinstance(open_store(None), MemoryStore)
    assert isinstance(open_store(""), MemoryStore)
    assert isinstance(open_store("redis://localhost:6379/0"), RedisStore)  # connects lazily


def test_workers_sharing_redis(monkeypatch):
    """Two workers (separate stores and clients over one Redis) serve the same conversation."""
    server = fakeredis.FakeServer()
    worker_a, worker_b = (RedisStore(fakeredis.FakeRedis(server=server, decode_responses=True)) for _ in range(2))
    monkeypatch.setattr(app_module, "run_turn", fake_turn)
    browser = TestClient(app_module.app)

    def send(worker, message, sid=None):
        monkeypatch.setattr(app_module, "store", worker)
        return browser.post("/api/chat", json={"message": message, "session_id": sid})

    sid = send(worker_a, "first").json()["session_id"]
    # The next message lands on the other worker, which knows the session and its history.
    r = send(worker_b, "second", sid)
    assert r.status_code == 200 and r.json()["reply"] == "re: second after 2"
    assert [t["text"] for t in worker_a.get(sid)["transcript"]] == ["first", "re: first after 0", "second",
                                                                   "re: second after 2"]

    # While worker A is answering, an overlapping message on worker B is refused.
    token = worker_a.try_lock(sid)
    assert send(worker_b, "overlap", sid).status_code == 409
    worker_a.unlock(sid, token)
    assert send(worker_b, "third", sid).status_code == 200

    # Another browser is refused on every worker; a reset on one worker ends the session on all of them.
    other = TestClient(app_module.app)
    monkeypatch.setattr(app_module, "store", worker_b)
    assert other.post("/api/chat", json={"message": "x", "session_id": sid}).status_code == 404
    monkeypatch.setattr(app_module, "store", worker_a)
    assert browser.post("/api/reset", json={"message": "", "session_id": sid}).status_code == 200
    assert send(worker_b, "after reset", sid).status_code == 404
