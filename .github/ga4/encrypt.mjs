import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { report } from "./report.mjs";

const cert = fileURLToPath(new URL("recipient.pem", import.meta.url));
const snapshot = await report(process.env.GA4_PROPERTY_ID, process.env.GOOGLE_APPLICATION_CREDENTIALS);
if (!snapshot.updated || snapshot.totals.length !== 4) throw new Error("Invalid GA4 response");
// Public repositories expose workflow artifacts. Never write the clear report to disk.
execFileSync("openssl", ["cms", "-encrypt", "-binary", "-aes-256-gcm", "-outform", "DER",
  "-out", "report.cms", "-recip", cert, "-keyopt", "rsa_padding_mode:oaep"],
  {input: JSON.stringify(snapshot)});
