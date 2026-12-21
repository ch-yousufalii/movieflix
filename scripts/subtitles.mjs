// Normalize timed SRT and WebVTT cues to plain WebVTT for HTML video tracks.
export function toVtt(bytes) {
  const invalid = () => {throw Object.assign(new Error("Choose a UTF-8 SRT or WebVTT file with valid subtitle timings."),{status:422});};
  let text;
  try {text = new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch {invalid();}
  if (text.includes("\0")) invalid();
  const blocks = text.replace(/\r\n?/g,"\n").trim().split(/\n[ \t]*\n+/);
  if (/^WEBVTT(?:\s|$)/.test(blocks[0])) blocks.shift();
  const result = ["WEBVTT"];
  function timestamp(time) {
    const [h,m,s,ms] = time.replace(",",".").split(/[:.]/).reverse().concat("00").slice(0,4).reverse();
    return {value:((Number(h)*60+Number(m))*60+Number(s))*1000+Number(ms),label:h+":"+m+":"+s+"."+ms};
  }
  for (const block of blocks) {
    if (/^(NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
    const lines = block.split("\n");
    if (!lines[0].includes("-->")) lines.shift();
    const match = lines.shift()?.trim().match(/^((?:\d{2,}:)?[0-5]\d:[0-5]\d[.,]\d{3})\s+-->\s+((?:\d{2,}:)?[0-5]\d:[0-5]\d[.,]\d{3})(?:[ \t]+.*)?$/);
    if (!match || !lines.length || lines.some(l=>l.includes("-->"))) invalid();
    const start=timestamp(match[1]), end=timestamp(match[2]);
    if (!Number.isSafeInteger(end.value) || end.value<=start.value) invalid();
    result.push(start.label+" --> "+end.label+"\n"+lines.join("\n"));
  }
  if (result.length===1) invalid();
  return Buffer.from(result.join("\n\n")+"\n");
}
