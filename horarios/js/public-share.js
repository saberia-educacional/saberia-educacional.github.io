// Standalone public viewer. No Authentication SDK or privileged Firestore queries.
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {getFirestore,doc,onSnapshot,getDocFromServer} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import {validShareToken,validSharedRecord} from "./sharing.js?v=18";
import {renderSharedViewer} from "./sharing-ui.js?v=18";
const firebaseConfig = {
  apiKey: "AIzaSyC-G_nI4NRieh7jYUfAsjVmu5Ls9Gl7olQ",
  authDomain: "saberia-e225b.firebaseapp.com",
  projectId: "saberia-e225b",
  storageBucket: "saberia-e225b.firebasestorage.app",
  messagingSenderId: "174749912967",
  appId: "1:174749912967:web:b1fa9432cff397db420d22",
  measurementId: "G-WQQ1YH8TN1"
};
const db=getFirestore(initializeApp(firebaseConfig)),root=document.querySelector("#publicShareRoot");
const token=location.hash.slice(1).toLowerCase();
let current=null,selected="",status="loading",unsub=null,generation=0,version=0;
const ref=validShareToken(token)?doc(db,"schedule_shared_views",token):null;
function render(){root.innerHTML=renderSharedViewer({record:current,mode:"public",selected,status});}
function clear(next){++version;current=null;selected="";status=next;render();}
function accept(snap){
 if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites){clear("loading");return;}
 const record=snap.exists()?snap.data():null;
 if(!validSharedRecord(record,"public")){clear("error");return;}
 ++version;current=record;status="ready";render();
}
function subscribe(){
 if(unsub)unsub();const g=++generation;
 if(!ref){clear("error");return;}
 clear("loading");
 unsub=onSnapshot(ref,{includeMetadataChanges:true},snap=>{if(g===generation)accept(snap);},()=>{if(g===generation)clear("error");});
}
async function verify(){
 if(!ref||document.hidden)return;
 const g=generation,v=version;
 try{const snap=await getDocFromServer(ref);if(g===generation&&v===version)accept(snap);}
 catch{if(g===generation&&v===version)clear("error");}
}
root.addEventListener("change",e=>{if(e.target.id==="sharedClass"&&current){selected=e.target.value;render();}});
root.addEventListener("click",e=>{
 const b=e.target.closest("[data-view-share]");if(!b)return;
 if(b.dataset.viewShare==="refresh")subscribe();
 if(b.dataset.viewShare==="print"&&status==="ready"&&current)window.print();
});
window.addEventListener("offline",()=>{++generation;if(unsub)unsub();unsub=null;clear("loading");});
window.addEventListener("online",()=>subscribe());
document.addEventListener("visibilitychange",()=>{if(!document.hidden){clear("loading");verify();}});
window.addEventListener("pagehide",()=>{++generation;if(unsub)unsub();unsub=null;clear("loading");});
window.addEventListener("pageshow",e=>{if(e.persisted)subscribe();});
setInterval(verify,60000);
subscribe();
