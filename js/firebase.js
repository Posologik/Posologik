import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,deleteDoc,collection,getDocs,onSnapshot,query,orderBy,limit,where} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
try{
const app=initializeApp({apiKey:"AIzaSyDTsbMjc21PGgIom4JaeIPuWP4ez8XrHlI",authDomain:"posologik-49cea.firebaseapp.com",projectId:"posologik-49cea",storageBucket:"posologik-49cea.firebasestorage.app",messagingSenderId:"558122022266",appId:"1:558122022266:web:da4f3fcb25be842ad192c3"});
const auth=getAuth(app);auth.languageCode='fr';const fs=getFirestore(app);
const wrap=d=>({id:d.id,data:()=>d.data()});
const db={
 collection:p=>({onSnapshot:(cb,er)=>onSnapshot(collection(fs,p),s=>cb({docs:s.docs.map(wrap)}),er||(()=>{})),get:async()=>{const s=await getDocs(collection(fs,p));return {docs:s.docs.map(wrap)}}}),
 eq:(p,f,v,n)=>getDocs(query(collection(fs,p),where(f,'==',v),limit(n))).then(s=>s.docs.map(d=>({id:d.id,...d.data()}))),
 top:(p,f,n)=>getDocs(query(collection(fs,p),orderBy(f,'desc'),limit(n))).then(s=>s.docs.map(d=>({id:d.id,...d.data()}))),
 doc:p=>{const r=doc(fs,p);return {get:async()=>{const s=await getDoc(r);return s.exists()?wrap(s):null},set:v=>setDoc(r,v),delete:()=>deleteDoc(r)}}
};
const isEditor=u=>!!(u&&u.email&&u.emailVerified&&window.PK_EDITORS.includes(u.email.toLowerCase()));
const user={id:async()=>{if(!auth.currentUser)throw Error('signed-out');return auth.currentUser.uid},canEdit:async()=>isEditor(auth.currentUser)};
window.PKAUTH={
 current:()=>auth.currentUser?{email:auth.currentUser.email||''}:null,
 google:()=>signInWithPopup(auth,new GoogleAuthProvider()),
 signIn:(e,p)=>signInWithEmailAndPassword(auth,e,p),
 signUp:(e,p)=>createUserWithEmailAndPassword(auth,e,p),
 reset:e=>sendPasswordResetEmail(auth,e),
 signOut:()=>signOut(auth)
};
let first=true;
onAuthStateChanged(auth,()=>{if(first){first=false;window.__pkfb({use:n=>n=='db'?db:n=='user'?user:null})}});
}catch(e){window.__pkfb(null)}
