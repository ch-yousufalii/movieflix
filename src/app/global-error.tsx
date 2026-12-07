"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#0b0d12", color: "#e8eaf0", fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ textAlign: "center" }}>
          <h1>MovieFlix is having trouble</h1>
          <button onClick={reset}>Try again</button>
        </div>
      </body>
    </html>
  );
}
