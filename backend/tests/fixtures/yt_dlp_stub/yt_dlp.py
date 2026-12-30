"""Stand-in for yt-dlp: answers with the JSON in YTDLP_STUB_INFO, without network."""

import json
import os
import types


class DownloadError(Exception):
    pass


class MaxDownloadsReached(Exception):
    pass


utils = types.SimpleNamespace(DownloadError=DownloadError, MaxDownloadsReached=MaxDownloadsReached)


def _check_formats(opts, info):
    for item in info.get("entries") or [info]:
        if not item.get("formats") and not opts.get("ignore_no_formats_error"):
            raise DownloadError("ERROR: [Instagram] No video formats found!")


class YoutubeDL:
    def __init__(self, opts):
        self.opts = opts

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def extract_info(self, url, download=False):
        info = json.loads(os.environ["YTDLP_STUB_INFO"])
        _check_formats(self.opts, info)
        return info

    def download(self, urls):
        _check_formats(self.opts, json.loads(os.environ["YTDLP_STUB_INFO"]))
        folder = os.path.dirname(self.opts["outtmpl"])
        with open(os.path.join(folder, "audio.mp3"), "w") as f:
            f.write("audio")
