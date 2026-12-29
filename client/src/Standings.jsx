// Shown between stages, to players who are out, and when the match is over
export default function Standings({ room, me, send, busy }) {
  const { match, players, phase } = room;
  const name = (id) => players.find((p) => p.id === id)?.name;
  const over = phase === 'done';
  const top = match.tables[0].standings[0][1];
  const winners = match.tables[0].standings.filter(([, score]) => score === top).map(([id]) => name(id));
  const playingNow = match.tables.some((t) => t.standings.some(([id]) => id === me));

  return (
    <>
      {over ? <h1>🏆 {winners.join(' & ')}</h1> : <h2>{match.final ? 'Final' : `Stage ${match.stage}`} standings</h2>}
      {!over && !playingNow && <p>You are out. Watch the rest!</p>}
      {!over && playingNow && (
        <p className="label">
          {match.tables.every((t) => t.done) ? 'Top 2 of each table go through. Next stage starting…' : 'Waiting for the other tables…'}
        </p>
      )}

      {match.tables.map((table, i) => (
        <section key={i}>
          {match.tables.length > 1 && (
            <p className="label">
              Table {i + 1} · {table.done ? 'finished' : `round ${table.round} of ${table.totalRounds}`}
            </p>
          )}
          <ul>
            {table.standings.map(([id, score]) => (
              <li key={id}>
                {name(id)}
                {id === me && ' (you)'} · {score}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {over &&
        (me === room.hostId ? (
          <>
            <button disabled={busy} onClick={() => send('start')}>Play again</button>
            {players.length >= 7 && (
              <button className="secondary" disabled={busy} onClick={() => send('start', { tournament: true })}>
                New tournament
              </button>
            )}
          </>
        ) : (
          <p className="label">Waiting for the host…</p>
        ))}
    </>
  );
}
