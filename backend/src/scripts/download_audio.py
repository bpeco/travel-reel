#!/usr/bin/env python3
"""Download audio from a video URL using yt-dlp as a library.

Usage: python3 download_audio.py <url> <output_dir>

Outputs a single JSON line to stdout:
  Success: {"status": "success", "audio_path": "/path/to/file.mp3"}
  Error:   {"status": "error", "error": "message", "error_type": "..."}

Exit code 0 always (errors communicated via JSON status field).
"""

import json
import logging
import os
import sys
import glob

import yt_dlp


MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB (Whisper API limit)


class _SilentLogger:
    """Logger that suppresses all yt-dlp output (including [download] lines)."""

    def debug(self, msg: str) -> None:
        pass

    def info(self, msg: str) -> None:
        pass

    def warning(self, msg: str) -> None:
        pass

    def error(self, msg: str) -> None:
        logging.debug("yt-dlp error: %s", msg)


def classify_error(error_msg: str) -> tuple[str, str]:
    """Classify a yt-dlp error into a type and user-friendly message."""
    msg = str(error_msg).lower()

    if "is not a valid url" in msg or "unsupported url" in msg:
        return "invalid_url", "Invalid video URL"

    if "video unavailable" in msg or "private video" in msg or "removed" in msg:
        return "unavailable", "Video is unavailable or private"

    if "ip address is blocked" in msg or "blocked" in msg or "captcha" in msg:
        return "blocked", "Video platform is blocking this server. Please try again later"

    if (
        "unable to extract" in msg
        or "js challenge" in msg
        or "sign in" in msg
    ):
        return "blocked", "Video platform blocked the download. Please try again later"

    return "download_failed", f"Failed to download video: {error_msg}"


def output_success(audio_path: str) -> None:
    print(json.dumps({"status": "success", "audio_path": audio_path}))
    sys.exit(0)


def output_error(error: str, error_type: str) -> None:
    print(json.dumps({"status": "error", "error": error, "error_type": error_type}))
    sys.exit(0)


def main() -> None:
    if len(sys.argv) != 3:
        output_error(
            "Usage: download_audio.py <url> <output_dir>", "download_failed"
        )

    url = sys.argv[1]
    output_dir = sys.argv[2]

    if not os.path.isdir(output_dir):
        output_error(f"Output directory does not exist: {output_dir}", "download_failed")

    output_template = os.path.join(output_dir, "%(id)s.%(ext)s")

    ydl_opts = {
        "format": "bestaudio/best",
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "5",
            }
        ],
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "max_downloads": 1,
        "logger": _SilentLogger(),
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
    except yt_dlp.utils.MaxDownloadsReached:
        # Expected — max_downloads=1 triggers this after the first file completes.
        pass
    except yt_dlp.utils.DownloadError as e:
        error_type, message = classify_error(str(e))
        output_error(message, error_type)
    except Exception as e:
        output_error(f"Failed to download video: {e}", "download_failed")

    # Find the resulting MP3 file
    mp3_files = glob.glob(os.path.join(output_dir, "*.mp3"))
    if not mp3_files:
        output_error("yt-dlp did not produce an audio file", "download_failed")

    audio_path = mp3_files[0]

    # Check file size
    file_size = os.path.getsize(audio_path)
    if file_size > MAX_FILE_SIZE_BYTES:
        output_error("Audio file exceeds 25MB Whisper API limit", "too_large")

    output_success(audio_path)


if __name__ == "__main__":
    main()
