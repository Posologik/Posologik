/* Page Confidentialité : refus des statistiques (GoatCounter lit localStorage skipgc = 't')
   et effacement de la progression enregistrée dans ce navigateur. */
(function(){
 var st=document.getElementById('stState'),sb=document.getElementById('stBtn');
 var sig=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';
 function off(){try{return localStorage.getItem('skipgc')==='t'}catch(e){return false}}
 function show(){
  if(sig){st.textContent='Votre navigateur demande à ne pas être suivi : les statistiques sont désactivées.';sb.hidden=true;return}
  st.innerHTML=off()?'<span class="ok">Statistiques refusées sur cet appareil.</span>':'Statistiques actives sur cet appareil.';
  sb.textContent=off()?'Accepter les statistiques':'Refuser les statistiques';sb.hidden=false}
 sb.onclick=function(){try{if(off())localStorage.removeItem('skipgc');else localStorage.setItem('skipgc','t')}catch(e){}show()};
 show();
 var wb=document.getElementById('wipeBtn'),wm=document.getElementById('wipeMsg'),armed=false;
 wb.hidden=false;
 wb.onclick=function(){
  if(!armed){armed=true;wb.textContent='Confirmer l’effacement';wm.textContent='Cliquez à nouveau pour confirmer : la progression de cet appareil sera perdue.';return}
  try{localStorage.removeItem('pharmaj');sessionStorage.removeItem('psLater')}catch(e){}
  try{if(window.caches)caches.keys().then(function(k){k.forEach(function(n){caches.delete(n)})})}catch(e){}
  armed=false;wb.textContent='Effacer les données de cet appareil';wm.textContent='Données de cet appareil effacées.'};
})();
