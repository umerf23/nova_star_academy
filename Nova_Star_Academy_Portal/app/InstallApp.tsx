"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Download,Smartphone,X} from "lucide-react";
type InstallPromptEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed";platform:string}>};
const standalone=()=>window.matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
export default function InstallApp(){
 const [mounted,setMounted]=useState(false),[appMode,setAppMode]=useState(false),[prompt,setPrompt]=useState<InstallPromptEvent|null>(null),[installing,setInstalling]=useState(false),[platform,setPlatform]=useState<"apple"|"android"|"other">("other");
 const instructions=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  setMounted(true);setAppMode(standalone());
  const ua=navigator.userAgent;
  setPlatform(/iPad|iPhone|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?"apple":/Android/i.test(ua)?"android":"other");
  const onPrompt=(e:Event)=>{e.preventDefault();setPrompt(e as InstallPromptEvent)};
  const onInstalled=()=>{setAppMode(true);setPrompt(null)};
  const display=window.matchMedia("(display-mode: standalone)");
  const onDisplay=()=>setAppMode(standalone());
  window.addEventListener("beforeinstallprompt",onPrompt);
  window.addEventListener("appinstalled",onInstalled);
  display.addEventListener?.("change",onDisplay);
  // The worker handles only a generic offline notice for navigations.
  if("serviceWorker" in navigator&&window.isSecureContext)navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(()=>{});
  return()=>{window.removeEventListener("beforeinstallprompt",onPrompt);window.removeEventListener("appinstalled",onInstalled);display.removeEventListener?.("change",onDisplay)}
 },[]);
 const install=async()=>{
  if(installing)return;
  if(!prompt){instructions.current?.showModal();return}
  setInstalling(true);
  try{await prompt.prompt();await prompt.userChoice;setPrompt(null)}catch{instructions.current?.showModal();setPrompt(null)}finally{setInstalling(false)}
 };
 if(appMode)return null;
 return <><button type="button" className="install-app-nav" onClick={install} disabled={installing}><Download size={16}/> Install app</button>
 {mounted&&createPortal(<dialog ref={instructions} className="install-app-dialog" aria-labelledby="install-title" onClick={e=>{if(e.target===instructions.current)instructions.current?.close()}}>
  <div className="install-dialog-inner">
   <button type="button" className="iconbtn install-close" aria-label="Close install instructions" onClick={()=>instructions.current?.close()}><X size={22}/></button>
   <div className="install-app-heading"><img src="/app-icons/nova-192.png" alt=""/><div><span className="label">NOVA STAR ACADEMY</span><h2 id="install-title">Install the academy app</h2></div></div>
   <p>Open the portal directly from your home screen and sign in with your existing academy details.</p>
   {platform==="apple"?<ol><li>Open this website in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then tap Add.</li></ol>:platform==="android"?<ol><li>Open this website in Chrome.</li><li>Tap the three-dot menu (⋮).</li><li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> and confirm.</li></ol>:<ol><li>Open this website in Chrome or Edge.</li><li>Choose the install icon in the address bar or open the browser menu.</li><li>Select <strong>Install Nova Star</strong> or <strong>Add to home screen</strong>.</li></ol>}
   <div className="install-app-note"><Smartphone size={19}/><span>Internet is required for results, registration and mark updates. No separate account is needed.</span></div>
   <button type="button" className="primary" onClick={()=>instructions.current?.close()}>Got it</button>
  </div>
 </dialog>,document.body)}</>
}
