from pathlib import Path

import pytest

from app.config import REPO_ROOT, Config, ConfigError, load_config


def test_defaults_are_loopback_and_outside_repo(tmp_path):
    cfg = load_config({"HOME": str(tmp_path), "XDG_DATA_HOME": str(tmp_path / "xdg")})
    assert cfg.host == "127.0.0.1"
    assert cfg.port == 8765
    assert cfg.data_dir == (tmp_path / "xdg" / "qa-companion").resolve()


@pytest.mark.parametrize("host", ["0.0.0.0", "192.168.1.10", "localhost", "::"])
def test_non_loopback_host_is_refused(tmp_path, host):
    with pytest.raises(ConfigError, match="loopback"):
        Config(data_dir=tmp_path, host=host)


@pytest.mark.parametrize(
    "url",
    [
        "https://api.example.com",
        "http://10.0.0.5:11434",
        "http://127.0.0.1:11434/v1",
        "ftp://127.0.0.1",
    ],
)
def test_remote_or_odd_ollama_url_is_refused(tmp_path, url):
    with pytest.raises(ConfigError):
        Config(data_dir=tmp_path, ollama_url=url)


def test_data_dir_inside_repository_is_refused():
    with pytest.raises(ConfigError, match="inside the repository"):
        Config(data_dir=REPO_ROOT / "data")


@pytest.mark.parametrize("port", ["80", "70000", "abc"])
def test_bad_port_is_refused(tmp_path, port):
    with pytest.raises(ConfigError):
        load_config({"QA_COMPANION_DATA_DIR": str(tmp_path), "QA_COMPANION_PORT": port})


def test_env_overrides(tmp_path):
    cfg = load_config({"QA_COMPANION_DATA_DIR": str(tmp_path / "d"), "QA_COMPANION_PORT": "8799"})
    assert cfg.data_dir == (tmp_path / "d").resolve()
    assert cfg.allowed_hosts == {"127.0.0.1:8799", "localhost:8799"}
    assert Path(cfg.db_path).name == "qa_companion.db"
