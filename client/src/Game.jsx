import { useEffect, useState } from 'react';

// The server sends "time left", so a phone with a wrong clock still counts correctly
function useCountdown(game) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const endAt = Date.now() + game.timeLeft;
    const tick = () => setSeconds(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [game]);
  return seconds;
}

function GuessForm({ send, busy }) {
  const [value, setValue] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send('guess', { value: Number(value) });
      }}
    >
      <input type="number" step="any" inputMode="decimal" placeholder="Your guess" value={value} onChange={(e) => setValue(e.target.value)} />
      <button disabled={busy || value === ''}>Lock it in</button>
    </form>
  );
}

export default function Game({ room, me, send, busy }) {
  const { game, players } = room;
  const seconds = useCountdown(game);
  const name = (id) => players.find((p) => p.id === id)?.name;
  const board = Object.entries(game.scores).sort((a, b) => b[1] - a[1]);
  const answered = game.submitted.includes(me);

  return (
    <>
      {room.match.tournament && <p className="label">{room.match.final ? 'Final' : `Stage ${room.match.stage}: top 2 go through`}</p>}
      <p className="label">Round {game.round} of {game.totalRounds}</p>
      <p className="timer">
        {game.phase === 'guess' && `Guess: ${seconds}s`}
        {game.phase === 'bet' && `Bet: ${seconds}s`}
        {game.phase === 'reveal' && `${game.round < game.totalRounds ? 'Next round' : 'Results'} in ${seconds}s`}
      </p>
      <h2>{game.question}</h2>

      {game.phase === 'guess' &&
        (answered ? <p>Locked in. Waiting for others…</p> : <GuessForm key={game.round} send={send} busy={busy} />)}

      {game.phase === 'bet' && (
        <>
          <p>{answered ? 'Bet placed. Waiting for others…' : 'Whose guess is closest?'}</p>
          {Object.entries(game.guesses)
            .sort((a, b) => a[1] - b[1])
            .map(([id, guess]) => (
              <button key={id} disabled={busy || answered || id === me} onClick={() => send('bet', { targetId: id })}>
                {id === me ? 'You' : name(id)}: {guess}
              </button>
            ))}
        </>
      )}

      {game.phase !== 'reveal' && (
        <>
          <p className="label">{game.submitted.length} of {board.length} answered</p>
          <h3>Scores</h3>
          <ul className="scores">
            {board.map(([id, score], i) => (
              // Big tables: show the top 5 and yourself
              (i < 5 || id === me) && (
                <li key={id} className={id === me ? 'mine' : ''}>
                  <span>{i + 1}. {id === me ? 'You' : name(id)}</span>
                  <span>{score}</span>
                </li>
              )
            ))}
          </ul>
        </>
      )}

      {game.phase === 'reveal' && (
        <>
          <p className="label">Answer</p>
          <h1>{game.answer}</h1>
          <ul>
            {board.map(([id, score]) => (
              <li key={id}>
                {name(id)} guessed {game.guesses[id] ?? '—'} · {score}
                {game.points[id] ? ` (+${game.points[id]})` : ''}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
