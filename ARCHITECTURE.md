# Architecture — Krikbuzz Live

## Current implementation (static, always-live)
- **Web client:** single-page mobile-first UI (`index.html`) — scoreboard, ball-by-ball feed, win predictor, predictions, leaderboard, fan chat, Ask-the-match.
- **Ball simulator:** client-side engine generating one ball every 2.5 seconds for match `demo`, with weighted outcomes (dot/single/four/six/wicket), batter rotation, over tracking, innings reset and infinite loop.
- **Persistence:** match state, feed, chat and points in `localStorage`, so a fan who refreshes or loses network catches up without missing state.
- **AI features:** rule-based commentary generation, win-probability model from runs/balls/wickets, intent-based match Q&A, keyword moderation for chat.
- **Deployment:** GitHub Pages (static hosting, stays up without a server).

## Production architecture (scale path)
- API service (Node.js/Express): auth, matches, predictions, chat, ask endpoints.
- WebSocket hub (Socket.IO / ws) fanning out every ball event to all connected fans in <1s, with sequence numbers so reconnecting clients replay missed balls.
- Simulator service publishing ball events to the hub (match id `demo`, ≥1 ball / 3s, looping).
- PostgreSQL for users, balls, predictions, chat; Redis pub/sub for multi-instance fan-out.
- LLM (Gemini/Groq) for commentary, Q&A and moderation behind the API, with rule-based fallback.
- CDN + horizontal scaling of stateless API/WebSocket nodes for match-day spikes.

## Trade-off
Static deployment was chosen for Round 2 reliability (live link must stay up until 31 Jan with zero server cost); the event model and UI are designed so the simulator can be swapped for the WebSocket hub without UI changes.
