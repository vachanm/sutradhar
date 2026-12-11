from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_health_ok_without_supabase(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "")
    get_settings.cache_clear()
    client = TestClient(create_app())
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["service"] == "sutradhar-backend"
    assert body["supabase"] == "not_configured"
    get_settings.cache_clear()


def test_dashboard_link_is_normalised():
    from app.core.config import normalise_supabase_url

    pasted = "https://supabase.com/dashboard/project/abcdefghijklmnop/settings/api-keys/legacy"
    assert normalise_supabase_url(pasted) == "https://abcdefghijklmnop.supabase.co"
    assert normalise_supabase_url("https://x.supabase.co/") == "https://x.supabase.co"
