// Retire existing registrations on their next update check.
const retire = `
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.registration.unregister()));
`;

export function GET() {
  return new Response(retire, {
    headers: { "Content-Type": "application/javascript" },
  });
}
