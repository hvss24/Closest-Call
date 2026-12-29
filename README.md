# Closest Call

A multiplayer estimation game for the office. Everyone guesses a number, then bets on whose guess is closest.

**Live:** https://closest-call.onrender.com/
The free host sleeps when idle, so the first load can take about a minute.

## How to play
1. One person creates a room. Others scan the QR code or type the 4-letter code.
2. **Guess** (30s), **bet** on someone else's guess (20s), then see the answer.
3. Closest guess: +3. Exact answer: +2 more. Betting on a closest guess: +2. Ties all score.

- **Single game** (3+ players): one table, 7 rounds.
- **Tournament** (7+ players): tables of 3 to 6 play at once and the top 2 of each go through. Heats are 4 rounds, the final 7. Up to 100 players.

## Choices I made
- **Estimation and betting:** no expert knowledge needed, and a weak guesser can still score by betting well.
- **Server is the authority:** phones only send actions. Timers, scoring and hidden answers stay on the server.
- **A casual game is a one-table tournament,** so both modes share the same rules code.
- **Rules are pure functions** (`server/game.js`, `server/match.js`), tested without sockets.
- **Live state in memory, lasting data in MongoDB** (questions and final results). The game still runs if the database is down.
- **Rejoin by private token,** so a locked phone or a refresh keeps your seat.
- **One Node service** serves both the React app and Socket.IO.

## Limitations and next steps
- A server restart ends active games. Running several servers would need shared state and the Socket.IO Redis adapter.
- Closing the tab loses your seat.
- The host role does not pass to someone else if the host leaves.
- Players cannot join once a match has started.

## Stack
React (Vite), Node, Express, Socket.IO, MongoDB (Mongoose).

## Run locally
    npm install
    npm run dev                      # http://localhost:5173
    npm test
    npm run bots -- ROOMCODE 10      # fake players for trying tournament mode

Optional: put `MONGODB_URI=...` in a `.env` file.

## Deploy
Build: `npm install --include=dev && npm run build`
Start: `npm start`
Environment variable: `MONGODB_URI` (optional)
