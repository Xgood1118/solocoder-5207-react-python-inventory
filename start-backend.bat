@echo off
cd backend
echo Installing dependencies...
pip install -r requirements.txt
echo Starting backend server...
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
pause
