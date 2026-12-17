#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../public"
ffmpeg -nostdin -v error -y -f s16le -ar 16000 -ac 1 -i guide.pcm -af atrim=start_sample=100800 -compression_level 8 strings.flac
ffmpeg -nostdin -v error -y -f s16le -ar 32000 -ac 1 -i sargam.pcm -compression_level 8 sargam.flac
ffmpeg -nostdin -v error -y -i ram.flac -c:a aac -b:a 96k -movflags +faststart ram.m4a
