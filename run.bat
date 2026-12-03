@echo off
echo Installing requirements (first time only)...
python -m pip install -r requirements.txt
echo.
echo Starting AlgoLab at http://127.0.0.1:5000  (press Ctrl+C to stop)
start "" http://127.0.0.1:5000
python app.py
pause
