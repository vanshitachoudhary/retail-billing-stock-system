@echo off
echo Retail Store POS - Server Launcher
cd /d "%~dp0backend"
if not exist ".venv" (
    echo Creating Python virtual environment...
    python -m venv .venv
)
call .venv\Scripts\activate.bat
pip install -q -r requirements.txt
python seed.py
echo Server starting on http://127.0.0.1:5000
python app.py
pause
