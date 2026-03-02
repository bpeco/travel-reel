#!/usr/bin/env python3
"""Download audio and/or subtitles from a video URL using yt-dlp as a library.

Usage: python3 download_audio.py <url> <output_dir> [cookie_file]

Outputs a single JSON line to stdout:
  Success: {"status": "success", "subtitle_tier": "manual|auto|none",
            "subtitle_text": "...|null", "audio_path": "...|null"}
  Error:   {"status": "error", "error": "message", "error_type": "..."}

Exit code 0 always (errors communicated via JSON status field).
"""

import json
import logging
import os
import re
import sys
import glob

import yt_dlp


MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB (Whisper API limit)

# Preferred subtitle languages in order
PREFERRED_LANGS = ["en", "en-US", "en-GB", "es", "fr", "de", "it", "pt", "ja", "ko", "zh"]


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

    # Auth / login / rate-limit errors (check BEFORE generic patterns)
    if "login required" in msg or "log in" in msg or "authentication" in msg or "cookies" in msg:
        return "auth_required", "This platform requires authentication. Please try a different reel or try again later"

    if ("not available" in msg or "requested content" in msg) and "instagram" in msg:
        return "auth_required", "This platform requires authentication. Please try a different reel or try again later"

    if "rate limit" in msg or "rate-limit" in msg or "too many requests" in msg:
        return "auth_required", "This platform requires authentication. Please try a different reel or try again later"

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


def output_success(
    subtitle_tier: str,
    subtitle_text: str | None = None,
    audio_path: str | None = None,
    description: str = "",
    title: str = "",
    content_type: str = "video",
) -> None:
    print(
        json.dumps(
            {
                "status": "success",
                "subtitle_tier": subtitle_tier,
                "subtitle_text": subtitle_text,
                "audio_path": audio_path,
                "description": description,
                "title": title,
                "content_type": content_type,
            }
        )
    )
    sys.exit(0)


def output_error(error: str, error_type: str) -> None:
    print(json.dumps({"status": "error", "error": error, "error_type": error_type}))
    sys.exit(0)


def parse_subtitle_text(file_path: str) -> str:
    """Parse VTT or SRT subtitle file to plain text.

    Strips timestamps, positioning tags, and deduplicates consecutive lines.
    """
    with open(file_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Remove VTT header
    content = re.sub(r"^WEBVTT.*?\n\n", "", content, flags=re.DOTALL)

    # Remove SRT sequence numbers (lines that are just digits)
    content = re.sub(r"^\d+\s*$", "", content, flags=re.MULTILINE)

    # Remove timestamps (both VTT and SRT formats)
    # VTT: 00:00:01.000 --> 00:00:04.000
    # SRT: 00:00:01,000 --> 00:00:04,000
    content = re.sub(
        r"\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}.*?\n",
        "",
        content,
    )

    # Remove VTT positioning/styling tags like <c>, </c>, <00:00:01.000>, align:start, position:0%
    content = re.sub(r"<[^>]+>", "", content)
    content = re.sub(r"align:\w+", "", content)
    content = re.sub(r"position:\d+%", "", content)

    # Remove NOTE blocks (VTT comments)
    content = re.sub(r"^NOTE\s.*?(?=\n\n|\Z)", "", content, flags=re.DOTALL | re.MULTILINE)

    # Split into lines and deduplicate consecutive identical lines
    lines = [line.strip() for line in content.split("\n") if line.strip()]
    deduped: list[str] = []
    for line in lines:
        if not deduped or line != deduped[-1]:
            deduped.append(line)

    return " ".join(deduped)


def pick_best_language(subs_dict: dict) -> str | None:
    """Pick the best available subtitle language from a subtitles dict."""
    if not subs_dict:
        return None

    # Try preferred languages first
    for lang in PREFERRED_LANGS:
        if lang in subs_dict:
            return lang

    # Fall back to first available language
    return next(iter(subs_dict))


def add_cookie_opts(opts: dict, cookie_file: str | None) -> dict:
    """Add cookie file to yt-dlp options if available."""
    if cookie_file and os.path.isfile(cookie_file):
        opts["cookiefile"] = cookie_file
    return opts


def probe_subtitles(url: str, cookie_file: str | None = None) -> dict:
    """Probe the URL for subtitle availability without downloading."""
    probe_opts = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "logger": _SilentLogger(),
        "skip_download": True,
    }
    add_cookie_opts(probe_opts, cookie_file)

    try:
        with yt_dlp.YoutubeDL(probe_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            if info is None:
                return {"subtitles": {}, "automatic_captions": {}, "description": "", "title": "", "content_type": "video"}

            description = info.get("description", "") or ""
            title = info.get("title", "") or ""

            # Detect carousel: yt-dlp returns _type=playlist with 0 entries
            is_carousel = (
                info.get("_type") == "playlist"
                and len(info.get("entries", []) or []) == 0
            )
            content_type = "carousel" if is_carousel else "video"

            return {
                "subtitles": info.get("subtitles") or {},
                "automatic_captions": info.get("automatic_captions") or {},
                "description": description,
                "title": title,
                "content_type": content_type,
            }
    except yt_dlp.utils.DownloadError as e:
        # Propagate auth errors instead of swallowing them
        error_type, message = classify_error(str(e))
        if error_type == "auth_required":
            output_error(message, error_type)
        return {"subtitles": {}, "automatic_captions": {}, "description": "", "title": "", "content_type": "video"}
    except Exception:
        # Probe failed — fall back to no subtitles
        return {"subtitles": {}, "automatic_captions": {}, "description": "", "title": "", "content_type": "video"}


def download_subtitles_only(url: str, output_dir: str, lang: str, auto: bool = False, cookie_file: str | None = None) -> str | None:
    """Download only subtitles (no audio). Returns parsed text or None."""
    output_template = os.path.join(output_dir, "%(id)s.%(ext)s")

    sub_opts = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "logger": _SilentLogger(),
        "skip_download": True,
        "outtmpl": output_template,
        "subtitleslangs": [lang],
        "subtitlesformat": "vtt/srt/best",
    }
    add_cookie_opts(sub_opts, cookie_file)

    if auto:
        sub_opts["writeautomaticsub"] = True
    else:
        sub_opts["writesubtitles"] = True

    try:
        with yt_dlp.YoutubeDL(sub_opts) as ydl:
            ydl.download([url])
    except yt_dlp.utils.MaxDownloadsReached:
        pass
    except Exception:
        return None

    # Find the subtitle file
    sub_files = glob.glob(os.path.join(output_dir, "*.vtt")) + glob.glob(
        os.path.join(output_dir, "*.srt")
    )

    if not sub_files:
        return None

    text = parse_subtitle_text(sub_files[0])
    return text if text.strip() else None


