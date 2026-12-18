/* Mesure d'audience GoatCounter : sans cookie, sans adresse IP conservée, statistiques agrégées.
   Non chargée si le visiteur s'y est opposé (page Confidentialité : localStorage skipgc = 't')
   ou si son navigateur envoie Global Privacy Control ou Do Not Track. */
(function(){
 try{if(localStorage.getItem('skipgc')==='t')return}catch(e){}
 if(navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1')return;
 var s=document.createElement('script');s.async=true;s.src='https://gc.zgo.at/count.js';
 s.setAttribute('data-goatcounter','https://posologik.goatcounter.com/count');document.body.appendChild(s);
})();
