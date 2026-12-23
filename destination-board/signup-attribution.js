/* Carry an ad click to first-party signup; store nothing and contact nobody. */
(() => {
  'use strict';
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
  let newest=null;
  for(const name of ['localStorage','sessionStorage'])try{
    const item=JSON.parse(window[name].getItem('destinationBoardCampaignConsent:v1')||'null');
    if(item && ['accepted','rejected'].includes(item.value) && Number.isFinite(item.savedAt) && Date.now()>=item.savedAt && Date.now()-item.savedAt<180*24*60*60*1000
        && (!newest || item.savedAt>newest.savedAt || (item.savedAt===newest.savedAt&&item.value==='rejected')))newest=item;
  }catch(_){}
  if(newest?.value==='rejected')return;
  const params=new URLSearchParams(location.search);
  const click=['gclid','wbraid','gbraid'].map(kind=>({kind,value:params.get(kind)||''})).find(x=>/^[A-Za-z0-9_-]{5,256}$/.test(x.value));
  if(!click)return;
  for(const link of document.querySelectorAll('a[href]'))try{
    const url=new URL(link.href,location.href);
    if((url.origin==='https://destinationboard.co.uk'&&url.pathname==='/signup')||(url.origin==='https://destination-board.onrender.com'&&url.pathname==='/web')){
      if(!url.hash){url.hash='db_adclick='+encodeURIComponent(click.kind+':'+click.value);link.href=url.href;}
    }
  }catch(_){}
})();
