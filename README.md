# InterviewIQ — AI-Powered Interview Practice Platform

InterviewIQ is a full-stack AI interview practice platform that helps candidates prepare for technical and role-specific interviews. It combines resume-aware question generation, voice-based interaction, adaptive follow-up questions, and AI-generated feedback to create a personalized interview experience.

Unlike traditional interview practice tools that follow a fixed list of questions, INTERVUE is designed to explore a candidate's answers and ask relevant follow-up questions.

## ✨ Features

- **User Authentication:** Secure sign-up and login.
- **Interactive Dashboard:** Manage interviews and access reports.
- **Resume-Based Interviews:** Generate relevant questions using resume details, projects, skills, and experience.
- **Role Selection:** Practise for different job roles and experience levels.
- **Voice-Based Interviewing:** Listen to questions and respond using a microphone.
- **Adaptive Follow-Up Questions:** Ask follow-up questions based on the candidate's answers.
- **AI Answer Analysis:** Analyse responses to identify strengths and areas for improvement.
- **Feedback Reports:** Review interview performance and improvement recommendations.
- **Interview History:** Access previous interview sessions and reports.
- **Mock Mode:** Test supported application flows without live AI API calls.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Next.js | Full-stack application framework |
| React | User interface |
| TypeScript | Type-safe development |
| Prisma ORM | Database management |
| SQLite | Local database |
| Google Gemini API | AI-powered question generation and answer analysis |
| Gemini Live and audio APIs | Voice interaction and transcription integration |
| HTML, CSS, JavaScript | Frontend development |

## 🧠 How It Works

1. Create an account and log in.
2. Add resume information.
3. Select a target job role and experience level.
4. Start an AI-powered interview.
5. Answer questions through voice when voice mode is enabled.
6. The interview engine analyses the response and generates a relevant follow-up or moves to another topic.
7. Complete the interview and review the feedback report.

```text
Login / Signup
      ↓
Resume & Role Selection
      ↓
AI Interview
      ↓
Candidate Answer
      ↓
Answer Analysis
      ↓
Adaptive Follow-Up
      ↓
Interview Feedback Report
```

## 🚀 Getting Started

### Prerequisites

- Node.js 20 LTS or a compatible version
- npm
- A Google Gemini API key for live AI features

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd <YOUR_PROJECT_FOLDER>
```

Replace the placeholders with your actual repository URL and project folder name.

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local`.

On Windows Command Prompt:

```bat
copy .env.example .env.local
```

Open `.env.local` and configure your values:

```env
AI_PROVIDER="gemini"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.5-flash"
JWT_SECRET="your-long-random-secret"
```

Use a model ID supported by your account and project. Keep any additional variables required by `.env.example`.

**Important:** Never upload `.env.local`, API keys, JWT secrets, or private user data to GitHub.

### 4. Set Up the Database

```bash
npx prisma generate
npx prisma db push
```

### 5. Run the Application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## ⚙️ AI Configuration

### Gemini Mode

Configure `AI_PROVIDER="gemini"` and provide a valid Gemini API key to use live AI features. Availability depends on the selected model, API quotas, and account access.

### Mock Mode

To test supported local flows without live Gemini requests, set:

```env
AI_PROVIDER="mock"
```

Restart the development server after changing environment variables. Mock mode uses local fallback behaviour and does not provide the same results as live AI-generated responses.

## 📁 Project Structure

```text
INTERVUE/
├── app/                 # Next.js pages and API routes
├── src/lib/             # Application and AI logic, if using src layout
├── lib/                 # Shared logic, if using root-level lib layout
├── prisma/              # Database schema and configuration
├── public/              # Static assets and supporting pages
├── .env.example         # Environment-variable template
├── package.json         # Dependencies and scripts
└── README.md            # Project documentation
```

The exact directory structure may differ depending on the project setup.

## 💻 Useful Commands

```bash
npm run dev        # Start the development server
npm run build      # Build the application
npx prisma studio  # Open the database browser
```

Run `npm test` if a test script is configured in `package.json`.

## 🔐 Security

- Never commit API keys or `.env.local`.
- Do not upload private resumes or interview records.
- Protect authenticated API routes.
- Review file-upload validation, authorization, and data retention before production deployment.
- Treat AI-generated feedback as a practice aid rather than a definitive assessment.

## 🔮 Future Improvements

- More natural, conversational AI interviews.
- Improved context-aware follow-up questions.
- Detailed interview analytics and progress tracking.
- Additional role-specific interview formats.
- Enhanced voice interaction and turn-taking.
- Production deployment and monitoring.


## 🌍 Open Source

InterviewIQ is an open-source project built to make AI-powered interview preparation more accessible to everyone. The project is developed with a focus on transparency, continuous improvement, and community collaboration.

We welcome developers, contributors, and enthusiasts to explore the codebase, suggest improvements, report issues, and contribute to making InterviewIQ better.

## 🤝 Contributing

Contributions from the open-source community are welcome!

You can contribute by:
- Reporting bugs and suggesting new features.
- Improving existing functionality and user experience.
- Enhancing AI-powered interview capabilities.
- Improving documentation.
- Submitting pull requests with bug fixes and enhancements.

Feel free to fork the repository, create a new branch, make your changes, and submit a pull request.

Please ensure that credentials, API keys, and personal information are never included in contributions.

## 📄 License

No license has been specified yet. Add a `LICENSE` file if you intend to publish the project with explicit open-source reuse permissions.
