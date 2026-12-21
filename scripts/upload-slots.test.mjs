import {expect,it} from "vitest";
import {uploadSlots} from "./upload-slots.mjs";

it("admits different episodes together, reserves space and blocks duplicate writes",async()=>{
  const checks=[];
  const run=uploadSlots(async(bytes,replace,reserved)=>{
    checks.push([bytes,replace,reserved]);
    if (bytes+reserved>100) throw new Error("full");
    return bytes;
  });
  const first=Promise.withResolvers();
  const second=Promise.withResolvers();
  const a=run("episode1",40,null,()=>first.promise);
  const b=run("episode2",55,null,()=>second.promise);
  await expect(run("episode1",1,null,()=>null)).rejects.toMatchObject({status:409});
  await expect(run("episode3",10,null,()=>null)).rejects.toThrow("full");
  expect(checks).toEqual([[40,null,0],[55,null,40],[10,null,95]]);
  first.reject(new Error("cancel"));
  await expect(a).rejects.toThrow("cancel");
  await run("episode3",10,null,bytes=>expect(bytes()).toBe(65));
  expect(checks.at(-1)).toEqual([10,null,55]);
  second.resolve("complete");
  await expect(b).resolves.toBe("complete");
  await run("episode1",100,null,bytes=>expect(bytes()).toBe(100));
});

it("counts only the increase for a replacement and recovers from a failed transfer",async()=>{
  const run=uploadSlots(async(bytes,key,reserved)=>{
    const growth=bytes-(key==="existing"?30:0);
    if(growth+reserved>40) throw new Error("limit");
    return growth;
  });
  const pending=Promise.withResolvers();
  const replace=run("movie",50,"existing",()=>pending.promise);
  await run("another",20,null,()=>true);
  await expect(run("extra",21,null,()=>true)).rejects.toThrow("limit");
  pending.resolve();
  await replace;
  await expect(run("extra",21,null,()=>true)).resolves.toBe(true);
});
