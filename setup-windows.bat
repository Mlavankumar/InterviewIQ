@echo off
setlocal
echo InterviewIQPlus setup
echo.
if not exist ".env.local" (
  copy ".env.example" ".env.local" >nul
  echo Created .env.local from .env.example.
  echo IMPORTANT: Open .env.local and set DATABASE_URL (PostgreSQL), JWT_SECRET and your Gemini API key.
) else (
  echo .env.local already exists; leaving it unchanged.
)
echo.
echo Installing dependencies...
call npm install
if errorlevel 1 goto failed
echo Generating Prisma client...
call npx prisma generate
if errorlevel 1 goto failed
echo.
echo Setup packages installed. Prisma reads .env, so run: copy .env.local .env
echo Then run: npx prisma db push
echo Then run: npm run dev
goto end
:failed
echo Setup encountered an error. Read the terminal output above.
:end
pause
