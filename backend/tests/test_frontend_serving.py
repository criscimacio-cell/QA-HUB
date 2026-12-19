from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import BASE_URL, make_config, ollama_transport


def build_fake_dist(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>APP</html>")
    (dist / "assets" / "app.js").write_text("console.log(1)")
    (dist / "theme-init.js").write_text("// theme")
    (tmp_path / "secret.txt").write_text("outside dist")
    return dist


def client_for(tmp_path, dist):
    config = make_config(tmp_path)
    config = type(config)(data_dir=config.data_dir, port=config.port, frontend_dist=dist)
    return TestClient(
        create_app(config, ollama_transport=ollama_transport(down=True)), base_url=BASE_URL
    )


def test_index_and_client_routes(tmp_path):
    with client_for(tmp_path, build_fake_dist(tmp_path)) as c:
        for path in ("/", "/settings", "/academy", "/some/deep/link"):
            r = c.get(path)
            assert r.status_code == 200 and "APP" in r.text, path
        assert c.get("/").headers["cache-control"] == "no-cache"


def test_static_files(tmp_path):
    with client_for(tmp_path, build_fake_dist(tmp_path)) as c:
        assert c.get("/assets/app.js").text == "console.log(1)"
        assert c.get("/theme-init.js").text == "// theme"


def test_no_files_outside_dist(tmp_path):
    with client_for(tmp_path, build_fake_dist(tmp_path)) as c:
        for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"):
            assert "outside dist" not in c.get(path).text


def test_unknown_api_path_is_json_404_not_index(tmp_path):
    with client_for(tmp_path, build_fake_dist(tmp_path)) as c:
        r = c.get("/api/v1/nope")
        assert r.status_code == 404
        assert r.json()["error"]["code"] == "not_found"


def test_missing_build_explains_what_to_do(tmp_path):
    with client_for(tmp_path, tmp_path / "missing") as c:
        r = c.get("/")
        assert r.status_code == 503
        assert "scripts/start.sh" in r.text
