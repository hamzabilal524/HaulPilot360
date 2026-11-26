# HaulPilot 360 - Windows quick start

Prerequisite: Node.js 22.18+ (Node 24 recommended). `npm start` runs `server.ts` directly,
which needs Node's built-in TypeScript type stripping (on by default from 22.18.0).

1. Extract the project folder.
2. Open Command Prompt in that folder.
3. Install dependencies:
   `npm install`
4. Copy `.env.example` to `.env` and fill only the services you have configured. Never commit `.env`.
5. Start development server:
   `npm run dev`
6. Open the local URL printed in the terminal (normally `http://localhost:3000`).
7. Before deployment, run:
   `npm run lint`
   `npm run build`

If npm install fails, keep the error output and ask the coding agent to troubleshoot without deleting the lockfile or replacing the project.
