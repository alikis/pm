from fastapi.testclient import TestClient

from app.main import app


def login(client, username="user", password="password"):
    return client.post(
        "/api/auth/login", json={"username": username, "password": password}
    )


def test_login_success_sets_session_cookie():
    client = TestClient(app)
    response = login(client)
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    cookie = response.headers["set-cookie"].lower()
    assert "session=" in cookie
    assert "httponly" in cookie


def test_login_wrong_password():
    client = TestClient(app)
    assert login(client, password="wrong").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_login_wrong_username():
    client = TestClient(app)
    assert login(client, username="admin").status_code == 401


def test_login_missing_fields():
    client = TestClient(app)
    assert client.post("/api/auth/login", json={}).status_code == 422


def test_me_without_session():
    client = TestClient(app)
    assert client.get("/api/auth/me").status_code == 401


def test_me_with_session():
    client = TestClient(app)
    login(client)
    response = client.get("/api/auth/me")
    assert response.status_code == 200
    assert response.json() == {"username": "user"}


def test_logout_clears_session():
    client = TestClient(app)
    login(client)
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_tampered_cookie_rejected():
    client = TestClient(app)
    client.cookies.set("session", "forged-value")
    assert client.get("/api/auth/me").status_code == 401
