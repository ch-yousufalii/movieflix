import { useRef, useState } from "react";
import styles from "./movie-player.module.css";

type Props={label:string;value:number;options:{value:number;label:string}[];onChange:(value:number)=>void;text:string};

/** A small menu that opens above its button. Native select lists can't be styled to match the player. */
export function PlayerMenu({label,value,options,onChange,text}:Props) {
  const [open,setOpen]=useState(false);
  const button=useRef<HTMLButtonElement>(null);
  function close(){setOpen(false);button.current?.focus();}
  return <div className={styles.menu}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}
    onKeyDown={e=>{
      if(!open) return;
      const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]"));
      const at=items.indexOf(document.activeElement as HTMLButtonElement);
      // preventDefault also stops the player's volume and seek shortcuts.
      if(e.key==="Escape") close();
      else if(e.key==="ArrowDown") items[(at+1)%items.length].focus();
      else if(e.key==="ArrowUp") items[at<=0?items.length-1:at-1].focus();
      else if(!e.key.startsWith("Arrow")) return;
      e.preventDefault();
    }}>
    <button ref={button} type="button" aria-label={label+": "+text} title={label} aria-haspopup="menu" aria-expanded={open}
      onClick={e=>{e.currentTarget.focus();setOpen(!open);}}>{text}</button>
    {open && <div role="menu" aria-label={label} className={styles.list}>
      <span aria-hidden="true">{label}</span>
      {options.map(o=><button type="button" role="menuitemradio" aria-checked={o.value===value} key={o.value}
        onClick={()=>{onChange(o.value);close();}}>{o.label}</button>)}
    </div>}
  </div>;
}
