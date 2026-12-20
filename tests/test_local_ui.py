"""Loopback integration including a CSV upload and real local parity computation."""

import json
import os
import socket
import threading
import time

import pandas as pd
import pytest
import uvicorn
from playwright.sync_api import expect, sync_playwright

from sentinel.api import app
from sentinel.data import COLS, archive, read


@pytest.mark.integration
@pytest.mark.browser
def test_local_loopback():
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", ws="none"))
    t = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    t.start()
    try:
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.05)
        with sync_playwright() as pw:
            b = pw.chromium.launch(
                executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"]
            )
            p = b.new_page()
            p.goto(f"http://127.0.0.1:{port}/")
            expect(p.locator(".asidefoot")).to_contain_text("Local research")
            p.locator("nav").get_by_text("Reports").click()
            a = read(archive("data/CMAPSSData.zip"), "FD001", "test")[24]
            raw = pd.DataFrame(a, columns=COLS).to_csv(index=False).encode()
            with p.expect_download() as d:
                p.get_by_label("Import CSV").set_input_files(
                    {"name": "sample.csv", "mimeType": "text/csv", "buffer": raw}
                )
            file = json.loads(d.value.path().read_text())
            assert abs(file["predictions"][0]["rul"] - 28.653) < 0.001
            p.locator("nav").get_by_text("Synapse Lab").click()
            with p.expect_download() as d:
                p.get_by_text("Compare on local XOR", exact=True).click()
            file = json.loads(d.value.path().read_text())
            assert len(file["history"]) == 60
            assert max(r["max_abs"] for r in file["history"]) < 1e-8
            b.close()
    finally:
        server.should_exit = True
        t.join(timeout=4)
        sock.close()
