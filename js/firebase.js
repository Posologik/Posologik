import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,sendEmailVerification,reload,signOut,deleteUser,reauthenticateWithCredential,reauthenticateWithPopup,EmailAuthProvider} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,deleteDoc,collection,getDocs,onSnapshot,query,orderBy,limit,where,documentId,startAfter} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
/* La configuration ci-dessous (dont apiKey) est publique par conception : elle identifie le projet,
   elle ne donne aucun droit. La protection vient des règles Firestore (firestore.rules), de la
   restriction de la clé aux domaines de Posologik et d'App Check. Aucun secret ne doit être mis ici. */
/* App Check (reCAPTCHA Enterprise) : coller ici la clé de site une fois créée (voir FIREBASE.md).
   Vide = App Check désactivé, le site fonctionne comme avant. */
const APPCHECK_SITE_KEY='';
try{
const app=initializeApp({apiKey:"AIzaSyDTsbMjc21PGgIom4JaeIPuWP4ez8XrHlI",authDomain:"posologik-49cea.firebaseapp.com",projectId:"posologik-49cea",storageBucket:"posologik-49cea.firebasestorage.app",messagingSenderId:"558122022266",appId:"1:558122022266:web:da4f3fcb25be842ad192c3"});
if(APPCHECK_SITE_KEY)try{const ac=await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js");ac.initializeAppCheck(app,{provider:new ac.ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY),isTokenAutoRefreshEnabled:true})}catch(e){}
const auth=getAuth(app);auth.languageCode='fr';const fs=getFirestore(app);
const wrap=d=>({id:d.id,data:()=>d.data()});
const db={
 collection:p=>({onSnapshot:(cb,er)=>onSnapshot(collection(fs,p),s=>cb({docs:s.docs.map(wrap)}),er||(()=>{})),get:async()=>{const s=await getDocs(collection(fs,p));return {docs:s.docs.map(wrap)}}}),
 top:(p,f,n)=>getDocs(query(collection(fs,p),orderBy(f,'desc'),limit(n))).then(s=>s.docs.map(d=>({id:d.id,...d.data()}))),
 /* Tous les documents dont le champ f vaut v (ex æquo), par pages de 10 : maximum autorisé par les règles */
 same:async(p,f,v)=>{const out=[];let last=null;for(let i=0;i<5;i++){const s=await getDocs(query(collection(fs,p),where(f,'==',v),orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(10)));s.docs.forEach(d=>out.push({id:d.id,...d.data()}));if(s.docs.length<10)break;last=s.docs[s.docs.length-1]}return out},
 doc:p=>{const r=doc(fs,p);return {get:async()=>{const s=await getDoc(r);return s.exists()?wrap(s):null},set:v=>setDoc(r,v),delete:()=>deleteDoc(r)}}
};
const isEditor=u=>!!(u&&u.email&&u.emailVerified&&window.PK_EDITORS.includes(u.email.toLowerCase()));
const user={id:async()=>{if(!auth.currentUser)throw Error('signed-out');return auth.currentUser.uid},canEdit:async()=>isEditor(auth.currentUser)};
/* Adresse confirmée ? Recharge le compte, et si l'adresse vient d'être confirmée,
   renouvelle le jeton pour que Firestore le sache tout de suite. */
const refreshVerified=async()=>{const u=auth.currentUser;if(!u)return false;if(u.emailVerified)return true;
 try{await reload(u)}catch(e){}if(auth.currentUser&&auth.currentUser.emailVerified){try{await auth.currentUser.getIdToken(true)}catch(e){}return true}return false};
const verifyUrl={url:location.origin+'/'};
window.PKAUTH={
 current:()=>auth.currentUser?{email:auth.currentUser.email||'',verified:!!auth.currentUser.emailVerified}:null,
 google:()=>signInWithPopup(auth,new GoogleAuthProvider()),
 signIn:(e,p)=>signInWithEmailAndPassword(auth,e,p),
 signUp:async(e,p)=>{const c=await createUserWithEmailAndPassword(auth,e,p);try{await sendEmailVerification(c.user,verifyUrl)}catch(x){}return c},
 sendVerify:()=>auth.currentUser?sendEmailVerification(auth.currentUser,verifyUrl):Promise.reject(Error('signed-out')),
 refreshVerified,
 reset:e=>sendPasswordResetEmail(auth,e),
 signOut:()=>signOut(auth),
 /* Droits RGPD : informations du compte (export) et suppression définitive. */
 info:()=>{const u=auth.currentUser;if(!u)return null;return {uid:u.uid,email:u.email||'',emailConfirme:!!u.emailVerified,
  connexion:(u.providerData||[]).map(p=>p.providerId),creeLe:u.metadata&&u.metadata.creationTime||'',derniereConnexion:u.metadata&&u.metadata.lastSignInTime||''}},
 usesPassword:()=>!!(auth.currentUser&&(auth.currentUser.providerData||[]).some(p=>p.providerId=='password')),
 /* Reconnexion exigée par Firebase avant une suppression : mot de passe, sinon fenêtre Google.
    wipe() efface les données Firestore (il faut encore être connecté), puis le compte est supprimé. */
 deleteAccount:async(password,wipe)=>{const u=auth.currentUser;if(!u)throw Error('signed-out');
  if(password)await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,password));
  else await reauthenticateWithPopup(u,new GoogleAuthProvider());
  if(wipe)await wipe();
  await deleteUser(u)}
};
let first=true;
onAuthStateChanged(auth,async()=>{if(first){first=false;await refreshVerified();window.__pkfb({use:n=>n=='db'?db:n=='user'?user:null})}});
}catch(e){window.__pkfb(null)}