def download_audio_file(url: str, output_dir: str, cookie_file: str | None = None) -> str | None:
    """Download audio only. Returns audio path or None."""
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
    add_cookie_opts(ydl_opts, cookie_file)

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
        return None

    audio_path = mp3_files[0]

    # Check file size
    file_size = os.path.getsize(audio_path)
    if file_size > MAX_FILE_SIZE_BYTES:
        output_error("Audio file exceeds 25MB Whisper API limit", "too_large")

    return audio_path


def main() -> None:
    if len(sys.argv) < 3 or len(sys.argv) > 4:
        output_error(
            "Usage: download_audio.py <url> <output_dir> [cookie_file]", "download_failed"
        )

    url = sys.argv[1]
    output_dir = sys.argv[2]
    cookie_file = sys.argv[3] if len(sys.argv) == 4 else None

    if not os.path.isdir(output_dir):
        output_error(f"Output directory does not exist: {output_dir}", "download_failed")

    if cookie_file and not os.path.isfile(cookie_file):
        cookie_file = None  # Silently ignore missing cookie file

    # Phase 1: Probe for subtitles + metadata
    probe = probe_subtitles(url, cookie_file)
    manual_subs = probe["subtitles"]
    auto_subs = probe["automatic_captions"]
    description = probe.get("description", "")
    title = probe.get("title", "")
    content_type = probe.get("content_type", "video")

    # Carousel: no audio/video to download — return description only
    if content_type == "carousel":
        output_success(
            subtitle_tier="none",
            subtitle_text=None,
            audio_path=None,
            description=description,
            title=title,
            content_type="carousel",
        )

    # Phase 2: Determine tier and act accordingly
    manual_lang = pick_best_language(manual_subs)
    auto_lang = pick_best_language(auto_subs)

    # Tier 1: Manual subtitles available
    if manual_lang:
        subtitle_text = download_subtitles_only(url, output_dir, manual_lang, auto=False, cookie_file=cookie_file)
        if subtitle_text:
            output_success(
                subtitle_tier="manual",
                subtitle_text=subtitle_text,
                audio_path=None,
                description=description,
                title=title,
                content_type=content_type,
            )
        # Fallback: manual sub download failed, try audio instead

    # Tier 2: Auto-generated subtitles available
    if auto_lang:
        subtitle_text = download_subtitles_only(url, output_dir, auto_lang, auto=True, cookie_file=cookie_file)
        audio_path = download_audio_file(url, output_dir, cookie_file)

        if audio_path:
            output_success(
                subtitle_tier="auto",
                subtitle_text=subtitle_text,  # may be None if sub download failed
                audio_path=audio_path,
                description=description,
                title=title,
                content_type=content_type,
            )
        # If audio download failed, download_audio_file already called output_error

    # Tier 3: No subtitles — download audio only (original behavior)
    audio_path = download_audio_file(url, output_dir, cookie_file)
    if audio_path:
        output_success(
            subtitle_tier="none",
            subtitle_text=None,
            audio_path=audio_path,
            description=description,
            title=title,
            content_type=content_type,
        )

    # If we get here, nothing worked
    output_error("yt-dlp did not produce an audio file", "download_failed")


def download_video(url: str, output_dir: str, cookie_file: str | None = None) -> str | None:
    """Download video file (not audio extraction). Returns video path or None."""
    output_template = os.path.join(output_dir, "%(id)s.%(ext)s")

    ydl_opts = {
        "format": "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "merge_output_format": "mp4",
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "max_downloads": 1,
        "max_filesize": 50 * 1024 * 1024,  # 50 MB
        "logger": _SilentLogger(),
    }
    add_cookie_opts(ydl_opts, cookie_file)

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
    except yt_dlp.utils.MaxDownloadsReached:
        pass
    except Exception:
        return None

    # Find the resulting MP4 file
    mp4_files = glob.glob(os.path.join(output_dir, "*.mp4"))
    if not mp4_files:
        return None

    return mp4_files[0]


if __name__ == "__main__":
    main()
