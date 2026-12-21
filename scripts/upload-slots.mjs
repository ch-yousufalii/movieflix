// Only admission is serialized. The transfers themselves run concurrently.
export function uploadSlots(checkSpace) {
  const active = new Map();
  let admission = Promise.resolve();
  return async function run(id,bytes,replace,work) {
    if (active.has(id)) throw Object.assign(new Error("This item is already uploading."),{status:409});
    const slot={bytes,growth:0};
    active.set(id,slot);
    try {
      const ready=admission.then(async()=>{
        const reserved=Array.from(active.values()).reduce((sum,item)=>sum+item.growth,0);
        slot.growth=await checkSpace(bytes,replace,reserved);
      });
      admission=ready.catch(()=>{});
      await ready;
      return await work(()=>Array.from(active.values()).reduce((sum,item)=>sum+item.bytes,0));
    } finally {
      active.delete(id);
    }
  };
}
