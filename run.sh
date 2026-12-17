#!/usr/bin/env bash
set -e
echo "Retail Store POS - Server Launcher"
cd "$(dirname "$0")/backend"
if [ ! -d ".venv" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -q -r requirements.txt
python3 seed.py
echo "Server starting on http://127.0.0.1:5000"
python3 app.py
