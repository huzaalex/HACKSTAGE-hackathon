// Backend only for now; the frontend comes in a later phase.
export default function Home() {
  return (
    <main style={{ fontFamily: "system-ui", padding: 24 }}>
      <h1>Stream Snipe API</h1>
      <p>
        Backend is running. See <code>docs/API.md</code>. Try <a href="/api/campaign">/api/campaign</a> or{" "}
        <a href="/api/rankings">/api/rankings</a>.
      </p>
    </main>
  );
}
